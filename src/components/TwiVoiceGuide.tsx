import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  Building2,
  Lightbulb,
  Mic,
  MicOff,
  Radio,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useRegion } from '../context/RegionContext'
import { buildWsUrl } from '../lib/aiClient'
import { MicPcmStreamer, PcmAudioPlayer, isLiveAudioSupported } from '../lib/audioStream'
import { REGIONS } from '../lib/constants'
import { ghs } from '../lib/format'
import { SHOWCASE_PROPERTIES } from '../lib/media'
import { resolveGhanaRegion } from '../lib/regionMatcher'
import {
  ROOM_TYPES_TWI_GUIDE,
  extractHelloForRentCommand,
  getPageGuideInfo,
} from '../lib/pageGuideContext'

interface TranscriptEntry {
  id: string
  role: 'assistant' | 'user' | 'system'
  text: string
  showCards?: boolean
}

const ALLOWED_GUIDE_PATHS = new Set([
  '/home',
  '/explore',
  '/regions',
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

  const pageInfo = useMemo(
    () => getPageGuideInfo(loc.pathname, loc.search, selectedRegion),
    [loc.pathname, loc.search, selectedRegion]
  )

  const speechRecSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), [])
  const liveSupported = useMemo(() => isLiveAudioSupported(), [])

  const [panelOpen, setPanelOpen] = useState(false)
  const [wakeEnabled, setWakeEnabled] = useState(false)
  const [wakeState, setWakeState] = useState<'off' | 'listening' | 'triggered'>('off')
  const [autoDescribe, setAutoDescribe] = useState(false)
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'listening' | 'speaking'>('idle')
  const [muted, setMuted] = useState(false)
  const [textInput, setTextInput] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [entries, setEntries] = useState<TranscriptEntry[]>([])

  const wsRef = useRef<WebSocket | null>(null)
  const micRef = useRef<MicPcmStreamer | null>(null)
  const playerRef = useRef<PcmAudioPlayer | null>(null)
  const wakeRecRef = useRef<any>(null)
  const wakeEnabledRef = useRef(false)
  const liveStatusRef = useRef(liveStatus)
  const pendingPromptRef = useRef<string | null>(null)
  const wsReadyRef = useRef(false)
  const lastNavKeyRef = useRef(`${loc.pathname}${loc.search}`)
  const lastWakeAtRef = useRef(0)

  wakeEnabledRef.current = wakeEnabled
  liveStatusRef.current = liveStatus

  const addEntry = useCallback((role: TranscriptEntry['role'], text: string, showCards?: boolean) => {
    const clean = text.trim()
    if (!clean) return
    setEntries((prev) => {
      const last = prev[prev.length - 1]
      if (last && last.role === role && last.text === clean) return prev
      const next = [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role,
          text: clean,
          showCards,
        },
      ]
      return next.slice(-12)
    })
  }, [])

  const stopBrowserSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }, [])

  const speakBrowserTwi = useCallback(
    (text: string, showCards?: boolean) => {
      addEntry('assistant', text, showCards)
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
      try {
        window.speechSynthesis.cancel()
        const utter = new SpeechSynthesisUtterance(text)
        utter.lang = 'en-GH'
        utter.rate = 0.94
        window.speechSynthesis.speak(utter)
      } catch {
        // ignore speechSynthesis failure
      }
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

  const handleToolCall = useCallback(
    (name: string, args: Record<string, any>) => {
      if (name === 'navigate_to_page' && typeof args?.path === 'string') {
        const rawPath = args.path.trim()
        const basePath = rawPath.split('?')[0]
        if (ALLOWED_GUIDE_PATHS.has(basePath)) {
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
        speakBrowserTwi(fallbackText || pageInfo.twiSummary)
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
          context: pageInfo.aiContext,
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
              player.enqueuePcm24k(msg.data)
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
                speakBrowserTwi(fallbackText || pageInfo.twiSummary)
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
            speakBrowserTwi(fallbackText || pageInfo.twiSummary)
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
        speakBrowserTwi(fallbackText || pageInfo.twiSummary)
      }
    },
    [
      addEntry,
      handleToolCall,
      liveSupported,
      pageInfo.aiContext,
      pageInfo.twiSummary,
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
        ? `User said "Hello ForRent" and asked: "${command}". Reply warmly in Ghanaian Twi, help with their request on the "${pageInfo.title}" page (${pageInfo.aiContext}), and explain room/apartment options if relevant.`
        : `User just greeted you with "Hello ForRent" while viewing "${pageInfo.title}". Greet them warmly in Twi ("Akwaaba! Me din de ForRent Twi Guide") and clearly describe what this page does and how to pick a room or apartment: ${pageInfo.aiContext}`

      void startLiveSession(prompt, pageInfo.twiSummary)
    },
    [addEntry, pageInfo.aiContext, pageInfo.title, pageInfo.twiSummary, startLiveSession]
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
    return () => {
      stopWakeRecognizer()
      stopLiveSession()
      stopBrowserSpeech()
    }
  }, [stopBrowserSpeech, stopLiveSession, stopWakeRecognizer])

  const closePanel = () => {
    setPanelOpen(false)
    window.dispatchEvent(new CustomEvent('forrent:close-twi-guide'))
  }

  const triggerDescribePage = () => {
    setPanelOpen(true)
    const prompt = `Describe the current page ("${pageInfo.title}") warmly in Ghanaian Twi for the user, including how to use it and any room or apartment details: ${pageInfo.aiContext}`
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && wsReadyRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'describe_page', prompt }))
    } else {
      void startLiveSession(prompt, pageInfo.twiSummary)
    }
  }

  const triggerRoomGuide = () => {
    setPanelOpen(true)
    const prompt = `Teach the user carefully in Ghanaian Twi about selecting the right room or apartment on ForRent: ${ROOM_TYPES_TWI_GUIDE}`
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && wsReadyRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'describe_page', prompt }))
    } else {
      speakBrowserTwi(ROOM_TYPES_TWI_GUIDE, true)
    }
  }

  const submitQueryText = (raw: string) => {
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
    if (regionMatch) {
      selectRegion(regionMatch.region)
      speakBrowserTwi(
        `Mate! Wo mantam yɛ ${regionMatch.region}. Yɛrebue adan a ɛwɔ ${regionMatch.region} ama wo.`,
        true
      )
      nav(`/explore?region=${encodeURIComponent(regionMatch.region)}`)
      return
    }

    if (/room|apartment|chamber|hall|single|self|hostel|dan|efie|legon|accra/i.test(clean)) {
      speakBrowserTwi(ROOM_TYPES_TWI_GUIDE, true)
      return
    }

    speakBrowserTwi(pageInfo.twiSummary)
  }

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = textInput.trim()
    if (!clean) return
    setTextInput('')
    submitQueryText(clean)
  }

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    micRef.current?.setMuted(next)
  }

  if (!panelOpen) return null

  const statusText =
    liveStatus !== 'idle'
      ? liveStatus
      : wakeState === 'listening'
        ? 'Listening for "Hello ForRent"'
        : pageInfo.title

  const miniCards = SHOWCASE_PROPERTIES.slice(0, 3)

  return (
    <div className="twi-guide-dock" aria-live="polite">
      <section className="twi-guide-panel" aria-label="ForRent AI Twi Voice Guide">
        <header className="twi-guide-head">
          <div className="twi-guide-head-center">
            <span className="twi-guide-kicker">AI Assistant · {statusText}</span>
            <h3>ForRent AI</h3>
            <p className="twi-guide-summary">Your personal rental guide (Twi &amp; English)</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={closePanel}
            aria-label="Close ForRent AI"
          >
            <X size={16} />
          </button>
        </header>

        <div className="twi-guide-toggles">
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
              <Radio size={13} />
              <span>&ldquo;Hello ForRent&rdquo;: {wakeEnabled ? 'ON' : 'OFF'}</span>
            </button>
          )}
          <button
            type="button"
            className={`twi-toggle-btn${autoDescribe ? ' on' : ''}`}
            aria-pressed={autoDescribe}
            onClick={() => setAutoDescribe((v) => !v)}
          >
            <Volume2 size={13} />
            <span>Auto-guide: {autoDescribe ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <div className="twi-guide-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={triggerDescribePage}>
            <BookOpen size={13} />
            Describe page in Twi
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={triggerRoomGuide}>
            <Building2 size={13} />
            Rooms &amp; Apartments
          </button>
        </div>

        {liveStatus !== 'idle' && (
          <div className="twi-guide-voice-bar">
            <button type="button" className="btn btn-ghost btn-sm" onClick={toggleMute}>
              {muted ? <MicOff size={14} /> : <Mic size={14} />}
              {muted ? 'Unmute' : 'Mute'}
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={stopLiveSession}>
              <VolumeX size={14} />
              End voice
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="alert bad" style={{ padding: '.5rem .65rem', fontSize: '.78rem' }}>
            {errorMsg}
          </div>
        )}

        <div className="twi-guide-transcripts">
          <div className="twi-bubble-row">
            <span className="twi-bulb-avatar" aria-hidden="true">
              <Lightbulb size={15} />
            </span>
            <div className="twi-guide-msg assistant">
              <div>
                <strong>ForRent AI:</strong> Akwaaba! {pageInfo.twiSummary}
              </div>
              <div className="twi-mini-cards">
                {miniCards.map((p) => (
                  <Link
                    key={p.id}
                    to={`/properties/${p.id}`}
                    className="twi-mini-card"
                    onClick={closePanel}
                  >
                    <img src={p.cover_url || ''} alt={p.title} referrerPolicy="no-referrer" />
                    <div className="twi-mini-card-body">
                      <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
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
                  <Lightbulb size={15} />
                </span>
                <div className={`twi-guide-msg ${entry.role}`}>
                  <div>{entry.text}</div>
                  {entry.showCards && (
                    <div className="twi-mini-cards">
                      {miniCards.map((p) => (
                        <Link
                          key={p.id}
                          to={`/properties/${p.id}`}
                          className="twi-mini-card"
                          onClick={closePanel}
                        >
                          <img src={p.cover_url || ''} alt={p.title} referrerPolicy="no-referrer" />
                          <div className="twi-mini-card-body">
                            <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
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
        </div>

        <button
          type="button"
          className="twi-toggle-btn"
          style={{ justifySelf: 'start' }}
          onClick={() => submitQueryText('Explain Chamber & Hall vs Self-Contained in Accra')}
        >
          What about apartments in East Legon?
        </button>

        <form className="twi-guide-form" onSubmit={handleTextSubmit}>
          <input
            type="text"
            className="input"
            placeholder="Ask ForRent AI..."
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            aria-label="Ask ForRent AI"
          />
          <button
            type="button"
            className="icon-btn"
            style={{ width: 34, height: 34 }}
            onClick={() =>
              void startLiveSession(
                `Greet the user warmly in Twi and explain "${pageInfo.title}": ${pageInfo.aiContext}`,
                pageInfo.twiSummary
              )
            }
            aria-label="Speak to ForRent AI in Twi"
            title="Start live Twi voice conversation"
          >
            <Mic size={15} />
          </button>
          <button
            type="submit"
            className="btn btn-gold btn-sm"
            style={{ minHeight: 34, width: 38, padding: 0 }}
            aria-label="Send message"
          >
            <Send size={14} />
          </button>
        </form>
      </section>
    </div>
  )
}
