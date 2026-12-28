import type { Span, Study } from './score.ts'
import type { Result, TimeAt } from './judge.ts'

export interface Setup { revision: string, track: number, concert: number, offset: number, device: string }
export interface Counts { hit: number, wrong: number, missed: number, extras: number }
export interface Entry extends Setup, Counts {
  id: string
  date: string
  group: string
  range: Span
  speed: number
  accuracy: number
  clean: boolean
  timingOnly: number
  grouped: number
  bars: (Counts & {visit: number, bar: number})[]
}

// Ranges are in unfolded ticks, so the two visits to bar one have distinct keys.
export function group(s: Setup, range: Span) {
  return JSON.stringify([1,s.revision,s.track,...range,s.concert,s.offset,s.device])
}

export function summarize(study: Study, setup: Setup, range: Span, result: Result,
                          atMs: TimeAt, speed: number, id: string, date: string): Entry {
  const {marks, extras} = result
  if (!marks.length || marks.some(m => m.state === 'pending') || !(speed > 0) || !Number.isFinite(speed))
    throw Error('Incomplete or unscored pass')
  const rows = new Map<number, Entry['bars'][number]>()
  const total = {hit:0,wrong:0,missed:0,extras:extras.length}
  let timingOnly = 0, grouped = 0
  study.bars.forEach((b, visit) => {
    if (b.end > range[0] && b.start < range[1])
      rows.set(visit, {visit,bar:b.index+1,hit:0,wrong:0,missed:0,extras:0})
  })
  for (const {state,target} of marks) {
    if (state === 'pending') continue
    total[state]++
    rows.get(target.visit)![state]++
    if (target.options.every(o=>o.pitch === undefined)) timingOnly++
    if (target.options.length > 1) grouped++
  }
  const bars = Array.from(rows.values())
  for (const a of extras) {
    const row = bars.find(b => a.ms < atMs(study.bars[b.visit].end))
    if (row) row.extras++
  }
  return {...setup,...total, id, date, range, speed, bars, timingOnly, grouped, group:group(setup,range),
    accuracy: total.hit / marks.length, clean: total.hit === marks.length && !extras.length}
}

export function ladder(log: Entry[], key: string) {
  const entries = log.filter(e=>e.group === key)
  let best = 0
  const steps = Array.from({length:11}, (_,i) => ({speed:50+i*5, streak:0, cleared:''}))
  for (const entry of entries) {
    if (entry.clean) best = Math.max(best,entry.speed)
    for (const step of steps) {
      if (step.cleared) continue
      step.streak = entry.clean && entry.speed >= step.speed ? step.streak+1 : 0
      if (step.streak === 3) step.cleared = entry.date
    }
  }
  return {best, steps, next:steps.find(s=>!s.cleared), mastered:steps[10].cleared, recent:entries.slice(-5).reverse()}
}

export function calibration(clicks: number[], onsets: number[]) {
  if (clicks.length !== 8 || onsets.length !== 8) return
  const errors = [...onsets].sort((a,b)=>a-b).map((t,i)=>t-clicks[i])
  if (errors.some((d,i)=> !Number.isFinite(d) || Math.abs(d) > 200 ||
      clicks.some((other,j) => i !== j && Math.abs(clicks[i]+d-other) <= Math.abs(d)))) return
  errors.sort((a,b)=>a-b)
  return {median:Math.round((errors[3]+errors[4])/2), spread:Math.round(errors[7]-errors[0])}
}
