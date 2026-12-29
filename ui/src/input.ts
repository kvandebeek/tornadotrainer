import type { Frame } from './bridge'
import { Amp } from './amp'
import { browserSetup } from './persist'
import workletUrl from './worklet.ts?worker&url'

async function withTimeout(task:Promise<void>) {
  let timer=0
  try {
    await Promise.race([task,new Promise<never>((_,reject)=>{
      timer=window.setTimeout(()=>reject(Error('Audio worklet did not start in time.')),5000)
    })])
  } finally { clearTimeout(timer) }
}

export type Pulse = Pick<Frame,'elapsed'|'peak'|'frequency'|'notes'>

export function canRoute(ctx:AudioContext): ctx is AudioContext & {
  setSinkId: (id:string)=>Promise<void>, readonly sinkId:unknown
} {
  return 'setSinkId' in ctx && typeof ctx.setSinkId==='function'
}

// Keep the initial graph silent until Chrome confirms the requested route.
// Changing the system output would affect every app on the Mac.
export async function connectOutput(ctx:AudioContext, id:string) {
  if (id) {
    if (!canRoute(ctx)) throw Error('Use the system output in this browser.')
    try { await ctx.setSinkId(id) }
    catch { throw Error('Playback device unavailable. Check headphones or choose another output.') }
    if (ctx.sinkId !== id) throw Error('Playback device changed. Choose the output again.')
  }
  await ctx.resume()
}

export class Guitar {
  context?: AudioContext
  private stream?: MediaStream
  private serial = 0
  amp?: Amp
  get active() { return !!this.amp }

  close() {
    ++this.serial
    this.stream?.getTracks().forEach(t=>t.stop())
    if (this.context) {
      this.context.onstatechange = null
      void this.context.close()
    }
    this.context = this.amp = this.stream = undefined
  }

  async open(id:string, channel:number, sink:string, pulse:(data:Pulse)=>void, lost:(reason:string)=>void) {
    this.close()
    const token = this.serial
    try {
      const ctx = this.context = new AudioContext({latencyHint:'interactive'})
      await connectOutput(ctx,sink)
      if (token!==this.serial) return
      const audio={
        deviceId:id ? {exact:id} : undefined,channelCount:{ideal:Math.max(2,channel+1)},
        latency:{ideal:0},echoCancellation:false,noiseSuppression:false,autoGainControl:false
      }
      const stream = await navigator.mediaDevices.getUserMedia({video:false,audio})
      if(token!==this.serial) {stream.getTracks().forEach(t=>t.stop());return}
      this.stream=stream
      const track=stream.getAudioTracks()[0]
      const settings=track.getSettings()
      const width=settings.channelCount??1
      if (!Number.isInteger(channel) || channel<0 || channel>=width)
        throw Error('Chrome provides '+width+' channel(s) here. Select input 1 or another available channel.')
      const stop = (why:string)=>{if(token===this.serial){this.close();lost(why)}}
      track.onended = ()=>stop('Input disconnected. Reconnect and start input again.')
      ctx.onstatechange=()=>{if(ctx.state!=='running') stop('Audio suspended. Start input again.')}
      const [module,,devices] = await Promise.all([
        fetch(new URL('detector.wasm',document.baseURI)).then(async r=>{
          if (!r.ok) throw Error('Run make wasm to enable guitar input.')
          return WebAssembly.compile(await r.arrayBuffer())
        }),withTimeout(ctx.audioWorklet.addModule(workletUrl)),navigator.mediaDevices.enumerateDevices()
      ])
      if (token!==this.serial) return
      const setup=await browserSetup(devices,settings.deviceId||id,sink,ctx.sampleRate,channel)
      if (token!==this.serial) return
      const node = new AudioWorkletNode(ctx,'guitar-input',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]})
      const splitter = ctx.createChannelSplitter(width)
      ctx.createMediaStreamSource(stream).connect(splitter)
      splitter.connect(node,channel)
      this.amp = new Amp(ctx,node)
      node.onprocessorerror=()=>stop('Input analysis stopped. Restart input to retry.')
      node.port.onmessage=({data})=>{ if(token===this.serial && !data.ready) pulse(data) }
      node.port.postMessage(module)
      const outputs=devices.filter(d=>d.kind==='audiooutput')
      const output=outputs.find(d=>d.deviceId===(sink||'default'))
      if(sink && !output) throw Error('Playback device disappeared. Check the output.')
      return {devices:devices.filter(d=>d.kind==='audioinput'),settings,ctx,outputs,output,setup}
    } catch (e) {
      if(token!==this.serial) return
      this.close()
      throw e
    }
  }
}

export function click(ctx:AudioContext,ms:number) {
  const start = Math.max(ctx.currentTime,ms/1000)
  const tone = new OscillatorNode(ctx,{frequency:1000})
  const level = new GainNode(ctx,{gain:0})
  level.gain.setValueAtTime(.055,start)
  level.gain.exponentialRampToValueAtTime(.0001,start+.022)
  tone.connect(level).connect(ctx.destination)
  tone.start(start)
  tone.stop(start+.025)
  return tone
}
