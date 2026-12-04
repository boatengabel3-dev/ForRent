/**
 * Real-time 16kHz PCM16 microphone capture and 24kHz PCM16 gapless scheduled audio playback
 * for Gemini Live API sessions.
 */

export function isLiveAudioSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    Boolean(window.AudioContext || (window as any).webkitAudioContext)
  )
}

function floatToPcm16Base64(input: Float32Array, sourceRate: number, targetRate = 16000): string {
  const ratio = sourceRate / targetRate
  const newLength = Math.max(1, Math.round(input.length / ratio))
  const buffer = new ArrayBuffer(newLength * 2)
  const view = new DataView(buffer)

  for (let i = 0; i < newLength; i++) {
    const srcIdx = Math.min(input.length - 1, Math.floor(i * ratio))
    const s = Math.max(-1, Math.min(1, input[srcIdx]))
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }

  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64ToFloat32Pcm(base64: string): Float32Array {
  const binary = atob(base64)
  const len = binary.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  const view = new DataView(bytes.buffer)
  const samples = Math.floor(bytes.byteLength / 2)
  const out = new Float32Array(samples)
  for (let i = 0; i < samples; i++) {
    const int16 = view.getInt16(i * 2, true)
    out[i] = int16 / 32768
  }
  return out
}

export class PcmAudioPlayer {
  private ctx: AudioContext | null = null
  private nextStartTime = 0
  private sources = new Set<AudioBufferSourceNode>()
  private onSpeakingChange?: (speaking: boolean) => void

  constructor(onSpeakingChange?: (speaking: boolean) => void) {
    this.onSpeakingChange = onSpeakingChange
  }

  private ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext
      this.ctx = new AC({ sampleRate: 24000 })
      this.nextStartTime = this.ctx.currentTime
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  enqueuePcm24k(base64: string) {
    try {
      const ctx = this.ensureCtx()
      const floatData = base64ToFloat32Pcm(base64)
      if (!floatData.length) return
      const audioBuffer = ctx.createBuffer(1, floatData.length, 24000)
      audioBuffer.getChannelData(0).set(floatData)

      const src = ctx.createBufferSource()
      src.buffer = audioBuffer
      src.connect(ctx.destination)

      const startAt = Math.max(ctx.currentTime + 0.02, this.nextStartTime)
      src.start(startAt)
      this.nextStartTime = startAt + audioBuffer.duration

      this.sources.add(src)
      this.onSpeakingChange?.(true)
      src.onended = () => {
        this.sources.delete(src)
        if (this.sources.size === 0) {
          this.onSpeakingChange?.(false)
        }
      }
    } catch {
      // Ignore malformed audio chunks cleanly
    }
  }

  interrupt() {
    for (const s of this.sources) {
      try {
        s.stop()
      } catch {
        // ignore
      }
    }
    this.sources.clear()
    if (this.ctx) {
      this.nextStartTime = this.ctx.currentTime
    }
    this.onSpeakingChange?.(false)
  }

  close() {
    this.interrupt()
    if (this.ctx) {
      void this.ctx.close()
      this.ctx = null
    }
  }
}

export class MicPcmStreamer {
  private stream: MediaStream | null = null
  private ctx: AudioContext | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private processor: ScriptProcessorNode | null = null
  private muted = false

  async start(onPcmBase64: (b64: string) => void): Promise<void> {
    if (!isLiveAudioSupported()) {
      throw new Error('This browser does not support live microphone streaming. You can type or upload an audio clip instead.')
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    })
    const AC = window.AudioContext || (window as any).webkitAudioContext
    this.ctx = new AC()
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume()
    }
    this.source = this.ctx.createMediaStreamSource(this.stream)
    this.processor = this.ctx.createScriptProcessor(4096, 1, 1)

    this.processor.onaudioprocess = (ev) => {
      if (this.muted || !this.ctx) return
      const input = ev.inputBuffer.getChannelData(0)
      const b64 = floatToPcm16Base64(input, this.ctx.sampleRate, 16000)
      onPcmBase64(b64)
    }

    this.source.connect(this.processor)
    this.processor.connect(this.ctx.destination)
  }

  setMuted(muted: boolean) {
    this.muted = muted
  }

  stop() {
    try {
      this.processor?.disconnect()
      this.source?.disconnect()
    } catch {
      // ignore
    }
    this.stream?.getTracks().forEach((t) => t.stop())
    if (this.ctx) {
      void this.ctx.close()
    }
    this.processor = null
    this.source = null
    this.stream = null
    this.ctx = null
  }
}
