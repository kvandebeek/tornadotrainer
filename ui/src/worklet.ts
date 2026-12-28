import { analyser } from './wasm'
import type { Signal } from './judge'

declare const currentFrame: number
declare const sampleRate: number
declare class AudioWorkletProcessor { port: MessagePort }
declare function registerProcessor(name: string, type: typeof AudioWorkletProcessor): void

class GuitarProcessor extends AudioWorkletProcessor {
  private detect?: ReturnType<typeof analyser>
  private origin?: number
  private count = 0
  private peak = 0
  private hz = 0
  private notes: Signal[] = []
  constructor() {
    super()
    this.port.onmessage = ({data})=>{
      this.detect = analyser(data,sampleRate)
      this.port.postMessage({ready:true})
    }
  }
  private event = (e: Signal) => {
    e.ms += this.origin!
    this.notes.push(e)
    this.hz = e.kind==='off' ? 0 : e.hz ?? 0
  }
  process(inputs: Float32Array[][], outputs: Float32Array[][]) {
    const mono = inputs[0]?.[0]
    if (!mono || !this.detect) return true
    this.origin ??= currentFrame * 1000 / sampleRate
    for (const x of mono) this.peak = Math.max(this.peak,Math.abs(x))
    this.detect(mono,this.event)
    outputs[0][0].set(mono)
    this.count += mono.length
    if (this.count >= sampleRate / 60) {
      this.port.postMessage({elapsed:(currentFrame+mono.length)*1000/sampleRate,
        notes:this.notes,peak:this.peak,frequency:this.hz})
      this.count = this.peak = this.notes.length = 0
    }
    return true
  }
}
registerProcessor('guitar-input',GuitarProcessor)
