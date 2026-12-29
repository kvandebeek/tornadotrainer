// Abstract detector events only, with no audio generation or persistent log.
// The independent tempo integration below uses the score's unfolded ticks.
import assert from 'node:assert/strict'
import { ticks } from '../src/score.ts'
import { targets } from '../src/targets.ts'
import { Session } from '../src/session.ts'

const hz = pitch => pitch===undefined ? undefined : 440 * 2**((pitch-69)/12)
function performanceFrames(study, speed, offset, mistakes) {
  const segments=[]
  for(const {tick,bpm} of study.tempos) {
    const prev=segments.at(-1)
    const at=prev ? prev.at+(tick-prev.tick)*prev.dt : 0
    segments.push({tick,at,bpm:bpm*speed/100,dt:60000*100/(ticks*bpm*speed)})
  }
  const time=tick=>{
    const s=segments.findLast(s=>s.tick<=tick)
    return s.at+(tick-s.tick)*s.dt
  }
  const duration=time(study.end)
  const expected=targets(study)
  const ordinary=expected.filter(x=>x.options.length===1 && x.options[0].points.length===1)
  const broken=mistakes ? ordinary[Math.floor(ordinary.length/2)] : undefined
  const absent=mistakes ? ordinary.at(-1) : undefined
  const doubled=mistakes ? ordinary[0] : undefined
  const changes=new Set([broken,absent,doubled].filter(Boolean))
  if (mistakes) assert.equal(changes.size,3)
  const signals=[]
  for (const [i,t] of expected.entries()) {
    if(t===absent) continue
    const id=i+1
    const ms=time(t.start)+offset
    const end=time(Math.min(t.end,expected[i+1]?.start ?? study.end))+offset
    const {points,pitch}=t.options[0]
    signals.push({kind:'on',id,ms,hz:hz(t===broken?pitch+1:pitch)})
    if(t===doubled) signals.push({kind:'on',id:-1,ms:ms+.5,hz:hz(pitch)})
    for(let k=1;k<points.length;k++) {
      const centre=ms+(end-ms)*k/points.length
      for(const delta of [-5,0,5])
        signals.push({kind:'pitch',id,ms:centre+delta,hz:hz(points[k])})
    }
    signals.push({kind:'off',id,ms:end-.01})
  }
  signals.sort((a,b)=>a.ms-b.ms)
  const frames=[]
  let cursor=0
  function frame(elapsed) {
    const s=segments.findLast(s=>s.at<=elapsed)
    const ppq=((s.tick+(elapsed-s.at)/s.dt)-study.pickup)/ticks
    const notes=[]
    while(cursor<signals.length && signals[cursor].ms+40<=elapsed) notes.push(signals[cursor++])
    frames.push({sequence:frames.length+1,elapsed,ppq,notes,change:elapsed===0?'play':'none',
      bpm:s.bpm,playing:true,dropped:0,looping:false,meter:[4,4]})
  }
  // Alternate short and long updates, preserving every exact tempo boundary.
  let now=0
  while(now<duration) {
    frame(now)
    now=Math.min(now+[11,22,18,43,9,25][frames.length%6],segments.find(s=>s.at>now)?.at??Infinity)
  }
  frame(duration+.01)
  frame(duration+200)
  assert.equal(cursor,signals.length)
  return frames
}

function verify(entry,count,speed,mistakes) {
  assert(entry,'A complete attempt must produce exactly one result')
  assert(Math.abs(entry.speed-speed)<1e-6)
  assert.equal(entry.hit,count-(mistakes?2:0))
  assert.equal(entry.clean,!mistakes)
  for(const field of ['wrong','missed','extras']) assert.equal(entry[field],mistakes?1:0,field)
  for(const key of ['hit','wrong','missed','extras'])
    assert.equal(entry.bars.reduce((sum,b)=>sum+b[key],0),entry[key])
}

export function replay(study,revision) {
  const expected=targets(study)
  if(study.tempos[0]?.tick!==0) {
    console.log('No explicit starting tempo. Speed credit unavailable.')
    return
  }
  const cases=[[60,35,false],[100,0,false],[120,-18,false]]
  if(expected.filter(x=>x.options.length===1 && x.options[0].points.length===1).length>=3)
    cases.push([100,25,true])
  let display
  for (const [speed,offset,mistakes] of cases) {
    const session=new Session(study,[0,study.end],{revision,track:study.track,concert:440,offset,device:'test'})
    const frames=performanceFrames(study,speed,offset,mistakes)
    const times=[]
    const entries=[]
    for(const f of frames) {
      const start=performance.now()
      entries.push(...session.push(f,f.ppq*ticks+study.pickup))
      times.push(performance.now()-start)
    }
    assert.equal(entries.length,1)
    const e=entries[0]
    verify(e,expected.length,speed,mistakes)
    times.sort((a,b)=>a-b)
    console.log(speed+'% · '+offset+' ms · '+frames.length+' frames · '+e.hit+' hits, '+e.wrong+
      ' wrong, '+e.missed+' missed, '+e.extras+' extra · p99 '+times[Math.floor(.99*times.length)].toFixed(3)+' ms')
    if(speed===100 && !mistakes) display=frames
  }
  return display
}

// Feed the production display and Session through a simulated host bridge.
// Measure layout after each frame that advances the log, including late bars.
export async function replayDisplay(browser,url,tab,frames,count) {
  if(!frames) return
  const page=await browser.newPage({viewport:{width:1100,height:850}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const path=route.request().url()
    if(path.startsWith(url)||path.startsWith('data:')) return route.continue()
    errors.push('Unexpected request outside the app')
    return route.abort()
  })
  try {
    await page.addInitScript(tab=>{
      const handlers={}
      window.runs=[]
      window.__JUCE__={backend:{
        addEventListener(key,handler){handlers[key]=handler},
        emitEvent(key,obj) {
          if(key==='ready'){
            handlers.preferences({})
            handlers.history([])
            handlers.tab(tab)
            window.deliver=handlers.transport
          }
          if(key==='log') runs.push(obj)
        }
      }}
    },tab)
    await page.goto(url)
    await page.waitForSelector('#notation svg')
    const samples=[]
    for(let pos=0;pos<frames.length;pos+=100) {
      samples.push(...await page.evaluate(block=>{
        const times=[]
        const marks=document.getElementById('marks')
        for(const f of block) {
          const start=performance.now()
          const prior=marks.lastChild
          deliver(f)
          if (marks.lastChild!==prior) {
            void marks.getBoundingClientRect()
            times.push(performance.now()-start)
          }
        }
        return times
      },frames.slice(pos,pos+100)))
    }
    const result=await page.evaluate(()=>({entries:runs,marks:document.querySelectorAll('#marks .hit').length}))
    assert.deepEqual(errors,[])
    assert.equal(result.entries.length,1)
    verify(result.entries[0],count,100,false)
    assert(result.marks>0)
    samples.sort((a,b)=>a-b)
    console.log('Chrome · '+result.marks+' hit markers · '+samples.length+' redraws · p95 '+
      samples[Math.floor(.95*samples.length)].toFixed(2)+' ms · max '+samples.at(-1).toFixed(2)+' ms')
  } finally { await page.close() }
}
