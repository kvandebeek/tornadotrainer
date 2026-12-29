import { expect, test } from 'vitest'
import type { Frame } from './bridge'
import { readScore, type Span } from './score'
import { Session, timeline } from './session'
import { calibration, group, ladder, type Entry } from './progress'
import type { Signal } from './judge'

const setup = {revision:'demo',track:0,concert:440,offset:25,device:'test'}
const study = readScore(new TextEncoder().encode(String.raw`\tempo 120 . :4 5.1 5.1 r r | r r r r`),'t.tex')
const on = (id:number,ms:number,hz=440): Signal => ({id,kind:'on',ms,hz})
const range: Span = [0,1920]
function sequence(offset=25, cycle: Span = [0,2]) {
  const s = new Session(study,[0,7680],{...setup,offset})
  let id = 0
  const send = (ms:number,ppq:number,change:Frame['change']='none',notes:Signal[]=[],fields:Partial<Frame>={}) =>
    s.push({elapsed:ms,ppq,change,notes,cycle,sequence:++id,bpm:120,playing:true,dropped:0,...fields},
      ppq*960,[cycle[0]*960,cycle[1]*960])
  return {s,send}
}
function play(extra=false) {
  const {send} = sequence()
  send(0,0,'play')
  send(700,1.4,'none',[on(1,25),on(2,525),...(extra?[on(3,550)]:[])])
  send(1000,0,'wrap')
  return send(1100,.2)[0]
}
test('a late update closes the outgoing cycle once, exact edge belongs to new cycle', () => {
  const {s,send} = sequence(25,[0,1.05])
  send(0,0,'play')
  send(400,.8,'none',[on(1,25)])
  expect(send(525,0,'wrap')).toEqual([])
  expect(send(526,0,'wrap',[],{sequence:3})).toEqual([])
  const entries = send(610,.17,'none',[on(2,525),on(3,550)])
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({hit:2,clean:true,extras:0,range:[0,1008],speed:100})
  send(780,.51)
  expect(s.display?.result.marks[0].state).toBe('hit')
  expect(send(1050,0,'wrap')).toEqual([])
  expect(send(1130,.16)[0]).toMatchObject({hit:1,missed:1})
})

test('abandon on seek, dropout, stopped early, queue overflow or missing clock, exclude partial starts', () => {
  for (const fields of [{change:'seek'},{playing:false,change:'stop'},{lost:1},{dropped:2},{ppq:undefined},
      {generation:15},{change:'unavailable'}] as Partial<Frame>[]) {
    const {send} = sequence()
    send(0,0,'play')
    send(300,.6,'none',[],fields)
    send(1000,0,'wrap')
    expect(send(1200,.4)).toEqual([])
  }
  const {send} = sequence()
  send(0,.1,'play')
  send(950,0,'wrap')
  expect(send(1200,.5)).toEqual([])
  const rest = sequence(0,[4,8])
  rest.send(0,4,'play')
  rest.send(2000,4,'wrap')
  expect(rest.send(2200,4.4)).toEqual([])
})

test('signed latency, lead-in, tempo changes, slowdown, missing and extra attacks', () => {
  const atMs = timeline([{tick:0,bpm:120,ms:0},{tick:960,bpm:96,ms:500}])
  expect([atMs(480),atMs(960),atMs(1920)]).toEqual([250,500,1125])
  const {send} = sequence(-20)
  send(0,-1,'play')
  send(500,0,'none',[on(1,480)])
  send(1000,1,'none',[on(2,980,550)],{bpm:96})
  send(1625,0,'wrap')
  expect(send(1800,.35)[0]).toMatchObject({speed:80,wrong:1,hit:1,clean:false,accuracy:.5})
  expect(play(true)).toMatchObject({clean:false,hit:2,extras:1,accuracy:1})
})

test('separate revision, track, repeat and setup, three qualifying passes, first mastery survives reload', () => {
  const clean = play()
  const key = group(setup,range)
  expect(clean.group).toBe(key)
  const other = [group(setup,[1920,3840]),group({...setup,revision:'2'},range),
    group({...setup,track:1},range),group({...setup,concert:435},range)]
  const log:Entry[] = []
  function add(speed:number,entry=clean) {
    log.push({...entry,speed,date:'day '+log.length})
    return ladder(log,key)
  }
  add(100)
  expect(add(100).next?.streak).toBe(2)
  expect(add(100,play(true)).next?.streak).toBe(0)
  add(100)
  add(100)
  expect(add(49.9).next?.streak).toBe(0)
  for(const group of other) for(let i=0;i<3;i++) add(100,{...clean,group})
  expect(ladder(log,key).mastered).toBe('')
  add(100); add(100)
  expect(add(99.9).next?.speed).toBe(100)
  add(110);add(100)
  const date = add(100).mastered
  expect(date).toBeTruthy()
  add(100,play(true))
  expect(ladder(JSON.parse(JSON.stringify(log)),key).mastered).toBe(date)
})

test('calibration takes a robust median and rejects missing and doubled clicks', () => {
  const clicks = [0,500,1000,1500,2000,2500,3000,3500]
  const beats = clicks.map((ms,i)=>ms+(i===5?125:25))
  expect(calibration(clicks,beats)).toEqual({median:25,spread:100})
  expect(calibration(clicks,beats.slice(1))).toBeUndefined()
  expect(calibration(clicks,[...beats,60])).toBeUndefined()
  expect(calibration(clicks,[25,45,...beats.slice(2)])).toBeUndefined()
})

test('combine measured speed with the corresponding tempo segment and reject interrupted measurements',()=>{
  for (const interrupted of [false,true]) {
    const {send} = sequence()
    send(0,0,'play',[],{scale:null})
    send(250,.5,'none',[on(1,25)],{scale:.75})
    send(400,.8,'none',[],{scale:interrupted?null:.75})
    send(500,1,'none',[on(2,525)],{bpm:96,scale:1})
    send(1125,0,'wrap',[],{scale:null})
    const entries=send(1250,.25)
    if(interrupted) expect(entries).toEqual([])
    else expect(entries[0]).toMatchObject({clean:true,speed:75})
  }
})
