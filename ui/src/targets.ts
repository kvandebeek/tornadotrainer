import { model } from '@coderline/alphatab/core'
import type { Cue, Span, Study } from './score.ts'

export interface Choice {
  pitch?: number
  string: number
  fret: number
  finger?: number
  evidence?: string
  points: number[]
}
export interface Target {
  start: number
  end: number
  visit: number
  bar: number
  options: Choice[]
}

// Link continuation notes to the actual preceding visit, not to the
// alphaTab object identity shared by every trip through a repeat.
export function targets(study: Study, span: Span = [0, study.end]): Target[] {
  const result: Target[] = []
  const active = new Map<number, {note: model.Note, option: Choice, target: Target}>()
  for (const cue of study.cues) {
    if (cue.start >= span[1]) break
    const group: Target = {start: cue.start, end: cue.end, visit: cue.visit,
      bar: study.bars[cue.visit].index + 1, options: []}
    for (const n of cue.beat.notes) {
      const slide = n.slideOrigin?.slideOutType === model.SlideOutType.Legato
      const origin = n.isTieDestination ? n.tieOrigin : slide ? n.slideOrigin : undefined
      let target = group
      let option: Choice
      if (origin || n.isTieDestination) {
        const prior = active.get(n.string)
        if (!prior || prior.note !== origin || prior.target.end < cue.start) continue
        target = prior.target
        option = prior.option
        target.end = Math.max(target.end, cue.end)
      } else {
        option = {
          string: 7 - n.string, fret: n.fret, points: [],
          finger: cue.hint?.finger ?? (n.leftHandFinger >= 1 && n.leftHandFinger <= 4 ? n.leftHandFinger : undefined),
          evidence: cue.hint?.source ?? (n.leftHandFinger>=1 && n.leftHandFinger<=4 ? 'score' : undefined)
        }
        group.options.push(option)
      }
      if (!n.isDead && !n.isHarmonic && (!origin || option.pitch !== undefined)) {
        const steps = n.bendPoints?.map(p => n.realValue + p.value / 2)
          ?? (n.isTieDestination ? [] : [n.realValue])
        for (const step of steps)
          if (step !== option.points.at(-1)) option.points.push(step)
        option.pitch = option.points[0]
      }
      active.set(n.string, {note: n, target, option})
    }
    if (group.options.length && group.start >= span[0]) result.push(group)
  }
  for (const t of result) t.end = Math.min(t.end, span[1])
  return result
}

export function possibleFret(cue: Cue | undefined, heard: number | undefined) {
  const n = cue?.beat.notes[0]
  if (!n || cue?.beat.notes.length !== 1 || !n.string || !n.beat.voice.bar.staff.tuning[6 - n.string]
      || heard === undefined || n.isDead || n.isHarmonic) return
  const fret = Math.round(heard) - (n.realValue - n.fret)
  if (fret >= 0 && fret <= 24) return fret
}
