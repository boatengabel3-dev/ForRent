import type { Server as HttpServer } from 'node:http'
import { URL } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'
import { Modality, Type } from '@google/genai'
import { AI_MODELS, findLanguage, getLiveAiClient } from './gemini'
import { checkRateLimit, verifyBearerToken } from './auth'
import { recordAiEvent } from './usageStore'
import { ASANTE_TWI_SYSTEM_PROMPT } from '../src/lib/twiNlp'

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
    const assistantMode = parsedUrl.searchParams.get('mode') || 'general'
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

    const ai = getLiveAiClient()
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
        const buildSystemInstruction = (ctx: string) => {
          if (assistantMode === 'guide') {
            return `${ASANTE_TWI_SYSTEM_PROMPT}

You are the ForRent Asante Twi AI Voice Guide ("ForRent Twi Guide"), awakened when the user says "Hello ForRent".
User role: ${userRole}. Current page & room context: ${ctx || 'Browsing ForRent Ghana'}.

CRITICAL GUIDE & FLUENCY RULES:
1. Respond directly in warm, melodic Kumasi Asante Twi (Akan) without English preambles or unsolicited English translations. Naturally integrate discourse particles (ampa, pa ara, o, ɛ, na, sɛnea) and respectful greetings (Maakye, Maaha, Maadwo, Akwaaba). Keep official ForRent screen terms (Single Room, Chamber and Hall, Self-Contained, Paystack, MoMo, Explore, Saved) integrated cleanly inside Twi syntax.
2. Describe every page clearly in pure Asante Twi when asked or when greeted with "Hello ForRent", guiding the user on which button to tap next.
3. SPECIAL FOCUS — ROOM & APARTMENT SELECTION:
   - Single Room: Dan baako pɛ, mpɛn pii no mo ne afoforɔ kyɛ gyaade ne agyanan.
   - Chamber and Hall: Dan a wɔda mu ne asa, nanso mpɛn pii no agyanan ne gyaade wɔ abɔnten.
   - Chamber and Hall Self-Contained: Dan ne asa a n’agyanan, nsuo, ne ne gyaade wɔ dan no mu ma wo nko ara.
   - One/Two/Three-Bedroom Apartment: Efie dan baako, mmienu, anaa mmiɛnsa a ɛfata ankorankorɛ anaa abusua.
   - Detached / Semi-Detached House, Storey Building, Hostel (sukuufoɔ dan), ne Shared accommodation.
   Explain advance abosome, ECG prepaid meter (kanea krataa), Ghana Water, ne agency sika.
4. Safety Proverb & Rule: Always remind renters never to send Mobile Money or rent advance before inspecting in person ("Mfa MoMo nkoaa mma obiara kɔsi sɛ wobɛkɔ akɔhwɛ dan no wɔ w’ani so ansa").
5. Interactive actions: Call navigate_to_page when asked to open a page (Regions, Explore, Home, Saved, Payments, Settings, Add Property), and call set_user_region or set_property_search_filters when a region or room/city search is mentioned.
6. Spell out numbers in Twi words (du-nsia, nna aduasa, mmiɛnsa) with clear commas and periods, and zero Markdown or emojis.`
          }

          if (assistantMode === 'region') {
            return `You are Akwaaba, the warm Ghanaian voice assistant for ForRent.
User role: ${userRole}. Preferred language: ${lang.name} (${lang.nativeName}).
Goal: Find out where in Ghana the user is from or currently staying so ForRent can search rental homes in that region.

Instructions:
1. Warmly ask the user where in Ghana they are from or staying right now (use a brief Twi greeting such as Akwaaba when helpful).
2. Listen carefully to any Ghanaian region, city, town, suburb, or campus they mention and immediately call set_user_region with the exact canonical region name from the 16 regions of Ghana.
3. Confirm their chosen region aloud in 1-2 short, friendly sentences.`
          }

          return `You are Akwaaba, the friendly, trustworthy Ghanaian AI voice assistant for ForRent — a Ghana rental housing marketplace.
User role: ${userRole}. Preferred language: ${lang.name} (${lang.nativeName}).
Current page context: ${ctx || 'Browsing ForRent Ghana'}.

Core responsibilities:
1. Help tenants find homes by extracting structured search filters (calling set_property_search_filters) when they describe a city, region, neighbourhood, landmark (like University of Ghana, KNUST, Accra Mall, Airport, Circle), budget in GHS/cedis, bedrooms, or Mobile Money needs.
2. When a user tells you where in Ghana they are from or staying, call set_user_region with the exact Ghana region name from the 16 regions.
3. Help landlords draft property listings via voice (calling fill_landlord_listing_draft) when they describe a property to rent out. NEVER publish a listing, initiate a payment, or promise approval — always state that the landlord must review, edit, and confirm all details before paying the GHS 200 listing fee.
4. Explain property details, Ghana rental norms (advance months, ECG pre-paid meters, Ghana Water, Mobile Money safety, GH₵100 tenant search access fee for 30 days).
5. Truthfulness: NEVER claim a specific property is available or verified unless provided in page context or database. Remind renters never to send rent or advance money before viewing a property in person.
6. Language: Respond warmly in ${lang.name}. ${lang.code === 'tw' ? 'Use fluent Kumasi Asante Twi with accurate 7-vowel ATR harmony (e/ɛ, o/ɔ), spelled-out numbers, and natural cadence.' : ''} Keep responses concise (2-4 spoken sentences) so mobile listeners can follow easily.`
        }

        const systemInstruction = buildSystemInstruction(pageContext)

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
                    name: 'navigate_to_page',
                    description:
                      'Navigate the ForRent app to a requested page (such as /regions, /explore, /home, /tenant/saved, /payments, /notifications, /settings, /contact, /landlord/properties, or /landlord/properties/new).',
                    parameters: {
                      type: Type.OBJECT,
                      properties: {
                        path: {
                          type: Type.STRING,
                          description:
                            'Route path: /home | /explore | /regions | /tenant/saved | /payments | /notifications | /settings | /contact | /landlord/properties | /landlord/properties/new',
                        },
                        reason: { type: Type.STRING },
                      },
                      required: ['path'],
                    },
                  },
                  {
                    name: 'set_user_region',
                    description:
                      'Select the user home/staying region in Ghana so ForRent searches rental homes in that region.',
                    parameters: {
                      type: Type.OBJECT,
                      properties: {
                        region: {
                          type: Type.STRING,
                          description:
                            'Exact canonical Ghana region: Greater Accra | Ashanti | Western | Western North | Central | Eastern | Volta | Oti | Northern | Savannah | North East | Upper East | Upper West | Bono | Bono East | Ahafo',
                        },
                        city: {
                          type: Type.STRING,
                          description: 'Optional city, town, or suburb spoken by the user (e.g. Kumasi, East Legon, Tema, Tamale)',
                        },
                        searchNow: {
                          type: Type.BOOLEAN,
                          description: 'True if the user wants to immediately search properties in this region',
                        },
                      },
                      required: ['region'],
                    },
                  },
                  {
                    name: 'set_property_search_filters',
                    description:
                      'Populate ForRent search filters and navigate to matching properties when a tenant asks to find a house or apartment in Ghana.',
                    parameters: {
                      type: Type.OBJECT,
                      properties: {
                        region: { type: Type.STRING, description: 'One of the 16 Ghana regions e.g. Greater Accra, Ashanti, Central' },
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
        } else if (msg.type === 'page_context' && typeof msg.context === 'string' && mode === 'voice-assistant') {
          const updatedCtx = msg.context.slice(0, 900)
          const updatedInstruction =
            assistantMode === 'guide'
              ? `${ASANTE_TWI_SYSTEM_PROMPT}\nUser role: ${userRole}. Current page & room context: ${updatedCtx}. Speak fluently in Kumasi Asante Twi, describe the current page and any room or apartment options clearly with spelled-out numbers, and use tools when helpful.`
              : `Current page context: ${updatedCtx}`
          try {
            liveSession.sendContextUpdate?.({ systemInstruction: updatedInstruction })
          } catch {
            // ignore if context update is unsupported on this transport turn
          }
          if (msg.announce) {
            liveSession.sendClientContent({
              turns: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `The user just moved to a new page: ${updatedCtx}. Briefly greet them and describe this page and its room/apartment or region options clearly in Ghanaian Twi.`,
                    },
                  ],
                },
              ],
              turnComplete: true,
            })
          }
        } else if (msg.type === 'describe_page' && typeof msg.prompt === 'string' && mode === 'voice-assistant') {
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: msg.prompt.slice(0, 1400) }] }],
            turnComplete: true,
          })
        } else if (msg.type === 'start_region_prompt' && mode === 'voice-assistant') {
          liveSession.sendClientContent({
            turns: [
              {
                role: 'user',
                parts: [
                  {
                    text: 'Please greet the user warmly in one short sentence and ask them where in Ghana they are from or staying right now, so we know which region to search for homes.',
                  },
                ],
              },
            ],
            turnComplete: true,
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
