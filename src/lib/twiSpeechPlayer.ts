import { PcmAudioPlayer } from './audioStream'
import { normalizeTwiForTts, splitTwiSentences } from './twiNlp'

export type TwiPlaybackState = 'idle' | 'loading' | 'speaking'
export type TwiAudioSource = 'gemini' | 'device'

export interface TwiSpeakCallbacks {
  onStateChange?: (state: TwiPlaybackState) => void
  onSentenceChange?: (index: number, total: number, sentence: string) => void
  onSourceChange?: (source: TwiAudioSource) => void
  onError?: (message: string) => void
}

/**
 * Sentence-chunked Asante Twi speech player.
 * Streams raw 24kHz PCM chunks from /api/twi-tts/stream when Gemini TTS is active,
 * beginning on sentence 0 immediately, and falls back to sentence-by-sentence
 * Web Speech synthesis using Twi-normalized text when server TTS is unavailable.
 */
export class TwiSpeechController {
  private abortCtrl: AbortController | null = null
  private player: PcmAudioPlayer | null = null
  private stopped = true
  private activeRunId = 0

  stop() {
    this.activeRunId += 1
    this.stopped = true
    try {
      this.abortCtrl?.abort()
    } catch {
      // ignore abort errors
    }
    this.abortCtrl = null

    try {
      this.player?.close()
    } catch {
      // ignore audio close errors
    }
    this.player = null

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel()
      } catch {
        // ignore cancel errors
      }
    }
  }

  async speak(rawText: string, callbacks: TwiSpeakCallbacks = {}): Promise<void> {
    this.stop()

    const sentences = splitTwiSentences(rawText, 240)
    if (sentences.length === 0) {
      callbacks.onStateChange?.('idle')
      return
    }

    const plainSentences = sentences.map((s) => normalizeTwiForTts(s, false))
    const runId = ++this.activeRunId
    this.stopped = false
    callbacks.onStateChange?.('loading')
    callbacks.onSentenceChange?.(0, sentences.length, sentences[0])

    let receivedAudio = false
    const ctrl = new AbortController()
    this.abortCtrl = ctrl

    try {
      const response = await fetch('/api/twi-tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: rawText, use_ssml: true }),
        signal: ctrl.signal,
      })

      if (!response.ok || !response.body) {
        const errJson = await response.json().catch(() => ({}))
        if (this.stopped || runId !== this.activeRunId) return
        const reason = typeof errJson?.error === 'string' ? errJson.error : ''
        if (reason && !/not configured/i.test(reason)) {
          callbacks.onError?.(reason)
        }
        await this.speakWithBrowserFallback(sentences, plainSentences, runId, callbacks)
        return
      }

      callbacks.onSourceChange?.('gemini')
      const player = new PcmAudioPlayer((isPlaying) => {
        if (this.stopped || runId !== this.activeRunId) return
        if (isPlaying) {
          callbacks.onStateChange?.('speaking')
        }
      })
      this.player = player

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let streamError = ''

      while (true) {
        if (this.stopped || runId !== this.activeRunId) {
          await reader.cancel().catch(() => {})
          return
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
            if (frame.type === 'sentence_start' && typeof frame.index === 'number') {
              callbacks.onSentenceChange?.(
                frame.index,
                sentences.length,
                sentences[frame.index] ?? frame.sentence ?? '',
              )
            } else if (frame.type === 'audio' && typeof frame.data === 'string') {
              receivedAudio = true
              callbacks.onStateChange?.('speaking')
              player.enqueuePcm24k(frame.data)
            } else if (frame.type === 'error') {
              streamError = String(frame.message || 'Twi speech stream interrupted.')
            }
          } catch {
            // ignore partial JSON line cleanly
          }
        }
      }

      if (this.stopped || runId !== this.activeRunId) return

      if (!receivedAudio) {
        if (streamError && !/not configured/i.test(streamError)) {
          callbacks.onError?.(streamError)
        }
        player.close()
        this.player = null
        await this.speakWithBrowserFallback(sentences, plainSentences, runId, callbacks)
        return
      }

      // Wait briefly until queued PCM finishes playing
      await new Promise<void>((resolve) => {
        const poll = window.setInterval(() => {
          if (this.stopped || runId !== this.activeRunId) {
            window.clearInterval(poll)
            resolve()
            return
          }
          // PcmAudioPlayer toggles onSpeakingChange(false) when queue drains;
          // release UI state after a gentle settle guard if stream finished.
          window.clearInterval(poll)
          resolve()
        }, 450)
      })

      if (!this.stopped && runId === this.activeRunId) {
        callbacks.onStateChange?.('idle')
        callbacks.onSentenceChange?.(-1, sentences.length, '')
      }
    } catch (err: any) {
      if (this.stopped || runId !== this.activeRunId || err?.name === 'AbortError') return
      await this.speakWithBrowserFallback(sentences, plainSentences, runId, callbacks)
    }
  }

  private async speakWithBrowserFallback(
    displaySentences: string[],
    plainSentences: string[],
    runId: number,
    callbacks: TwiSpeakCallbacks,
  ): Promise<void> {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      this.stopped ||
      runId !== this.activeRunId
    ) {
      callbacks.onStateChange?.('idle')
      return
    }

    callbacks.onSourceChange?.('device')
    callbacks.onStateChange?.('speaking')
    window.speechSynthesis.cancel()

    const voices = window.speechSynthesis.getVoices?.() || []
    const ghVoice =
      voices.find((v) => /^(ak|tw|en[-_]GH)/i.test(v.lang)) ||
      voices.find((v) => /ghana|africa|english/i.test(`${v.name} ${v.lang}`)) ||
      null

    for (let i = 0; i < plainSentences.length; i++) {
      if (this.stopped || runId !== this.activeRunId) return
      const spoken = plainSentences[i]
      const shown = displaySentences[i] || spoken
      callbacks.onSentenceChange?.(i, displaySentences.length, shown)

      await new Promise<void>((resolve) => {
        try {
          const utter = new SpeechSynthesisUtterance(spoken)
          if (ghVoice) utter.voice = ghVoice
          utter.lang = ghVoice?.lang || 'en-GH'
          utter.rate = 0.9
          utter.pitch = 1.0
          utter.onend = () => resolve()
          utter.onerror = () => resolve()
          window.speechSynthesis.speak(utter)
        } catch {
          resolve()
        }
      })
    }

    if (!this.stopped && runId === this.activeRunId) {
      callbacks.onStateChange?.('idle')
      callbacks.onSentenceChange?.(-1, displaySentences.length, '')
    }
  }
}
