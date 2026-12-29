// A real, muted Chrome audio graph with a synthetic MediaStream. Never open
// a physical microphone or reuse the user's browser profile or history.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const output = process.env.TRAINER_FIXTURES ?? resolve('../build')
const server = await preview({preview:{host:'127.0.0.1',port:0}})
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']})
const errors = []

async function open() {
  const page = await browser.newPage({viewport:{width:1170,height:940}})
  page.setDefaultTimeout(7500)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{
    if(!req.url().startsWith(url) && !req.url().startsWith('data:')) errors.push(req.url())
  })
  await page.addInitScript(()=>{
    window.outputs=[]
    window.streams=[]
    window.calls=0
    const Native = window.AudioContext
    window.AudioContext=class extends Native {
      constructor(...args){ super(...args); window.ctx=this }
      async setSinkId(id) {
        if(id==='unplugged') throw new DOMException('Disconnected','NotFoundError')
        if(id==='pending') await new Promise(resolve=>window.releaseSink=resolve)
        this.route=id
      }
      get sinkId() { return this.route||'' }
      createBufferSource(){
        const src=super.createBufferSource(), start=src.start.bind(src)
        src.start=(time,offset)=>{
          const x=src.buffer.getChannelData(0)
          let peak=0
          for(const v of x) peak=Math.max(peak,Math.abs(v))
          outputs.push({duration:src.buffer.duration,loop:src.loop,start:src.loopStart,
            end:src.loopEnd,time:time-this.currentTime,offset,peak})
          start(time,offset)
        }
        return src
      }
    }
    navigator.mediaDevices.getUserMedia=async ({audio})=>{
      calls++
      if (window.deny || audio.echoCancellation || audio.noiseSuppression || audio.autoGainControl)
        throw new DOMException('Denied','NotAllowedError')
      window.destination=ctx.createMediaStreamDestination()
      streams.push(destination.stream)
      return destination.stream
    }
    navigator.mediaDevices.enumerateDevices=async()=>[
      {deviceId:'mock',kind:'audioinput',label:'Synthetic'},
      {deviceId:'default',kind:'audiooutput',label:'Mac headphones',groupId:'jack'},
      {deviceId:'jack',kind:'audiooutput',label:'External Headphones',groupId:'jack'},
      {deviceId:'pending',kind:'audiooutput',label:'Slow output',groupId:'other'},
      {deviceId:'unplugged',kind:'audiooutput',label:'Unavailable output',groupId:'gone'}]
  })
  await page.goto(url)
  await page.waitForSelector('#trainer:not([inert]) #focus-note:visible')
  return page
}

async function start(p) {
  await p.click('#listen')
  await p.waitForFunction(()=>document.getElementById('audio-state').textContent.includes('Dry input'))
  assert(!await p.isChecked('#monitor'))
}

function impulse(peak){
  const n=1024
  const b=Buffer.alloc(44+2*n)
  b.write('RIFF')
  b.writeUInt32LE(b.length-8,4)
  b.write('WAVEfmt ',8)
  b.writeUInt32LE(16,16)
  b.writeUInt16LE(1,20)
  b.writeUInt16LE(1,22)
  b.writeUInt32LE(48000,24)
  b.writeUInt32LE(96000,28)
  b.writeUInt16LE(2,32)
  b.writeUInt16LE(16,34)
  b.write('data',36)
  b.writeUInt32LE(n*2,40)
  b.writeInt16LE(peak,44+2*64)
  return b
}

async function cabinets(p) {
  const load=(name,buffer)=>p.setInputFiles('#ir-file',{name,mimeType:'audio/wav',buffer})
  await p.click('#cabinet')
  await load('a.wav',impulse(16384))
  await p.waitForFunction(()=>document.getElementById('cab-state').textContent.includes('Cabinet active'))
  await p.selectOption('#capture','1')
  await load('b.wav',impulse(8192))
  await p.waitForFunction(()=>document.getElementById('cab-state').textContent.includes('b.wav'))
  for (const value of ['50','100','0']) {
    await p.locator('#blend').fill(value)
    assert.match(await p.innerText('#cab-state'),/active/)
  }
  for(const [name,buffer] of [['bad.wav',Buffer.of(1,2)],['silent.wav',impulse(0)]]) {
    await load(name,buffer)
    await p.waitForFunction(()=>document.getElementById('cab-state').textContent.includes('Previous sound retained'))
    await p.click('#cabinet')
    await p.click('#cabinet')
    assert.match(await p.innerText('#cab-state'),/active.*a.wav.*b.wav/)
  }
  await p.selectOption('#micA','2')
  assert.match(await p.innerText('#cab-state'),/missing/)
  await p.selectOption('#micA','0')
  await p.click('#cabinet')
  console.log('Cabinet convolution, blend controls, bypass and failed replacement passed')
}

async function input() {
  const p=await open()
  await p.click('#audio summary')
  assert.equal(await p.evaluate(()=>calls),0)
  await p.evaluate(()=>window.deny=true)
  await p.click('#listen')
  await p.waitForFunction(()=>document.getElementById('audio-state').textContent.includes('Retry'))
  await p.evaluate(()=>window.deny=false)
  await start(p)
  assert.match(await p.innerText('#audio-note'),/Input 1.*Mac headphones.*Hz.*estimate/)
  await p.click('#monitor')
  await p.click('#bypass')
  await p.locator('#gain').fill('64')
  await p.click('#monitor')
  await cabinets(p)
  await p.selectOption('#channel','1')
  await p.waitForFunction(()=>streams.length===2 && !document.getElementById('monitor').disabled)
  await p.waitForFunction(()=>['a.wav','b.wav'].every(f=>document.getElementById('cab-state').textContent.includes(f)))
  assert.match(await p.innerText('#audio-note'),/Input 2/)
  // Distinct simultaneous inputs prove which channel reaches the detector.
  await p.evaluate(()=>{
    const pair=ctx.createChannelMerger(2)
    for (const [i,hz] of [220,440].entries()) {
      const o=new OscillatorNode(ctx,{frequency:hz})
      o.connect(pair,0,i)
      o.start()
    }
    pair.connect(destination)
  })
  await p.waitForFunction(()=>document.getElementById('web-reading').textContent.startsWith('A4'))
  await p.selectOption('#capture','1')
  await p.click('#ir-forget')
  await p.waitForFunction(()=>document.getElementById('cab-state').textContent.includes('a.wav'))
  assert.doesNotMatch(await p.innerText('#cab-state'),/b.wav/)
  const live=()=>p.evaluate(()=>streams.flatMap(s=>s.getTracks()).filter(t=>t.readyState==='live').length)
  assert.equal(await live(),1)
  await p.evaluate(()=>streams.at(-1).getTracks()[0].dispatchEvent(new Event('ended')))
  await p.waitForFunction(()=>document.getElementById('audio-state').textContent.includes('disconnected'))
  assert.equal(await live(),0)
  await p.reload()
  await p.waitForSelector('#focus-note:visible')
  assert.equal(await p.inputValue('#gain'),'64')
  assert.equal(await p.evaluate(()=>calls),0)
  await p.click('#audio summary')
  await start(p)
  await p.waitForFunction(()=>document.getElementById('cab-state').textContent.includes('a.wav'))
  assert.doesNotMatch(await p.innerText('#cab-state'),/b.wav/)
  await p.click('#monitor')
  await p.evaluate(()=>navigator.mediaDevices.dispatchEvent(new Event('devicechange')))
  await p.waitForFunction(()=>document.getElementById('audio-state').textContent.includes('route changed'))
  assert.equal(await live(),0)
  assert(!await p.isChecked('#monitor'))
  await p.close()
  console.log('Input permission, retry, channel change, muted monitoring, disconnect and amp restore passed')
}

async function playbackDevices() {
  const p=await open()
  await p.click('#audio summary')
  assert(await p.isDisabled('#output'))
  await start(p)
  await p.click('#monitor')
  await p.selectOption('#output','jack')
  await p.waitForFunction(()=>document.getElementById('audio-note').textContent.includes('External Headphones'))
  assert.equal(await p.evaluate(()=>ctx.sinkId),'jack')
  assert(!await p.isChecked('#monitor'))
  const live=()=>p.evaluate(()=>streams.flatMap(s=>s.getTracks()).filter(t=>t.readyState==='live').length)
  assert.equal(await live(),1)
  await p.selectOption('#output','unplugged')
  await p.waitForFunction(()=>document.getElementById('audio-state').textContent.includes('Playback device unavailable'))
  assert.equal(await live(),0)
  assert(await p.isDisabled('#monitor'))
  await p.click('#click')
  await p.click('#play')
  assert.equal(await p.getAttribute('#play','aria-label'),'Play')
  await p.selectOption('#output','pending')
  await p.click('#play')
  await p.waitForFunction(()=>!!window.releaseSink)
  await p.selectOption('#output','jack')
  await p.evaluate(()=>releaseSink())
  assert.equal(await p.getAttribute('#play','aria-label'),'Play')
  await p.click('#play')
  await p.waitForFunction(()=>document.getElementById('play').getAttribute('aria-label')==='Pause')
  assert.equal(await p.evaluate(()=>ctx.sinkId),'jack')
  assert.equal(await live(),0)
  await p.evaluate(()=>navigator.mediaDevices.dispatchEvent(new Event('devicechange')))
  await p.waitForFunction(()=>ctx.state==='closed')
  assert.equal(await p.getAttribute('#play','aria-label'),'Play')
  await p.selectOption('#output','')
  await start(p)
  assert.equal(await live(),1)
  assert.equal(await p.evaluate(()=>ctx.sinkId),'')
  await p.close()
  console.log('Split input/output, silent reconnect, missing output, superseded route and playback-only disconnect passed')
}

async function relink(){
  const p=await browser.newPage()
  p.on('pageerror',err=>errors.push(err.message))
  await p.addInitScript(()=>{
    window.handlers={}
    window.sent=[]
    window.__JUCE__={backend:{
      addEventListener(name,fn){handlers[name]=fn},
      emitEvent(name,data){
        sent.push({name,data})
        if(name==='ready') {
          handlers.preferences({revision:'a'.repeat(64)})
          handlers.history([])
          handlers.warning('Locate the saved score with Open tab to resume practice.')
        }
      }
    }}
  })
  await p.goto(url)
  await p.waitForSelector('#error:visible')
  assert.match(await p.innerText('#error'),/Locate/)
  const accepted=()=>p.evaluate(()=>sent.filter(x=>x.name==='save').map(x=>x.data.revision))
  await p.click('#open')
  assert.equal(await p.evaluate(()=>sent.at(-1).name),'openTab')
  // A cancelled chooser has no tab payload.
  assert.deepEqual(await accepted(),[])
  const offer=async(name,text,revision,review=false)=>p.evaluate(payload=>handlers.tab(payload),
    {name,bytes:Buffer.from(text).toString('base64'),revision:revision.repeat(64),review})
  const tex=String.raw`\title "Relink" \tempo 110 . :1 2.2`
  await offer('moved.tex',tex,'a')
  assert.equal(await p.innerText('#title'),'Relink')
  assert.deepEqual(await accepted(),['a'.repeat(64)])
  await offer('invalid.gp','bad input','b')
  assert.match(await p.innerText('#error'),/previous score/)
  assert.equal(await p.innerText('#title'),'Relink')
  assert.equal((await accepted()).length,1)
  await offer('moved.tex',tex.replace('Relink','Changed'),'c',true)
  assert.match(await p.innerText('#error'),/Confirm/)
  await p.click('#plus')
  assert.equal((await accepted()).length,1)
  await p.click('#apply')
  assert.equal((await accepted()).at(-1),'c'.repeat(64))
  assert.equal(await p.innerText('#title'),'Changed')
  await p.close()
  console.log('Simulated AU bridge · missing, cancelled, moved, corrupt and edited tabs passed')
}

async function slowSelection() {
  const p=await open()
  await p.evaluate(()=>{
    const read=File.prototype.arrayBuffer
    File.prototype.arrayBuffer=async function(){
      if(this.name.startsWith('slow')) await new Promise(resolve=>{ window.resumeFile=resolve })
      return read.call(this)
    }
  })
  const load=(name,title)=>p.setInputFiles('#file',{name,mimeType:'text/plain',
    buffer:Buffer.from(String.raw`\title "${title}" \tempo 110 . :1 2.2`)})
  const resume=()=>p.evaluate(async()=>{
    // Drain both the delayed read and the following asynchronous digest.
    const digest=crypto.subtle.digest.bind(crypto.subtle)
    await new Promise(resolve=>{
      crypto.subtle.digest=async(...args)=>{
        const value=await digest(...args)
        crypto.subtle.digest=digest
        setTimeout(resolve,0)
        return value
      }
      resumeFile()
    })
  })
  await load('slow.tex','Older')
  await load('fresh.tex','Newer')
  await p.waitForFunction(()=>document.getElementById('title').textContent==='Newer')
  await resume()
  assert.equal(await p.innerText('#title'),'Newer')
  await load('slow2.tex','Stale')
  await p.click('#reset')
  await resume()
  assert.equal(await p.innerText('#title'),'Solo study 01')
  await p.reload()
  await p.waitForSelector('#trainer:not([inert])')
  assert.equal(await p.innerText('#title'),'Solo study 01')
  await p.close()
  console.log('Overlapping score imports and reset during a delayed read passed')
}

async function files() {
  const p=await open()
  const file={name:'test.tex',mimeType:'text/plain',buffer:Buffer.from(String.raw`\title "Test tab" \tempo 110 . \ro \rc 2 :1 2.2`)}
  await p.setInputFiles('#file',file)
  await p.waitForFunction(()=>document.getElementById('title').textContent==='Test tab')
  await p.click('#settings summary')
  await p.selectOption('#hint','3')
  assert.match(await p.innerText('#suggestion'),/Ring/)
  assert.match(await p.innerText('#finger-source'),/Verified/i)
  await p.selectOption('#first','1')
  await p.click('#apply')
  await p.click('#plus')
  await p.setInputFiles('#file',{...file,buffer:Buffer.from([1,2,3]),name:'test.gp'})
  await p.waitForSelector('#error:visible')
  await p.reload()
  await p.waitForFunction(()=>document.getElementById('title').textContent==='Test tab')
  assert.equal(await p.innerText('#scale'),'125%')
  assert.match(await p.innerText('#scope'),/repeat 2/)
  await p.click('#reset')
  await p.reload()
  await p.waitForSelector('#focus-note:visible')
  assert.equal(await p.innerText('#title'),'Solo study 01')
  await p.setViewportSize({width:390,height:844})
  await p.selectOption('#loop',{label:'Bar 4'})
  await p.waitForFunction(()=>document.getElementById('viewport').scrollLeft>0)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await p.evaluate(()=>{ Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')} })
  await p.click('#plus')
  assert.match(await p.innerText('#error'),/save locally/)
  await p.close()
  console.log('Invalid replacement, saved repeat and zoom, forget, mobile scrolling and quota failure passed')
}

async function backing() {
  const p=await open()
  for (const selector of ['#audio summary','#backing','#mute-lead','#count-in']) await p.click(selector)
  await p.waitForFunction(()=>!document.getElementById('play').disabled)
  assert.match(await p.innerText('#backing-state'),/ready/)
  await p.selectOption('#loop',{label:'Bar 2'})
  await p.click('#play')
  assert.match(await p.innerText('#sync'),/Count in/)
  const performance=await p.evaluate(()=>outputs[0])
  assert.equal(performance.duration,8)
  assert.equal(performance.loop,true)
  assert.equal(performance.start,2)
  assert.equal(performance.end,4)
  assert(performance.peak>0)
  assert(Math.abs(performance.time-2)<.05)
  await p.click('#play')
  await p.selectOption('#ratio','60')
  await p.waitForFunction(()=>!document.getElementById('play').disabled)
  await p.click('#play')
  assert.equal(await p.evaluate(()=>outputs[1].duration),10)
  await p.close()
  console.log('Local instruments, backing duration, loop and count-in passed')
}

async function calibrate() {
  const p=await open()
  for (const sel of ['#audio summary','#click']) await p.click(sel)
  await start(p)
  await p.selectOption('#loop','0')
  await p.click('#audio summary')
  await p.click('#settings summary')
  await p.waitForTimeout(300)
  // Place one muted synthetic strike on each of the eight requested clicks.
  await p.evaluate(()=>{
    document.getElementById('play').click()
    document.getElementById('calibrate').click()
    const first=Number(document.getElementById('advice').textContent.match(/(\d+)\.$/)?.[1])
    if (!Number.isFinite(first)) throw Error('Calibration did not start')
    const origin=ctx.currentTime+first*.5+.012
    for(let i=0;i<8;i++){
      const tone=ctx.createOscillator()
      tone.connect(destination)
      tone.start(origin+i*.5)
      tone.stop(origin+i*.5+.05)
    }
  })
  await p.waitForSelector('#accept:visible',{timeout:8000})
  const proposed=Number(await p.inputValue('#delay'))
  assert(proposed>0 && proposed<100)
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('trainer.settings.v1')||'{}').offsets),undefined)
  await p.click('#accept')
  assert.equal(await p.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('trainer.settings.v1')).offsets)[0]),proposed)
  await p.click('#calibrate')
  await p.click('#cancel')
  assert.equal(+await p.inputValue('#delay'),proposed)
  await p.close()
  console.log('Eight-click timing proposal, acceptance, persistence and cancellation passed')
}

async function practice(speed) {
  const p=await open()
  await p.click('#audio summary')
  await start(p)
  await p.selectOption('#ratio',String(speed))
  if (speed===100) await p.click('#count-in')
  await p.click('#audio summary')
  await p.waitForTimeout(300)
  await p.evaluate(encoded=>{
    const f32=new Float32Array(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer)
    const source=ctx.createBufferSource()
    const buffer=ctx.createBuffer(1,f32.length,48000)
    buffer.copyToChannel(f32,0)
    source.buffer=buffer
    source.connect(destination)
    // The test graph has a short capture delay. Put the first pluck just
    // inside the left window, never before the scored interval.
    const latency=document.getElementById('delay')
    latency.value='12'
    latency.dispatchEvent(new Event('change'))
    document.getElementById('play').click()
    const count=document.getElementById('count-in').checked?1.5:0
    source.start(ctx.currentTime+count+.008)
  },readFileSync(resolve(output,'exercise-'+speed+'.f32')).toString('base64'))
  await p.waitForTimeout(600000/speed-350+(speed===100?1500:0))
  await p.screenshot({path:resolve(output,'live-'+speed+'.png')})
  await p.waitForFunction(()=>document.getElementById('accuracy').textContent!=='—')
  await p.click('#play')
  await p.click('#review summary')
  await p.screenshot({path:resolve(output,'scored-'+speed+'.png'),fullPage:true})
  const result=await p.innerText('#result')
  assert.equal(await p.innerText('#hit'),'30',result)
  assert.equal(await p.innerText('#extras'),'0',result)
  await p.reload()
  await p.waitForSelector('#focus-note:visible')
  assert.equal(await p.innerText('#hit'),'30')
  assert.match(await p.innerText('#streak'),/1\/3/)
  await p.close()
  console.log('Chrome capture, AudioWorklet, clean pass and history at '+speed+'% passed')
}

try {
  await relink()
  await slowSelection()
  await files()
  await input()
  await playbackDevices()
  await backing()
  await calibrate()
  for(const speed of [100,60]) await practice(speed)
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  await server.close()
}
