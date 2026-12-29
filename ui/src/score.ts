import { importer, midi, model, Settings } from '@coderline/alphatab/core'

export const ticks = 960
export type Span = [number, number]
export interface Visit {
  index: number
  start: number
  end: number
  meter: Span
}
export interface ChoiceHint {
  finger: number
  source: 'verified' | 'suggested'
}
export interface Cue {
  hint?: ChoiceHint
  start: number
  end: number
  visit: number
  beat: model.Beat
}
export interface Tempo { tick: number, bpm: number }
export interface Study {
  tempos: Tempo[]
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

export function pitchReading(hz?: number, concert = 440) {
  if (!hz || hz <= 0 || !Number.isFinite(hz)) return '—'
  const value = 69 + 12 * Math.log2(hz / concert)
  const closest = Math.round(value)
  const cents = Math.round((value - closest) * 100)
  return pitchName(closest) + '  ' + (cents > 0 ? '+' : '') + cents + '¢'
}

export function tuningName(notes: number[], capo: number) {
  if (!capo && notes.join() === '64,59,55,50,45,40') return 'E standard'
  return [...notes].reverse().map(pitchName).join(' ') + ' · Capo ' + capo
}

// alphaTab synthesizes a 120 BPM default for text imports without tempo.
// Keep these playable but never treat that default as a reference speed.
const noTempo = new WeakSet<model.Score>()
export function parseScore(data: Uint8Array, name: string) {
  const tex = /\.(alphatex|tex)$/i.test(name)
  const xml = /\.(musicxml|xml)$/i.test(name)
  const text = tex || xml ? new TextDecoder().decode(data) : ''
  const score = tex ? importer.ScoreLoader.loadAlphaTex(text) : importer.ScoreLoader.loadScoreFromBytes(data)
  if ((tex && !/\\tempo\s+[1-9]\d*/i.test(text)) ||
      (xml && !/(?:<sound\b[^>]*\btempo\s*=|<per-minute>)/i.test(text))) noTempo.add(score)
  return score
}

function generate(score: model.Score) {
  const file = new midi.MidiFile()
  file.format = midi.MidiFileFormat.MultiTrack
  const generator = new midi.MidiFileGenerator(score, new Settings(), new midi.AlphaSynthMidiFileHandler(file, true))
  generator.generate()
  return { file, order: generator.tickLookup.masterBars }
}

export function exportMidi(score: model.Score) {
  return generate(score).file.toBinary()
}

export function referenceAt(tempos: Tempo[], tick: number) {
  const bpm = tempos.findLast(t => t.tick <= tick)?.bpm
  return bpm && Number.isFinite(bpm) && bpm > 0 ? bpm : undefined
}

export function speedAt(tempos: Tempo[], tick: number, bpm?: number) {
  const ref = referenceAt(tempos, tick)
  return ref && bpm && bpm > 0 && Number.isFinite(bpm) ? 100 * bpm / ref : undefined
}

export function selection(study: Study, first: number, last: number): Span {
  if (!study.bars[first] || !study.bars[last] || last < first)
    throw new Error('Choose a first and last bar in playback order.')
  return [study.bars[first].start, study.bars[last].end]
}

export function intersection(solo: Span, cycle?: Span): Span | undefined {
  if (!cycle) return solo
  const start = Math.max(solo[0], cycle[0])
  const end = Math.min(solo[1], cycle[1])
  if (end > start) return [start, end]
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
  const { order } = generate(score)
  const cues: Cue[] = []
  const tempos: Tempo[] = []
  const bars = order.map(({ masterBar: b, start, end, tempoChanges }, visit): Visit => {
    if (!noTempo.has(score)) for (const { tick, tempo } of tempoChanges) {
      if (tempos.at(-1)?.bpm !== tempo) tempos.push({ tick, bpm: tempo })
    }
    for (const beat of staff.bars[b.index]?.voices[0]?.beats ?? []) {
      if (beat.playbackDuration <= 0) continue
      const tick = start + beat.playbackStart
      cues.push({ start: tick, end: Math.min(end, tick + beat.playbackDuration), visit, beat })
    }
    return { start, end, index: b.index, meter: [b.timeSignatureNumerator, b.timeSignatureDenominator] }
  })
  if (!bars.length || !cues.length) throw new Error('This part has no playable beats.')
  return {
    score, track: selected, choices, bars, tempos, cues, end: bars[bars.length - 1].end,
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

export function hintKey(study:Study,cue:Cue) {
  const n=cue.beat.notes[0]
  return [study.track, cue.visit, cue.start, n?.string, n?.fret].join('/')
}

export function applyHints(study:Study, revision:string,
                           saved:Record<string,Record<string,ChoiceHint>> | undefined) {
  for (const cue of study.cues) {
    const hint=saved?.[revision]?.[hintKey(study,cue)]
    cue.hint=undefined
    const n=cue.beat.notes[0]
    if (cue.beat.notes.length!==1 || !n || n.isDead || n.fret<=0 || n.isTieDestination) continue
    const supplied=n.leftHandFinger>=1 && n.leftHandFinger<=4
    if (hint && Number.isInteger(hint.finger) && hint.finger>=1 && hint.finger<=4
        && (hint.source==='verified' || (!supplied && hint.source==='suggested'))) cue.hint=hint
  }
  // Carry the current occurrence's override through an entire chain of
  // ties. A repeat can reuse the same note object with different guidance.
  const played = new Map<model.Note,Cue>()
  for (const cue of study.cues) {
    const n=cue.beat.notes[0]
    if (!n) continue
    if (n.isTieDestination && n.tieOrigin) cue.hint=played.get(n.tieOrigin)?.hint
    played.set(n,cue)
  }
}

export type Marker = [string: number, fret: number, finger: number | '?']
export function marker(cue?: Cue): Marker | undefined {
  // Avoid guessing which note to fret on a chord or which finger a transcription omitted.
  if (!cue || cue.beat.notes.length !== 1) return
  const n = cue.beat.notes[0]
  if (n.isDead || n.string < 1 || n.string > 6 || n.fret < 0 || n.fret > 24) return
  let source = n
  if (source.isTieDestination && !cue.hint) {
    const visited = new Set<model.Note>()
    while (source.leftHandFinger < 1 && source.tieOrigin && !visited.has(source)) {
      visited.add(source)
      source = source.tieOrigin
    }
  }
  const finger = cue.hint?.finger ?? source.leftHandFinger
  return [6 - n.string, n.fret, n.fret === 0 ? 0 : finger && finger >= 1 && finger <= 4 ? finger : '?']
}

export function fingerLabel(m?: Marker) {
  if (!m) return '—'
  if (m[2] === '?') return 'Unknown'
  if (!m[2]) return 'Open'
  return m[2] + ' · ' + ['', 'Index', 'Middle', 'Ring', 'Little'][m[2]]
}

// An articulation on a continuation can change even when no new attack
// is expected. Keep it separate from the suggested fretting finger.
export function technique(cue?: Cue) {
  if (!cue || cue.beat.notes.length!==1) return ''
  const note=cue.beat.notes[0]
  if (note.isDead) return 'Dead note · Timing only'
  const parts:string[]=[]
  if (note.isTieDestination) parts.push('Hold')
  if (note.isHarmonic) {
    const type=model.HarmonicType[note.harmonicType]
    parts.push((type==='Tap'?'Tapped':type)+' harmonic')
  }
  if (note.bendPoints?.length) {
    const points=note.bendPoints.map(p=>p.value)
    const release=points.some((v,i)=>i>0 && v<points[i-1])
    const rising=points.some((v,i)=>i>0 && v>points[i-1])
    if (points[0]>0 && !note.isTieDestination) parts.push(release?'Pre-bend and release':'Pre-bend')
    else if (rising) parts.push(release?'Bend and release':'Bend')
    else if (release) parts.push('Release')
  } else if (note.slideOutType) parts.push('Slide')
  else if (note.slideOrigin) parts.push('Slide destination')
  else if (note.isLeftHandTapped || cue.beat.tap) parts.push('Tap')
  else if (note.isHammerPullDestination)
    parts.push((note.hammerPullOrigin?.fret ?? 0)>note.fret?'Pull-off':'Hammer-on')
  else if (note.isHammerPullOrigin)
    parts.push((note.hammerPullDestination?.fret ?? 0)>note.fret?'Hammer-on':'Pull-off')
  if (note.isPalmMute) parts.push('Palm mute')
  if (note.vibrato || cue.beat.vibrato) parts.push('Vibrato')
  if (note.isHarmonic) parts.push('Timing only')
  return parts.join(' · ') || 'Pick'
}
