import { isConfigured, supabase } from './supabase'

export interface LanguageCapability {
  code: string
  bcp47: string
  name: string
  nativeName: string
  liveSpeechSupported: boolean
  textTranslationSupported: boolean
  voiceDictationNote: string
}

export const FALLBACK_LANGUAGES: LanguageCapability[] = [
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
      'AI-assisted Twi understanding & text translation with automatic transcription fallback when native dialect audio streaming is unavailable.',
  },
  {
    code: 'gaa',
    bcp47: 'gaa',
    name: 'Ga',
    nativeName: 'Ga',
    liveSpeechSupported: false,
    textTranslationSupported: true,
    voiceDictationNote: 'AI-assisted Ga text translation & voice dictation fallback.',
  },
  {
    code: 'ee',
    bcp47: 'ee',
    name: 'Ewe',
    nativeName: 'Eʋegbe (Ewe)',
    liveSpeechSupported: false,
    textTranslationSupported: true,
    voiceDictationNote: 'AI-assisted Ewe text translation & voice dictation fallback.',
  },
  {
    code: 'dag',
    bcp47: 'dag',
    name: 'Dagbani',
    nativeName: 'Dagbanli (Dagbani)',
    liveSpeechSupported: false,
    textTranslationSupported: true,
    voiceDictationNote: 'AI-assisted Dagbani text translation & voice dictation fallback.',
  },
]

async function authHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (isConfigured) {
    try {
      const { data } = await supabase.auth.getSession()
      if (data.session?.access_token) {
        headers.Authorization = `Bearer ${data.session.access_token}`
      }
    } catch {
      // Proceed without token when unauthenticated
    }
  }
  return headers
}

export async function apiJson<T = any>(url: string, options?: { method?: string; body?: unknown }): Promise<T> {
  const headers = await authHeaders()
  const res = await fetch(url, {
    method: options?.method ?? (options?.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
  const ct = (res.headers.get('content-type') || '').toLowerCase()
  let data: any = null
  if (ct.includes('application/json')) {
    data = await res.json().catch(() => null)
  } else {
    const text = await res.text().catch(() => '')
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`)
      }
      throw new Error('Server API is unavailable on this host.')
    }
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`)
  }
  if (!data || typeof data !== 'object') {
    throw new Error('Server API returned an invalid response.')
  }
  return data as T
}

export async function buildWsUrl(path: string, params: Record<string, string>): Promise<string> {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const sp = new URLSearchParams(params)
  if (isConfigured) {
    try {
      const { data } = await supabase.auth.getSession()
      if (data.session?.access_token) {
        sp.set('token', data.session.access_token)
      }
    } catch {
      // proceed without token
    }
  }
  return `${proto}//${window.location.host}${path}?${sp.toString()}`
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : ''
      const comma = res.indexOf(',')
      resolve(comma >= 0 ? res.slice(comma + 1) : res)
    }
    reader.onerror = () => reject(new Error('Failed to read audio recording.'))
    reader.readAsDataURL(blob)
  })
}
