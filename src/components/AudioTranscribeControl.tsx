import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Upload, Loader2, AlertCircle } from 'lucide-react'
import { useAccessibility } from '../context/AccessibilityContext'
import { useAuth } from '../context/AuthContext'
import { apiJson, blobToBase64, buildWsUrl } from '../lib/aiClient'
import { isLiveAudioSupported, MicPcmStreamer } from '../lib/audioStream'

interface Props {
  label?: string
  onTranscript: (text: string) => void
  compact?: boolean
}

const ACCEPTED_AUDIO = '.mp3,.wav,.webm,.ogg,.m4a,audio/mp3,audio/mpeg,audio/wav,audio/webm,audio/ogg,audio/mp4,audio/m4a'

export function AudioTranscribeControl({ label = 'Speak or upload audio', onTranscript, compact }: Props) {
  const { language } = useAccessibility()
  const { profile } = useAuth()
  const [liveOn, setLiveOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [partial, setPartial] = useState('')

  const wsRef = useRef<WebSocket | null>(null)
  const micRef = useRef<MicPcmStreamer | null>(null)
  const accRef = useRef('')

  const stopLive = () => {
    try {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'end_audio' }))
      }
      wsRef.current?.close()
    } catch {
      // ignore
    }
    micRef.current?.stop()
    wsRef.current = null
    micRef.current = null
    setLiveOn(false)
    if (accRef.current.trim()) {
      onTranscript(accRef.current.trim())
    }
  }

  useEffect(() => {
    return () => {
      micRef.current?.stop()
      wsRef.current?.close()
    }
  }, [])

  const startLive = async () => {
    setErr('')
    if (!isLiveAudioSupported()) {
      setErr('Live microphone capture is unavailable on this browser. Upload a short audio clip or type below.')
      return
    }
    accRef.current = ''
    setPartial('')
    try {
      const wsUrl = await buildWsUrl('/ws/transcribe-live', {
        lang: language,
        role: profile?.role || 'guest',
      })
      const ws = new WebSocket(wsUrl)
      wsRef.current = ws
      const mic = new MicPcmStreamer()
      micRef.current = mic

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data)
          if (msg.type === 'ready') {
            void mic
              .start((b64) => {
                if (ws.readyState === WebSocket.OPEN) {
                  ws.send(JSON.stringify({ type: 'audio', data: b64 }))
                }
              })
              .then(() => setLiveOn(true))
              .catch((e) => {
                setErr(e?.message || 'Microphone permission denied.')
                stopLive()
              })
          } else if (msg.type === 'input_transcript' || msg.type === 'text') {
            const txt = String(msg.text || '')
            if (txt) {
              accRef.current = (accRef.current + ' ' + txt).replace(/\s+/g, ' ').trim()
              setPartial(accRef.current)
            }
          } else if (msg.type === 'error') {
            setErr(msg.message || 'Live transcription stopped.')
            stopLive()
          }
        } catch {
          // ignore
        }
      }
      ws.onerror = () => {
        setErr('Could not reach transcription service. You can still type directly.')
        stopLive()
      }
    } catch (e: any) {
      setErr(e?.message || 'Could not start live dictation.')
      stopLive()
    }
  }

  const onFilePick = async (file?: File | null) => {
    if (!file) return
    setErr('')
    if (file.size > 9 * 1024 * 1024) {
      setErr('Please choose an audio clip under 9 MB.')
      return
    }
    setBusy(true)
    try {
      const audioBase64 = await blobToBase64(file)
      const res = await apiJson<{ transcript: string }>('/api/ai/transcribe', {
        body: {
          audioBase64,
          mimeType: file.type || 'audio/webm',
          language,
        },
      })
      if (res.transcript) {
        onTranscript(res.transcript)
      } else {
        setErr('No clear speech was detected in that audio clip.')
      }
    } catch (e: any) {
      setErr(e?.message || 'Audio transcription failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="audio-transcribe-wrap">
      <div className="row" style={{ gap: '.5rem' }}>
        <button
          type="button"
          className={`btn ${liveOn ? 'btn-danger' : 'btn-ghost'} btn-sm`}
          disabled={busy}
          onClick={() => (liveOn ? stopLive() : void startLive())}
          aria-pressed={liveOn}
        >
          {liveOn ? <Square size={14} /> : <Mic size={14} />}
          {liveOn ? 'Stop dictation' : compact ? 'Dictate' : label}
        </button>

        <label className="btn btn-ghost btn-sm" style={{ cursor: busy ? 'wait' : 'pointer' }}>
          {busy ? <Loader2 size={14} className="spin-inline" /> : <Upload size={14} />}
          <span>{busy ? 'Transcribing…' : 'Upload audio'}</span>
          <input
            type="file"
            accept={ACCEPTED_AUDIO}
            style={{ display: 'none' }}
            disabled={busy || liveOn}
            onChange={(e) => {
              void onFilePick(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
      </div>

      {liveOn && (
        <div className="transcribe-live-pill" role="status" aria-live="polite">
          <span className="pulse-dot" />
          <span>Listening… {partial || 'Speak naturally in English or Ghanaian language'}</span>
        </div>
      )}

      {err && (
        <div className="small" style={{ color: 'var(--danger)', display: 'flex', gap: '.35rem', alignItems: 'center' }} role="alert">
          <AlertCircle size={14} />
          <span>{err}</span>
        </div>
      )}
    </div>
  )
}
