import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { FALLBACK_LANGUAGES, type LanguageCapability } from '../lib/aiClient'

interface AccessibilityState {
  language: string
  setLanguage: (code: string) => void
  currentLanguage: LanguageCapability
  languages: LanguageCapability[]
  reducedMotion: boolean
  setReducedMotion: (v: boolean) => void
  aiConfigured: boolean
  mapsQuotaIssue: string | null
  setMapsQuotaIssue: (msg: string | null) => void
}

const Ctx = createContext<AccessibilityState>({
  language: 'en',
  setLanguage: () => {},
  currentLanguage: FALLBACK_LANGUAGES[0],
  languages: FALLBACK_LANGUAGES,
  reducedMotion: false,
  setReducedMotion: () => {},
  aiConfigured: true,
  mapsQuotaIssue: null,
  setMapsQuotaIssue: () => {},
})

export const useAccessibility = () => useContext(Ctx)

const LANG_KEY = 'forrent_language'
const LEGACY_SCALE_KEY = 'forrent_text_scale'
const MOTION_KEY = 'forrent_reduced_motion'

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<string>(() => localStorage.getItem(LANG_KEY) || 'en')
  const [languages, setLanguages] = useState<LanguageCapability[]>(FALLBACK_LANGUAGES)
  const [reducedMotion, setReducedMotionState] = useState<boolean>(() => localStorage.getItem(MOTION_KEY) === '1')
  const [aiConfigured, setAiConfigured] = useState<boolean>(true)
  const [mapsQuotaIssue, setMapsQuotaIssue] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/ai/capabilities')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.languages?.length) setLanguages(data.languages)
        if (typeof data?.aiConfigured === 'boolean') setAiConfigured(data.aiConfigured)
      })
      .catch(() => {})
  }, [])

  // Ensure any previously stored custom text scale is reset cleanly to 100%
  useEffect(() => {
    const root = document.documentElement
    delete root.dataset.textScale
    root.style.fontSize = ''
    try {
      localStorage.removeItem(LEGACY_SCALE_KEY)
    } catch {
      // ignore storage errors
    }
  }, [])

  // Two-tier Maps Demo quota / auth failure listener (Case A)
  useEffect(() => {
    const prevAuthFailure = (window as any).gm_authFailure
    ;(window as any).gm_authFailure = () => {
      setMapsQuotaIssue('Google Maps demo quota reached or key authentication failed.')
      if (typeof prevAuthFailure === 'function') prevAuthFailure()
    }
    const onError = (ev: ErrorEvent) => {
      const msg = String(ev.message || '')
      if (/QuotaExceededError|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|Maps.*quota/i.test(msg)) {
        setMapsQuotaIssue('Google Maps demo daily quota limit reached.')
      }
    }
    window.addEventListener('error', onError)
    return () => {
      ;(window as any).gm_authFailure = prevAuthFailure
      window.removeEventListener('error', onError)
    }
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (reducedMotion) root.dataset.reducedMotion = 'true'
    else delete root.dataset.reducedMotion
    localStorage.setItem(MOTION_KEY, reducedMotion ? '1' : '0')
  }, [reducedMotion])

  const setLanguage = (code: string) => {
    setLanguageState(code)
    localStorage.setItem(LANG_KEY, code)
  }

  const currentLanguage = languages.find((l) => l.code === language) ?? languages[0]

  return (
    <Ctx.Provider
      value={{
        language,
        setLanguage,
        currentLanguage,
        languages,
        reducedMotion,
        setReducedMotion: setReducedMotionState,
        aiConfigured,
        mapsQuotaIssue,
        setMapsQuotaIssue,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}
