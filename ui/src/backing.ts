import BackingWorker from './backing-worker.ts?worker'
import { el, show } from './panel'
import { ticks, type Study } from './score'
import type { Frame } from './bridge'
import { elapsedAt, timeline } from './session'

export interface BackingRequest {
  bytes:Uint8Array
  name:string
  track:number
  ratio:number
  mute:boolean
  seconds:number
}
export function audioTime(study:Study,ratio:number) {
  const segments: {tick:number,bpm:number,ms:number}[]=[]
  const tempos=study.tempos.length ? study.tempos : [{tick:0,bpm:study.score.tempo||120}]
  for(const {tick,bpm} of tempos) {
    const previous=segments.at(-1)
    segments.push({tick,bpm:bpm*ratio,ms:previous?elapsedAt(previous,tick):0})
  }
  const time=timeline(segments)
  return (qn:number)=>time(qn*ticks)/1000
}

export class Backing {
  private worker?:Worker
  private buffer?:AudioBuffer
  private source?:AudioBufferSourceNode
  private seconds?: (qn:number)=>number
  private timer=0
  private lastCycle=''
  private playButton=el('play') as HTMLButtonElement
  get selected() {return (el('backing') as HTMLInputElement).checked}
  get muted() {return (el('mute-lead') as HTMLInputElement).checked}
  stop() { this.source?.stop(); this.source=undefined }
  private clear() {
    this.stop()
    clearTimeout(this.timer)
    this.worker?.terminate()
    this.worker=undefined
    this.buffer=undefined
    this.playButton.disabled=false
  }

  prepare(study:Study,bytes:Uint8Array,name:string,ratio:number) {
    this.clear()
    if(!this.selected) {show('backing-state',''); return}
    if(this.muted && study.score.tracks.length===1) {
      show('backing-state','Only the lead is present. Unmute it or use the click.')
      return
    }
    this.seconds=audioTime(study,ratio)
    const request:BackingRequest={bytes,name,track:study.track,ratio,mute:this.muted,seconds:this.seconds(study.end/ticks)}
    show('backing-state','Preparing instruments…')
    this.playButton.disabled=true
    this.timer=window.setTimeout(()=>{
      const worker=this.worker=new BackingWorker()
      const fail=(msg:string)=>{ this.clear(); show('backing-state',msg+' Silent practice remains available.') }
      worker.onerror=()=>fail('Could not open the backing player.')
      worker.onmessage=({data})=>{
        if(this.worker!==worker) return
        if(data.error) return fail(data.error)
        try {
          const buffer=new AudioBuffer({length:data.left.length,numberOfChannels:2,sampleRate:data.rate})
          buffer.copyToChannel(data.left,0)
          buffer.copyToChannel(data.right,1)
          this.buffer=buffer
          this.playButton.disabled=false
          show('backing-state',this.muted?'Backing ready · lead muted':'Backing ready · lead included')
          worker.terminate()
          this.worker=undefined
        } catch {fail('Insufficient memory for this score.')}
      }
      worker.postMessage(request)
    },180)
  }

  follow(frame:Frame,ctx?:AudioContext) {
    if(!frame.playing) { this.stop(); return }
    if(!ctx || !this.buffer || !this.seconds || frame.ppq===undefined) return
    const key=frame.cycle?.join()??''
    if(this.source && frame.change!=='seek' && this.lastCycle===key) return
    this.stop()
    this.lastCycle=key
    const source=this.source=ctx.createBufferSource()
    source.buffer=this.buffer
    if(frame.cycle) {
      source.loop=true
      source.loopStart=this.seconds(frame.cycle[0])
      source.loopEnd=this.seconds(frame.cycle[1])
    }
    const start=frame.countUntil ?? frame.ppq
    const lead=Math.max(0,(start-frame.ppq)*60/frame.bpm!)
    source.connect(ctx.destination)
    source.start(ctx.currentTime+lead,Math.max(0,this.seconds(start)))
  }
}
