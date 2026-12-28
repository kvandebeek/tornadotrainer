import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { parseScore } from '../ui/src/score.ts'

const key = JSON.stringify

function passage(spec) {
  const match = /^(.+):([1-9]\d*):([1-9]\d*)(?:-([1-9]\d*))?$/.exec(spec)
  if (!match) throw new Error('Use file:track:first-last with one-based track and bar numbers.')
  const [, file, number, from, to = from] = match
  const score = parseScore(readFileSync(file), file)
  const staff = score.tracks[Number(number) - 1]?.staves[0]
  if (!staff || staff.isPercussion || !staff.tuning.length)
    throw new Error(basename(file) + ' has no fretted track ' + number)
  if (+from > +to || +to > staff.bars.length)
    throw new Error(basename(file) + ' has an invalid or missing bar in ' + from + '-' + to)

  return {
    name: basename(file), first: +from,
    bars: staff.bars.slice(+from - 1, +to).map(bar => {
      const b = bar.masterBar
      const events = []
      const byNote = new Map()
      for (const voice of bar.voices) for (const beat of voice.beats) for (const n of beat.notes) {
        const previous = n.isTieDestination && byNote.get(n.tieOrigin)
        // Different engravings split the same sustained note differently.
        // Keep a continuation from an earlier bar as a continuation, and
        // preserve any pitch movement or new articulation along the tie.
        const effect = [n.isHammerPullOrigin, n.slideInType, n.slideOutType, n.harmonicType,
          n.vibrato, n.bendPoints?.map(p => [p.offset, p.value])]
        const technique = effect.some(Boolean) ? [[beat.playbackStart, ...effect]] : []
        if (previous && previous.time[0] + previous.time[1] === beat.playbackStart) {
          previous.time[1] += beat.playbackDuration
          previous.technique.push(...technique)
          byNote.set(n, previous)
        } else {
          const event = {
            time: [beat.playbackStart, beat.playbackDuration, n.isTieDestination],
            pitch: n.isDead ? 'x' : n.realValue,
            fingering: [n.string, n.fret, n.leftHandFinger],
            technique
          }
          events.push(event)
          byNote.set(n, event)
        }
      }
      const sorted = fn => events.map(e => key(fn(e))).sort()
      return {
        structure: key([b.timeSignatureNumerator, b.timeSignatureDenominator, b.calculateDuration(),
          b.isAnacrusis, b.isRepeatStart, b.repeatCount, b.alternateEndings]),
        rhythm: key(sorted(e => e.time)),
        pitch: key(sorted(e => [e.time, e.pitch])),
        fingering: key(sorted(e => [e.time, e.pitch, e.fingering])),
        technique: key(sorted(e => [e.time, e.pitch, e.technique])),
        events
      }
    })
  }
}

function compare(base, other) {
  console.log(base.name + ' vs ' + other.name)
  if (base.bars.length !== other.bars.length) {
    console.log('Unaligned — different bar counts (' + base.bars.length + ' and ' + other.bars.length + ')')
    return true
  }
  const lines = []
  for (let i = 0; i < base.bars.length; i++) {
    const a = base.bars[i], b = other.bars[i]
    const label = 'Bars ' + (base.first + i) + ' / ' + (other.first + i)
    if (a.structure !== b.structure) {
      console.log(label + ' — Unaligned meter, pickup, length or repeat structure. Comparison stopped.')
      return true
    }
    const changes = []
    if (a.rhythm !== b.rhythm) {
      changes.push('rhythm')
      // Compare ordered pitches independently of shifted onsets and durations.
      const contour = bar => key([...bar.events].sort((x, y) =>
        x.time[0] - y.time[0] || String(x.pitch).localeCompare(String(y.pitch))).map(e => e.pitch))
      if (contour(a) !== contour(b)) changes.push('pitch sequence')
    } else if (a.pitch !== b.pitch) changes.push('pitch')
    else {
      if (a.fingering !== b.fingering) changes.push('fingering')
      if (a.technique !== b.technique) changes.push('technique')
    }
    if (changes.length) lines.push(label + ' — ' + changes.join(', '))
  }
  console.log(lines.join('\n') || 'No differences in the compared fields.')
  return lines.length > 0
}

try {
  const specs = process.argv.slice(2)
  if (specs.length < 2) throw new Error('Usage: tools/tab-diff file:track:bars file:track:bars […]')
  const [base, ...others] = specs.map(passage)
  for (const other of others) if (compare(base, other)) process.exitCode = 1
} catch (error) {
  console.error(error.message)
  process.exitCode = 2
}
