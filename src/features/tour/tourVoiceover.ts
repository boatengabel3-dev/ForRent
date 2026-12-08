import { PcmAudioPlayer } from '../../lib/audioStream'

const VOICE_PRIORITY_PATTERNS: RegExp[] = [
  /\b(samantha|ava|allison|nicky|siri|victoria)\b/i,
  /\b(microsoft\s+(aria|jenny|ava|emma|sonia|libby|zira).*natural|online)\b/i,
  /\b(google\s+us\s+english|google\s+uk\s+english\s+female)\b/i,
  /\b(jenny|aria|zira|karen|serena|moira|tessa|fiona|kate|martha|susan|hazel)\b/i,
  /\b(natural|neural|enhanced|premium)\b/i,
  /\b(female|woman)\b/i,
]

function pickAssistantVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const english = voices.filter((v) => /^en([-_]|$)/i.test(v.lang))
  const pool = english.length > 0 ? english : voices
  if (pool.length === 0) return null

  let best: SpeechSynthesisVoice | null = null
  let bestScore = -1

  for (const voice of pool) {
    let score = 0
    const label = `${voice.name} ${voice.voiceURI}`

    // Prefer US/UK/GH English voices over mismatched regions
    if (/^en[-_](US|GB|GH)/i.test(voice.lang)) score += 12

    for (let i = 0; i < VOICE_PRIORITY_PATTERNS.length; i++) {
      if (VOICE_PRIORITY_PATTERNS[i].test(label)) {
        score += (VOICE_PRIORITY_PATTERNS.length - i) * 20
        break
      }
    }

    // Prefer non-novelty clear voices
    if (/(compact|espeak|festival)/i.test(label)) score -= 30

    if (score > bestScore) {
      bestScore = score
      best = voice
    }
  }

  return best ?? pool[0]
}

async function waitForVoices(timeoutMs = 320): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return []
  const immediate = window.speechSynthesis.getVoices?.() || []
  if (immediate.length > 0) return immediate

  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      window.speechSynthesis.removeEventListener?.('voiceschanged', finish)
      resolve(window.speechSynthesis.getVoices?.() || [])
    }
    window.speechSynthesis.addEventListener?.('voiceschanged', finish)
    window.setTimeout(finish, timeoutMs)
  })
}

export function formatTourNarration(title: string, body: string): string {
  const clean = (txt: string) =>
    txt
      .replace(/GH₵\s*([\d,.]+)/g, '$1 Ghana Cedis')
      .replace(/GH₵/g, 'Ghana Cedis')
      .replace(/\b(\d+)\s*d\b/gi, '$1 days')
      .replace(/\bAI\b/g, 'A.I.')
      .replace(/\bID\b/g, 'I.D.')
      .replace(/\bGPS\b/g, 'G.P.S.')
      .replace(/([a-zA-Z])\/([a-zA-Z])/g, '$1 or $2')
      .replace(/&/g, ' and ')
      .replace(/\s+/g, ' ')
      .trim()

  const t = clean(title).replace(/[.!?]+$/, '')
  const b = clean(body)
  return t ? `${t}. ${b}` : b
}

export interface TourVoiceCallbacks {
  onSpeakingChange?: (speaking: boolean) => void
}

/**
 * English conversational voiceover controller for interactive tour steps.
 * Uses Gemini neural assistant voice (/api/tour-tts/stream) when Express backend
 * is running with GEMINI_API_KEY, and caches fallback detection so static deployments
 * switch cleanly to calibrated Alexa/Siri-style Web Speech synthesis with zero delay.
 */
export class TourVoiceController {
  private abortCtrl: AbortController | null = null
  private player: PcmAudioPlayer | null = null
  private stopped = true
  private runId = 0
  private serverAvailable: boolean | null = null
  private settleTimer: number | null = null

  stop() {
    this.runId += 1
    this.stopped = true

    if (this.settleTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.settleTimer)
      this.settleTimer = null
    }

    try {
      this.abortCtrl?.abort()
    } catch {
      // ignore abort error
    }
    this.abortCtrl = null

    try {
      this.player?.close()
    } catch {
      // ignore audio context cleanup error
    }
    this.player = null

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel()
      } catch {
        // ignore speech cancel error
      }
    }
  }

  async speak(text: string, callbacks: TourVoiceCallbacks = {}): Promise<void> {
    this.stop()
    const spoken = text.trim()
    if (!spoken) {
      callbacks.onSpeakingChange?.(false)
      return
    }

    const currentRun = ++this.runId
    this.stopped = false

    // Skip server call immediately if earlier probe determined this host has no TTS API (e.g. static SPA host)
    if (this.serverAvailable !== false) {
      const ok = await this.tryServerTts(spoken, currentRun, callbacks)
      if (ok || this.stopped || currentRun !== this.runId) return
    }

    await this.speakWithBrowserVoice(spoken, currentRun, callbacks)
  }

  private async tryServerTts(
    spoken: string,
    currentRun: number,
    callbacks: TourVoiceCallbacks,
  ): Promise<boolean> {
    const ctrl = new AbortController()
    this.abortCtrl = ctrl
    let receivedAudio = false

    try {
      const response = await fetch('/api/tour-tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: spoken }),
        signal: ctrl.signal,
      })

      const contentType = (response.headers.get('content-type') || '').toLowerCase()
      if (!response.ok || !response.body || contentType.includes('text/html')) {
        if (response.status === 404 || response.status === 503 || contentType.includes('text/html')) {
          this.serverAvailable = false
        }
        return false
      }

      this.serverAvailable = true
      const player = new PcmAudioPlayer((playing) => {
        if (this.stopped || currentRun !== this.runId) return
        callbacks.onSpeakingChange?.(playing)
      })
      this.player = player

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        if (this.stopped || currentRun !== this.runId) {
          await reader.cancel().catch(() => {})
          return true
        }
        const { value, done } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''

        for (const rawLine of lines) {
          const line = rawLine.trim()
          if (!line) continue
          try {
            const frame = JSON.parse(line)
            if (frame.type === 'audio' && typeof frame.data === 'string') {
              receivedAudio = true
              player.enqueuePcm24k(frame.data)
            }
          } catch {
            // ignore incomplete frame
          }
        }
      }

      if (!receivedAudio) {
        player.close()
        this.player = null
        return false
      }

      return true
    } catch (err: any) {
      if (err?.name === 'AbortError' || this.stopped || currentRun !== this.runId) {
        return true
      }
      this.serverAvailable = false
      return false
    }
  }

  private async speakWithBrowserVoice(
    spoken: string,
    currentRun: number,
    callbacks: TourVoiceCallbacks,
  ): Promise<void> {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      this.stopped ||
      currentRun !== this.runId
    ) {
      callbacks.onSpeakingChange?.(false)
      return
    }

    try {
      window.speechSynthesis.cancel()
    } catch {
      // ignore
    }

    const voices = await waitForVoices()
    if (this.stopped || currentRun !== this.runId) return

    const assistantVoice = pickAssistantVoice(voices)

    // Split long prose into natural clause sentences so Safari/Chrome don't drop utterances mid-way
    const chunks = spoken
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean)

    callbacks.onSpeakingChange?.(true)

    for (const chunk of chunks) {
      if (this.stopped || currentRun !== this.runId) return

      await new Promise<void>((resolve) => {
        try {
          const utter = new SpeechSynthesisUtterance(chunk)
          if (assistantVoice) {
            utter.voice = assistantVoice
            utter.lang = assistantVoice.lang
          } else {
            utter.lang = 'en-US'
          }
          utter.rate = 0.98
          utter.pitch = 1.04
          utter.volume = 1
          utter.onend = () => resolve()
          utter.onerror = () => resolve()
          window.speechSynthesis.speak(utter)
        } catch {
          resolve()
        }
      })
    }

    if (!this.stopped && currentRun === this.runId) {
      callbacks.onSpeakingChange?.(false)
    }
  }
}
