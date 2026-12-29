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

test('browser applies speed to each reference segment, counts in and emits an exact boundary', () => {
  const song = readScore(new TextEncoder().encode(String.raw`\tempo 100 . :1 2.2 | \tempo 80 3.2 |`),'test.tex')
  const frames:Frame[]=[]
  const clock=new PracticeClock(song,f=>frames.push(f))
  clock.tempo(70,0)
  clock.play(100,4)
  expect(frames.at(-1)).toMatchObject({ppq:-4,countUntil:0,bpm:70})
  clock.update(100+8*60000/70+100)
  expect(frames.at(-2)).toMatchObject({ppq:4,bpm:56})
  expect(frames.at(-2)?.elapsed).toBeCloseTo(100+8*60000/70)
  expect(frames.at(-1)?.ppq).toBeCloseTo(4+56/600)
  clock.update(100+8*60000/70+4*60000/56+100)
  expect(frames.at(-2)).toMatchObject({change:'wrap',bpm:70,ppq:0})
  expect(frames.at(-1)?.change).toBe('none')
  expect(frames.at(-1)?.ppq).toBeCloseTo(70/600)
})

test('percentage preset stays exact at tempos requiring fractional BPM',()=>{
  const text=exercise.replace('tempo 160','tempo 190')
  const s=readScore(new TextEncoder().encode(text),'fractional.alphatex')
  const clock=new PracticeClock(s,()=>{})
  expect(clock.bpm).toBe(142.5)
  expect(clock.ratio).toBe(.75)
})

test('late updates preserve tempo after wrap, discard skipped passes and bound catch-up work',()=>{
  const song=readScore(new TextEncoder().encode(String.raw`\tempo 120 . :1 2.2 | \tempo 60 3.2 |`),'changes.tex')
  const log:Frame[]=[]
  const clock=new PracticeClock(song,f=>log.push(f))
  clock.tempo(120,0)
  clock.play(0)
  // 2 seconds in the fast bar, then 4 in the slow bar, then 2.5 more.
  clock.update(8500)
  expect(log.slice(-3).map(f=>[f.change,f.ppq,f.bpm])).toEqual([
    ['wrap',0,120],['none',4,60],['none',4.5,60]])
  expect(log.at(-3)?.elapsed).toBeCloseTo(6000)
  expect(log.at(-2)?.elapsed).toBeCloseTo(8000)
  const size=log.length
  clock.update(6000*100001+3500)
  expect(log.length-size).toBe(1)
  expect(log.at(-1)).toMatchObject({change:'seek',bpm:60})
  expect(log.at(-1)?.ppq).toBeCloseTo(5.5)
  clock.update(6000*100002)
  expect(log.at(-1)?.ppq).toBeCloseTo(0)
  expect(log.at(-1)?.change).toBe('wrap')
})

test('one hour of uneven pulses keeps a short loop on time without accumulating drift',()=>{
  let wraps=0
  let latest!: Frame
  const clock=new PracticeClock(study,f=>{latest=f;if(f.change==='wrap') wraps++})
  clock.loop([3840,7680],0)
  clock.tempo(123,0)
  clock.play(0)
  const hour=3600000
  for(let now=0;now<hour;now+=17+(now%19)) clock.update(now)
  clock.update(hour+11)
  expect(wraps).toBe(1845)
  expect(latest.ppq).toBeCloseTo(4+11*123/60000,7)
})
