// Exercise a real local file without touching the player's profile, sound or log.
import { readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { readScore, fingerLabel, marker, at } from '../src/score.ts'
import { targets } from '../src/targets.ts'
import { watchBacking, checkBacking } from './check-backing.mjs'
import { replay, replayDisplay } from './replay.mjs'
import { fingerprint } from '../src/persist.ts'

const path=resolve(process.env.TRAINER_SCORE || '../fixtures/lick.alphatex')
const bytes=readFileSync(path)
const study=readScore(bytes,path)
const hash=await fingerprint(bytes)
const items=targets(study)
const notes=study.cues.flatMap(c=>c.beat.notes)
assert(items.length && study.bars.length)
assert(study.cues.every((c,i,a)=>c.start<c.end && (!i || c.start>=a[i-1].end)))
assert(items.every(t=>t.start<t.end && t.options.length))
console.log(basename(path),hash)
console.log({bars:study.bars.length,beats:study.end/960,tempos:study.tempos,notes:notes.length,targets:items.length,
  ties:notes.filter(n=>n.isTieDestination).length,slurs:notes.filter(n=>n.isHammerPullOrigin).length,
  slides:notes.filter(n=>n.slideOutType).length,bends:notes.filter(n=>n.bendPoints?.length).length,
  vibrato:notes.filter(n=>n.vibrato).length,harmonics:notes.filter(n=>n.isHarmonic).length,
  unknown:study.cues.filter(c=>marker(c)?.[2]==='?').length})
const frames=replay(study,hash)
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({channel:'chrome', args:['--mute-audio']})
try {
  const page=await browser.newPage({viewport:{width:1170,height:940}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const location=route.request().url()
    if(location.startsWith(url)||location.startsWith('data:')) return route.continue()
    errors.push('Unexpected request outside the app')
    return route.abort()
  })
  await watchBacking(page)
  await page.goto(url)
  const loaded=async()=>{
    await page.waitForFunction(prefix=>document.getElementById('source').textContent.includes(prefix),hash.slice(0,8))
    await page.waitForSelector('#notation svg')
    assert.equal(await page.locator('#first option').count(),study.bars.length)
    assert.equal(await page.innerText('#tuning'),study.tuning)
  }
  await page.waitForSelector('#trainer:not([inert])')
  await page.setInputFiles('#file',path)
  await loaded()
  const timings=[]
  for(const zoom of ['plus','minus']) {
    await page.click('#'+zoom)
    for (let i=0;i<study.bars.length;i++) {
      const index=zoom==='plus'?i:study.bars.length-1-i
      const bar=study.bars[index]
      const start=performance.now()
      await page.selectOption('#loop',String(2+2*index))
      const cue=at(study.cues,bar.start)
      if(marker(cue)) {
        const label=fingerLabel(marker(cue))
        await page.waitForFunction(expected=>document.getElementById('suggestion').textContent===expected,label,{timeout:3000})
      }
      await page.waitForFunction(()=>{
        const cursor=document.getElementById('cursor').getBoundingClientRect()
        const view=document.getElementById('viewport').getBoundingClientRect()
        return cursor.height>0 && cursor.left>=view.left-1 && cursor.left<view.right
      },undefined,{timeout:3000})
      timings.push(performance.now()-start)
    }
  }
  await page.reload()
  await loaded()
  await checkBacking(page,study)
  assert.deepEqual(errors,[])
  assert.equal(await page.isVisible('#error'),false)
  timings.sort((a,b)=>a-b)
  console.log('Reopened after',timings.length,'bar selections, p95',Math.round(timings[Math.floor(.95*timings.length)]),'ms including automation')
  await page.close()
  await replayDisplay(browser,url,{name:basename(path),revision:hash,bytes:bytes.toString('base64')},frames,items.length)
} finally {
  await browser.close()
  await server.close()
}
