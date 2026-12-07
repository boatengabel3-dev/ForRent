import { GoogleGenAI } from '@google/genai'

export interface LanguageCapability {
  code: string
  bcp47: string
  name: string
  nativeName: string
  liveSpeechSupported: boolean
  textTranslationSupported: boolean
  voiceDictationNote: string
}

/**
 * Honest capability matrix for Ghana languages on ForRent.
 * English has full real-time native Gemini Live speech-to-speech.
 * Ghanaian languages (Twi, Ga, Ewe, Dagbani) support AI text translation and
 * transcription/hybrid voice assistance with automatic fallback when native
 * Live Translate audio streaming is unavailable for a specific dialect.
 */
export const GHANA_LANGUAGES: LanguageCapability[] = [
  {
    code: 'en',
    bcp47: 'en',
    name: 'English',
    nativeName: 'English (Ghana)',
    liveSpeechSupported: true,
    textTranslationSupported: true,
    voiceDictationNote: 'Full real-time voice conversation, live translation, and transcription.',
  },
  {
    code: 'tw',
    bcp47: 'ak',
    name: 'Twi (Akan)',
    nativeName: 'Asante Twi (Akan)',
    liveSpeechSupported: false,
    textTranslationSupported: true,
    voiceDictationNote:
      'Kumasi Asante Twi orthography (7-vowel ATR), sentence-chunked TTS normalization, and live voice fallback.',
  },
  {
    code: 'gaa',
    bcp47: 'gaa',
    name: 'Ga',
    nativeName: 'Ga',
    liveSpeechSupported: false,
    textTranslationSupported: true,
    voiceDictationNote:
      'AI-assisted Ga text translation and transcription fallback; verify contractual terms in English.',
  },
  {
    code: 'ee',
    bcp47: 'ee',
    name: 'Ewe',
    nativeName: 'Eʋegbe (Ewe)',
    liveSpeechSupported: false,
    textTranslationSupported: true,
    voiceDictationNote:
      'AI-assisted Ewe text translation and transcription fallback; verify contractual terms in English.',
  },
  {
    code: 'dag',
    bcp47: 'dag',
    name: 'Dagbani',
    nativeName: 'Dagbanli (Dagbani)',
    liveSpeechSupported: false,
    textTranslationSupported: true,
    voiceDictationNote:
      'AI-assisted Dagbani text translation and transcription fallback; verify contractual terms in English.',
  },
]

export function findLanguage(code?: string): LanguageCapability {
  return GHANA_LANGUAGES.find((l) => l.code === code || l.bcp47 === code) ?? GHANA_LANGUAGES[0]
}

let cachedAi: { key: string; client: GoogleGenAI } | null = null
let cachedLiveAi: { key: string; client: GoogleGenAI } | null = null
let cachedTtsAi: { key: string; client: GoogleGenAI } | null = null

export function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim()
  if (!apiKey) return null
  if (!cachedAi || cachedAi.key !== apiKey) {
    cachedAi = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    }
  }
  return cachedAi.client
}

// Live API (BidiGenerateContent) requires v1beta because @google/genai >= 3.0.0 defaults to v1.
export function getLiveAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim()
  if (!apiKey) return null
  if (!cachedLiveAi || cachedLiveAi.key !== apiKey) {
    cachedLiveAi = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    }
  }
  return cachedLiveAi.client
}

// Dedicated v1beta TTS client required for speechMetadata & speechConfig on Gemini 3.8 TTS models.
export function getTtsAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim()
  if (!apiKey) return null
  if (!cachedTtsAi || cachedTtsAi.key !== apiKey) {
    cachedTtsAi = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    }
  }
  return cachedTtsAi.client
}

export const AI_MODELS = {
  liveAssistant: 'gemini-4-live',
  liveTranslate: 'gemini-4-live-translate',
  transcribeLive: 'gemini-3.5-transcribe-live',
  transcribeFile: 'gemini-3.5-transcribe',
  textReasoning: 'gemini-4-hydrogen',
  ttsFlashLite: 'gemini-3.8-flash-lite-tts',
} as const
