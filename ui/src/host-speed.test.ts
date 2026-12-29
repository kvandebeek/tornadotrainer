import { expect, test } from 'vitest'
import type { Frame } from './bridge'
import { effectiveTempo, HostSpeed } from './host-speed'
import { readScore } from './score'
import { Session } from './session'

const frame = (i:number, scale=.7, fields:Partial<Frame>={}):Frame => ({
  sequence:i+1, elapsed:i*20*scale, wall:1e9+i*20, ppq:i*.04*scale, bpm:120,
  playing:true, change:i?'none':'play', dropped:0, ...fields
})

test('10 seconds of project time at 70% take 14.29 seconds, even across a tempo change',()=>{
  const clock=new HostSpeed()
  let last:Frame
  for(let i=0;i<=500;i++) {
    const ms=i*20
    const f=frame(i,1,{wall:1e9+ms/.7,bpm:i<250?120:96,ppq:i<250?ms/500:10+(ms-5000)/625})
    f.scale=clock.measure(f)
    if(i>30) expect(effectiveTempo(f)).toBeCloseTo(i<250?84:67.2,5)
    last=f
  }
  expect((last!.wall!-1e9)/1000).toBeCloseTo(14.286,3)
  expect(last!.ppq).toBe(18)
})

test('measurement ignores UI delays, tolerates timing jitter and rejects offline or uneven rendering',()=>{
  for (const scale of [.5,.7,.999,1,1.35]) {
    const clock=new HostSpeed()
    for(let i=0;i<200;i++) {
      const rate=clock.measure(frame(i,scale,{wall:1e9+i*20+[.5,-1,1.8,-1.2][i%4]}))
      if (i>60) expect(rate).toBeCloseTo(scale,3)
    }
  }
  for(const scale of [0,.001,4,50]) {
    const clock=new HostSpeed()
    for(let i=0;i<100;i++) expect(clock.measure(frame(i,scale))).toBeNull()
  }
  const clock=new HostSpeed()
  for(let i=0;i<101;i++) clock.measure(frame(i))
  expect(clock.measure(frame(101,.7,{wall:1e9+2300}))).toBeNull()
})

test('a clock boundary cannot carry a previous estimate into the next span',()=>{
  for(const fields of [{change:'stop',playing:false},{change:'wrap'},{change:'seek'},{change:'play'},
    {change:'sync'},{change:'unavailable'},{wall:NaN},{elapsed:NaN},{bpm:undefined},{ppq:undefined},
    {lost:1},{generation:2},{dropped:2},{cycle:[0,1]},{wall:1e9+4000},{wall:1e9},{sequence:1}] as Partial<Frame>[]) {
    const clock=new HostSpeed()
    for(let i=0;i<81;i++) clock.measure(frame(i))
    expect(clock.measure(frame(81))).toBeCloseTo(.7)
    expect(clock.measure(frame(82,.7,fields))).toBeNull()
    expect(clock.measure(frame(83))).toBeNull()
  }
})

test('credit measured speed only, keep detector timestamps in project samples, and exclude wraps',()=>{
  const input=String.raw`\tempo 120 . :4 5.1 5.1 r r`
  const study=readScore(new TextEncoder().encode(input),'test.tex')
  for (const [duration,speed] of [[1000,.7],[1000,1.2],[1000,.69995],[400,.7]]) {
    const clock=new HostSpeed()
    const session=new Session(study,[0,study.end],{revision:'test',device:'Logic',concert:440,offset:0,track:0})
    const entries=[]
    for(let ms=0;ms<=duration+100;ms+=20) {
      const f=frame(ms/20,1,{wall:1e9+ms/speed,ppq:ms%duration/500,
        change:ms===0?'play':ms===duration?'wrap':'none',cycle:[0,duration/500],
        notes:ms===0||ms===500?[{id:ms,kind:'on',ms,hz:440}]:[]})
      f.scale=clock.measure(f)
      entries.push(...session.push(f,f.ppq!*960,[0,duration*1.92]))
    }
    if(duration===400) expect(entries).toHaveLength(0)
    else {
      expect(entries).toHaveLength(1)
      expect(entries[0]).toMatchObject({hit:2,clean:true})
      expect(entries[0].speed).toBeCloseTo(speed*100,5)
    }
  }
})
