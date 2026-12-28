import { expect,test } from 'vitest'
import { driveCurve, mix, validImpulse } from './amp'

test('drive is bounded, monotonic and odd symmetric',()=>{
  const values = driveCurve()
  for(let i=0;i<values.length;i++) {
    if(Math.abs(values[i])>1 || values[i]!==-values[values.length-1-i] || (i && values[i]<values[i-1]))
      throw Error('Bad curve at '+i)
  }
  expect(values[2048]).toBe(0)
})

test('blending preserves both endpoints and the midpoint',()=>{
  expect(mix(0)).toEqual([1,0])
  expect(mix(50)).toEqual([.5,.5])
  expect(mix(100)).toEqual([0,1])
})

test('cabinet keeps leading silence, rejects empty, long and invalid captures',()=>{
  const buffer=(values:number[],duration=1)=>({duration,numberOfChannels:1,
    getChannelData:()=>Float32Array.from(values)})
  expect(validImpulse(buffer([0,0,.4]))).toBe(true)
  expect(validImpulse(buffer([0,0,0]))).toBe(false)
  expect(validImpulse(buffer([0,NaN,.2]))).toBe(false)
  expect(validImpulse(buffer([1],3))).toBe(false)
})
