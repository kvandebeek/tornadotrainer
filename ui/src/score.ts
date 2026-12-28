import { importer, midi, model, Settings } from '@coderline/alphatab/core'

export const ticks = 960
export type Span = [number, number]
export interface Visit {
  index: number
  start: number
  end: number
  meter: Span
}
export interface Cue {
  start: number
  end: number
  visit: number
  beat: model.Beat
}
export interface Study {
  score: model.Score
  track: number
  choices: number[]
  bars: Visit[]
  cues: Cue[]
  end: number
  pickup: number
  tuning: string
}

export function pitchName(midiNote: number) {
  return ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][midiNote % 12]
    + (Math.floor(midiNote / 12) - 1)
}

export function pitchReading(hz?: number) {
  if (!hz || hz <= 0 || !Number.isFinite(hz)) return '—'
  const value = 69 + 12 * Math.log2(hz / 440)
  const closest = Math.round(value)
  const cents = Math.round((value - closest) * 100)
  return pitchName(closest) + '  ' + (cents > 0 ? '+' : '') + cents + '¢'
}

export function tuningName(notes: number[], capo: number) {
  if (!capo && notes.join() === '64,59,55,50,45,40') return 'E standard'
  return [...notes].reverse().map(pitchName).join(' ') + ' · Capo ' + capo
}

export function parseScore(data: Uint8Array, name: string) {
  return /\.(alphatex|tex)$/i.test(name)
    ? importer.ScoreLoader.loadAlphaTex(new TextDecoder().decode(data))
    : importer.ScoreLoader.loadScoreFromBytes(data)
}

export function readScore(data: Uint8Array, name: string) {
  return selectTrack(parseScore(data, name))
}

export function selectTrack(score: model.Score, track?: number): Study {
  const choices = score.tracks.filter(t => {
    const s = t.staves[0]
    return s && !s.isPercussion && s.tuning.length === 6 && s.bars.some(b =>
      b.voices[0]?.beats.some(e => e.notes.some(n => n.string > 0)))
  }).map(t => t.index)
  const selected = track ?? choices[0]
  if (!choices.includes(selected)) throw new Error('Choose a score with a fretted six-string guitar part.')
  const staff = score.tracks[selected].staves[0]
  // Use alphaTab's own playback order for repeats and alternate endings.
  // This in-memory lookup runs with the player disabled.
  const generator = new midi.MidiFileGenerator(score, new Settings(),
    new midi.AlphaSynthMidiFileHandler(new midi.MidiFile()))
  generator.generate()
  const cues: Cue[] = []
  const bars = generator.tickLookup.masterBars.map(({ masterBar: b, start, end }, visit): Visit => {
    for (const beat of staff.bars[b.index]?.voices[0]?.beats ?? []) {
      if (beat.playbackDuration <= 0) continue
      const tick = start + beat.playbackStart
      cues.push({ start: tick, end: Math.min(end, tick + beat.playbackDuration), visit, beat })
    }
    return { start, end, index: b.index, meter: [b.timeSignatureNumerator, b.timeSignatureDenominator] }
  })
  if (!bars.length || !cues.length) throw new Error('This part has no playable beats.')
  return {
    score, track: selected, choices, bars, cues, end: bars[bars.length - 1].end,
    pickup: score.masterBars[0].isAnacrusis ? bars[0].end : 0,
    tuning: tuningName(staff.tuning, staff.capo)
  }
}

export function at<T extends { start: number, end: number }>(items: T[], tick: number) {
  let lo = 0, hi = items.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (items[mid].start <= tick) lo = mid + 1
    else hi = mid
  }
  return lo && tick < items[lo - 1].end ? items[lo - 1] : undefined
}

export function hostTick(ppq: number, downbeat: number, pickup: number) {
  return Math.floor((ppq - downbeat) * ticks + 1e-7) + pickup
}

export function cycleTicks(range: Span | undefined, downbeat: number, pickup: number): Span | undefined {
  if (!range) return
  return [hostTick(range[0], downbeat, pickup), hostTick(range[1], downbeat, pickup)]
}

export function following(study: Study, cue: Cue, cycle?: Span) {
  const tick = cycle && cue.start < cycle[1] && cue.end >= cycle[1] ? cycle[0] : cue.end
  return at(study.cues, tick)
}

export type Marker = [string: number, fret: number, finger: number | '?']
export function marker(cue?: Cue): Marker | undefined {
  // Avoid guessing which note to fret on a chord or which finger a transcription omitted.
  if (!cue || cue.beat.notes.length !== 1) return
  const n = cue.beat.notes[0]
  if (n.isDead || n.string < 1 || n.string > 6 || n.fret < 0 || n.fret > 24) return
  const finger = n.isTieDestination && n.leftHandFinger < 1
    ? n.tieOrigin?.leftHandFinger : n.leftHandFinger
  return [6 - n.string, n.fret, n.fret === 0 ? 0 : finger && finger >= 1 && finger <= 4 ? finger : '?']
}

export function fingerLabel(m?: Marker) {
  if (!m) return '—'
  if (m[2] === '?') return 'Unknown'
  if (!m[2]) return 'Open'
  return m[2] + ' · ' + ['', 'Index', 'Middle', 'Ring', 'Little'][m[2]]
}
