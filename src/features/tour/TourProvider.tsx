import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useRegion } from '../../context/RegionContext'
import { isConfigured, supabase } from '../../lib/supabase'
import { useSettings } from '../../lib/hooks'
import {
  buildTours,
  TOUR_VERSION,
  type TourConfig,
  type TourId,
  type TourRole,
  type TourStep,
} from './tours'
import { formatTourNarration, TourVoiceController } from './tourVoiceover'

export interface TourProgressRecord {
  completed: boolean
  skipped: boolean
  last_step_id: string | null
  checklist_dismissed: boolean
}

export interface TourContextValue {
  activeTour: TourConfig | null
  activeStep: TourStep | null
  stepIndex: number
  isOpen: boolean
  defaultTourId: TourId | null
  checklistDismissed: boolean
  hasFinishedRoleTour: boolean
  voiceMuted: boolean
  isSpeaking: boolean
  startTour: (tourId?: TourId) => void
  nextStep: () => void
  prevStep: () => void
  skipTour: () => void
  completeTour: () => void
  dismissChecklist: () => void
  resetChecklist: () => void
  toggleVoiceMuted: () => void
  replayVoiceover: () => void
}

export const TourContext = createContext<TourContextValue>({
  activeTour: null,
  activeStep: null,
  stepIndex: 0,
  isOpen: false,
  defaultTourId: null,
  checklistDismissed: false,
  hasFinishedRoleTour: false,
  voiceMuted: false,
  isSpeaking: false,
  startTour: () => {},
  nextStep: () => {},
  prevStep: () => {},
  skipTour: () => {},
  completeTour: () => {},
  dismissChecklist: () => {},
  resetChecklist: () => {},
  toggleVoiceMuted: () => {},
  replayVoiceover: () => {},
})

const EMPTY_PROGRESS: TourProgressRecord = {
  completed: false,
  skipped: false,
  last_step_id: null,
  checklist_dismissed: false,
}

const NEW_USER_WINDOW_MS = 24 * 60 * 60 * 1000

function isNewlySignedUpUser(createdAt?: string | null): boolean {
  if (!createdAt) return false
  const ts = Date.parse(createdAt)
  if (!Number.isFinite(ts)) return false
  return Date.now() - ts <= NEW_USER_WINDOW_MS
}

function localKey(userId: string, role: TourRole) {
  return `forrent_tour_${userId}_${role}_v${TOUR_VERSION}`
}

function readLocalProgress(userId: string | null | undefined, role: TourRole): TourProgressRecord {
  if (!userId || typeof window === 'undefined') return EMPTY_PROGRESS
  try {
    const raw = window.localStorage.getItem(localKey(userId, role))
    if (!raw) return EMPTY_PROGRESS
    const parsed = JSON.parse(raw)
    return {
      completed: Boolean(parsed?.completed),
      skipped: Boolean(parsed?.skipped),
      last_step_id: typeof parsed?.last_step_id === 'string' ? parsed.last_step_id : null,
      checklist_dismissed: Boolean(parsed?.checklist_dismissed),
    }
  } catch {
    return EMPTY_PROGRESS
  }
}

function writeLocalProgress(
  userId: string | null | undefined,
  role: TourRole,
  rec: Partial<TourProgressRecord>,
) {
  if (!userId || typeof window === 'undefined') return
  try {
    const prev = readLocalProgress(userId, role)
    window.localStorage.setItem(localKey(userId, role), JSON.stringify({ ...prev, ...rec }))
  } catch {
    // ignore storage quota errors
  }
}

const BLOCKED_ROUTES = [
  '/',
  '/pay',
  '/payment/callback',
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
  '/explore-cities',
  '/regions',
]

function hasBlockingModalOpen(): boolean {
  if (typeof document === 'undefined') return false
  return Boolean(
    document.querySelector(
      '.overlay, .viewing-backdrop, .twi-fullpage, [data-tour="wizard-step-payment"]',
    ),
  )
}

export function TourProvider({ children }: { children: ReactNode }) {
  const { profile, loading: authLoading, profileMissing } = useAuth()
  const { hasChosenRegion, regionReady } = useRegion()
  const settings = useSettings()
  const loc = useLocation()
  const nav = useNavigate()

  const tours = useMemo(
    () =>
      buildTours({
        tenantFeePesewas: Number(settings.data?.tenant_fee_pesewas ?? 0) || undefined,
        landlordFeePesewas: Number(settings.data?.landlord_fee_pesewas ?? 0) || undefined,
        subscriptionDays: Number(settings.data?.subscription_days ?? 0) || undefined,
        listingDays: Number(settings.data?.listing_days ?? 0) || undefined,
      }),
    [
      settings.data?.tenant_fee_pesewas,
      settings.data?.landlord_fee_pesewas,
      settings.data?.subscription_days,
      settings.data?.listing_days,
    ],
  )

  const currentRole: TourRole | null = useMemo(() => {
    if (!profile) return null
    if (profile.role === 'admin' && loc.pathname.startsWith('/admin')) return 'admin'
    if (profile.role === 'admin') return 'tenant'
    return profile.role
  }, [profile, loc.pathname])

  const defaultTourId: TourId | null = currentRole

  const [progress, setProgress] = useState<TourProgressRecord>(EMPTY_PROGRESS)
  const [progressLoaded, setProgressLoaded] = useState(false)
  const [hasDbRecord, setHasDbRecord] = useState(false)
  const [activeTourId, setActiveTourId] = useState<TourId | null>(null)
  const [stepIndex, setStepIndex] = useState(0)
  const [voiceMuted, setVoiceMuted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    try {
      return window.localStorage.getItem('forrent_tour_voice_muted') === '1'
    } catch {
      return false
    }
  })
  const [isSpeaking, setIsSpeaking] = useState(false)

  const autoStartedForKey = useRef<string | null>(null)
  const prevFocusRef = useRef<HTMLElement | null>(null)
  const voiceRef = useRef<TourVoiceController | null>(null)
  if (!voiceRef.current && typeof window !== 'undefined') {
    voiceRef.current = new TourVoiceController()
  }

  const stopVoiceover = useCallback(() => {
    voiceRef.current?.stop()
    setIsSpeaking(false)
  }, [])

  // Reset active tour cleanly if user logs out or switches account
  useEffect(() => {
    stopVoiceover()
    setActiveTourId(null)
    setStepIndex(0)
  }, [profile?.id, stopVoiceover])

  useEffect(() => {
    return () => {
      voiceRef.current?.stop()
    }
  }, [])

  // Load persisted tour progress for signed-in accounts only
  useEffect(() => {
    let alive = true
    if (!profile) {
      setProgress(EMPTY_PROGRESS)
      setHasDbRecord(false)
      setProgressLoaded(true)
      return
    }

    const roleForDb: TourRole = profile.role
    const local = readLocalProgress(profile.id, roleForDb)

    if (!isConfigured) {
      setProgress(local)
      setHasDbRecord(local.completed || local.skipped)
      setProgressLoaded(true)
      return
    }

    setProgressLoaded(false)
    ;(async () => {
      try {
        const { data, error } = await supabase
          .from('tour_progress')
          .select('completed, skipped, last_step_id, checklist_dismissed')
          .eq('user_id', profile.id)
          .eq('role', roleForDb)
          .eq('tour_version', TOUR_VERSION)
          .maybeSingle()

        if (!alive) return
        if (error) {
          setProgress(local)
          setHasDbRecord(local.completed || local.skipped)
        } else if (data) {
          const merged: TourProgressRecord = {
            completed: Boolean(data.completed) || local.completed,
            skipped: Boolean(data.skipped) || local.skipped,
            last_step_id: data.last_step_id ?? local.last_step_id,
            checklist_dismissed: Boolean(data.checklist_dismissed) || local.checklist_dismissed,
          }
          setProgress(merged)
          setHasDbRecord(true)
          writeLocalProgress(profile.id, roleForDb, merged)
        } else {
          setProgress(local)
          setHasDbRecord(local.completed || local.skipped)
        }
      } catch {
        if (alive) {
          setProgress(local)
          setHasDbRecord(local.completed || local.skipped)
        }
      } finally {
        if (alive) setProgressLoaded(true)
      }
    })()

    return () => {
      alive = false
    }
  }, [profile?.id, profile?.role])

  const persistProgress = useCallback(
    async (
      roleToSave: TourRole,
      patch: Partial<TourProgressRecord> & {
        started?: boolean
        completed_at?: string
        skipped_at?: string
      },
    ) => {
      if (!profile?.id) return
      writeLocalProgress(profile.id, roleToSave, patch)
      if (!isConfigured) return
      try {
        const payload: Record<string, unknown> = {
          user_id: profile.id,
          role: roleToSave,
          tour_version: TOUR_VERSION,
        }
        if (patch.completed !== undefined) payload.completed = patch.completed
        if (patch.skipped !== undefined) payload.skipped = patch.skipped
        if (patch.last_step_id !== undefined) payload.last_step_id = patch.last_step_id
        if (patch.checklist_dismissed !== undefined)
          payload.checklist_dismissed = patch.checklist_dismissed
        if (patch.completed_at) payload.completed_at = patch.completed_at
        if (patch.skipped_at) payload.skipped_at = patch.skipped_at

        await supabase
          .from('tour_progress')
          .upsert(payload, { onConflict: 'user_id,role,tour_version' })
      } catch {
        // Resilient fallback: local storage already updated
      }
    },
    [profile?.id],
  )

  const restoreFocus = useCallback(() => {
    const prev = prevFocusRef.current
    prevFocusRef.current = null
    if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
      window.requestAnimationFrame(() => prev.focus())
    }
  }, [])

  const isMainRoleTour = (id: TourId): id is TourRole =>
    id === 'tenant' || id === 'landlord' || id === 'admin'

  const startTour = useCallback(
    (tourId?: TourId) => {
      if (!profile) return
      const targetId = tourId ?? defaultTourId
      if (!targetId) return
      const cfg = tours[targetId]
      if (!cfg || !cfg.steps.length) return

      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        prevFocusRef.current = document.activeElement
      }

      const firstStep = cfg.steps[0]
      if (firstStep.route && loc.pathname !== firstStep.route) {
        if (typeof window !== 'undefined') window.scrollTo(0, 0)
        nav(firstStep.route)
      }

      setActiveTourId(targetId)
      setStepIndex(0)

      if (isMainRoleTour(targetId)) {
        void persistProgress(targetId, {
          started: true,
          last_step_id: firstStep.id,
        })
      }
    },
    [profile, defaultTourId, tours, loc.pathname, nav, persistProgress],
  )

  const activeTour = activeTourId ? tours[activeTourId] ?? null : null
  const activeStep = activeTour ? activeTour.steps[stepIndex] ?? null : null

  const completeTour = useCallback(() => {
    if (!activeTour || !profile) return
    stopVoiceover()
    const lastId = activeTour.steps[activeTour.steps.length - 1]?.id ?? null
    if (isMainRoleTour(activeTour.id)) {
      const roleKey = profile.role
      setProgress((prev) => ({ ...prev, completed: true, last_step_id: lastId }))
      void persistProgress(roleKey, {
        completed: true,
        skipped: false,
        last_step_id: lastId,
        completed_at: new Date().toISOString(),
      })
    }
    setActiveTourId(null)
    setStepIndex(0)
    restoreFocus()
  }, [activeTour, profile, persistProgress, restoreFocus, stopVoiceover])

  const skipTour = useCallback(() => {
    if (!activeTour || !profile) return
    stopVoiceover()
    const curStepId = activeTour.steps[stepIndex]?.id ?? null
    if (isMainRoleTour(activeTour.id)) {
      const roleKey = profile.role
      setProgress((prev) => ({ ...prev, skipped: true, last_step_id: curStepId }))
      void persistProgress(roleKey, {
        skipped: true,
        last_step_id: curStepId,
        skipped_at: new Date().toISOString(),
      })
    }
    setActiveTourId(null)
    setStepIndex(0)
    restoreFocus()
  }, [activeTour, stepIndex, profile, persistProgress, restoreFocus, stopVoiceover])

  const goToStep = useCallback(
    (nextIndex: number) => {
      if (!activeTour || !profile) return
      if (nextIndex >= activeTour.steps.length) {
        completeTour()
        return
      }
      if (nextIndex < 0) return
      stopVoiceover()
      const step = activeTour.steps[nextIndex]
      if (step.route && loc.pathname !== step.route) {
        if (typeof window !== 'undefined') window.scrollTo(0, 0)
        nav(step.route)
      }
      setStepIndex(nextIndex)
      if (isMainRoleTour(activeTour.id)) {
        const roleKey = profile.role
        setProgress((prev) => ({ ...prev, last_step_id: step.id }))
        void persistProgress(roleKey, { last_step_id: step.id })
      }
    },
    [activeTour, completeTour, loc.pathname, nav, profile, persistProgress, stopVoiceover],
  )

  const nextStep = useCallback(() => goToStep(stepIndex + 1), [goToStep, stepIndex])
  const prevStep = useCallback(() => goToStep(stepIndex - 1), [goToStep, stepIndex])

  const dismissChecklist = useCallback(() => {
    if (!profile) return
    setProgress((prev) => ({ ...prev, checklist_dismissed: true }))
    void persistProgress(profile.role, { checklist_dismissed: true })
  }, [profile, persistProgress])

  const resetChecklist = useCallback(() => {
    if (!profile) return
    setProgress((prev) => ({ ...prev, checklist_dismissed: false }))
    void persistProgress(profile.role, { checklist_dismissed: false })
  }, [profile, persistProgress])

  const speakStep = useCallback(
    (step: TourStep) => {
      const text = formatTourNarration(step.title, step.body)
      void voiceRef.current?.speak(text, {
        onSpeakingChange: (speaking) => setIsSpeaking(speaking),
      })
    },
    [],
  )

  const toggleVoiceMuted = useCallback(() => {
    setVoiceMuted((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem('forrent_tour_voice_muted', next ? '1' : '0')
      } catch {
        // ignore storage quota errors
      }
      if (next) {
        stopVoiceover()
      } else if (activeStep) {
        speakStep(activeStep)
      }
      return next
    })
  }, [activeStep, speakStep, stopVoiceover])

  const replayVoiceover = useCallback(() => {
    if (!activeStep) return
    if (voiceMuted) {
      setVoiceMuted(false)
      try {
        window.localStorage.setItem('forrent_tour_voice_muted', '0')
      } catch {
        // ignore
      }
    }
    speakStep(activeStep)
  }, [activeStep, speakStep, voiceMuted])

  // Speak each active step in clear English when unmuted
  useEffect(() => {
    if (!activeTour || !activeStep || voiceMuted) {
      stopVoiceover()
      return
    }
    const timer = window.setTimeout(() => {
      speakStep(activeStep)
    }, 220)
    return () => {
      window.clearTimeout(timer)
      stopVoiceover()
    }
  }, [activeTour, activeStep, voiceMuted, speakStep, stopVoiceover])

  // Auto-start ONLY for newly signed-up users when signing in on safe workspace routes.
  // Existing / older users can start the tour optionally anytime from the Tour button or Getting Started checklist.
  useEffect(() => {
    if (!profile || authLoading || profileMissing || !progressLoaded) return
    if (activeTourId) return
    if (profile.account_status === 'suspended') return
    if (progress.completed || progress.skipped || hasDbRecord) return
    if (!isNewlySignedUpUser(profile.created_at)) return

    if (
      BLOCKED_ROUTES.some((r) =>
        r === '/' ? loc.pathname === '/' : loc.pathname === r || loc.pathname.startsWith(`${r}/`),
      )
    ) {
      return
    }

    const roleAutoKey = `${profile.id}:${profile.role}:v${TOUR_VERSION}`
    if (autoStartedForKey.current === roleAutoKey) return

    let allowedOnRoute = false
    if (profile.role === 'admin') {
      allowedOnRoute = loc.pathname === '/admin'
    } else if (profile.role === 'landlord') {
      allowedOnRoute =
        regionReady &&
        hasChosenRegion &&
        (loc.pathname === '/landlord/properties' || loc.pathname === '/home')
    } else {
      allowedOnRoute =
        regionReady &&
        hasChosenRegion &&
        (loc.pathname === '/home' || loc.pathname === '/explore')
    }

    if (!allowedOnRoute) return

    const timer = window.setTimeout(() => {
      if (hasBlockingModalOpen()) return
      autoStartedForKey.current = roleAutoKey
      startTour(profile.role === 'admin' ? 'admin' : profile.role)
    }, 800)

    return () => window.clearTimeout(timer)
  }, [
    profile,
    authLoading,
    profileMissing,
    progressLoaded,
    progress.completed,
    progress.skipped,
    hasDbRecord,
    regionReady,
    hasChosenRegion,
    loc.pathname,
    activeTourId,
    startTour,
  ])

  const value: TourContextValue = {
    activeTour,
    activeStep,
    stepIndex,
    isOpen: Boolean(activeTour && activeStep),
    defaultTourId,
    checklistDismissed: progress.checklist_dismissed,
    hasFinishedRoleTour: progress.completed || progress.skipped,
    voiceMuted,
    isSpeaking,
    startTour,
    nextStep,
    prevStep,
    skipTour,
    completeTour,
    dismissChecklist,
    resetChecklist,
    toggleVoiceMuted,
    replayVoiceover,
  }

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>
}
