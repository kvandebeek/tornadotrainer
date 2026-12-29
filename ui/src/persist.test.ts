import { afterEach, expect, test, vi } from 'vitest'
import { appendLocal, browserSetup, localLog, validLog } from './persist'
import type { Entry } from './progress'

afterEach(()=>vi.unstubAllGlobals())

test('malformed storage survives a rejected append and unknown fields survive valid writes',()=>{
  let raw='{"version":1,"entries":[{}]}'
  vi.stubGlobal('localStorage',{getItem:()=>raw,setItem:(_:string,s:string)=>{raw=s}})
  const counts={hit:1,wrong:0,missed:0,extras:0}
  const entry:Entry={...counts,id:'a',group:'g',date:'2026-12-28',device:'test',revision:'score',
    clean:true,range:[0,960],track:0,speed:80,accuracy:1,timingOnly:0,grouped:0,concert:440,
    offset:0,bars:[{...counts,bar:1,visit:0}]}
  expect(()=>appendLocal(entry)).toThrow()
  expect(raw).toBe('{"version":1,"entries":[{}]}')
  raw='{"version":1,"entries":[],"future":4}'
  appendLocal(entry)
  appendLocal(entry)
  expect(localLog()).toEqual([entry])
  expect(JSON.parse(raw).future).toBe(4)
  expect(validLog([{...entry,bars:[null]}])).toBe(false)
  expect(validLog([{...entry,accuracy:NaN}])).toBe(false)
})

test('calibration uses actual endpoints when the browser rotates group IDs or changes its default',async()=>{
  const routes=(suffix:string,active='jack')=>[
    {kind:'audioinput' as const,deviceId:'default',label:'Default - Interface',groupId:'one'+suffix},
    {kind:'audioinput' as const,deviceId:'interface-id',label:'Interface',groupId:'one'+suffix},
    {kind:'audiooutput' as const,deviceId:'default',label:'Default',groupId:active+suffix},
    {kind:'audiooutput' as const,deviceId:'jack',label:'Headphones',groupId:'jack'+suffix},
    {kind:'audiooutput' as const,deviceId:'speakers',label:'Speakers',groupId:'speakers'+suffix}
  ]
  const base=await browserSetup(routes('1'),'default','',48000,0)
  expect(base).toMatch(/^Browser [0-9a-f]{64}$/)
  expect(await browserSetup(routes('2'),'default','',48000,0)).toBe(base)
  expect(await browserSetup(routes('3'),'interface-id','jack',48000,0)).toBe(base)
  expect(await browserSetup(routes('3','speakers'),'default','',48000,0)).not.toBe(base)
  expect(await browserSetup(routes('3'),'default','',96000,0)).not.toBe(base)
  expect(await browserSetup(routes('3'),'default','',48000,1)).not.toBe(base)
})

test('handle separately labelled default outputs and avoid guessing between duplicate names',async()=>{
  const speaker=(deviceId:string,label:string,groupId:string)=>({kind:'audiooutput' as const,deviceId,label,groupId})
  const key=(group:string,names:string[])=>browserSetup([
    speaker('default','Default - Headphones',group),
    ...names.map((label,i)=>speaker('speaker'+i,label,'g'+i))
  ],'input','',48000,0)
  const one=await key('changed',['Headphones'])
  expect(one).toBe(await browserSetup([],'input','speaker0',48000,0))
  expect(await key('one',[])).toBe(await key('two',[]))
  const duplicated=['Headphones','Headphones']
  expect(await key('one',duplicated)).not.toBe(one)
  expect(await key('one',duplicated)).not.toBe(await key('two',duplicated))
})
