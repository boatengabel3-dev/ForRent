import { Router } from 'express'
import { Type } from '@google/genai'
import { AI_MODELS, findLanguage, getAiClient, getTtsAiClient, GHANA_LANGUAGES } from './gemini'
import { checkRateLimit, getCallerFromRequest, isSupabaseConfiguredOnServer } from './auth'
import { isRestrictedRequestHost } from './hostGuard'
import { queryAiMetrics, recordAiEvent } from './usageStore'
import { ASANTE_TWI_SYSTEM_PROMPT, normalizeTwiForTts, splitTwiSentences } from '../src/lib/twiNlp'

export const aiRouter = Router()

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
])

const PROPERTY_TYPE_ENUM = [
  'single_room',
  'chamber_hall',
  'chamber_hall_self_contained',
  'one_bedroom',
  'two_bedroom',
  'three_bedroom',
  'detached_house',
  'semi_detached_house',
  'storey_building',
  'hostel',
  'shared',
]

const GHANA_REGIONS = [
  'Greater Accra',
  'Ashanti',
  'Western',
  'Western North',
  'Central',
  'Eastern',
  'Volta',
  'Oti',
  'Northern',
  'Savannah',
  'North East',
  'Upper East',
  'Upper West',
  'Bono',
  'Bono East',
  'Ahafo',
]

aiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
  })
})

aiRouter.get('/ai/capabilities', (_req, res) => {
  const aiConfigured = Boolean((process.env.GEMINI_API_KEY || '').trim())
  res.json({
    aiConfigured,
    languages: GHANA_LANGUAGES,
    features: {
      voiceAssistant: aiConfigured,
      liveTranslate: aiConfigured,
      audioTranscription: aiConfigured,
      voiceSearch: aiConfigured,
      searchGrounding: aiConfigured,
      mapsGrounding: aiConfigured,
      twiTtsStreaming: aiConfigured,
    },
  })
})

aiRouter.post('/twi-tts-payload', (req, res) => {
  const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  const useSsml = req.body?.use_ssml === undefined ? true : Boolean(req.body.use_ssml)

  if (!rawText) {
    return res.status(400).json({ error: "Missing 'text' field" })
  }
  if (rawText.length > 5000) {
    return res.status(400).json({ error: 'Text exceeds 5000 character limit.' })
  }

  const sentences = splitTwiSentences(rawText)
  const payloadText = normalizeTwiForTts(rawText, useSsml)
  const plainText = normalizeTwiForTts(rawText, false)

  return res.json({
    format: useSsml ? 'ssml' : 'plain',
    tts_input: payloadText,
    plain_input: plainText,
    sentences: sentences.map((unit) => ({
      original: unit,
      tts_input: normalizeTwiForTts(unit, useSsml),
      plain_input: normalizeTwiForTts(unit, false),
    })),
  })
})

aiRouter.post('/twi-tts/stream', async (req, res) => {
  const t0 = Date.now()
  if (!checkRateLimit(req.ip || 'unknown', 40)) {
    return res.status(429).json({ error: 'Too many Twi audio requests. Please wait a moment.' })
  }

  const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  const useSsml = req.body?.use_ssml === undefined ? true : Boolean(req.body.use_ssml)

  if (!rawText) {
    return res.status(400).json({ error: "Missing 'text' field" })
  }
  if (rawText.length > 3200) {
    return res.status(400).json({ error: 'Text must be under 3200 characters.' })
  }

  const sentences = splitTwiSentences(rawText, 240)
  const plainSentences = sentences.map((s) => normalizeTwiForTts(s, false))

  const ttsAi = getTtsAiClient()
  if (!ttsAi) {
    return res.status(503).json({
      error: 'Gemini TTS service is not configured on the server (missing GEMINI_API_KEY).',
      fallback: 'browser_speech',
      sentences: plainSentences,
    })
  }

  const caller = await getCallerFromRequest(req)
  let clientClosed = false
  req.on('close', () => {
    clientClosed = true
  })

  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders?.()

  const writeFrame = (frame: unknown) => {
    if (!clientClosed && !res.writableEnded) {
      res.write(`${JSON.stringify(frame)}\n`)
    }
  }

  writeFrame({
    type: 'meta',
    format: useSsml ? 'ssml' : 'plain',
    total: sentences.length,
    sentences: plainSentences,
  })

  try {
    for (let i = 0; i < sentences.length; i++) {
      if (clientClosed) break
      const unit = sentences[i]
      const spokenPlain = normalizeTwiForTts(unit, false)
      const ttsInput = normalizeTwiForTts(unit, useSsml)

      writeFrame({
        type: 'sentence_start',
        index: i,
        total: sentences.length,
        sentence: unit,
        plain: spokenPlain,
        tts_input: ttsInput,
      })

      const stream = await ttsAi.models.generateContentStream({
        model: AI_MODELS.ttsFlashLite,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: ttsInput,
                speechMetadata: {
                  style: 'Warm, melodic native Kumasi Asante Twi speaker from Ghana with natural high-low tonal contours, clear e/ɛ and o/ɔ vowel harmony, and measured breathing pauses.',
                },
              } as any,
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      })

      for await (const chunk of stream) {
        if (clientClosed) break
        const data = chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data
        if (data) {
          writeFrame({
            type: 'audio',
            index: i,
            mimeType: 'audio/l16;rate=24000',
            data,
          })
        }
      }
    }

    recordAiEvent({
      feature: 'voice_assistant',
      status: 'success',
      userRole: caller?.role || 'guest',
      language: 'tw',
      latencyMs: Date.now() - t0,
      detail: 'twi-tts-stream',
    })

    writeFrame({ type: 'done' })
    res.end()
  } catch (err: any) {
    recordAiEvent({
      feature: 'voice_assistant',
      status: 'error',
      userRole: caller?.role || 'guest',
      language: 'tw',
      latencyMs: Date.now() - t0,
      detail: err?.message || 'twi-tts-stream failed',
    })
    writeFrame({
      type: 'error',
      message: err?.message || 'Gemini Twi speech stream could not complete.',
      fallback: 'browser_speech',
    })
    res.end()
  }
})

aiRouter.post('/tour-tts/stream', async (req, res) => {
  const t0 = Date.now()
  if (!checkRateLimit(req.ip || 'unknown', 60)) {
    return res.status(429).json({ error: 'Too many tour audio requests. Please wait a moment.' })
  }

  const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  if (!rawText) {
    return res.status(400).json({ error: "Missing 'text' field" })
  }
  if (rawText.length > 1200) {
    return res.status(400).json({ error: 'Tour narration text must be under 1200 characters.' })
  }

  const ttsAi = getTtsAiClient()
  if (!ttsAi) {
    return res.status(503).json({
      error: 'Gemini TTS service is not configured on the server (missing GEMINI_API_KEY).',
      fallback: 'browser_speech',
    })
  }

  const caller = await getCallerFromRequest(req)
  let clientClosed = false
  req.on('close', () => {
    clientClosed = true
  })

  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders?.()

  const writeFrame = (frame: unknown) => {
    if (!clientClosed && !res.writableEnded) {
      res.write(`${JSON.stringify(frame)}\n`)
    }
  }

  try {
    const stream = await ttsAi.models.generateContentStream({
      model: AI_MODELS.ttsFlashLite,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: rawText,
              speechMetadata: {
                style:
                  'Clear, calm, articulate conversational female voice assistant similar to Alexa or Siri. Friendly warm studio diction, natural pacing, and helpful guiding intonation.',
              },
            } as any,
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Zephyr' },
          },
        },
      },
    })

    for await (const chunk of stream) {
      if (clientClosed) break
      const data = chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data
      if (data) {
        writeFrame({
          type: 'audio',
          mimeType: 'audio/l16;rate=24000',
          data,
        })
      }
    }

    recordAiEvent({
      feature: 'voice_assistant',
      status: 'success',
      userRole: caller?.role || 'guest',
      language: 'en',
      latencyMs: Date.now() - t0,
      detail: 'tour-tts-stream',
    })

    writeFrame({ type: 'done' })
    res.end()
  } catch (err: any) {
    recordAiEvent({
      feature: 'voice_assistant',
      status: 'error',
      userRole: caller?.role || 'guest',
      language: 'en',
      latencyMs: Date.now() - t0,
      detail: err?.message || 'tour-tts-stream failed',
    })
    writeFrame({
      type: 'error',
      message: err?.message || 'Tour voiceover stream could not complete.',
      fallback: 'browser_speech',
    })
    res.end()
  }
})

aiRouter.post('/ai/voice-search', async (req, res) => {
  const t0 = Date.now()
  if (!checkRateLimit(req.ip || 'unknown', 45)) {
    return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' })
  }
  const caller = await getCallerFromRequest(req)
  const ai = getAiClient()
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI service is not configured on the server (missing GEMINI_API_KEY).' })
  }

  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : ''
  const languageCode = typeof req.body?.language === 'string' ? req.body.language : 'en'
  if (!query || query.length > 800) {
    return res.status(400).json({ error: 'Please provide a search request between 1 and 800 characters.' })
  }

  try {
    const lang = findLanguage(languageCode)
    const response = await ai.models.generateContent({
      model: AI_MODELS.textReasoning,
      contents: `Extract structured Ghanaian rental marketplace search filters from this user request.
User request (may be English, Ghanaian Pidgin, Twi, Ga, Ewe, or Dagbani): "${query}"

Rules:
- Only populate fields clearly implied by the request. Leave unmentioned fields empty string or 0/null.
- Ghanaian context: "chamber and hall" -> "chamber_hall" (or "chamber_hall_self_contained" if self-contained), "self-contained" -> "chamber_hall_self_contained", "2 bedroom" -> "two_bedroom", "1 bedroom" -> "one_bedroom", "3 bedroom" -> "three_bedroom", "single room" -> "single_room", "hostel" -> "hostel".
- Popular landmarks (e.g., "University of Ghana", "Legon", "KNUST", "Accra Mall", "Circle", "Airport", "Madina Market") should go in landmarkQuery and if an obvious city/neighbourhood is implied (e.g. UG Legon -> city "Accra", neighbourhood "Legon" or leave neighbourhood empty if unsure), extract accurately without fabricating listings.
- Currency is Ghanaian Cedi (GHS / GH₵). Convert phrases like "2k", "two thousand cedis" to 2000.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            city: { type: Type.STRING },
            region: { type: Type.STRING },
            neighbourhood: { type: Type.STRING },
            landmarkQuery: { type: Type.STRING },
            property_type: { type: Type.STRING },
            beds: { type: Type.INTEGER },
            baths: { type: Type.INTEGER },
            min: { type: Type.NUMBER },
            max: { type: Type.NUMBER },
            parking: { type: Type.BOOLEAN },
            water: { type: Type.BOOLEAN },
            electricity: { type: Type.BOOLEAN },
            security: { type: Type.BOOLEAN },
            furnished: { type: Type.STRING },
            explanation: { type: Type.STRING },
          },
          required: ['city', 'region', 'neighbourhood', 'landmarkQuery', 'property_type', 'explanation'],
        },
      },
    })

    const raw = response.text || '{}'
    const parsed = JSON.parse(raw)
    if (parsed.property_type && !PROPERTY_TYPE_ENUM.includes(parsed.property_type)) {
      parsed.property_type = ''
    }
    if (parsed.region && !GHANA_REGIONS.includes(parsed.region)) {
      parsed.region = ''
    }

    recordAiEvent({
      feature: 'voice_search',
      status: 'success',
      userRole: caller?.role || 'guest',
      language: lang.code,
      latencyMs: Date.now() - t0,
    })

    return res.json({ filters: parsed })
  } catch (err: any) {
    recordAiEvent({
      feature: 'voice_search',
      status: 'error',
      userRole: caller?.role || 'guest',
      language: languageCode,
      latencyMs: Date.now() - t0,
      detail: err?.message || 'voice-search failed',
    })
    return res.status(500).json({ error: 'Could not interpret your search request right now. Please try using the filters directly.' })
  }
})

aiRouter.post('/ai/listing-draft', async (req, res) => {
  const t0 = Date.now()
  if (!checkRateLimit(req.ip || 'unknown', 30)) {
    return res.status(429).json({ error: 'Too many requests. Please slow down.' })
  }
  const caller = await getCallerFromRequest(req)
  const ai = getAiClient()
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI service is not configured on the server.' })
  }

  const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : ''
  const languageCode = typeof req.body?.language === 'string' ? req.body.language : 'en'
  if (!transcript || transcript.length > 3500) {
    return res.status(400).json({ error: 'Provide property dictation text between 1 and 3500 characters.' })
  }

  try {
    const response = await ai.models.generateContent({
      model: AI_MODELS.textReasoning,
      contents: `Convert this landlord's spoken description of a Ghanaian rental property into a clean, accurate listing draft.
Landlord dictation: "${transcript}"

Rules:
- NEVER invent facts or amenities that the landlord did not mention.
- For title: write a concise 5-80 character title in clear English.
- For description: polish grammar cleanly in English while preserving every factual detail, price, location, utility note, and room count accurately.
- property_type must be one of: ${PROPERTY_TYPE_ENUM.join(', ')}. Default to "" if unclear.
- region must be one of: ${GHANA_REGIONS.join(', ')} if known, else "".
- rent_period must be "month", "year", or "week" (default "month" if monthly or unspecified).
- kitchen must be "private", "shared", or "none" (default "private").
- furnished must be "unfurnished", "semi_furnished", or "furnished" (default "unfurnished").
- List any critical missing details in missingFields (e.g., "Region", "Exact address", "Advance months", "Utility meter details").`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            property_type: { type: Type.STRING },
            description: { type: Type.STRING },
            region: { type: Type.STRING },
            city: { type: Type.STRING },
            district: { type: Type.STRING },
            neighbourhood: { type: Type.STRING },
            address: { type: Type.STRING },
            bedrooms: { type: Type.INTEGER },
            bathrooms: { type: Type.INTEGER },
            toilets: { type: Type.INTEGER },
            kitchen: { type: Type.STRING },
            furnished: { type: Type.STRING },
            parking: { type: Type.BOOLEAN },
            water: { type: Type.BOOLEAN },
            electricity: { type: Type.BOOLEAN },
            security: { type: Type.BOOLEAN },
            monthly_rent_cedi: { type: Type.NUMBER },
            rent_period: { type: Type.STRING },
            advance_months: { type: Type.INTEGER },
            agency_fee_cedi: { type: Type.NUMBER },
            utilities_note: { type: Type.STRING },
            missingFields: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['title', 'description', 'missingFields'],
        },
      },
    })

    const draft = JSON.parse(response.text || '{}')
    if (draft.property_type && !PROPERTY_TYPE_ENUM.includes(draft.property_type)) draft.property_type = ''
    if (draft.region && !GHANA_REGIONS.includes(draft.region)) draft.region = ''
    if (!['month', 'year', 'week'].includes(draft.rent_period)) draft.rent_period = 'month'
    if (!['private', 'shared', 'none'].includes(draft.kitchen)) draft.kitchen = 'private'
    if (!['unfurnished', 'semi_furnished', 'furnished'].includes(draft.furnished)) draft.furnished = 'unfurnished'

    recordAiEvent({
      feature: 'listing_draft',
      status: 'success',
      userRole: caller?.role || 'landlord',
      language: languageCode,
      latencyMs: Date.now() - t0,
    })

    return res.json({ draft })
  } catch (err: any) {
    recordAiEvent({
      feature: 'listing_draft',
      status: 'error',
      userRole: caller?.role || 'landlord',
      language: languageCode,
      latencyMs: Date.now() - t0,
      detail: err?.message,
    })
    return res.status(500).json({ error: 'Could not structure listing draft. You can fill in the fields manually.' })
  }
})

aiRouter.post('/ai/translate', async (req, res) => {
  const t0 = Date.now()
  if (!checkRateLimit(req.ip || 'unknown', 60)) {
    return res.status(429).json({ error: 'Too many requests. Please wait a moment.' })
  }
  const caller = await getCallerFromRequest(req)
  const ai = getAiClient()
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI service is not configured on the server.' })
  }

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  const targetLangCode = typeof req.body?.targetLanguage === 'string' ? req.body.targetLanguage : 'tw'
  const contextLabel = typeof req.body?.context === 'string' ? req.body.context.slice(0, 80) : 'rental property information'

  if (!text || text.length > 5000) {
    return res.status(400).json({ error: 'Text must be between 1 and 5000 characters.' })
  }

  const targetLang = findLanguage(targetLangCode)

  try {
    const twiGuidance =
      targetLang.code === 'tw'
        ? `\n${ASANTE_TWI_SYSTEM_PROMPT}\nUse Kumasi Asante Twi orthography (strict e/ɛ, o/ɔ ATR harmony, ky/gy/ny/hy/tw/dw/hw digraphs, -eɛ/-oɔ suffixes) and natural idiomatic flow.`
        : ''
    const response = await ai.models.generateContent({
      model: AI_MODELS.textReasoning,
      contents: `Translate the following ${contextLabel} into ${targetLang.name} (${targetLang.nativeName}) for a Ghanaian rental marketplace user.${twiGuidance}

CRITICAL INTEGRITY RULES:
1. Preserve ALL numbers, rental prices (e.g., GHS / GH₵ amounts), advance payment months, agency fees, room/bathroom/toilet counts, dates, street names, neighbourhoods, and utility meter terms EXACTLY without changing or inventing any terms.
2. Never add guarantees about availability, verification, or legal enforceability.
3. Keep the tone polite, clear, and easy to understand for everyday Ghanaian renters and landlords.
4. Provide a brief "accuracyNote" in English noting any nuance if local dialect phrasing was adapted, or stating if confidence is high.

Original text:
"""
${text}
"""`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translatedText: { type: Type.STRING },
            detectedSourceLanguage: { type: Type.STRING },
            preservedNumbersAndTerms: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            accuracyNote: { type: Type.STRING },
          },
          required: ['translatedText', 'detectedSourceLanguage', 'accuracyNote'],
        },
      },
    })

    const out = JSON.parse(response.text || '{}')
    recordAiEvent({
      feature: 'text_translate',
      status: targetLang.liveSpeechSupported ? 'success' : 'fallback',
      userRole: caller?.role || 'guest',
      language: targetLang.code,
      latencyMs: Date.now() - t0,
    })

    return res.json({
      originalText: text,
      translatedText: out.translatedText || text,
      detectedSourceLanguage: out.detectedSourceLanguage || 'English',
      preservedNumbersAndTerms: out.preservedNumbersAndTerms || [],
      accuracyNote: out.accuracyNote || '',
      targetLanguage: targetLang,
      isAiGenerated: true,
      notCertifiedLegal: true,
    })
  } catch (err: any) {
    recordAiEvent({
      feature: 'text_translate',
      status: 'error',
      userRole: caller?.role || 'guest',
      language: targetLang.code,
      latencyMs: Date.now() - t0,
      detail: err?.message,
    })
    return res.status(500).json({ error: 'Translation failed right now. Please view the original text.' })
  }
})

aiRouter.post('/ai/transcribe', async (req, res) => {
  const t0 = Date.now()
  if (!checkRateLimit(req.ip || 'unknown', 25)) {
    return res.status(429).json({ error: 'Too many transcription requests. Please try again shortly.' })
  }
  const caller = await getCallerFromRequest(req)
  const ai = getAiClient()
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI service is not configured on the server.' })
  }

  const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : ''
  const mimeTypeRaw = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : 'audio/webm'
  const mimeType = mimeTypeRaw.split(';')[0]
  const languageCode = typeof req.body?.language === 'string' ? req.body.language : 'en'

  if (!audioBase64) {
    return res.status(400).json({ error: 'Missing audio data.' })
  }
  if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
    return res.status(400).json({ error: `Unsupported audio format (${mimeType}). Use MP3, WAV, WebM, OGG, or M4A.` })
  }
  // 12 MB encoded cap (~9 MB raw audio)
  if (audioBase64.length > 12 * 1024 * 1024) {
    return res.status(413).json({ error: 'Audio file is too large. Keep recordings under 9 MB.' })
  }

  const lang = findLanguage(languageCode)

  try {
    const response = await ai.models.generateContent({
      model: AI_MODELS.transcribeFile,
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { data: audioBase64, mimeType } },
            {
              text: `Transcribe the spoken audio accurately for a Ghanaian rental marketplace (${lang.name} or Ghanaian English / local language if spoken). Output ONLY the clean verbatim transcript without commentary.`,
            },
          ],
        },
      ],
    })

    const transcript = (response.text || '').trim()
    recordAiEvent({
      feature: 'audio_transcribe',
      status: 'success',
      userRole: caller?.role || 'guest',
      language: lang.code,
      latencyMs: Date.now() - t0,
    })

    return res.json({
      transcript,
      language: lang,
      note: 'Review and edit the transcript before submitting.',
    })
  } catch (err: any) {
    recordAiEvent({
      feature: 'audio_transcribe',
      status: 'error',
      userRole: caller?.role || 'guest',
      language: lang.code,
      latencyMs: Date.now() - t0,
      detail: err?.message,
    })
    return res.status(500).json({ error: 'Could not transcribe this audio clip. Please try speaking closer to your mic or typing your message.' })
  }
})

aiRouter.post('/ai/search-assistant', async (req, res) => {
  const t0 = Date.now()
  if (!checkRateLimit(req.ip || 'unknown', 35)) {
    return res.status(429).json({ error: 'Too many requests. Please wait a moment.' })
  }
  const caller = await getCallerFromRequest(req)
  const ai = getAiClient()
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI service is not configured on the server.' })
  }

  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : ''
  const languageCode = typeof req.body?.language === 'string' ? req.body.language : 'en'
  if (!question || question.length > 1000) {
    return res.status(400).json({ error: 'Ask a question between 1 and 1000 characters.' })
  }

  const lang = findLanguage(languageCode)

  try {
    const twiAssistantNote =
      lang.code === 'tw'
        ? `\n${ASANTE_TWI_SYSTEM_PROMPT}\nKeep spoken-style clarity with natural commas, accurate 7-vowel ATR harmony (e/ɛ, o/ɔ), and clean Asante Twi prose.`
        : ''
    const response = await ai.models.generateContent({
      model: AI_MODELS.textReasoning,
      contents: `You are the ForRent Ghana rental helper answering a general question using verified public information.
Language requested: ${lang.name} (${lang.nativeName}).${twiAssistantNote}
Question: "${question}"

Strict truthfulness rules:
- Distinguish clearly between general public guidance and what is inside the ForRent listings database.
- Do NOT claim specific listings on ForRent are available or verified unless you actually checked the ForRent database (you do not have database access here).
- Do NOT claim a landlord is legitimate or give binding legal advice. Remind users never to send Mobile Money or rent advance before viewing a property in person.
- Keep answers concise, warm, mobile-friendly, and practical for Ghana (Rent Control, advance rent norms, ECG pre-paid meters, Ghana Water, Mobile Money safety).`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    })

    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || []
    const webSources = chunks
      .map((c: any) => c.web)
      .filter((w: any) => w && w.uri)
      .map((w: any) => ({ title: w.title || w.uri, uri: w.uri }))

    recordAiEvent({
      feature: 'search_grounding',
      status: 'success',
      userRole: caller?.role || 'guest',
      language: lang.code,
      latencyMs: Date.now() - t0,
    })

    return res.json({
      answer: response.text || 'No grounded answer could be generated.',
      webSources,
      attribution: webSources.length > 0 ? 'Google Search Grounded + AI Explanation' : 'AI Explanation',
    })
  } catch (err: any) {
    recordAiEvent({
      feature: 'search_grounding',
      status: 'error',
      userRole: caller?.role || 'guest',
      language: lang.code,
      latencyMs: Date.now() - t0,
      detail: err?.message,
    })
    return res.status(500).json({ error: 'Search grounding assistant is temporarily unavailable.' })
  }
})

aiRouter.post('/ai/maps-assistant', async (req, res) => {
  const t0 = Date.now()
  if (!checkRateLimit(req.ip || 'unknown', 40)) {
    return res.status(429).json({ error: 'Too many requests. Please wait a moment.' })
  }
  const caller = await getCallerFromRequest(req)
  const ai = getAiClient()
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI service is not configured on the server.' })
  }

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : ''
  const areaLabel = typeof req.body?.areaLabel === 'string' ? req.body.areaLabel.trim().slice(0, 120) : ''
  const mode = typeof req.body?.mode === 'string' ? req.body.mode.trim() : 'nearby'
  const lat = typeof req.body?.latitude === 'number' ? req.body.latitude : undefined
  const lng = typeof req.body?.longitude === 'number' ? req.body.longitude : undefined

  if (!prompt || prompt.length > 900) {
    return res.status(400).json({ error: 'Please ask a location question between 1 and 900 characters.' })
  }

  try {
    const config: any = {
      tools: [{ googleMaps: {} }],
    }
    if (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)) {
      config.toolConfig = {
        retrievalConfig: {
          latLng: { latitude: lat, longitude: lng },
        },
      }
    }

    const areaHint = areaLabel ? ` Target area in Ghana: ${areaLabel}.` : ''
    const modeHint =
      mode === 'commute'
        ? 'Focus on road arteries, trotro/bus stations, traffic corridors, and realistic commute convenience.'
        : mode === 'pulse'
          ? 'Give a crisp live neighborhood pulse for a renter: nearest major junctions, public transport stops, supermarkets/markets, clinics/hospitals, schools, and practical evening/street lighting or safety notes.'
          : 'Focus on verified nearby places (trotro/bus stops, hospitals, schools, markets, supermarkets, banks) and helpful navigation landmarks.'

    const response = await ai.models.generateContent({
      model: AI_MODELS.textReasoning,
      contents: `You are ForRent Ghana's real-time location intelligence assistant.${areaHint} ${modeHint}
User request: ${prompt}

Rules:
- Ground your answer in Google Maps data. Name actual local roads, junctions, transit stations, and essentials found near those coordinates.
- Keep formatting scannable with short bullet points and practical details for Ghana renters.
- Remind users to confirm exact viewing landmarks with the landlord before travelling.`,
      config,
    })

    const groundingMetadata = response.candidates?.[0]?.groundingMetadata as any
    const chunks = groundingMetadata?.groundingChunks || []
    const mapSources = chunks
      .filter((c: any) => c.maps && c.maps.uri)
      .map((c: any) => ({
        title: c.maps.title || 'Google Maps Place',
        uri: c.maps.uri,
        placeId: c.maps.placeId || '',
        reviewSnippets: (c.maps.placeAnswerSources?.reviewSnippets || []).map((s: any) => s.content || '').filter(Boolean),
      }))

    recordAiEvent({
      feature: 'maps_grounding',
      status: 'success',
      userRole: caller?.role || 'guest',
      language: 'en',
      latencyMs: Date.now() - t0,
      detail: mode,
    })

    return res.json({
      answer: response.text || 'Location context retrieved.',
      mapSources,
      widgetToken: groundingMetadata?.googleMapsWidgetContextToken || null,
      updatedAt: new Date().toISOString(),
    })
  } catch (err: any) {
    recordAiEvent({
      feature: 'maps_grounding',
      status: 'error',
      userRole: caller?.role || 'guest',
      language: 'en',
      latencyMs: Date.now() - t0,
      detail: err?.message,
    })
    return res.status(500).json({ error: 'Google Maps grounding assistant could not complete this request.' })
  }
})

aiRouter.get('/admin/ai-metrics', async (req, res) => {
  if (isRestrictedRequestHost(req)) {
    return res.status(403).json({
      error: 'Admin metrics are disabled on localhost and AI Studio preview environments.',
    })
  }
  const caller = await getCallerFromRequest(req)
  if (!isSupabaseConfiguredOnServer || caller?.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required.' })
  }
  const metrics = queryAiMetrics({
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
    userRole: typeof req.query.userRole === 'string' ? req.query.userRole : undefined,
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    feature: typeof req.query.feature === 'string' ? req.query.feature : undefined,
  })
  res.json(metrics)
})
