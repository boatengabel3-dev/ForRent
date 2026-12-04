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
    nativeName: 'Twi / Akan',
    liveSpeechSupported: false,
    textTranslationSupported: true,
    voiceDictationNote:
      'AI-assisted Twi understanding and text translation with automatic voice fallback when native dialect audio is unavailable.',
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

export function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim()
  if (!apiKey) return null
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  })
}

export const AI_MODELS = {
  liveAssistant: 'gemini-3.8-live',
  liveTranslate: 'gemini-3.5-live-translate-preview',
  transcribeLive: 'gemini-3.5-transcribe-live',
  transcribeFile: 'gemini-3.5-transcribe',
  textReasoning: 'gemini-4-hydrogen',
} as const
