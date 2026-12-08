import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  Building2,
  ExternalLink,
  Lightbulb,
  MapPin,
  Mic,
  MicOff,
  Radio,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useRegion } from '../context/RegionContext'
import { apiJson, buildWsUrl } from '../lib/aiClient'
import { MicPcmStreamer, PcmAudioPlayer, isLiveAudioSupported } from '../lib/audioStream'
import { TwiSpeechController } from '../lib/twiSpeechPlayer'
import { REGIONS } from '../lib/constants'
import { ghs } from '../lib/format'
import { SHOWCASE_PROPERTIES } from '../lib/media'
import { resolveGhanaRegion } from '../lib/regionMatcher'
import {
  ROOM_TYPES_TWI_GUIDE,
  extractHelloForRentCommand,
  getPageGuideInfo,
  type PageGuideInfo,
} from '../lib/pageGuideContext'
import { TOUR_ANCHORS } from '../features/tour/anchors'

const AI_VOICE_MUTED_KEY = 'forrent_ai_voice_muted'

function readSavedVoiceMuted(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(AI_VOICE_MUTED_KEY) === '1'
  } catch {
    return false
  }
}

interface GroundedSourceLink {
  title: string
  uri: string
}

interface TranscriptEntry {
  id: string
  role: 'assistant' | 'user' | 'system'
  text: string
  showCards?: boolean
  mapSources?: GroundedSourceLink[]
  webSources?: GroundedSourceLink[]
}

const ALLOWED_GUIDE_PATHS = new Set([
  '/home',
  '/explore',
  '/explore-cities',
  '/regions',
  '/ai-chat',
  '/saved',
  '/tenant/saved',
  '/payments',
  '/notifications',
  '/settings',
  '/contact',
  '/landlord/properties',
  '/landlord/properties/new',
  '/pay',
  '/login',
  '/signup',
])

const QUICK_PROMPTS = [
  'Explain Chamber & Hall vs Self-Contained in Accra',
  'What about apartments in East Legon?',
  'Safety tips before paying MoMo in Ghana',
]

function getSpeechRecognitionCtor(): (new () => any) | null {
  if (typeof window === 'undefined') return null
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null
}

function playWakeChime() {
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return
    const ctx = new AC()
    const now = ctx.currentTime

    const tone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, start)
      gain.gain.setValueAtTime(0.001, start)
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + dur + 0.02)
    }

    tone(523.25, now, 0.14)
    tone(659.25, now + 0.12, 0.22)
    window.setTimeout(() => {
      void ctx.close().catch(() => {})
    }, 500)
  } catch {
    // Ignore audio context blocks
  }
}

export function TwiVoiceGuide() {
  const loc = useLocation()
  const nav = useNavigate()
  const { profile } = useAuth()
  const { selectedRegion, selectRegion } = useRegion()

  const isRouteOpen = loc.pathname === '/ai-chat'

  const pageInfo = useMemo(
    () => getPageGuideInfo(loc.pathname, loc.search, selectedRegion),
    [loc.pathname, loc.search, selectedRegion]
  )

  const [lastNonChatPage, setLastNonChatPage] = useState<PageGuideInfo>(() =>
    getPageGuideInfo(
      loc.pathname === '/ai-chat' ? '/home' : loc.pathname,
      loc.pathname === '/ai-chat' ? '' : loc.search,
      selectedRegion
    )
  )

  useEffect(() => {
    if (loc.pathname !== '/ai-chat') {
      setLastNonChatPage(getPageGuideInfo(loc.pathname, loc.search, selectedRegion))
    }
  }, [loc.pathname, loc.search, selectedRegion])

  const guideTargetInfo = isRouteOpen ? lastNonChatPage : pageInfo

  const speechRecSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), [])
  const liveSupported = useMemo(() => isLiveAudioSupported(), [])

  const [panelOpen, setPanelOpen] = useState(false)
  const [wakeEnabled, setWakeEnabled] = useState(false)
  const [wakeState, setWakeState] = useState<'off' | 'listening' | 'triggered'>('off')
  const [autoDescribe, setAutoDescribe] = useState(false)
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'listening' | 'speaking'>('idle')
  const [muted, setMuted] = useState(false)
  const [voiceMuted, setVoiceMuted] = useState<boolean>(() => readSavedVoiceMuted())
  const [textInput, setTextInput] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [entries, setEntries] = useState<TranscriptEntry[]>([])

  const wsRef = useRef<WebSocket | null>(null)
  const micRef = useRef<MicPcmStreamer | null>(null)
  const playerRef = useRef<PcmAudioPlayer | null>(null)
  const wakeRecRef = useRef<any>(null)
  const wakeEnabledRef = useRef(false)
  const liveStatusRef = useRef(liveStatus)
  const voiceMutedRef = useRef(voiceMuted)
  const pendingPromptRef = useRef<string | null>(null)
  const wsReadyRef = useRef(false)
  const lastNavKeyRef = useRef(`${loc.pathname}${loc.search}`)
  const lastWakeAtRef = useRef(0)
  const threadEndRef = useRef<HTMLDivElement | null>(null)
  const fpBodyRef = useRef<HTMLElement | null>(null)
  const twiSpeechRef = useRef<TwiSpeechController | null>(null)

  wakeEnabledRef.current = wakeEnabled
  liveStatusRef.current = liveStatus
  voiceMutedRef.current = voiceMuted

  const isVisible = isRouteOpen || panelOpen

  const addEntry = useCallback(
    (
      role: TranscriptEntry['role'],
      text: string,
      extra?:
        | boolean
        | {
            showCards?: boolean
            mapSources?: GroundedSourceLink[]
            webSources?: GroundedSourceLink[]
          }
    ) => {
      const clean = text.trim()
      if (!clean) return
      const opts = typeof extra === 'boolean' ? { showCards: extra } : extra || {}
      setEntries((prev) => {
        const last = prev[prev.length - 1]
        if (last && last.role === role && last.text === clean) return prev
        const next = [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            role,
            text: clean,
            showCards: opts.showCards,
            mapSources: opts.mapSources,
            webSources: opts.webSources,
          },
        ]
        return next.slice(-24)
      })
    },
    []
  )

  useEffect(() => {
    if (!isVisible) return
    if (entries.length === 0 || document.querySelector('.tour-root')) {
      if (fpBodyRef.current) fpBodyRef.current.scrollTop = 0
      return
    }
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [entries.length, isVisible])

  useEffect(() => {
    if (!isVisible) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [isVisible])

  const stopBrowserSpeech = useCallback(() => {
    twiSpeechRef.current?.stop()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }, [])

  const speakBrowserTwi = useCallback(
    (
      text: string,
      extra?:
        | boolean
        | {
            showCards?: boolean
            mapSources?: GroundedSourceLink[]
            webSources?: GroundedSourceLink[]
          }
    ) => {
      addEntry('assistant', text, extra)
      if (voiceMutedRef.current) return
      if (!twiSpeechRef.current) {
        twiSpeechRef.current = new TwiSpeechController()
      }
      void twiSpeechRef.current.speak(text)
    },
    [addEntry]
  )

  const stopWakeRecognizer = useCallback(() => {
    const rec = wakeRecRef.current
    wakeRecRef.current = null
    if (rec) {
      try {
        rec.onresult = null
        rec.onerror = null
        rec.onend = null
        rec.stop()
      } catch {
        // ignore stop failures
      }
    }
  }, [])

  const stopLiveSession = useCallback(() => {
    wsReadyRef.current = false
    pendingPromptRef.current = null
    try {
      wsRef.current?.send(JSON.stringify({ type: 'end_audio' }))
    } catch {
      // ignore
    }
    try {
      wsRef.current?.close()
    } catch {
      // ignore
    }
    wsRef.current = null

    micRef.current?.stop()
    micRef.current = null

    playerRef.current?.close()
    playerRef.current = null

    setLiveStatus('idle')
    setMuted(false)
  }, [])

  const closeFullPageChat = useCallback(() => {
    setPanelOpen(false)
    window.dispatchEvent(new CustomEvent('forrent:close-twi-guide'))
    if (loc.pathname === '/ai-chat') {
      if (window.history.length > 1) {
        nav(-1)
      } else {
        nav('/home', { replace: true })
      }
    }
  }, [loc.pathname, nav])

  const handleToolCall = useCallback(
    (name: string, args: Record<string, any>) => {
      if (name === 'navigate_to_page' && typeof args?.path === 'string') {
        const rawPath = args.path.trim()
        const basePath = rawPath.split('?')[0]
        if (ALLOWED_GUIDE_PATHS.has(basePath)) {
          if (basePath !== '/ai-chat') {
            setPanelOpen(false)
          }
          nav(rawPath)
          addEntry('system', `Yɛkɔ ${basePath}`)
        }
        return
      }

      if (name === 'set_user_region' && typeof args?.region === 'string') {
        const canonical = REGIONS.includes(args.region)
          ? args.region
          : resolveGhanaRegion(args.region)?.region
        if (canonical) {
          selectRegion(canonical)
          addEntry('system', `Mantam a woyi: ${canonical}`)
          if (args.searchNow) {
            const sp = new URLSearchParams({ region: canonical })
            if (typeof args.city === 'string' && args.city.trim()) {
              sp.set('city', args.city.trim())
            }
            setPanelOpen(false)
            nav(`/explore?${sp.toString()}`)
          }
        }
        return
      }

      if (name === 'set_property_search_filters' && args && typeof args === 'object') {
        const sp = new URLSearchParams()
        if (typeof args.region === 'string' && args.region.trim()) {
          const canonical = REGIONS.includes(args.region)
            ? args.region
            : resolveGhanaRegion(args.region)?.region
          if (canonical) {
            selectRegion(canonical)
            sp.set('region', canonical)
          }
        }
        if (typeof args.city === 'string' && args.city.trim()) sp.set('city', args.city.trim())
        if (typeof args.neighbourhood === 'string' && args.neighbourhood.trim()) {
          sp.set('area', args.neighbourhood.trim())
        }
        if (typeof args.landmarkQuery === 'string' && args.landmarkQuery.trim()) {
          sp.set('landmark', args.landmarkQuery.trim())
        }
        if (typeof args.property_type === 'string' && args.property_type.trim()) {
          sp.set('type', args.property_type.trim())
        }
        if (args.beds) sp.set('beds', String(args.beds))
        if (args.max) sp.set('max', String(args.max))
        setPanelOpen(false)
        nav(`/explore?${sp.toString()}`)
      }
    },
    [addEntry, nav, selectRegion]
  )

  const startLiveSession = useCallback(
    async (initialPrompt?: string, fallbackText?: string) => {
      setErrorMsg('')
      stopBrowserSpeech()
      stopWakeRecognizer()

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && wsReadyRef.current) {
        if (initialPrompt) {
          wsRef.current.send(JSON.stringify({ type: 'describe_page', prompt: initialPrompt }))
        }
        return
      }

      stopLiveSession()

      if (!liveSupported) {
        speakBrowserTwi(fallbackText || guideTargetInfo.twiSummary)
        return
      }

      setLiveStatus('connecting')
      pendingPromptRef.current = initialPrompt || null
      let openedOnce = false

      try {
        const player = new PcmAudioPlayer((speaking) => {
          setLiveStatus((prev) => (prev === 'idle' ? 'idle' : speaking ? 'speaking' : 'listening'))
        })
        playerRef.current = player

        const mic = new MicPcmStreamer()
        micRef.current = mic

        const wsUrl = await buildWsUrl('/ws/voice-assistant', {
          mode: 'guide',
          lang: 'tw',
          role: profile?.role || 'guest',
          context: guideTargetInfo.aiContext,
        })

        const ws = new WebSocket(wsUrl)
        wsRef.current = ws

        let streamingText = ''
        let streamingUser = ''

        ws.onmessage = async (ev) => {
          try {
            const msg = JSON.parse(String(ev.data))
            if (msg.type === 'ready') {
              openedOnce = true
              wsReadyRef.current = true
              setLiveStatus('listening')
              setWakeState('triggered')
              try {
                await mic.start((b64) => {
                  if (ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ type: 'audio', data: b64 }))
                  }
                })
              } catch (micErr: any) {
                setErrorMsg(micErr?.message || 'Microphone access was denied.')
              }
              if (pendingPromptRef.current) {
                ws.send(JSON.stringify({ type: 'describe_page', prompt: pendingPromptRef.current }))
                pendingPromptRef.current = null
              }
            } else if (msg.type === 'audio' && typeof msg.data === 'string') {
              if (!voiceMutedRef.current) {
                player.enqueuePcm24k(msg.data)
              }
            } else if (msg.type === 'interrupted') {
              player.interrupt()
            } else if (msg.type === 'input_transcript' && msg.text) {
              streamingUser += msg.text
              if (msg.finished) {
                addEntry('user', streamingUser)
                streamingUser = ''
              }
            } else if (msg.type === 'output_transcript' && msg.text) {
              streamingText += msg.text
              if (msg.finished) {
                addEntry('assistant', streamingText)
                streamingText = ''
              }
            } else if (msg.type === 'text' && msg.text) {
              addEntry('assistant', msg.text)
            } else if (msg.type === 'turn_complete') {
              if (streamingUser.trim()) {
                addEntry('user', streamingUser)
                streamingUser = ''
              }
              if (streamingText.trim()) {
                addEntry('assistant', streamingText)
                streamingText = ''
              }
            } else if (msg.type === 'tool_call') {
              handleToolCall(msg.name, msg.args || {})
            } else if (msg.type === 'error') {
              const message = String(msg.message || 'Voice guide error.')
              if (!openedOnce) {
                stopLiveSession()
                speakBrowserTwi(fallbackText || guideTargetInfo.twiSummary)
              } else {
                setErrorMsg(message)
              }
            }
          } catch {
            // ignore invalid frame
          }
        }

        ws.onerror = () => {
          if (!openedOnce) {
            stopLiveSession()
            speakBrowserTwi(fallbackText || guideTargetInfo.twiSummary)
          }
        }

        ws.onclose = () => {
          if (wsRef.current === ws) {
            wsReadyRef.current = false
            micRef.current?.stop()
            micRef.current = null
            playerRef.current?.close()
            playerRef.current = null
            wsRef.current = null
            setLiveStatus('idle')
          }
        }
      } catch {
        stopLiveSession()
        speakBrowserTwi(fallbackText || guideTargetInfo.twiSummary)
      }
    },
    [
      addEntry,
      guideTargetInfo.aiContext,
      guideTargetInfo.twiSummary,
      handleToolCall,
      liveSupported,
      profile?.role,
      speakBrowserTwi,
      stopBrowserSpeech,
      stopLiveSession,
      stopWakeRecognizer,
    ]
  )

  const handleWakeTriggered = useCallback(
    (command: string) => {
      const now = Date.now()
      if (now - lastWakeAtRef.current < 1800) return
      lastWakeAtRef.current = now

      playWakeChime()
      setPanelOpen(true)
      window.dispatchEvent(new CustomEvent('forrent:open-twi-guide'))
      setWakeState('triggered')
      addEntry('user', command ? `Hello ForRent — ${command}` : 'Hello ForRent')

      const prompt = command
        ? `User said "Hello ForRent" and asked: "${command}". Reply warmly in Ghanaian Twi, help with their request on the "${guideTargetInfo.title}" page (${guideTargetInfo.aiContext}), and explain room/apartment options if relevant.`
        : `User just greeted you with "Hello ForRent" while viewing "${guideTargetInfo.title}". Greet them warmly in Twi ("Akwaaba! Me din de ForRent Twi Guide") and clearly describe what this page does and how to pick a room or apartment: ${guideTargetInfo.aiContext}`

      void startLiveSession(prompt, guideTargetInfo.twiSummary)
    },
    [addEntry, guideTargetInfo.aiContext, guideTargetInfo.title, guideTargetInfo.twiSummary, startLiveSession]
  )

  useEffect(() => {
    if (!wakeEnabled || liveStatus !== 'idle') {
      stopWakeRecognizer()
      if (!wakeEnabled) setWakeState('off')
      return
    }

    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) {
      setWakeEnabled(false)
      setWakeState('off')
      setErrorMsg('Browser speech recognition is unavailable here. Use "Talk Now" or "Describe page in Twi".')
      return
    }

    let cancelled = false
    let restartTimer: number | null = null

    const bootRecognizer = () => {
      if (cancelled || !wakeEnabledRef.current || liveStatusRef.current !== 'idle') return
      const rec = new Ctor()
      rec.continuous = true
      rec.interimResults = true
      rec.lang = 'en-GH'
      wakeRecRef.current = rec
      setWakeState('listening')

      rec.onresult = (event: any) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i]
          const transcript = String(res[0]?.transcript || '')
          const check = extractHelloForRentCommand(transcript)
          if (
            check.detected &&
            (res.isFinal || check.command.length === 0 || check.command.split(/\s+/).length >= 3)
          ) {
            stopWakeRecognizer()
            handleWakeTriggered(check.command)
            return
          }
        }
      }

      rec.onerror = (ev: any) => {
        const err = String(ev?.error || '')
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          setErrorMsg('Microphone permission is required to listen for "Hello ForRent".')
          setWakeEnabled(false)
          setWakeState('off')
          cancelled = true
        }
      }

      rec.onend = () => {
        if (cancelled || !wakeEnabledRef.current || liveStatusRef.current !== 'idle') return
        restartTimer = window.setTimeout(bootRecognizer, 350)
      }

      try {
        rec.start()
      } catch {
        // ignore start race
      }
    }

    bootRecognizer()

    return () => {
      cancelled = true
      if (restartTimer) window.clearTimeout(restartTimer)
      stopWakeRecognizer()
    }
  }, [handleWakeTriggered, liveStatus, stopWakeRecognizer, wakeEnabled])

  useEffect(() => {
    const navKey = `${loc.pathname}${loc.search}`
    const routeChanged = navKey !== lastNavKeyRef.current
    lastNavKeyRef.current = navKey

    if (loc.pathname === '/ai-chat') return

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && wsReadyRef.current) {
      wsRef.current.send(
        JSON.stringify({
          type: 'page_context',
          context: pageInfo.aiContext,
          announce: routeChanged && autoDescribe,
        })
      )
      return
    }

    if (routeChanged && autoDescribe) {
      speakBrowserTwi(pageInfo.twiSummary)
    }
  }, [autoDescribe, loc.pathname, loc.search, pageInfo.aiContext, pageInfo.twiSummary, speakBrowserTwi])

  useEffect(() => {
    const onOpen = () => setPanelOpen(true)
    window.addEventListener('forrent:open-twi-guide', onOpen)
    return () => window.removeEventListener('forrent:open-twi-guide', onOpen)
  }, [])

  useEffect(() => {
    if (!isVisible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('.tour-root')) return
        closeFullPageChat()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeFullPageChat, isVisible])

  useEffect(() => {
    return () => {
      stopWakeRecognizer()
      stopLiveSession()
      stopBrowserSpeech()
    }
  }, [stopBrowserSpeech, stopLiveSession, stopWakeRecognizer])

  const triggerDescribePage = () => {
    const prompt = `Describe the current page ("${guideTargetInfo.title}") warmly in Ghanaian Twi for the user, including how to use it and any room or apartment details: ${guideTargetInfo.aiContext}`
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && wsReadyRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'describe_page', prompt }))
    } else {
      void startLiveSession(prompt, guideTargetInfo.twiSummary)
    }
  }

  const triggerRoomGuide = () => {
    const prompt = `Teach the user carefully in Ghanaian Twi about selecting the right room or apartment on ForRent: ${ROOM_TYPES_TWI_GUIDE}`
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && wsReadyRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'describe_page', prompt }))
    } else {
      speakBrowserTwi(ROOM_TYPES_TWI_GUIDE, true)
    }
  }

  const submitQueryText = async (raw: string) => {
    const clean = raw.trim()
    if (!clean) return
    addEntry('user', clean)

    const wakeCheck = extractHelloForRentCommand(clean)
    if (wakeCheck.detected) {
      handleWakeTriggered(wakeCheck.command)
      return
    }

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && wsReadyRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'text', text: clean }))
      return
    }

    const regionMatch = resolveGhanaRegion(clean)
    if (regionMatch && clean.split(/\s+/).length <= 4 && !/\?/.test(clean)) {
      selectRegion(regionMatch.region)
      speakBrowserTwi(
        `Mate! Wo mantam yɛ ${regionMatch.region}. Yɛrebue adan a ɛwɔ ${regionMatch.region} ama wo.`,
        true
      )
      setPanelOpen(false)
      nav(`/explore?region=${encodeURIComponent(regionMatch.region)}`)
      return
    }

    const looksLocation =
      /(near|around|distance|direction|route|trotro|hospital|clinic|school|market|supermarket|airport|station|traffic|road|neighbourhood|neighborhood|area|bank|legon|east legon|spintex|madina|osu|labone|cantonments|tema|kumasi|takoradi|kasoa|accra|cape coast|tamale)/i.test(
        clean
      )

    if (looksLocation) {
      try {
        const res = await apiJson('/api/ai/maps-assistant', {
          body: {
            prompt: clean,
            areaLabel: selectedRegion ? `${selectedRegion}, Ghana` : 'Ghana',
            mode: 'nearby',
          },
        })
        speakBrowserTwi(res.answer || guideTargetInfo.twiSummary, {
          mapSources: (res.mapSources || []).map((s: any) => ({ title: s.title, uri: s.uri })),
        })
        return
      } catch {
        // fall through to offline/local answers
      }
    }

    try {
      const wantsTwi = /[ɛɔ]/i.test(clean) || /\b(yɛ|wɔ|kɔ|adan|efie|sɛn|kyerɛ|me|wo)\b/i.test(clean)
      const res = await apiJson('/api/ai/search-assistant', {
        body: { question: clean, language: wantsTwi ? 'tw' : 'en' },
      })
      speakBrowserTwi(res.answer || guideTargetInfo.twiSummary, {
        webSources: (res.webSources || []).map((s: any) => ({ title: s.title, uri: s.uri })),
        showCards: /room|apartment|chamber|hall|single|self|hostel|dan|efie/i.test(clean),
      })
      return
    } catch {
      // fall through cleanly when server/API is offline
    }

    if (/momo|scam|safe|pay|advance|inspect|deposit/i.test(clean)) {
      speakBrowserTwi(
        'Kae sɛ: nkɔtua MoMo anaa advance sika biara mma obiara kɔsi sɛ wobɛkɔ akɔhwɛ dan no ankasa wɔ w’ani so, na wɔanya efie wura no adansedie krataa ansa!'
      )
      return
    }

    if (/room|apartment|chamber|hall|single|self|hostel|dan|efie|legon|accra/i.test(clean)) {
      speakBrowserTwi(ROOM_TYPES_TWI_GUIDE, true)
      return
    }

    speakBrowserTwi(guideTargetInfo.twiSummary)
  }

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = textInput.trim()
    if (!clean) return
    setTextInput('')
    void submitQueryText(clean)
  }

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    micRef.current?.setMuted(next)
  }

  const toggleVoiceMuted = () => {
    setVoiceMuted((prev) => {
      const next = !prev
      voiceMutedRef.current = next
      try {
        window.localStorage.setItem(AI_VOICE_MUTED_KEY, next ? '1' : '0')
      } catch {
        // ignore storage quota failures
      }
      if (next) {
        stopBrowserSpeech()
        playerRef.current?.interrupt()
      }
      return next
    })
  }

  if (!isVisible) return null

  const statusText =
    liveStatus !== 'idle'
      ? `Voice ${liveStatus}`
      : wakeState === 'listening'
        ? 'Listening for "Hello ForRent"'
        : guideTargetInfo.title

  const miniCards = SHOWCASE_PROPERTIES.slice(0, 4)

  return (
    <div
      className="twi-fullpage"
      role="dialog"
      aria-modal="true"
      aria-label="ForRent AI Full Page Chat"
      aria-live="polite"
    >
      <header className="twi-fp-header">
        <div className="twi-fp-header-inner">
          <div className="twi-fp-brand">
            <button
              type="button"
              className="icon-btn twi-fp-back"
              onClick={closeFullPageChat}
              aria-label="Back to website"
              title="Back"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="twi-fp-title-wrap">
              <div className="twi-fp-title-row">
                <h1>ForRent AI</h1>
              </div>
              <p className="twi-fp-sub">
                <span>Twi &amp; English</span>
                <span aria-hidden="true">·</span>
                <span>{statusText}</span>
              </p>
            </div>
          </div>

          <div className="twi-fp-controls">
            {speechRecSupported && (
              <button
                type="button"
                className={`twi-toggle-btn${wakeEnabled ? ' on' : ''}`}
                aria-pressed={wakeEnabled}
                onClick={() => {
                  setErrorMsg('')
                  setWakeEnabled((v) => !v)
                }}
              >
                <Radio size={14} />
                <span>&ldquo;Hello ForRent&rdquo;: {wakeEnabled ? 'ON' : 'OFF'}</span>
              </button>
            )}
            <button
              type="button"
              className={`twi-toggle-btn${voiceMuted ? ' muted' : ' on'}`}
              aria-pressed={voiceMuted}
              aria-label={voiceMuted ? 'Unmute AI voice responses' : 'Mute AI voice responses'}
              title={
                voiceMuted
                  ? 'AI voice responses muted — tap to unmute'
                  : 'AI voice responses on — tap to mute'
              }
              onClick={toggleVoiceMuted}
            >
              {voiceMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              <span>{voiceMuted ? 'AI Audio: Muted' : 'AI Audio: ON'}</span>
            </button>
            <button
              type="button"
              className={`twi-toggle-btn${autoDescribe ? ' on' : ''}`}
              aria-pressed={autoDescribe}
              onClick={() => setAutoDescribe((v) => !v)}
            >
              <BookOpen size={14} />
              <span>Auto-guide: {autoDescribe ? 'ON' : 'OFF'}</span>
            </button>
            {liveStatus !== 'idle' && (
              <>
                <button type="button" className="btn btn-ghost btn-sm" onClick={toggleMute}>
                  {muted ? <MicOff size={14} /> : <Mic size={14} />}
                  <span>{muted ? 'Unmute mic' : 'Mute mic'}</span>
                </button>
                <button type="button" className="btn btn-danger btn-sm" onClick={stopLiveSession}>
                  <VolumeX size={14} />
                  <span>End voice</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="twi-fp-body" ref={fpBodyRef}>
        <div className="twi-fp-thread">
          <section className="twi-fp-intro" data-tour={TOUR_ANCHORS.AI_CHAT_MAIN}>
            <div className="twi-fp-intro-copy">
              <h2>Akwaaba! Your Twi &amp; English rental guide</h2>
              <p>
                Ask anything or tap a guide below for <strong>{guideTargetInfo.title}</strong>.
              </p>
            </div>
            <div className="twi-fp-action-row">
              <button type="button" className="btn btn-primary btn-sm" onClick={triggerDescribePage}>
                <BookOpen size={14} />
                <span>Describe {guideTargetInfo.title}</span>
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={triggerRoomGuide}>
                <Building2 size={14} />
                <span>Rooms &amp; Apartments</span>
              </button>
              <Link
                to="/regions"
                className="btn btn-ghost btn-sm"
                onClick={() => setPanelOpen(false)}
              >
                <MapPin size={14} />
                <span>16 Regions</span>
              </Link>
            </div>
          </section>

          {errorMsg && (
            <div className="alert bad" style={{ padding: '.65rem .85rem', fontSize: '.86rem' }}>
              {errorMsg}
            </div>
          )}

          <div className="twi-bubble-row">
            <span className="twi-bulb-avatar" aria-hidden="true">
              <Lightbulb size={16} />
            </span>
            <div className="twi-guide-msg assistant">
              <div>
                <strong>ForRent AI:</strong> Akwaaba! {guideTargetInfo.twiSummary}
              </div>
              <div className="twi-mini-cards">
                {miniCards.map((p) => (
                  <Link
                    key={p.id}
                    to={`/properties/${p.id}`}
                    className="twi-mini-card"
                    onClick={() => setPanelOpen(false)}
                  >
                    <img src={p.cover_url || ''} alt={p.title} referrerPolicy="no-referrer" />
                    <div className="twi-mini-card-body">
                      <div
                        style={{
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {p.title}
                      </div>
                      <div style={{ color: '#E5BA58', fontWeight: 700 }}>
                        {ghs(p.monthly_rent)}/mo
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {entries.map((entry) =>
            entry.role === 'user' ? (
              <div key={entry.id} className="twi-bubble-row user">
                <div className="twi-guide-msg user">{entry.text}</div>
              </div>
            ) : (
              <div key={entry.id} className="twi-bubble-row">
                <span className="twi-bulb-avatar" aria-hidden="true">
                  <Lightbulb size={16} />
                </span>
                <div className={`twi-guide-msg ${entry.role}`}>
                  <div style={{ whiteSpace: 'pre-line' }}>{entry.text}</div>
                  {entry.mapSources && entry.mapSources.length > 0 && (
                    <div className="gmp-sources-grid" style={{ marginTop: '.6rem' }}>
                      {entry.mapSources.map((src, sIdx) => (
                        <a
                          key={`${src.uri}-${sIdx}`}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="gmp-source-card"
                        >
                          <strong>
                            <MapPin size={13} /> {src.title}
                          </strong>
                          <span className="small" style={{ display: 'inline-flex', alignItems: 'center', gap: '.25rem' }}>
                            Open on Google Maps <ExternalLink size={11} />
                          </span>
                        </a>
                      ))}
                    </div>
                  )}
                  {entry.webSources && entry.webSources.length > 0 && (
                    <div className="chips" style={{ marginTop: '.55rem' }}>
                      {entry.webSources.slice(0, 4).map((src, sIdx) => (
                        <a
                          key={`${src.uri}-${sIdx}`}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="chip"
                          style={{ textDecoration: 'none' }}
                        >
                          {src.title} <ExternalLink size={11} />
                        </a>
                      ))}
                    </div>
                  )}
                  {entry.showCards && (
                    <div className="twi-mini-cards">
                      {miniCards.map((p) => (
                        <Link
                          key={p.id}
                          to={`/properties/${p.id}`}
                          className="twi-mini-card"
                          onClick={() => setPanelOpen(false)}
                        >
                          <img src={p.cover_url || ''} alt={p.title} referrerPolicy="no-referrer" />
                          <div className="twi-mini-card-body">
                            <div
                              style={{
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {p.title}
                            </div>
                            <div style={{ color: '#E5BA58', fontWeight: 700 }}>
                              {ghs(p.monthly_rent)}/mo
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          )}

          <div ref={threadEndRef} />
        </div>
      </main>

      <footer className="twi-fp-composer-wrap">
        <div className="twi-fp-composer-inner">
          <div className="twi-fp-prompts" aria-label="Suggested prompts">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                className="twi-prompt-chip"
                onClick={() => submitQueryText(q)}
              >
                {q}
              </button>
            ))}
          </div>

          <form className="twi-guide-form twi-fp-form" onSubmit={handleTextSubmit}>
            <input
              type="text"
              className="input"
              placeholder="Ask ForRent AI in Twi or English..."
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              aria-label="Ask ForRent AI"
            />
            <button
              type="button"
              className={`icon-btn twi-mic-btn${liveStatus !== 'idle' ? ' live' : ''}`}
              onClick={() =>
                void startLiveSession(
                  `Greet the user warmly in Twi and explain "${guideTargetInfo.title}": ${guideTargetInfo.aiContext}`,
                  guideTargetInfo.twiSummary
                )
              }
              aria-label="Speak to ForRent AI in Twi"
              title="Start live Twi voice conversation"
            >
              <Mic size={16} />
            </button>
            <button
              type="submit"
              className="btn btn-gold btn-sm twi-send-btn"
              aria-label="Send message"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      </footer>
    </div>
  )
}
