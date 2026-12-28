import { Backing } from './backing'
import { defaults, type Tone } from './amp'
import { click, Guitar, type Pulse } from './input'
import { el, show } from './panel'
import { numberIn } from './persist'
import type { Frame } from './bridge'

const input = (id:string)=>el(id) as HTMLInputElement
const select = (id:string)=>el(id) as HTMLSelectElement
const mics = ['Dynamic · on axis','Dynamic · off axis','Ribbon']
const knobs = ['gain','bass','middle','treble','master'] as const
const labels = ['Gain','Bass','Mid','Treble','Master']

export class BrowserAudio {
  private guitar = new Guitar()
  readonly backing = new Backing()
  private settings = {...defaults}
  private current?: Pulse
  private clickClock?: AudioContext
  private scheduled = new Map<number, OscillatorNode>()
  private previous = 0
  private lastBpm = 0
  private captures = new Map<number,string>()
  private loading = false
  get active() { return this.guitar.active }
  get time() {
    // User actions can run several worklet messages behind the audio thread.
    // Anchor them at the device time when they actually happen.
    if (!this.active || !this.guitar.context) return performance.now()
    const elapsed=this.guitar.context.currentTime*1000
    this.current={elapsed}
    return elapsed
  }

  constructor(pulse:(ms:number)=>void, reset:(id:string)=>void) {
    for(const id of ['micA','micB','capture'])
      select(id).replaceChildren(...mics.map((n,i)=>new Option(n,String(i))))
    for (let i=25;i<=120;i+=5) select('ratio').add(new Option(i+'%',String(i)))
    select('ratio').add(new Option('Custom',''))
    knobs.forEach((key,i)=>{
      const label = document.createElement('label')
      label.textContent = labels[i]
      const slider=label.appendChild(document.createElement('input'))
      slider.type='range'
      slider.id=key
      const filter=i>0 && i<4
      slider.min=filter?'-12':'0'
      slider.max=filter?'12':'100'
      el('amp-controls').appendChild(label)
    })
    try {
      const saved=JSON.parse(localStorage.getItem('trainer.tone')||'{}')
      for (const key of [...knobs,'blend'] as const)
        this.settings[key]=numberIn(saved[key],+input(key).min,+input(key).max,defaults[key])
      for (const key of ['micA','micB'] as const)
        this.settings[key]=Math.round(numberIn(saved[key],0,2,defaults[key]))
      for (const key of ['bypass','cabinet'] as const)
        if(typeof saved[key]==='boolean') this.settings[key]=saved[key]
    } catch { show('audio-note','Amp settings unavailable. Using defaults.') }
    for (const key of [...knobs,'blend','micA','micB','bypass','cabinet'] as const) {
      const control=input(key)
      if(control.type==='checkbox') control.checked=!!this.settings[key]
      else control.value=String(this.settings[key])
      control.oninput=()=>{
        Object.assign(this.settings,{[key]: control.type==='checkbox'?control.checked:+control.value})
        this.updateAmp()
        try { localStorage.setItem('trainer.tone',JSON.stringify(this.settings)) }
        catch { show('audio-note','Amp changes will last for this session only.') }
      }
    }
    const stop = (why='Input off · monitor muted')=>{
      this.guitar.close()
      this.clearClicks()
      this.loading=false
      this.current=undefined
      input('monitor').checked=false
      input('monitor').disabled=true
      el('effects').hidden=true
      show('listen','Start input')
      show('audio-state',why)
      show('web-reading','')
      this.captures.clear()
      reset('Browser')
    }
    const start = async ()=>{
      stop()
      this.loading=true
      show('listen','Cancel')
      show('audio-state','Waiting for input…')
      try {
        const channel=+select('channel').value
        const ready=await this.guitar.open(select('device').value,channel,data=>{
          if (data.elapsed!==undefined && data.elapsed<(this.current?.elapsed??0)) return
          this.current=data
          if(data.elapsed!==undefined) pulse(data.elapsed)
          this.current={elapsed:data.elapsed}
        },stop)
        if(!ready) return
        this.loading=false
        const {ctx,settings:s,devices}=ready
        const name = devices.find(d=>d.deviceId===s.deviceId)?.label ?? 'Guitar'
        select('device').replaceChildren(...devices.map((d,i)=>new Option(d.label||'Input '+(i+1),d.deviceId)))
        select('device').value=s.deviceId??''
        const processed=s.noiseSuppression||s.echoCancellation||s.autoGainControl
        show('audio-note',name+' · '+ctx.sampleRate+' Hz  ·  Output estimate '+
          (Number.isFinite(ctx.outputLatency)?Math.round(ctx.outputLatency*1000)+' ms':'unavailable')+
          (processed?' · Warning, input processing remains enabled.':' · Use headphones before monitoring.'))
        input('monitor').disabled=false
        show('listen','Stop input')
        el('effects').hidden=false
        this.updateAmp()
        reset('Browser '+(s.deviceId||'default')+' / '+ctx.sampleRate+' / '+channel)
      } catch (e) { stop(e instanceof Error ? e.message+' · Retry with Start input' : 'Input failed · Retry') }
    }
    el('listen').onclick=()=>this.active || this.loading ? stop() : void start()
    for(const key of ['device','channel']) select(key).onchange=()=>{ if(this.active||this.loading) void start() }
    input('monitor').onchange=()=>this.updateAmp()
    for(const key of ['click','count-in']) input(key).onchange=()=>{
      if(input(key).checked) this.enableClicks()
      else this.clearClicks()
    }
    window.addEventListener('pagehide',()=>{stop(); void this.clickClock?.close()})
    el('ir-open').onclick=()=>input('ir-file').click()
    input('ir-file').onchange=async()=>{
      const file=input('ir-file').files?.[0]
      input('ir-file').value=''
      const index=+select('capture').value
      const amp=this.guitar.amp
      if(!file || !amp) return
      try {
        if(file.size>8*1024*1024) throw Error()
        if(await amp.load(index,await file.arrayBuffer()) && amp===this.guitar.amp) {
          this.captures.set(index,file.name)
          this.updateAmp()
        }
      } catch {show('cab-state','Cannot load this impulse. Choose an audible mono or stereo file up to 2 s. Previous sound retained.')}
    }
  }

  private updateAmp() {
    const active=this.guitar.amp?.update(this.settings,input('monitor').checked)
    if (!this.active) return
    show('audio-state','Dry input on  ·  '+(input('monitor').checked?'Monitoring':'Monitor muted'))
    const names=Array.from(this.captures,([i,file])=>mics[i]+' — '+file)
    show('cab-state',(active?'Cabinet active':this.settings.cabinet?'Bypassed · missing selected capture':'Cabinet bypassed')+
      (names.length?' · '+names.join(' · '):' · Load your own microphone captures.'))
  }

  private enableClicks() {
    if(!this.active) this.clickClock ??= new AudioContext({latencyHint:'interactive'})
    void this.clickClock?.resume()
  }

  private clearClicks() {
    for(const tone of this.scheduled.values()) tone.stop()
    this.scheduled.clear()
  }

  get countIn() {
    if (this.backing.selected || input('click').checked || input('count-in').checked) this.enableClicks()
    return input('count-in').checked?4:0
  }

  frame(f:Frame) {
    const ctx=this.guitar.context ?? this.clickClock
    if(this.current && f.elapsed===undefined) Object.assign(f,this.current)
    this.backing.follow(f,ctx)
    if(!ctx || !f.bpm || f.ppq===undefined) return
    if(!f.playing || f.change==='seek' || f.change==='wrap' || this.lastBpm!==f.bpm) this.clearClicks()
    if(f.change==='play') this.previous=f.ppq+(input('count-in').checked?4:0)
    this.lastBpm=f.bpm
    if(!f.playing || !(input('click').checked || input('count-in').checked && f.ppq<this.previous)) return
    const beat = Math.ceil(f.ppq-1e-8)
    const gap = (beat-f.ppq)*60000/f.bpm
    if(gap>100 || this.scheduled.has(beat)) return
    if(!input('click').checked && beat>=this.previous) return
    const time=this.active ? f.elapsed ?? ctx.currentTime*1000 : ctx.currentTime*1000
    const tone=click(ctx,time+gap)
    this.scheduled.set(beat,tone)
    tone.onended=()=>{ if(this.scheduled.get(beat)===tone) this.scheduled.delete(beat) }
  }
}
