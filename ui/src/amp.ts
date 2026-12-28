export interface Tone {
  gain:number, bass:number, middle:number, treble:number, master:number,
  bypass:boolean, cabinet:boolean, blend:number, micA:number, micB:number
}
export const defaults:Tone = {gain:35,bass:0,middle:0,treble:0,master:15,bypass:true,
  cabinet:false,blend:0,micA:0,micB:1}

export function driveCurve(length=4097) {
  return Float32Array.from({length},(_,i)=>Math.tanh(2*(2*i/(length-1)-1)))
}
export function mix(blend:number): [number,number] {
  const b = Math.min(1,Math.max(0,blend/100))
  return [1-b,b]
}

// Preserve the capture's timing, including any leading silence. Limit its
// duration and reject empty, nonfinite or effectively silent impulses.
export function validImpulse(buffer:Pick<AudioBuffer,"duration"|"numberOfChannels"|"getChannelData">) {
  if (buffer.duration>2 || ![1,2].includes(buffer.numberOfChannels)) return false
  let peak=0
  for(let n=0;n<buffer.numberOfChannels;n++) {
    for(const x of buffer.getChannelData(n)) {
      if (!Number.isFinite(x)) return false
      peak=Math.max(peak,Math.abs(x))
    }
  }
  return peak>1e-6
}

export class Amp {
  private ctx: BaseAudioContext
  private gain: GainNode
  private dry: GainNode
  private wet: GainNode
  private tone: BiquadFilterNode[]
  private monitor: GainNode
  private cabinetIn: GainNode
  private direct: GainNode
  private slots = new Map<number, {node:ConvolverNode, gain:GainNode}>()
  private versions = new Map<number,number>()
  private settings = defaults
  private enabled = false

  constructor(ctx: BaseAudioContext, input: AudioNode) {
    this.ctx=ctx
    const filter = (type:BiquadFilterType,frequency:number) => new BiquadFilterNode(ctx,{type,frequency,Q:.72})
    this.gain = ctx.createGain()
    this.dry = ctx.createGain()
    this.wet = new GainNode(ctx,{gain:0})
    this.monitor = new GainNode(ctx,{gain:0})
    this.cabinetIn = ctx.createGain()
    this.direct = ctx.createGain()
    this.tone = [filter('lowshelf',160),filter('peaking',800),filter('highshelf',3200)]
    const stage = new WaveShaperNode(ctx,{curve:driveCurve(),oversample:'4x'})
    input.connect(this.gain).connect(filter('highpass',70)).connect(stage)
      .connect(this.tone[0]).connect(this.tone[1]).connect(this.tone[2]).connect(this.wet).connect(this.cabinetIn)
    input.connect(this.dry).connect(this.cabinetIn)
    this.cabinetIn.connect(this.direct).connect(this.monitor)
    this.monitor.connect(ctx.destination)
  }

  update(settings:Tone, enabled=this.enabled) {
    this.settings=settings
    this.enabled=enabled
    const {gain,bass,middle,treble,master,bypass,cabinet,micA,micB,blend}=settings
    const smooth = (param:AudioParam,value:number) => param.setTargetAtTime(value,this.ctx.currentTime,.009)
    smooth(this.gain.gain,10**((gain-25)/45))
    this.tone.forEach((f,i)=>smooth(f.gain,[bass,middle,treble][i]))
    smooth(this.dry.gain,bypass?1:0)
    smooth(this.wet.gain,bypass?0:.45)
    smooth(this.monitor.gain,enabled?(master/100)**2:0)
    const [a,b]=mix(blend)
    const active = cabinet && (!a || this.slots.has(micA)) && (!b || this.slots.has(micB))
    smooth(this.direct.gain,active?0:1)
    for (const [index,slot] of this.slots)
      smooth(slot.gain.gain,active ? (index===micA?a:0)+(index===micB?b:0) : 0)
    return active
  }

  private retire(slot:{node:ConvolverNode,gain:GainNode}) {
    slot.gain.gain.setTargetAtTime(0,this.ctx.currentTime,.009)
    // The audio clock pauses with a suspended context. Keep the retiring
    // convolver connected until the ramp has run on that clock.
    const end=this.ctx.currentTime+.09
    const disconnect=()=>{
      if(this.ctx.state!=='closed' && this.ctx.currentTime<end) {
        setTimeout(disconnect,100)
        return
      }
      this.cabinetIn.disconnect(slot.node)
      slot.node.disconnect()
      slot.gain.disconnect()
    }
    setTimeout(disconnect,100)
  }

  forget(index:number) {
    this.versions.set(index,(this.versions.get(index)??0)+1)
    const old=this.slots.get(index)
    this.slots.delete(index)
    if(old) this.retire(old)
    this.update(this.settings)
  }

  async load(index:number, data:ArrayBuffer|File) {
    // Reserve before reading bytes. A slower File.arrayBuffer can otherwise
    // take over a slot from a more recent selection.
    const version=(this.versions.get(index)??0)+1
    this.versions.set(index,version)
    const stale=()=>version!==this.versions.get(index) || this.ctx.state==='closed'
    let buffer:AudioBuffer
    try {
      if(data instanceof File && data.size>8*1024*1024) throw Error('Capture exceeds 8 MB.')
      const bytes=data instanceof File ? await data.arrayBuffer() : data
      if(stale()) return false
      buffer=await this.ctx.decodeAudioData(bytes)
      if(!validImpulse(buffer)) throw Error('Use an audible mono or stereo cabinet impulse up to two seconds.')
    } catch (error) {
      if(stale()) return false
      throw error
    }
    if(stale()) return false
    const prior=this.slots.get(index)
    const node=new ConvolverNode(this.ctx,{disableNormalization:true,buffer})
    const gain=new GainNode(this.ctx,{gain:0})
    this.cabinetIn.connect(node).connect(gain).connect(this.monitor)
    this.slots.set(index,{node,gain})
    this.update(this.settings)
    if (prior) this.retire(prior)
    return true
  }
}
