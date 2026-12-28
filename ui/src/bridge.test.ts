import { expect, test } from 'vitest'
import exercise from '../../fixtures/lick.alphatex?raw'
import { PracticeClock, connect, type Frame } from './bridge'
import { readScore } from './score'

const study = readScore(new TextEncoder().encode(exercise), 'study.alphatex')

test('browser replays seeks, stop, wrap, tempo changes and a lost position', () => {
  const log: Frame[] = []
  const clock = new PracticeClock(study, f => log.push(f))
  clock.sync()
  clock.loop([3840, 7680], 0)
  clock.play(0)
  clock.update(2000)
  expect(log.at(-1)).toMatchObject({ change: 'wrap', ppq: 4, cycle: [4, 8] })
  clock.tempo(60, 2250)
  clock.update(2750)
  expect(log.at(-1)).toMatchObject({ ppq: 5, bpm: 60 })
  clock.stop()
  clock.seek(0, 3000)
  expect(log.at(-1)).toMatchObject({ ppq: 0, looping: false })
  clock.unavailable()
  expect(log.at(-1)?.ppq).toBeUndefined()
  expect(log.at(-1)?.bpm).toBeUndefined()
  expect(log.map(f => f.change)).toEqual([
    'sync', 'seek', 'play', 'wrap', 'none', 'sync', 'none', 'stop', 'seek', 'unavailable'
  ])
})

test('with looping off the clock stops outside the tab and can restart', () => {
  let latest!: Frame
  const clock = new PracticeClock(study, f => { latest = f })
  clock.loop(undefined, 0)
  clock.play(0)
  clock.update(8000)
  expect(latest).toMatchObject({ change: 'stop', ppq: 16, playing: false })
  clock.play(8100)
  expect(latest.ppq).toBe(0)
  expect(() => clock.loop([200, 200], 8200)).toThrow()
})

test('each native instance subscribes before asking for its own snapshot', () => {
  const log: number[] = []
  for (const bpm of [96, 123]) {
    let dispatch!: (frame: Frame) => void
    connect(frame => log.push(frame.bpm!), {
      addEventListener(_, handler) { dispatch = handler },
      emitEvent() { dispatch({ bpm, sequence: 44, dropped: 0, change: 'sync' }) }
    })
  }
  expect(log).toEqual([96, 123])
})
