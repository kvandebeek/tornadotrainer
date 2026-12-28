import { afterEach, expect, test, vi } from 'vitest'
import { appendLocal, localLog, validLog } from './persist'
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
