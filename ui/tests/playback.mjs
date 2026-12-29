// Follow a complete pass at normal wall-clock speed in a fresh muted browser.
// This exercises the production transport and scrolling without injected frames.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { readScore, ticks } from '../src/score.ts'
import { fingerprint } from '../src/persist.ts'

const path=resolve(process.env.TRAINER_SCORE||'../fixtures/lick.alphatex')
const bytes=readFileSync(path)
const study=readScore(bytes,path)
const hash=await fingerprint(bytes)
const tempos=study.tempos
assert.equal(tempos[0]?.tick,0,'Choose a score with a reference tempo')
const duration=tempos.reduce((sum,t,i)=>sum+((tempos[i+1]?.tick??study.end)-t.tick)*60000/(ticks*t.bpm),0)
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({channel:'chrome', args:['--mute-audio']})
try {
  const page=await browser.newPage({viewport:{width:1180,height:940}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const location=route.request().url()
    if(location.startsWith(url)||location.startsWith('data:')) return route.continue()
    errors.push('Unexpected request outside the app')
    return route.abort()
  })
  await page.goto(url)
  await page.waitForSelector('#trainer:not([inert])')
  await page.setInputFiles('#file',path)
  await page.waitForFunction(prefix=>document.getElementById('source').textContent.includes(prefix),hash.slice(0,8))
  await page.waitForSelector('#notation svg')
  await page.selectOption('#loop','0')
  await page.click('#audio summary')
  await page.selectOption('#ratio','100')
  await page.setChecked('#mute-lead',study.score.tracks.length>1)
  await page.setChecked('#backing',true)
  await page.waitForFunction(()=>!document.getElementById('play').disabled,null,{timeout:60000})
  assert.match(await page.innerText('#backing-state'),/Backing ready/)
  await page.click('#audio summary')
  await page.click('#restart')
  await page.evaluate(()=>{
    const el=id=>document.getElementById(id)
    const m=window.stats={bars:[],gaps:[],frames:0,hidden:0,offscreen:0,scroll:0}
    const start=performance.now()
    let last=start
    function sample(now) {
      if(el('play').getAttribute('aria-label')==='Pause') {
        m.gaps.push(now-last)
        last=now
        m.frames++
        const pos=el('position').textContent
        const bar=Number.parseInt(pos)
        if(Number.isFinite(bar) && bar!==m.bars.at(-1)) m.bars.push(bar)
        const box=el('cursor').getBoundingClientRect()
        const viewport=el('viewport').getBoundingClientRect()
        if(!box.height) m.hidden++
        else if(box.x+box.width/2<viewport.x || box.x+box.width/2>viewport.right) m.offscreen++
        m.scroll=Math.max(m.scroll,el('viewport').scrollLeft)
      } else if(m.frames) {
        m.elapsed=now-start
        return
      }
      requestAnimationFrame(sample)
    }
    el('play').click()
    requestAnimationFrame(sample)
  })
  await page.waitForFunction(()=>stats.elapsed>0,null,{timeout:duration+8000})
  const m=await page.evaluate(()=>stats)
  const sorted=m.gaps.sort((a,b)=>a-b)
  console.log('Chrome wall clock',Math.round(m.elapsed),'ms, expected',Math.round(duration),'ms,',
    m.bars.length,'bars,',m.frames,'display frames, p95 gap',sorted[Math.floor(sorted.length*.95)].toFixed(1),
    'ms, max',sorted.at(-1).toFixed(1),'ms, max scroll',m.scroll,'px, hidden',m.hidden,'offscreen',m.offscreen)
  assert.deepEqual(errors,[])
  assert.deepEqual(m.bars,study.bars.map(b=>b.index+1).filter((bar,i,a)=>bar!==a[i-1]))
  assert(Math.abs(m.elapsed-duration)<250,'Elapsed playback drift exceeds 250 ms')
  assert.equal(m.hidden,0,'Cursor went missing during playback')
  assert.equal(m.offscreen,0,'Interpolated cursor left the viewport')
  assert.equal(await page.isVisible('#error'),false)
  assert.equal(await page.isVisible('#cursor'),false)
  assert.equal(await page.innerText('#sync'),'End of solo')
} finally {
  await browser.close()
  await server.close()
}
