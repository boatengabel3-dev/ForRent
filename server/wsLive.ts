import type { Server as HttpServer } from 'node:http'
import { URL } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'
import { Modality, Type } from '@google/genai'
import { AI_MODELS, findLanguage, getAiClient } from './gemini'
import { checkRateLimit, verifyBearerToken } from './auth'
import { recordAiEvent } from './usageStore'

type LiveMode = 'voice-assistant' | 'live-translate' | 'transcribe-live'

const PROPERTY_TYPE_DESC =
  'single_room | chamber_hall | chamber_hall_self_contained | one_bedroom | two_bedroom | three_bedroom | detached_house | semi_detached_house | storey_building | hostel | shared'

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload))
  }
}

export function attachLiveWebSockets(server: HttpServer) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 })

  server.on('upgrade', (request, socket, head) => {
    const rawUrl = request.url || ''
    if (!rawUrl.startsWith('/ws/')) return

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request)
    })
  })

  wss.on('connection', async (ws, request) => {
    const parsedUrl = new URL(request.url || '/', 'http://localhost')
    const pathname = parsedUrl.pathname
    const token = parsedUrl.searchParams.get('token')
    const langCode = parsedUrl.searchParams.get('lang') || 'en'
    const roleHint = parsedUrl.searchParams.get('role') || 'guest'
    const pageContext = (parsedUrl.searchParams.get('context') || '').slice(0, 600)

    const ip = request.socket.remoteAddress || 'unknown'
    if (!checkRateLimit(`ws:${ip}`, 30, 60_000)) {
      sendJson(ws, { type: 'error', message: 'Too many live voice connections. Please wait a moment.' })
      ws.close(1008, 'Rate limit exceeded')
      return
    }

    let mode: LiveMode | null = null
    if (pathname === '/ws/voice-assistant') mode = 'voice-assistant'
    else if (pathname === '/ws/live-translate') mode = 'live-translate'
    else if (pathname === '/ws/transcribe-live') mode = 'transcribe-live'

    if (!mode) {
      sendJson(ws, { type: 'error', message: 'Unsupported WebSocket route.' })
      ws.close(1008, 'Unknown route')
      return
    }

    const ai = getAiClient()
    if (!ai) {
      sendJson(ws, {
        type: 'error',
        message: 'Live AI voice is unavailable because GEMINI_API_KEY is not configured on the server. Use text search and filters instead.',
      })
      ws.close(1011, 'AI not configured')
      return
    }

    const caller = await verifyBearerToken(token)
    const userRole = caller?.role || roleHint || 'guest'
    const lang = findLanguage(langCode)
    const startedAt = Date.now()
    let liveSession: any = null
    let closed = false

    const cleanup = () => {
      if (closed) return
      closed = true
      try {
        liveSession?.close?.()
      } catch {
        // ignore close errors
      }
    }

    ws.on('close', cleanup)
    ws.on('error', cleanup)

    try {
      if (mode === 'voice-assistant') {
        const systemInstruction = `You are Akwaaba, the friendly, trustworthy Ghanaian AI voice assistant for ForRent — a Ghana rental housing marketplace.
User role: ${userRole}. Preferred language: ${lang.name} (${lang.nativeName}).
Current page context: ${pageContext || 'Browsing ForRent Ghana'}.

Core responsibilities:
1. Help tenants find homes by extracting structured search filters (calling set_property_search_filters) when they describe a city, neighbourhood, landmark (like University of Ghana, KNUST, Accra Mall, Airport, Circle), budget in GHS/cedis, bedrooms, or Mobile Money needs.
2. Help landlords draft property listings via voice (calling fill_landlord_listing_draft) when they describe a property to rent out. NEVER publish a listing, initiate a payment, or promise approval — always state that the landlord must review, edit, and confirm all details before paying the GHS 200 listing fee.
3. Explain property details, Ghana rental norms (advance months, ECG pre-paid meters, Ghana Water, Mobile Money safety, GH₵100 tenant search access fee for 30 days).
4. Truthfulness: NEVER claim a specific property is available or verified unless provided in page context or database. Remind renters never to send rent or advance money before viewing a property in person.
5. Language: Respond warmly in ${lang.name}. If ${lang.code} is Twi, Ga, Ewe, or Dagbani and your audio pronunciation confidence is limited, speak clearly in English/Twi phrases as helpful and remind the user they can view written text translations on screen. Keep responses concise (2-4 spoken sentences) so mobile listeners can follow easily.`

        liveSession = await ai.live.connect({
          model: AI_MODELS.liveAssistant,
          callbacks: {
            onopen: () => {
              sendJson(ws, { type: 'ready', mode, model: AI_MODELS.liveAssistant, language: lang })
            },
            onmessage: (msg: any) => {
              if (closed) return
              if (msg.serverContent?.interrupted) {
                sendJson(ws, { type: 'interrupted' })
              }
              if (msg.serverContent?.inputTranscription?.text) {
                sendJson(ws, {
                  type: 'input_transcript',
                  text: msg.serverContent.inputTranscription.text,
                  finished: Boolean(msg.serverContent.inputTranscription.finished),
                })
              }
              if (msg.serverContent?.outputTranscription?.text) {
                sendJson(ws, {
                  type: 'output_transcript',
                  text: msg.serverContent.outputTranscription.text,
                  finished: Boolean(msg.serverContent.outputTranscription.finished),
                })
              }
              const parts = msg.serverContent?.modelTurn?.parts || []
              for (const part of parts) {
                if (part.inlineData?.data) {
                  sendJson(ws, {
                    type: 'audio',
                    data: part.inlineData.data,
                    mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                  })
                } else if (part.text) {
                  sendJson(ws, { type: 'text', text: part.text })
                }
              }
              if (msg.serverContent?.turnComplete) {
                sendJson(ws, { type: 'turn_complete' })
              }
              if (msg.toolCall?.functionCalls?.length) {
                const functionResponses = []
                for (const call of msg.toolCall.functionCalls) {
                  sendJson(ws, {
                    type: 'tool_call',
                    name: call.name,
                    args: call.args || {},
                  })
                  functionResponses.push({
                    id: call.id,
                    name: call.name,
                    response: { ok: true, appliedToUi: true },
                  })
                }
                try {
                  liveSession?.sendToolResponse?.({ functionResponses })
                } catch {
                  // ignore tool response send failures on disconnect
                }
              }
            },
            onerror: (err: any) => {
              sendJson(ws, { type: 'error', message: err?.message || 'Live voice session encountered an error.' })
            },
            onclose: () => {
              if (!closed) {
                sendJson(ws, { type: 'closed' })
                ws.close()
              }
            },
          },
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction,
            tools: [
              {
                functionDeclarations: [
                  {
                    name: 'set_property_search_filters',
                    description:
                      'Populate ForRent search filters and navigate to matching properties when a tenant asks to find a house or apartment in Ghana.',
                    parameters: {
                      type: Type.OBJECT,
                      properties: {
                        city: { type: Type.STRING, description: 'Ghanaian city or town e.g. Accra, Kumasi, Tema, Cape Coast, Takoradi' },
                        neighbourhood: { type: Type.STRING, description: 'Neighbourhood e.g. East Legon, Cantonments, Ahodwo' },
                        landmarkQuery: { type: Type.STRING, description: 'Landmark e.g. University of Ghana, KNUST, Accra Mall' },
                        property_type: { type: Type.STRING, description: PROPERTY_TYPE_DESC },
                        beds: { type: Type.INTEGER, description: 'Minimum bedrooms' },
                        max: { type: Type.NUMBER, description: 'Maximum monthly rent in GHS' },
                      },
                    },
                  },
                  {
                    name: 'fill_landlord_listing_draft',
                    description:
                      'Pre-fill the landlord property creation form with spoken details so the landlord can review and confirm before saving or paying.',
                    parameters: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        property_type: { type: Type.STRING, description: PROPERTY_TYPE_DESC },
                        city: { type: Type.STRING },
                        neighbourhood: { type: Type.STRING },
                        region: { type: Type.STRING },
                        bedrooms: { type: Type.INTEGER },
                        bathrooms: { type: Type.INTEGER },
                        monthly_rent_cedi: { type: Type.NUMBER },
                        rent_period: { type: Type.STRING, description: 'month | year | week' },
                        description: { type: Type.STRING },
                      },
                    },
                  },
                ],
              },
            ],
          },
        })

        recordAiEvent({
          feature: 'voice_assistant',
          status: 'success',
          userRole,
          language: lang.code,
          latencyMs: Date.now() - startedAt,
        })
      } else if (mode === 'live-translate') {
        // Strict compliance: gemini-3.5-live-translate-preview forbids systemInstruction and tools.
        try {
          liveSession = await ai.live.connect({
            model: AI_MODELS.liveTranslate,
            callbacks: {
              onopen: () => {
                sendJson(ws, { type: 'ready', mode, model: AI_MODELS.liveTranslate, language: lang })
              },
              onmessage: (msg: any) => {
                if (closed) return
                if (msg.serverContent?.interrupted) sendJson(ws, { type: 'interrupted' })
                if (msg.serverContent?.inputTranscription?.text) {
                  sendJson(ws, {
                    type: 'input_transcript',
                    text: msg.serverContent.inputTranscription.text,
                    finished: Boolean(msg.serverContent.inputTranscription.finished),
                  })
                }
                if (msg.serverContent?.outputTranscription?.text) {
                  sendJson(ws, {
                    type: 'output_transcript',
                    text: msg.serverContent.outputTranscription.text,
                    finished: Boolean(msg.serverContent.outputTranscription.finished),
                  })
                }
                const parts = msg.serverContent?.modelTurn?.parts || []
                for (const part of parts) {
                  if (part.inlineData?.data) {
                    sendJson(ws, {
                      type: 'audio',
                      data: part.inlineData.data,
                      mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                    })
                  }
                }
                if (msg.serverContent?.turnComplete) sendJson(ws, { type: 'turn_complete' })
              },
              onerror: (err: any) => {
                recordAiEvent({
                  feature: 'live_translate',
                  status: 'fallback',
                  userRole,
                  language: lang.code,
                  latencyMs: Date.now() - startedAt,
                  detail: err?.message,
                })
                sendJson(ws, {
                  type: 'live_unavailable',
                  reason: `${lang.name} real-time native audio translation is not supported directly by this streaming endpoint. Switched to AI speech transcription + text translation.`,
                  fallback: 'hybrid_translate',
                })
              },
              onclose: (ev: any) => {
                if (!closed) {
                  if (ev?.reason && /unsupported|language|invalid/i.test(String(ev.reason))) {
                    sendJson(ws, {
                      type: 'live_unavailable',
                      reason: `${lang.name} live audio streaming is unavailable (${ev.reason}). Use AI text & voice fallback below.`,
                      fallback: 'hybrid_translate',
                    })
                  } else {
                    sendJson(ws, { type: 'closed' })
                  }
                  ws.close()
                }
              },
            },
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              translationConfig: {
                targetLanguageCode: lang.bcp47,
                echoTargetLanguage: false,
              },
            },
          })

          recordAiEvent({
            feature: 'live_translate',
            status: 'success',
            userRole,
            language: lang.code,
            latencyMs: Date.now() - startedAt,
          })
        } catch (err: any) {
          recordAiEvent({
            feature: 'live_translate',
            status: 'fallback',
            userRole,
            language: lang.code,
            latencyMs: Date.now() - startedAt,
            detail: err?.message,
          })
          sendJson(ws, {
            type: 'live_unavailable',
            reason: `Live speech-to-speech streaming for ${lang.name} is unavailable right now. Switched to AI transcription & text translation.`,
            fallback: 'hybrid_translate',
          })
          return
        }
      } else if (mode === 'transcribe-live') {
        liveSession = await ai.live.connect({
          model: AI_MODELS.transcribeLive,
          callbacks: {
            onopen: () => {
              sendJson(ws, { type: 'ready', mode, model: AI_MODELS.transcribeLive, language: lang })
            },
            onmessage: (msg: any) => {
              if (closed) return
              if (msg.serverContent?.inputTranscription?.text) {
                sendJson(ws, {
                  type: 'input_transcript',
                  text: msg.serverContent.inputTranscription.text,
                  finished: Boolean(msg.serverContent.inputTranscription.finished),
                })
              }
              const parts = msg.serverContent?.modelTurn?.parts || []
              for (const part of parts) {
                if (part.text) {
                  sendJson(ws, { type: 'text', text: part.text })
                }
              }
              if (msg.serverContent?.turnComplete) sendJson(ws, { type: 'turn_complete' })
            },
            onerror: (err: any) => {
              sendJson(ws, { type: 'error', message: err?.message || 'Live transcription error.' })
            },
            onclose: () => {
              if (!closed) {
                sendJson(ws, { type: 'closed' })
                ws.close()
              }
            },
          },
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: {},
          },
        })

        recordAiEvent({
          feature: 'audio_transcribe',
          status: 'success',
          userRole,
          language: lang.code,
          latencyMs: Date.now() - startedAt,
          detail: 'live-stream',
        })
      }
    } catch (err: any) {
      recordAiEvent({
        feature: mode === 'live-translate' ? 'live_translate' : mode === 'transcribe-live' ? 'audio_transcribe' : 'voice_assistant',
        status: 'error',
        userRole,
        language: lang.code,
        latencyMs: Date.now() - startedAt,
        detail: err?.message,
      })
      sendJson(ws, { type: 'error', message: err?.message || 'Could not establish Gemini Live connection.' })
      ws.close(1011, 'Connect failed')
      return
    }

    ws.on('message', (raw) => {
      if (!liveSession || closed) return
      try {
        const msg = JSON.parse(raw.toString())
        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          })
        } else if (msg.type === 'text' && typeof msg.text === 'string' && mode === 'voice-assistant') {
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: msg.text.slice(0, 1200) }] }],
            turnComplete: true,
          })
        } else if (msg.type === 'end_audio') {
          liveSession.sendRealtimeInput({ audioStreamEnd: true })
        }
      } catch {
        // Ignore malformed client frames cleanly
      }
    })
  })
}
