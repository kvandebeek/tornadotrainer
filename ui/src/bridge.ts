import { at, referenceAt, ticks, type Span, type Study } from './score'
import type { Signal } from './judge'
import type { Position } from './position'

export type Change = 'none' | 'play' | 'stop' | 'seek' | 'wrap' | 'sync' | 'unavailable'
export interface Frame extends Position {
  change: Change
  sequence: number
  dropped: number
  generation?: number
  elapsed?: number
  wall?: number
  // Absent for the browser clock. Null while the AU cannot measure speed.
  scale?: number | null
  rate?: number
  buffer?: number
  lost?: number
  notes?: Signal[]
  countUntil?: number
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
  private counting?: number
  ratio = .75
  private cycle?: Span
  playing = false
  bpm: number

  constructor(private study: Study, private receive: Receiver) {
    this.bpm = Math.max(30, Math.min(300, (study.score.tempo || 120) * 0.75))
    this.ratio = this.bpm/(study.score.tempo || 120)
    this.cycle = [0, study.end]
  }

  private send(change: Change, elapsed?:number) {
    const base = { sequence: ++this.sequence, change, dropped: 0 }
    if (change === 'unavailable') return this.receive(base)
    const bar = at(this.study.bars, this.tick)
    this.bpm=this.ratio*(referenceAt(this.study.tempos,this.counting??this.tick) ?? (this.study.score.tempo||120))
    this.receive({
      ...base, elapsed, countUntil:this.counting===undefined?undefined:this.counting/ticks, ppq: this.tick / ticks, playing: this.playing, bpm: this.bpm,
      barStart: bar && bar.start / ticks, barIndex: bar?.index, meter: bar?.meter,
      looping: !!this.cycle, cycle: this.cycle && [this.cycle[0] / ticks, this.cycle[1] / ticks]
    })
  }

  sync() { this.send('sync') }
  pulse(now: number) { if (this.playing) this.update(now); else this.send('none') }
  unavailable() { this.playing = false; this.send('unavailable') }

  play(now: number, count = 0) {
    if (this.tick >= this.study.end) this.tick = this.cycle?.[0] ?? 0
    this.counting = count ? this.tick : undefined
    this.tick -= count*ticks
    this.last = now
    this.playing = true
    this.send('play')
  }

  stop() {
    this.playing = false
    this.tick=this.counting??this.tick
    this.counting=undefined
    this.send('stop')
  }

  seek(tick: number, now: number) {
    this.last = now
    this.counting=undefined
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

  tempo(bpm: number, now: number, proportional = false) {
    const base=this.study.score.tempo || 120
    if (!Number.isFinite(bpm) || bpm <= 0 ||
        (!proportional && (bpm < Math.min(30,Math.floor(base*.25)) || bpm > Math.max(300,Math.ceil(base*1.2))))) return
    this.update(now)
    this.ratio = bpm/base
    this.sync()
  }

  update(now: number) {
    if (!this.playing) return
    if (!Number.isFinite(now) || now < this.last) return
    let remaining=now-this.last
    // Deliver exact tempo boundaries even when the display skips a frame.
    for (;;) {
      const next=this.counting ?? this.study.tempos.find(t=>t.tick>this.tick)?.tick
      if (next===undefined || next>=(this.cycle?.[1]??this.study.end)) break
      const gap=(next-this.tick)*60000/(ticks*this.bpm)
      if (gap>remaining) break
      remaining-=gap
      this.tick=next
      this.counting=undefined
      this.send('none',now-remaining)
    }
    this.tick += remaining * ticks * this.bpm / 60000
    this.last = now
    if (this.cycle && this.tick >= this.cycle[1]) {
      const [a, b] = this.cycle
      // Remainders are elapsed time, not ticks at the first bar's BPM.
      // A stalled display can skip a tempo change or many complete cycles.
      let extra=Math.max(0,(this.tick-b)*60000/(ticks*this.bpm))
      const spans=[{tick:a,bpm:referenceAt(this.study.tempos,a) ?? (this.study.score.tempo||120)},
        ...this.study.tempos.filter(t=>t.tick>a && t.tick<b)]
      const lengths=spans.map((s,i)=>((spans[i+1]?.tick ?? b)-s.tick)*60000/(ticks*s.bpm*this.ratio))
      const duration=lengths.reduce((sum,n)=>sum+n,0)
      const skipped=extra+1e-8>=duration
      if (skipped) extra=(extra+1e-8)%duration
      this.tick=a
      // An unobserved whole pass cannot earn credit. Seek directly to the
      // current point, without replaying previous clicks or attacks.
      const split=!skipped && (extra>50 || extra+1e-8>=lengths[0])
      if (split) this.send('wrap',now-extra)
      let segment=0
      while (segment+1<spans.length && extra+1e-8>=lengths[segment]) {
        extra=Math.max(0,extra-lengths[segment++])
        this.tick=spans[segment].tick
        if (!skipped) this.send('none',now-extra)
      }
      this.tick+=extra*ticks*spans[segment].bpm*this.ratio/60000
      this.send(skipped ? 'seek' : split ? 'none' : 'wrap')
    } else if (this.tick >= this.study.end) {
      this.tick = this.study.end
      this.stop()
    } else this.send('none')
  }
}
