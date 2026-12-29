// Use Chrome's own synthetic devices so the identifiers and streams have
// their real lifetimes. No permission request reaches a physical microphone.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({preview:{host:'127.0.0.1',port:0}})
const browser = await chromium.launch({channel:'chrome', args:[
  '--mute-audio','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'
]})
try {
  const page=await browser.newPage()
  const errors=[]
  page.setDefaultTimeout(7500)
  page.on('pageerror',e=>errors.push(e.message))
  const connect=async()=>{
    await page.waitForSelector('#trainer:not([inert])')
    await page.click('#audio summary')
    await page.click('#listen')
    await page.waitForFunction(()=>document.getElementById('audio-state').textContent.includes('Dry input'))
    assert(!await page.isChecked('#monitor'))
  }
  await page.goto(server.resolvedUrls.local[0])
  await connect()
  await page.click('#settings summary')
  await page.fill('#delay','27')
  await page.locator('#delay').blur()
  const offsets=()=>page.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('trainer.settings.v1')).offsets))
  assert.deepEqual(await offsets(),[27])
  await page.reload()
  await connect()
  assert.equal(await page.inputValue('#delay'),'27','Same setup lost its calibration after reload')
  assert(!await page.isVisible('#error'))
  const switchRoute=async (field,id)=>{
    await page.selectOption(field,id)
    await page.waitForFunction(()=>document.getElementById('audio-state').textContent.includes('Dry input'))
    assert(!await page.isChecked('#monitor'))
  }
  const first=await page.inputValue('#device')
  const other=await page.locator('#device option').evaluateAll((opts,first)=>
    opts.filter(o=>o.value!==first && o.value!=='default').at(-1)?.value,first)
  assert(other,'Expected another synthetic input')
  await switchRoute('#device',other)
  assert.equal(await page.inputValue('#delay'),'0','Another device inherited a saved offset')
  assert.match(await page.innerText('#error'),/route changed/)
  await switchRoute('#device',first)
  assert.equal(await page.inputValue('#delay'),'27')
  assert(!await page.isVisible('#error'),'Stale calibration warning after switching back')
  const sink=await page.locator('#output option').last().getAttribute('value')
  assert(sink,'Expected another synthetic playback device')
  await switchRoute('#output',sink)
  assert.equal(await page.inputValue('#delay'),'0','Another output inherited a saved offset')
  await page.click('#settings summary')
  await page.fill('#delay','-12')
  await page.locator('#delay').blur()
  assert(!await page.isVisible('#error'),'Stale calibration warning after saving')
  await page.reload()
  await connect()
  assert.equal(await page.inputValue('#delay'),'27')
  await switchRoute('#output',sink)
  assert.equal(await page.inputValue('#delay'),'-12','Explicit output lost calibration')
  assert.deepEqual(await offsets(),[27,-12])
  assert.deepEqual(errors,[])
  console.log('Chrome virtual devices · retained separate input and output calibration after two reloads')
} finally {
  await browser.close()
  await server.close()
}
