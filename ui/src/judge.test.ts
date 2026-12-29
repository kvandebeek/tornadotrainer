import { expect, test } from 'vitest'
import exercise from '../../fixtures/lick.alphatex?raw'
import { readScore } from './score'
import { targets, possibleFret, type Target } from './targets'
import { gesture, judge, Performance, timing, type Attack } from './judge'

const read = (text: string) => readScore(new TextEncoder().encode(text), 'study.tex')
const study = read(exercise)
const list = targets(study)
const attack = (id: number, ms: number, pitch?: number): Attack => ({id, ms, pitch, updates: []})
const played = (times: number[], input: Attack[], through = 500) => judge(
  times.map(start => ({...list[0], start, end:start + 100})), input, x => x, 0,500,through)
const hits = (ts: Target[], a: Attack[]) => judge(ts, a, x => x, 0,10000,10000).marks.map(m=>m.state)

test('30 attacks in the study, new hammer and pull, merged slides, ties and ordered bends', () => {
  expect(list.length).toBe(30)
  expect(list[2].start).toBe(960)
  expect(list[17].options[0]).toMatchObject({pitch:62, points:[62,64], string:3, fret:7, finger:3})
  expect(list[17].end).toBe(9120)
  expect(list[19].options[0].points).toEqual([69,71,69])
  expect(list.at(-1)?.end).toBe(15360)
  expect(targets(study,[14880,15360])).toEqual([])
})

test('distinct repeat visits, rests, timing only and a grouped target accept either note', () => {
  const ts = targets(read(String.raw`\ro \rc 2 :4 (1.1 2.2) x.2 12.3{nh} r`))
  expect(ts.map(t => [t.visit,t.start])).toEqual([[0,0],[0,960],[0,1920],[1,3840],[1,4800],[1,5760]])
  expect(hits(ts, [attack(1,0,65),attack(2,960),attack(3,1920,70),attack(4,3840,61)]))
    .toEqual(['hit','hit','hit','hit','missed','missed'])
  expect(targets(read(':4 5.2{b (4 4 0)} 5.3{sl} 7.3 7.2 | -.2 r r r'))[0].options[0].points).toEqual([66,64])
  const same = targets(read(':4 5.3{lf 2} 5.3{lf 5}'))
  expect(hits(same, [attack(1,0,60),attack(2,960,60)])).toEqual(['hit','hit'])
})

test('midpoint belongs to later window, cap is half open and clipped to the pass', () => {
  const p = list[0].options[0].pitch
  const result = played([100,200,400], [attack(1,50,p),attack(2,150,p),attack(3,480,p),
    attack(4,500,p),attack(5,-1,p),attack(6,250,p)])
  expect(result.marks.map(m=>[m.state,m.error])).toEqual([['hit',-50],['hit',-50],['missed',undefined]])
  expect(result.extras.map(a=>a.id)).toEqual([6,3])
  expect(played([400],[attack(1,320,p)]).marks[0].state).toBe('hit')
  expect(played([400],[],479.99).marks[0].state).toBe('pending')
  expect(played([400],[],480).marks[0].state).toBe('missed')
})

test('prefer pitch then nearest then earlier, ignore duplicates, count wrong and spare picks', () => {
  const p = list[0].options[0].pitch
  const a = attack(1,100,86)
  const b = attack(2,130,p)
  const r = played([100,200,300,400],[a,a,b,attack(3,70,p),attack(4,225,78),attack(5,430,p)])
  expect(r.marks.map(m=>[m.state,m.error])).toEqual([['hit',-30],['wrong',25],['missed',undefined],['hit',30]])
  expect(r.extras).toEqual([a,b])
})

test('a stream corrects attack and updates once, stops at off, and ignores stale ids', () => {
  const s = new Performance()
  const send = (kind:'on'|'pitch'|'off',ms:number) => s.add({kind, id:2, ms, hz:442},25,442)
  send('pitch',100)
  send('on',125)
  send('on',130)
  send('pitch',140)
  send('off',150)
  send('pitch',160)
  expect([...s.attacks.values()]).toEqual([{id:2,ms:100,pitch:69,updates:[{ms:115,pitch:69}],off:125}])
})

test('stable points in order, tolerance edges, incomplete release and interrupted slide', () => {
  const a = attack(1,0,60)
  const check = (p: number, end=200) => {
    a.updates = [p,p,60,60].map((pitch,i)=>({pitch,ms:i*15+30}))
    return gesture([60,62,60],a,end)
  }
  for (const p of [61.7,62,62.3]) expect(check(p)).toBeUndefined()
  expect(check(61.5)).toBe('flat')
  expect(check(62.5)).toBe('sharp')
  expect(check(62,60)).toBe('incomplete')
  expect(check(62,40)).toBe('incomplete')
  expect(gesture([62,60],a,200)).toBe('flat')
  expect(gesture([60,62],a,200)).toBeUndefined()
  const t = targets(read(':4 5.3{sl} 7.3'))
  expect(hits(t,[a,attack(2,40,62)])).toEqual(['wrong'])
})

test('timing display threshold and inferred physical fret do not change scoring', () => {
  for (const bpm of [80,160]) {
    const ms = 60000 / bpm
    expect([-25,-20,0,20,25].map(d=>timing((ms + d) - ms,20))).toEqual(['‹','•','•','•','›'])
  }
  expect([44,45,69,70].map(p=>possibleFret(study.cues[0],p))).toEqual([undefined,0,24,undefined])
  expect(possibleFret(undefined,60)).toBeUndefined()
})

import { applyHints, hintKey, marker } from './score'

test('finger evidence is specific to revision and visit, and cannot change credit', () => {
  const s=read(String.raw`\ro \rc 2 :4 5.3{lf 2} 7.3 -.3 0.1`)
  const [picked,unknown,tie,open,repeat]=s.cues
  const hints={old:{
    [hintKey(s,picked)]:{finger:4,source:'verified' as const},
    [hintKey(s,unknown)]:{finger:3,source:'suggested' as const},
    [hintKey(s,repeat)]:{finger:2,source:'suggested' as const}
  }}
  const events=[attack(1,0,60),attack(2,960,62)]
  const before=hits(targets(s),events)
  applyHints(s,'old',hints)
  expect([picked,unknown,tie,open,repeat].map(c=>marker(c)?.[2])).toEqual([4,3,3,0,1])
  expect(targets(s)[0].options[0]).toMatchObject({finger:4,evidence:'verified'})
  expect(hits(targets(s),events)).toEqual(before)
  applyHints(s,'new',hints)
  expect(marker(picked)?.[2]).toBe(1)
  expect(marker(unknown)?.[2]).toBe('?')
})

test('isolated readings across a long pitch dropout do not prove a settled bend',()=>{
  const a=attack(1,0,60)
  a.updates=[25,160].map(ms=>({ms,pitch:62}))
  expect(gesture([60,62],a,200)).toBe('incomplete')
  a.updates.push({ms:165,pitch:62},{ms:170,pitch:62})
  expect(gesture([60,62],a,200)).toBeUndefined()
})
