import type { Frame } from './bridge'
import { judge, Performance, type Result, type TimeAt } from './judge.ts'
import { summarize, type Entry, type Setup } from './progress.ts'
import { intersection, speedAt, ticks, type Span, type Study } from './score.ts'
import { targets, type Target } from './targets.ts'

interface Segment { tick: number, ms: number, bpm: number, scale?: number }
export const elapsedAt = (s: Segment, tick: number) => s.ms + (tick - s.tick) * 60000 / (ticks * s.bpm)
export function timeline(segments: Segment[]): TimeAt {
  return tick => elapsedAt(segments.findLast(s => s.tick <= tick) ?? segments[0], tick)
}

interface Attempt {
  range: Span
  initialScale: number | null
  interrupted?: boolean
  map: Segment[]
  expected: Target[]
  start: number
  end?: number
}
export interface Snapshot { result: Result, atMs: TimeAt, start: number, end: number }

// One continuous device clock spans both sides of each musical loop. Pending
// passes stay separate until the detector has processed their final window.
export class Session {
  private study: Study
  private setup: Setup
  private solo: Span
  private prior?: Frame
  private playing?: Attempt
  private pending: Attempt[] = []
  private performance = new Performance()
  private lastPass?: Snapshot
  private counter = 0
  private prefix = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
  status = 'Ready · start at the first bar'
  display?: Snapshot

  constructor(study: Study, solo: Span, setup: Setup) {
    this.study = study
    this.solo = solo
    this.setup = setup
  }

  cancel(reason: string) {
    this.status = reason
    this.playing = this.display = this.prior = this.lastPass = undefined
    this.pending = []
    this.performance = new Performance()
  }

  private evaluate(a: Attempt, watermark: number): Snapshot {
    const atMs = timeline(a.map)
    const end = a.end ?? atMs(a.range[1])
    const result = judge(a.expected, this.performance.attacks.values(), atMs, a.start, end, watermark)
    return {result, atMs, start:a.start, end}
  }

  private finish(a: Attempt): Entry | undefined {
    const snap = this.evaluate(a,Infinity)
    this.lastPass=snap
    if (!this.playing) this.display = snap
    if (a.initialScale === null || a.interrupted) {
      if (!this.playing) this.status = 'Unscored · playback speed uncertain'
      return
    }
    // Split each host segment at every reference change it straddles.
    let speed = Infinity
    for (let i=0; i<a.map.length; i++) {
      const segment = a.map[i]
      const until = a.map[i+1]?.tick ?? a.range[1]
      const points = [segment.tick, ...this.study.tempos.filter(t=>t.tick>segment.tick && t.tick<until).map(t=>t.tick)]
      const effective = segment.bpm * (segment.scale ?? a.initialScale)
      for (const point of points)
        speed = Math.min(speed,speedAt(this.study.tempos,point,effective) ?? 0)
    }
    if (!speed || !Number.isFinite(speed)) { this.status = 'Unscored · no reference tempo'; return }
    const entry = summarize(this.study,this.setup,a.range,snap.result,snap.atMs,speed,
      this.prefix + '-' + (++this.counter),new Date().toISOString())
    if (!this.playing) this.status = entry.clean ? 'Clean pass' : 'Pass complete'
    return entry
  }

  push(frame: Frame, tick: number, cycle?: Span): Entry[] {
    const old = this.prior
    const entries: Entry[] = []
    const {elapsed:ms, bpm, change, playing} = frame
    if (old && frame.sequence <= old.sequence && old.generation === frame.generation) return []
    if (ms === undefined || !bpm || frame.ppq === undefined || change === 'unavailable'
        || playing === undefined || (frame.looping && !cycle)) {
      this.cancel('Unscored · waiting for the host clock')
      return []
    }
    const range = intersection(this.solo,cycle)
    if (!range) { this.cancel('Cycle outside solo'); return [] }
    const lost = old && (frame.dropped !== old.dropped || frame.lost !== old.lost ||
      frame.generation !== old.generation || ms < old.elapsed!)
    const reset = lost || change === 'seek' || old && old.cycle?.join() !== frame.cycle?.join()
    if (reset) {
      this.cancel(lost ? 'Unscored · input or clock interrupted' : 'Unscored · position or cycle changed')
      this.prior = frame
      return []
    }
    for (const signal of frame.notes ?? []) this.performance.add(signal,this.setup.offset,this.setup.concert)
    const here = {tick,ms,bpm}
    const wrap = change === 'wrap'
    const current = this.playing
    if (current) {
      if (wrap || tick >= range[1] || !playing) {
        const end = timeline(current.map)(range[1])
        if (ms + 2 >= end) {
          current.end = end
          this.pending.push(current)
          this.status = 'Finishing pass…'
        } else {
          this.status = this.lastPass ? 'Loop stopped · showing last full pass' : 'Unscored · stopped before the end'
          this.display = this.lastPass
        }
        this.playing = undefined
      } else {
        if (current.map.at(-1)!.bpm !== bpm) current.map.push(here)
        // The first stable measurement covers the initial warm-up. Never
        // borrow a reading from the next cycle, or combine a low project
        // tempo with a slowdown from a different tempo segment.
        if (frame.scale === null && current.initialScale !== null) current.interrupted = true
        if (typeof frame.scale === 'number') {
          current.initialScale ??= frame.scale
          const segment = current.map.at(-1)!
          segment.scale = Math.min(segment.scale ?? Infinity,frame.scale)
        }
      }
    }

    const oldTick = old?.ppq === undefined ? undefined : tick - (frame.ppq - old.ppq)*ticks
    const crossed = old?.playing && oldTick !== undefined && oldTick < range[0] && tick >= range[0]
    const boundary = (wrap || change === 'play') && Math.abs(tick-range[0]) <= (wrap ? ticks*bpm/60000*50 : 1)
    if (!this.playing && playing && tick < range[1] && (boundary || crossed)) {
      const expected = targets(this.study,range)
      if (!expected.length) this.status = 'Unscored · no attacks in range'
      else {
        const start = elapsedAt(here,range[0])
        this.playing = {range,expected,start,initialScale:frame.scale===undefined?1:frame.scale,
          map:[{tick:range[0],ms:start,bpm,scale:frame.scale??undefined}]}
        this.status = 'Listening'
        this.display = undefined
      }
    } else if (!this.playing && playing && (change === 'play' || change === 'sync' || wrap))
      this.status = tick < range[0] ? 'Lead-in' : 'Unscored · start at the range boundary'

    // Maximum confirmation delay 45 ms. A positive offset can move a
    // later detection into this iteration, so wait that much longer too.
    const watermark = ms - 50 - Math.max(0,this.setup.offset)
    while (this.pending.length && watermark >= this.pending[0].end!) {
      const entry = this.finish(this.pending.shift()!)
      if (entry) entries.push(entry)
    }
    if (this.playing) this.display = this.evaluate(this.playing,watermark)
    const keep = this.pending[0]?.start ?? this.playing?.start ?? ms - 500
    for (const [id,attack] of this.performance.attacks)
      if (attack.ms < keep - 1) this.performance.attacks.delete(id)
    this.prior = frame
    return entries
  }
}
