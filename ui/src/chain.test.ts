import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test, expect } from 'vitest'
import exercise from '../../fixtures/lick.alphatex?raw'
import reference from '../../fixtures/lick.events.json'
import { readScore } from './score'
import { targets } from './targets'
import { judge, Performance, type Signal } from './judge'
import { analyser } from './wasm'

const study = readScore(new TextEncoder().encode(exercise),'test.tex')
const list = targets(study)
const path = process.env.TRAINER_FIXTURES
const signals = (events: Signal[])=>{
  const p = new Performance()
  events.forEach(e=>p.add(e,0,440))
  return Array.from(p.attacks.values())
}

for (const speed of [60,100]) {
  const unit = 187.5 * 100/speed
  const time = (tick:number)=>tick*unit/480
  const judgeStudy = (events:Signal[])=>judge(list,signals(events),time,0,time(study.end),Infinity)

  test('reviewed events and a deliberate single-note mutation at '+speed+'%',()=>{
    const hz = (pitch:number)=>440*2**((pitch-69)/12)
    const events:Signal[] = reference.attacks.flatMap(([beat,start,...points],id)=>{
      const notes:Signal[] = [{id,kind:'on',ms:beat*unit,hz:hz(start)}]
      points.forEach((point,i)=>{
        const ms = (beat+(i+1)/(points.length+1))*unit
        for(const t of [ms,ms+15]) notes.push({id,kind:'pitch',ms:t,hz:hz(point)})
      })
      return notes
    })
    expect(list.map(t=>[t.start/480,...t.options[0].points])).toEqual(reference.attacks)
    expect(judgeStudy(events).marks.filter(m=>m.state==='hit')).toHaveLength(30)
    events[8].hz! *= 2
    expect(judgeStudy(events).marks.filter(m=>m.state!=='hit').map(m=>m.target.bar)).toEqual([2])
  })

  for(const name of ['exercise','stress']) test.skipIf(!path)(name+' native and WebAssembly at '+speed+'%',()=>{
    const root = resolve(path!,name+'-'+speed)
    const native:Signal[] = readFileSync(root+'.jsonl','utf8').trim().split('\n').map(s=>JSON.parse(s))
    const data = readFileSync(root+'.f32')
    const audio = new Float32Array(data.buffer,data.byteOffset,data.length/4)
    const wasm = analyser(new WebAssembly.Module(readFileSync('public/detector.wasm')),48000)
    const browser: Signal[] = []
    for (let i=0; i<audio.length; i+=128) wasm(audio.subarray(i,i+128),s=>browser.push(s))
    expect(browser).toHaveLength(native.length)
    for (let i=0; i<native.length; i++) {
      const a = native[i], b = browser[i]
      if (a.id!==b.id || a.kind!==b.kind || Math.abs(a.ms-b.ms)*48>1 ||
          !!a.hz!==!!b.hz || (a.hz && Math.abs(1200*Math.log2(a.hz/b.hz!))>1))
        throw Error('First event mismatch at '+i+' '+JSON.stringify([a,b]))
    }
    for (const events of [native,browser]) {
      const detected = signals(events)
      if (name==='exercise') {
        const r = judgeStudy(events)
        expect(r.marks.filter(m=>m.state!=='hit')).toEqual([])
        expect(r.extras).toEqual([])
        const mutation = events.map(e=>e.kind==='on' && e.id===9 ? {...e,hz:e.hz!*2} : e)
        expect(judgeStudy(mutation).marks.filter(m=>m.state!=='hit').map(m=>m.state)).toEqual(['wrong'])
      } else {
        const interval = 7500/speed
        const expected = Array.from({length:160},(_,i)=>({...list[0],start:i,end:i+1,
          options:[{...list[0].options[0],pitch:40+Math.floor(i/2)%49,points:[]}]}))
        const result = judge(expected,detected,t=>t*interval,0,interval*160,Infinity)
        const hits = result.marks.filter(m=>m.state==='hit').length
        if(events===native) console.log({speed,hits,detected:detected.length,expected:160})
        expect(hits/160).toBeGreaterThanOrEqual(.95)
        expect(hits/detected.length).toBeGreaterThanOrEqual(.95)
      }
    }
  })
}
