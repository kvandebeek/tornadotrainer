import { at, ticks, type Span, type Study } from './score'
import type { Signal } from './judge'
import type { Position } from './position'

export type Change = 'none' | 'play' | 'stop' | 'seek' | 'wrap' | 'sync' | 'unavailable'
export interface Frame extends Position {
  change: Change
  sequence: number
  dropped: number
  generation?: number
  elapsed?: number
  rate?: number
  buffer?: number
  lost?: number
  notes?: Signal[]
}
type Receiver = (frame: Frame) => void
interface Backend {
  addEventListener(name: 'transport', receive: Receiver): unknown
  emitEvent(name: 'ready', data: object): void
}

export function connect(receive: Receiver, backend: Backend) {
  backend.addEventListener('transport', receive)
  backend.emitEvent('ready', {})
}

export interface Host extends Backend {
  addEventListener(name: 'transport', receive: Receiver): unknown
  addEventListener(name: 'history'|'preferences'|'tab'|'warning', receive: (data: any) => void): unknown
  emitEvent(name: 'ready'|'log'|'save'|'openTab', data: object): void
}

export function nativeHost() {
  const backend = (window as Window & { __JUCE__?: { backend: Host } }).__JUCE__?.backend
  if (!backend && !['http:', 'https:'].includes(location.protocol))
    throw new Error('The Audio Unit bridge did not start. Reopen the editor.')
  return backend
}

/** Silent development host. Time advances only on a call to update(). */
export class PracticeClock {
  private sequence = 0
  private last = 0
  private tick = 0
  private cycle?: Span
  playing = false
  bpm: number

  constructor(private study: Study, private receive: Receiver) {
    this.bpm = Math.max(30, Math.min(300, Math.round((study.score.tempo || 120) * 0.75)))
    this.cycle = [0, study.end]
  }

  private send(change: Change) {
    const base = { sequence: ++this.sequence, change, dropped: 0 }
    if (change === 'unavailable') return this.receive(base)
    const bar = at(this.study.bars, this.tick)
    this.receive({
      ...base, ppq: this.tick / ticks, playing: this.playing, bpm: this.bpm,
      barStart: bar && bar.start / ticks, barIndex: bar?.index, meter: bar?.meter,
      looping: !!this.cycle, cycle: this.cycle && [this.cycle[0] / ticks, this.cycle[1] / ticks]
    })
  }

  sync() { this.send('sync') }
  unavailable() { this.playing = false; this.send('unavailable') }

  play(now: number) {
    if (this.tick >= this.study.end) this.tick = this.cycle?.[0] ?? 0
    this.last = now
    this.playing = true
    this.send('play')
  }

  stop() { this.playing = false; this.send('stop') }

  seek(tick: number, now: number) {
    this.last = now
    this.tick = Math.max(0, Math.min(tick, this.study.end - 1))
    if (this.cycle && (this.tick < this.cycle[0] || this.tick >= this.cycle[1])) this.cycle = undefined
    this.send('seek')
  }

  loop(range: Span | undefined, now: number) {
    if (range && (range[0] < 0 || range[0] >= range[1] || range[1] > this.study.end))
      throw new Error('Invalid loop range')
    this.cycle = range
    if (range && (this.tick < range[0] || this.tick >= range[1])) this.seek(range[0], now)
    else this.sync()
  }

  tempo(bpm: number, now: number) {
    if (!Number.isFinite(bpm) || bpm < 30 || bpm > 300) return
    this.update(now)
    this.bpm = bpm
    this.sync()
  }

  update(now: number) {
    if (!this.playing) return
    this.tick += Math.max(0, now - this.last) * ticks * this.bpm / 60000
    this.last = now
    if (this.cycle && this.tick >= this.cycle[1]) {
      const [a, b] = this.cycle
      this.tick = a + (this.tick - a) % (b - a)
      this.send('wrap')
    } else if (this.tick >= this.study.end) {
      this.tick = this.study.end
      this.stop()
    } else this.send('none')
  }
}
