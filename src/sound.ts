import { cuts } from './samples'

export type Clip = keyof typeof cuts
type Track = 'watch' | 'keep'

// Reserve the last slots for player commands, wave/results and the boss horn.
// Let existing tails finish instead of hard-cutting them to steal a voice.
const capacity = { detail: 3, action: 4, signal: 5, boss: 6 } as const
export type Priority = keyof typeof capacity
const musicLevel = .155

class Sound {
  private enabled = true
  private music = true
  private paused = false
  private away = false
  private context?: AudioContext
  private output?: GainNode
  private score?: GainNode
  private bank?: AudioBuffer
  private loading = new Set<Track>()
  private playing = new Set<AudioBufferSourceNode>()
  private suspendTimer = 0

  private get active() {
    return this.enabled && !this.paused && !this.away && !document.hidden
  }

  configure(settings: { sound: boolean; music?: boolean }) {
    this.enabled = settings.sound
    this.music = settings.music ?? true
    if (this.score) {
      const { gain, context } = this.score
      const now = context.currentTime, level = this.music ? musicLevel : 0
      // A suspended audio clock cannot complete a fade. Set the new level
      // before resuming so a muted score never leaks through the first block.
      gain.cancelScheduledValues(now)
      if (this.active && context.state === 'running') gain.setTargetAtTime(level, now, .025)
      else gain.setValueAtTime(level, now)
    }
    this.sync()
  }

  pause(value: boolean) {
    if (this.paused === value) return
    this.paused = value
    this.sync()
  }

  pageHidden(value: boolean) {
    this.away = value
    this.sync()
  }

  // Only gestures create a context. A later tap can recover from a closed
  // device, a suspended context or a failed download without replaying old cues.
  unlock() {
    if (!this.active || !window.AudioContext) return
    try {
      if (!this.context || this.context.state === 'closed') {
        const c = this.context = new AudioContext({ latencyHint: 'interactive' })
        const master = this.output = c.createGain()
        const limit = c.createDynamicsCompressor()
        limit.threshold.value = -10
        limit.ratio.value = 6
        limit.attack.value = .003
        master.connect(limit).connect(c.destination)
        this.bank = undefined
        this.score = undefined
        this.loading.clear()
        this.playing.clear()
        c.onstatechange = () => {
          if (this.context !== c) return
          if (c.state !== 'running') this.stopEffects(c.currentTime)
          else if (!this.active) this.sync()
        }
      }
      const c = this.context
      if (c.state !== 'running') this.sync()
      if (!this.bank) void this.load(c, 'watch')
      if (this.music && !this.score) void this.load(c, 'keep')
    } catch { /* Audio support is optional. */ }
  }

  private async load(c: AudioContext, track: Track) {
    if (this.loading.has(track)) return
    this.loading.add(track)
    try {
      const response = await fetch('sound/' + track + '.mp3')
      if (!response.ok) throw Error('Audio unavailable')
      const buffer = await c.decodeAudioData(await response.arrayBuffer())
      if (this.context !== c || c.state === 'closed') return
      if (track === 'watch') {
        this.bank = buffer
      } else {
        const source = c.createBufferSource(), gain = this.score = c.createGain()
        source.loop = true
        source.buffer = buffer
        gain.gain.value = 0
        if (this.music) gain.gain.setTargetAtTime(musicLevel, c.currentTime, .18)
        source.connect(gain).connect(this.output!)
        source.start()
      }
    } catch {
      // Don't retry on every tap during an outage.
      window.setTimeout(() => {
        if (this.context === c) this.loading.delete(track)
      }, 5000)
    }
  }

  play(key: Clip, level: number, rate = 1, priority: Priority = 'action') {
    const c = this.context
    if (!this.active || c?.state !== 'running' || !this.bank || !this.output ||
        this.playing.size >= capacity[priority]) return
    const [start, duration] = cuts[key]
    const voice = c.createBufferSource(), gain = c.createGain()
    const now = c.currentTime, end = now + duration / rate
    voice.buffer = this.bank
    voice.playbackRate.value = rate
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(level, now + .001)
    gain.gain.setValueAtTime(level, end - .008)
    gain.gain.linearRampToValueAtTime(0, end)
    voice.connect(gain).connect(this.output)
    voice.onended = () => {
      this.playing.delete(voice)
      voice.disconnect()
      gain.disconnect()
    }
    this.playing.add(voice)
    voice.start(now, start, duration)
  }

  private stopEffects(when: number) {
    for (const voice of this.playing) voice.stop(when)
    this.playing.clear()
  }

  sync() {
    const c = this.context
    if (!c || !this.output || c.state === 'closed') return
    clearTimeout(this.suspendTimer)
    const gain = this.output.gain
    gain.cancelScheduledValues(c.currentTime)
    if (!this.active) {
      const fade = !document.hidden && !this.away && c.state === 'running'
      if (fade) gain.setTargetAtTime(0, c.currentTime, .003)
      else gain.value = 0
      this.stopEffects(c.currentTime + (fade ? .018 : 0))
      const suspend = () => {
        if (!this.active && c.state !== 'closed') {
          void c.suspend().then(() => {
            // A fast unmute may race the device's asynchronous suspension.
            if (this.active && this.context === c) this.sync()
          }).catch(() => {})
        }
      }
      if (fade) this.suspendTimer = window.setTimeout(suspend, 24)
      else suspend()
    } else {
      gain.setTargetAtTime(1, c.currentTime, .006)
      if (c.state !== 'running') void c.resume().catch(() => {})
    }
  }
}

export const sound = new Sound()
document.addEventListener('pointerdown', () => sound.unlock(), { passive: true })
document.addEventListener('visibilitychange', () => sound.sync())
window.addEventListener('pagehide', () => sound.pageHidden(true))
window.addEventListener('pageshow', () => sound.pageHidden(false))
