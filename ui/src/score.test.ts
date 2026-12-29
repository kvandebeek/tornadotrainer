import { exporter, Settings } from "@coderline/alphatab/core"
import { expect, test } from 'vitest'
import exercise from '../../fixtures/lick.alphatex?raw'
import { at, cycleTicks, fingerLabel, following, hostTick, marker, technique, pitchReading, readScore, selectTrack, tuningName } from './score'

const read = (text: string) => readScore(new TextEncoder().encode(text), 'study.alphatex')
const study = read(exercise)

test('exercise preserves string order, human finger numbers and techniques', () => {
  const { cues } = study
  expect(study.end).toBe(16 * 960)
  expect(cues).toHaveLength(32)
  expect(marker(cues[0])).toEqual([4, 5, 1])
  expect(marker(cues[6])).toEqual([1, 8, 4])
  expect(marker(cues[22])).toEqual([0, 10, 2])
  expect(cues[1].beat.notes[0].isHammerPullOrigin).toBe(true)
  expect(cues[17].beat.notes[0].slideOutType).toBeGreaterThan(0)
  expect(cues[20].beat.notes[0].bendPoints?.map(p => p.value)).toEqual([0, 4, 4, 0])
  expect(cues[30].beat.notes[0].isTieDestination).toBe(false)
  expect(cues[31].beat.notes[0].isTieDestination).toBe(true)
  expect(marker(cues[31])).toEqual(marker(cues[30]))
})

test('open, unknown, independent finger hints at the same fret, 24th fret and chords', () => {
  const { cues } = read(':8 0.1 3.2 5.3{lf 2} 5.3{lf 4} 24.1{lf 5} (5.3 7.2) r r')
  expect(cues.map(c => fingerLabel(marker(c))))
    .toEqual(['Open', 'Unknown', '1 · Index', '3 · Ring', '4 · Little', '—', '—', '—'])
  expect(marker(cues[4])).toEqual([0, 24, 4])
})

test('host mapping excludes the lead-in and end and respects a pickup and meter change', () => {
  const s = read(String.raw`\ts 4 4 \ac :4 0.1 | \ts 3 4 :4 2.1 3.1 4.1 |`)
  const cueAt = (ppq: number) => at(s.cues, hostTick(ppq, 8, s.pickup))
  expect(s.pickup).toBe(960)
  expect(cueAt(6.999)).toBeUndefined()
  expect(cueAt(7)).toBe(s.cues[0])
  expect(cueAt(8)).toBe(s.cues[1])
  expect(cueAt(11)).toBeUndefined()
  expect(s.bars[1].meter).toEqual([3, 4])
})

test('repeat occurrences and alternate endings use distinct playback ticks', () => {
  const s = read(String.raw`\ro :1 1.1 | \ae 1 \rc 2 2.1 | \ae 2 3.1 |`)
  expect(s.bars.map(b => b.index)).toEqual([0, 1, 0, 2])
  expect(at(s.cues, 7680)?.beat).toBe(s.cues[0].beat)
  expect(at(s.cues, 7680)?.visit).toBe(2)
})

test('cycle boundary is half open and the next finger anticipates the wrap', () => {
  const range = cycleTicks([6, 10], 2, 0)
  expect(range).toEqual([3840, 7680])
  expect(following(study, study.cues[15], range)).toBe(study.cues[8])
  expect(following(study, study.cues[15])).toBe(study.cues[16])
  expect(following(study, study.cues[31])).toBeUndefined()
  expect(at(study.cues, 3840)).toBe(study.cues[8])
})

test('warn about nonstandard tuning and reject missing tracks and invalid files', () => {
  expect(study.tuning).toBe('E standard')
  expect(tuningName([64, 59, 55, 50, 45, 38], 1)).toBe('D2 A2 D3 G3 B3 E4 · Capo 1')
  expect(() => selectTrack(study.score, 55)).toThrow()
  expect(() => readScore(new Uint8Array([0, 1, 2]), 'invalid.gp5')).toThrow()
})

test('detected pitch uses concert A and clears on unavailable input', () => {
  expect(pitchReading(440)).toBe('A4  0¢')
  expect(pitchReading(440 * 2 ** (17 / 1200))).toBe('A4  +17¢')
  expect(pitchReading(82.4069)).toBe('E2  0¢')
  expect(pitchReading()).toBe('—')
})

test('detected pitch names the nearest note with signed cents across the fretboard', () => {
  const off = (cents: number, hz = 440) => hz * 2 ** (cents / 1200)
  expect(pitchReading(off(-17))).toBe('A4  -17¢')
  expect(pitchReading(off(-.3))).toBe('A4  0¢')
  expect(pitchReading(off(49))).toBe('A4  +49¢')
  expect(pitchReading(off(51))).toBe('A♯4  -49¢')
  expect(pitchReading(185)).toBe('F♯3  0¢')
  expect(pitchReading(246.9417)).toBe('B3  0¢')
  expect(pitchReading(261.6256)).toBe('C4  0¢')
  expect(pitchReading(1318.51)).toBe('E6  0¢')
  expect(pitchReading(432, 432)).toBe('A4  0¢')
  expect(pitchReading(440, 432)).toBe('A4  +32¢')
  for (const invalid of [0, -440, NaN, Infinity]) expect(pitchReading(invalid)).toBe('—')
})

test('the original study opens from Guitar Pro 7 bytes', () => {
  const bytes = new exporter.Gp7Exporter().export(study.score, new Settings())
  const guitarPro = readScore(bytes, 'study.gp')
  expect(guitarPro.bars).toHaveLength(4)
  expect(guitarPro.cues).toHaveLength(32)
  expect(marker(guitarPro.cues[6])).toEqual([1, 8, 4])
})

test('a MusicXML staff with six tuned strings supplies the written fret', () => {
  const strings = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(([step, octave], index) =>
    '<staff-tuning line="' + (index + 1) + '"><tuning-step>' + step + '</tuning-step>' +
    '<tuning-octave>' + octave + '</tuning-octave></staff-tuning>').join('')
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <score-partwise version="3.1">
      <part-list><score-part id="P1"><part-name>Guitar</part-name></score-part></part-list>
      <part id="P1"><measure number="1">
        <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>
          <clef><sign>TAB</sign><line>5</line></clef>
          <staff-details><staff-lines>6</staff-lines>${strings}</staff-details>
        </attributes>
        <note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration><type>whole</type>
          <notations><technical><string>1</string><fret>3</fret></technical></notations></note>
      </measure></part>
    </score-partwise>`
  const xmlStudy = readScore(new TextEncoder().encode(xml), 'single.musicxml')
  expect(xmlStudy.tuning).toBe('E standard')
  expect(marker(xmlStudy.cues[0])?.slice(0, 2)).toEqual([0, 3])
})

test('multi-bar bend holds keep the written finger through every tie', () => {
  const part=read(':1 7.2{b (0 4) lf 4} | :2 -.2 -.2 | :1 -.2')
  expect(part.cues.map(marker)).toEqual(Array(4).fill([1,7,3]))
})

test('harmonics and dead notes explain timing-only scoring, bends and muted notes keep technique labels',()=>{
  const fx = (code:string)=>technique(read(':1 5.2{'+code+'}').cues[0])
  expect(fx('ph')).toBe('Pinch harmonic · Timing only')
  expect(fx('nh')).toBe('Natural harmonic · Timing only')
  expect(fx('pm')).toBe('Palm mute')
  expect(fx('v')).toBe('Vibrato')
  expect(fx('b (4 0)')).toBe('Pre-bend and release')
  expect(technique(read(':1 x.3').cues[0])).toBe('Dead note · Timing only')
  expect(technique(study.cues[1])).toBe('Hammer-on')
  expect(technique(study.cues[9])).toBe('Pull-off')
  expect(technique(study.cues[17])).toBe('Slide')
  expect(technique(study.cues[20])).toBe('Bend and release')
  expect(technique(study.cues[31])).toBe('Hold')
  expect(technique(undefined)).toBe('')
})
