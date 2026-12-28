import { expect, test } from 'vitest'
import { exportMidi, readScore, referenceAt, selection, speedAt, intersection } from './score'

const read = (text: string) => readScore(new TextEncoder().encode(text), 'two.tex')
const study = read(String.raw`\tempo 100 \track "A" . \ro :1 1.1 | \ts 3 4 \tempo 80 \rc 2 :2 2.1 :4 3.1 |
  \track "B" :1 1.6 | :2 2.6 :4 3.6|`)

test('type 1 SMF bytes contain the same visits, notes, meters and tempos as the cursor', () => {
  const b = Buffer.from(exportMidi(study.score))
  expect(b.subarray(0, 14).toString('hex')).toBe('4d546864000000060001000203c0')
  let i = 14
  function variable() {
    let v = 0
    do { v = (v << 7) + (b[i++] & 127) } while (b[i - 1] & 128)
    return v
  }
  const tempos = [], meters = []
  for (let part = 0; part < 2; ++part) {
    expect(b.toString('ascii', i, i + 4)).toBe('MTrk')
    const end = i + 8 + b.readUInt32BE(i + 4)
    i += 8
    let tick = 0
    const attacks = []
    while (i < end) {
      tick += variable()
      const type = b[i++]
      if (type === 255) {
        const tag = b[i++], length = variable()
        if (tag === 81) tempos.push({tick, bpm: 60000000 / b.readUIntBE(i, 3)})
        if (tag === 88) meters.push([tick, b[i], 2 ** b[i + 1]])
        i += length
      } else {
        if ((type >> 4) === 9 && b[i + 1]) attacks.push(tick)
        i += [12, 13].includes(type >> 4) ? 1 : 2
      }
    }
    expect(attacks).toEqual([0, 3840, 5760, 6720, 10560, 12480])
  }
  expect(i).toBe(b.length)
  expect(meters).toEqual([[0,4,4],[3840,3,4],[6720,4,4],[10560,3,4]])
  expect(tempos).toEqual(study.tempos)
})

test('tempo follows the repeat at a constant 70 percent, with no credit for absent tempo', () => {
  expect(study.tempos.map(t => t.bpm)).toEqual([100,80,100,80])
  expect(speedAt(study.tempos, 3839, 70)).toBe(70)
  expect(speedAt(study.tempos, 3840, 56)).toBe(70)
  expect(referenceAt(read(':1 1.1').tempos, 0)).toBeUndefined()
  expect(speedAt([{tick:0,bpm:0}], 0, 90)).toBeUndefined()
  expect(speedAt(study.tempos, 0, NaN)).toBeUndefined()
})

test('inclusive bar selection distinguishes visits, clips and rejects invalid input', () => {
  const range = selection(study, 2, 3)
  expect(range).toEqual([6720,13440])
  expect(intersection(range, [0,6720])).toBeUndefined()
  expect(intersection(range, [6000,7000])).toEqual([6720,7000])
  for (const [a,b] of [[-1,2],[3,2],[0,4],[1.5,2]]) expect(() => selection(study, a,b)).toThrow()
})
