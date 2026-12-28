import { expect, test } from 'vitest'
import { barBeat } from './position'

test('honours the host bar and beat unit after a meter change', () => {
  expect(barBeat({ ppq: 7.5, barStart: 6, barIndex: 2, meter: [6, 8] })).toBe('03.04')
  expect(barBeat({ ppq: 0, barStart: 0, barIndex: 0, meter: [4, 4] })).toBe('01.01')
  expect(barBeat({ ppq: 8.25, meter: [4, 4] })).toBe('≈03.01')
})

test('incomplete or inconsistent timing is unavailable', () => {
  expect(barBeat({})).toBe('—')
  expect(barBeat({ meter: [4, 4] })).toBe('—')
  expect(barBeat({ ppq: 4, barStart: 0, meter: [4, 4] })).toBe('—')
})
