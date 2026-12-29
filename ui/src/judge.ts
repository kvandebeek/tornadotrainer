import type { Target } from './targets.ts'

export interface Measurement { ms: number, pitch?: number }
export interface Attack extends Measurement { id: number, updates: Measurement[], off?: number }
export interface Signal { id: number, ms: number, hz?: number, kind: 'on' | 'pitch' | 'off' }
export type Failure = 'sharp' | 'flat' | 'incomplete'
export interface Mark {
  target: Target
  state: 'pending' | 'hit' | 'wrong' | 'missed'
  heard?: number
  error?: number
  failure?: Failure
}
export interface Result { marks: Mark[], extras: Attack[] }
export type TimeAt = (tick: number) => number

export class Performance {
  readonly attacks = new Map<number, Attack>()
  add(signal: Signal, offset: number, concert: number) {
    const {id, hz, kind} = signal
    const ms = signal.ms - offset
    const pitch = hz && hz > 0 ? 69 + 12 * Math.log2(hz / concert) : undefined
    const a = this.attacks.get(id)
    if (kind === 'on') {
      if (!a) this.attacks.set(id, {id, ms, pitch, updates: []})
    } else if (a && a.off === undefined && ms >= a.ms) {
      if (kind === 'off') a.off = ms
      else if (ms > (a.updates.at(-1)?.ms ?? a.ms)) a.updates.push({ms, pitch})
    }
  }
}

const close = (x: number | undefined, y: number, tol: number) =>
  x !== undefined && Math.abs(x - y) <= tol + 1e-8

// The onset has been confirmed by the segmenter. Require at least 10 ms
// of consecutive observations on subsequent plateaux, never a crossing.
export function gesture(points: number[], attack: Attack, until: number, tolerance = .3): Failure | undefined {
  if (points.length < 2) return
  const side = (p: number | undefined, ref: number) =>
    p === undefined ? 'incomplete' : p < ref ? 'flat' : 'sharp'
  if (!close(attack.pitch, points[0], tolerance)) return side(attack.pitch, points[0])
  let i = 1, since: number | undefined, closest: number | undefined
  let last: number | undefined
  for (const {ms, pitch} of attack.updates) {
    if (ms >= until || ms >= (attack.off ?? Infinity)) break
    // The detector can omit low-confidence hops. Two isolated crossings
    // separated by more than four 5 ms hops are not a sustained pitch.
    if (last!==undefined && ms-last>20+1e-8) since=undefined
    last=ms
    if (pitch === undefined) { since = undefined; continue }
    const wanted = points[i]
    if (closest === undefined || Math.abs(pitch - wanted) < Math.abs(closest - wanted)) closest = pitch
    if (!close(pitch, wanted, tolerance)) { since = undefined; continue }
    since ??= ms
    if (ms - since >= 10 - 1e-8) {
      if (++i === points.length) return
      closest = since = undefined
    }
  }
  return closest === undefined || close(closest, points[i], tolerance) || close(closest, points[i - 1], tolerance)
    ? 'incomplete' : side(closest, points[i])
}

export function timing(ms: number, threshold: number) {
  return Math.abs(ms) <= threshold ? '•' : ms < 0 ? '‹' : '›'
}

// Re-evaluate the open pass as its audio watermark advances. No timers or
// UI frame counts participate. Windows are disjoint and half open.
export function judge(expected: Target[], events: Iterable<Attack>, atMs: TimeAt,
                      start: number, end: number, watermark: number, cap = 80): Result {
  const unique = new Map<number, Attack>()
  for (const a of events)
    if (a.ms >= start && a.ms < end && !unique.has(a.id)) unique.set(a.id, a)
  const played = Array.from(unique.values()).sort((a,b) => a.ms - b.ms || a.id - b.id)
  const times = expected.map(t => atMs(t.start))
  const extras: Attack[] = []
  let j = 0
  const marks = expected.map((target, i): Mark => {
    const time = times[i]
    const radius = Math.min(cap, (time - (times[i-1] ?? -Infinity)) / 2, ((times[i+1] ?? Infinity) - time) / 2)
    const left = Math.max(start, time - radius), right = Math.min(end, time + radius)
    while (j < played.length && played[j].ms < Math.min(left, watermark)) extras.push(played[j++])
    const candidates = []
    while (j < played.length && played[j].ms < right) candidates.push(played[j++])
    if (watermark < right) return {target, state: 'pending'}
    if (!candidates.length) return {target, state: 'missed'}
    const choice = (a: Attack) => target.options.find(o => o.pitch !== undefined && close(a.pitch, o.pitch, .5))
      ?? target.options.find(o => o.pitch === undefined)
    candidates.sort((a,b) => Number(!!choice(b)) - Number(!!choice(a))
      || Math.abs(a.ms - time) - Math.abs(b.ms - time) || a.ms - b.ms)
    const [attack, ...spare] = candidates
    extras.push(...spare)
    const match = choice(attack)
    const mark: Mark = {target, state: match ? 'hit' : 'wrong', heard: attack.pitch, error: attack.ms - time}
    if (match && match.points.length > 1) {
      const next = played[played.indexOf(attack) + 1]
      const until = Math.min(atMs(target.end), end, next?.ms ?? Infinity, attack.off ?? Infinity)
      if (watermark < until) return {target, state: 'pending'}
      mark.failure = gesture(match.points, attack, until)
      if (mark.failure) mark.state = 'wrong'
    }
    return mark
  })
  while (j < played.length && played[j].ms < watermark) extras.push(played[j++])
  return {marks, extras: extras.sort((a,b) => a.ms - b.ms)}
}
