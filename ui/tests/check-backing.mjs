import assert from 'node:assert/strict'
import { ticks } from '../src/score.ts'

// Measure the actual worker's stereo buffer and scheduled loop without
// starting a physical microphone, connecting a speaker or saving audio.
export async function watchBacking(page) {
  await page.addInitScript(()=>{
    const Native=window.AudioContext
    window.buffers=[]
    window.AudioContext=class extends Native {
      createBufferSource(){
        const source=super.createBufferSource()
        source.start=(when,offset)=>{
          const b=source.buffer
          const channels=[]
          for(let ch=0;ch<b.numberOfChannels;ch++) {
            const data=b.getChannelData(ch)
            let peak=0, energy=0, first=-1, last=-1
            for(let i=0;i<data.length;i++){
              const v=Math.abs(data[i])
              peak=Math.max(peak,v)
              energy+=v*v
              if (v>1e-5) {
                if(first<0) first=i
                last=i
              }
            }
            channels.push({peak,energy,first:first/b.sampleRate,last:last/b.sampleRate})
          }
          buffers.push({channels,frames:b.length,rate:b.sampleRate,loop:source.loop,
            start:source.loopStart,end:source.loopEnd,offset})
        }
        source.stop=()=>{}
        return source
      }
    }
  })
}

export async function checkBacking(page,study) {
  if(study.score.tracks.length<2 || study.tempos[0]?.tick!==0) return
  const seconds=tick=>study.tempos.reduce((sum,t,i,changes)=>{
    if(t.tick>=tick) return sum
    return sum+(Math.min(tick,changes[i+1]?.tick??tick)-t.tick)*60/(ticks*t.bpm)
  },0)
  const length=seconds(study.end)
  if(length>600) return
  await page.click('#audio summary')
  let previous
  const wait=async()=>{
    await page.waitForFunction(()=>!document.getElementById('play').disabled,null,{timeout:60000})
    assert.match(await page.innerText('#backing-state'),/Backing ready/)
  }
  for(const [speed,muted] of [[100,true],[100,false],[60,true]]) {
    if(length*100/speed>600) continue
    const start=performance.now()
    await page.selectOption('#ratio',String(speed))
    await page.setChecked('#mute-lead',muted)
    await page.setChecked('#backing',true)
    await wait()
    for(const i of new Set([0,Math.floor(study.bars.length/2),study.bars.length-1])) {
      const bar=study.bars[i]
      await page.selectOption('#loop',String(2+2*i))
      await page.click('#restart')
      await page.click('#play')
      const b=await page.evaluate(()=>buffers.at(-1))
      await page.click('#play')
      assert(b?.loop)
      assert.equal(b.channels.length,2)
      const close=(a,v)=>assert(Math.abs(a-v*100/speed)*b.rate<=1.01,'Loop drift exceeds one sample')
      close(b.start,seconds(bar.start))
      close(b.end,seconds(bar.end))
      close(b.offset,seconds(bar.start))
      close(b.frames/b.rate,length)
      const energy=b.channels.reduce((sum,c)=>sum+c.energy,0)
      assert(Number.isFinite(energy) && energy>0,'Expected finite non-silent audio')
      if(i===0) {
        const peak=Math.max(...b.channels.map(c=>c.peak))
        console.log('Backing',speed+'%',muted?'muted lead':'with lead',
          (b.frames/b.rate).toFixed(3)+' s','peak',peak.toFixed(4),
          'first/last signal',Math.min(...b.channels.map(c=>c.first)).toFixed(3),
          Math.max(...b.channels.map(c=>c.last)).toFixed(3),'s',
          Math.round(performance.now()-start)+' ms including setup')
        if(previous && speed===100) assert.notEqual(energy,previous,'Muting the chosen lead had no effect')
        previous=energy
      }
    }
  }
  console.log('Backing offset and loop edges at the first, middle and last bar agree within one sample')
}
