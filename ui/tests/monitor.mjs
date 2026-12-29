// Run the unmodified Web Audio graph against deterministic test signals in
// Chrome. Nothing connects to a sound device or requests capture permission.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false}})
await server.listen()
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try {
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(server.resolvedUrls.local[0])
  // Use Chrome's own sink API for a real failure, independent of the
  // simulated route changes in browser.mjs. Never route a signal to it.
  const unavailable=await page.evaluate(async()=>{
    const { connectOutput }=await import('/src/input.ts')
    const ctx=new AudioContext({sinkId:{type:'none'}})
    try { await connectOutput(ctx,'tornado-test-unavailable') }
    catch(e) { return e.message }
    finally { await ctx.close() }
  })
  assert.match(unavailable,/Playback device unavailable|Use the system output/)
  const result=await page.evaluate(async()=>{
    const { Amp,defaults }=await import('/src/amp.ts')
    const rate=48000
    const cabinet={...defaults,master:100,cabinet:true}
    function capture(amplitude,delay=64) {
      const samples=1024
      const bytes=new ArrayBuffer(44+samples*2)
      const view=new DataView(bytes)
      const text=(offset,value)=>new Uint8Array(bytes).set(new TextEncoder().encode(value),offset)
      text(0,'RIFF')
      text(8,'WAVEfmt ')
      text(36,'data')
      for (const [at,n] of [[4,bytes.byteLength-8],[16,16],[24,rate],[28,rate*2],[40,samples*2]]) view.setUint32(at,n,true)
      for (const [at,n] of [[20,1],[22,1],[32,2],[34,16],[44+2*delay,amplitude*32768]]) view.setInt16(at,n,true)
      return bytes
    }
    const graph=()=>{
      const ctx=new OfflineAudioContext(1,rate,rate)
      const source=ctx.createBufferSource()
      const buffer=new AudioBuffer({length:rate,sampleRate:rate})
      source.buffer=buffer
      const amp=new Amp(ctx,source)
      return {ctx,amp,source,data:buffer.getChannelData(0)}
    }
    const response=[]
    for(const blend of [0,50,100]){
      const {ctx,amp,source,data}=graph()
      data[rate/2]=1
      const file=new File([],'slow.wav')
      let finish
      file.arrayBuffer=()=>new Promise(resolve=>finish=resolve)
      const slow=amp.load(0,file)
      // Compare to the decoded PCM (positive and negative 16-bit
      // samples can use different full-scale divisors).
      const a=(await ctx.decodeAudioData(capture(.5))).getChannelData(0)[64]
      const b=(await ctx.decodeAudioData(capture(-.25,96))).getChannelData(0)[96]
      await amp.load(0,capture(.5))
      finish(capture(.875))
      if(await slow) throw Error('A stale read won')
      await amp.load(1,capture(-.25,96))
      let rejected=false
      try { await amp.load(0,capture(0)) } catch { rejected=true }
      if(!rejected) throw Error('Silent replacement accepted')
      if(!amp.update({...cabinet,blend},true)) throw Error('No cabinet')
      source.start()
      const wav=(await ctx.startRendering()).getChannelData(0)
      let error=0
      for(let i=0;i<wav.length;i++) {
        const expected=i===rate/2+64 ? a*(1-blend/100) : i===rate/2+96 ? b*blend/100 : 0
        error=Math.max(error,Math.abs(wav[i]-expected))
      }
      response.push(error)
    }
    const {ctx,amp,source,data}=graph()
    data.fill(.25)
    for (let i=0;i<3;i++) await amp.load(i,capture([.5,-.5,.25][i]))
    amp.update(cabinet,true)
    source.start()
    // Switch on consecutive render quanta. End at one fixed setting and
    // verify the graph has converged without a gain spike or a dropout.
    const changes=[]
    for(let i=0;i<150;i++){
      changes.push(ctx.suspend((128*(100+i)+64)/rate).then(async()=>{
        if(i%15===0) await amp.load(2,capture(i%30===0?.75:.25))
        amp.update({...cabinet,micA:i%3,micB:(i+1)%3,blend:i===149?100:i%101},true)
        await ctx.resume()
      }))
    }
    const out=(await ctx.startRendering()).getChannelData(0)
    await Promise.all(changes)
    let step=0,peak=0
    for(let i=11000;i<out.length;i++){
      step=Math.max(step,Math.abs(out[i]-out[i-1]))
      peak=Math.max(peak,Math.abs(out[i]))
    }
    const levels=[]
    for (const gain of [0,100]){
      const {ctx,amp,source,data}=graph()
      for(let j=0;j<data.length;j++) data[j]=.12*Math.sin(2*Math.PI*220*j/rate)
      amp.update({...defaults,bypass:false,gain,master:60},true)
      const mute=ctx.suspend(.6).then(()=>{amp.update(defaults,false);return ctx.resume()})
      source.start()
      const signal=(await ctx.startRendering()).getChannelData(0)
      await mute
      if(signal.some(x=>!Number.isFinite(x)||Math.abs(x)>1)) throw Error('Non-finite or overloaded output')
      if(signal.slice(-1000).some(x=>Math.abs(x)>1e-5)) throw Error('Monitor did not mute')
      levels.push(Math.max(...signal.slice(15000,23000)))
    }
    return {response,step,peak,end:out.at(-1),levels}
  })
  console.log('Offline impulse errors and switching results',result)
  assert(result.response.every(error=>error<1e-5))
  assert(result.peak<=.188 && result.step<.001)
  assert(Math.abs(result.end-.125)<1e-5)
  assert(result.levels[0]>.001 && result.levels[1]>2*result.levels[0])
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  await server.close()
}
