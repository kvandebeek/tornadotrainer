import { Backing } from './backing'
import { defaults, type Tone } from './amp'
import { canRoute, click, connectOutput, Guitar, type Pulse } from './input'
import { el, show } from './panel'
import { cabinetFile, numberIn } from './persist'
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
  private starting?: Promise<void>
  private scheduled = new Map<number, OscillatorNode>()
  private previous = 0
  private lastBpm = 0
  private captures = new Map<number,string>()
  private chosen = new Set<number>()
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
      this.backing.stop()
      this.clearClicks()
      void this.clickClock?.close()
      this.clickClock=undefined
      this.starting=undefined
      this.loading=false
      this.current=undefined
      input('monitor').checked=false
      input('monitor').disabled=true
      el('effects').hidden=true
      show('listen','Start input')
      show('audio-state',why)
      show('web-reading','')
      this.captures.clear()
      this.chosen.clear()
      show('audio-note','Use headphones. Start with monitoring off and the interface level low.')
      reset('Browser')
    }
    const start = async ()=>{
      stop()
      this.loading=true
      show('listen','Cancel')
      show('audio-state','Waiting for input…')
      try {
        const channel=+select('channel').value
        const sink=select('output').value
        const ready=await this.guitar.open(select('device').value,channel,sink,data=>{
          if (data.elapsed!==undefined && data.elapsed<(this.current?.elapsed??0)) return
          this.current=data
          if(data.elapsed!==undefined) pulse(data.elapsed)
          this.current={elapsed:data.elapsed}
        },stop)
        if(!ready) return
        this.loading=false
        const {ctx,settings:s,devices,outputs,output}=ready
        const playback=select('output')
        const choices=outputs.filter(d=>d.deviceId && d.deviceId!=='default')
        playback.replaceChildren(new Option('System default',''),
          ...choices.map((d,i)=>new Option(d.label||'Output '+(i+1),d.deviceId)))
        playback.value=sink
        playback.disabled=!canRoute(ctx) || !choices.length
        const name = devices.find(d=>d.deviceId===s.deviceId)?.label ?? 'Guitar'
        select('device').replaceChildren(...devices.map((d,i)=>new Option(d.label||'Input '+(i+1),d.deviceId)))
        select('device').value=s.deviceId??''
        const channels=select('channel')
        // Some interfaces expose more inputs. Only offer channels that
        // Chrome actually delivered, plus the first pair for switching.
        while(channels.length>2) channels.remove(2)
        for(let i=2;i<(s.channelCount??1);i++) channels.add(new Option('Input '+(i+1),String(i)))
        channels.value=String(channel)
        const processed=s.noiseSuppression||s.echoCancellation||s.autoGainControl
        const destination=output?.label||'System default'
        show('audio-note','Input '+(channel+1)+' · '+name+' → '+destination+' · '+ctx.sampleRate+' Hz · Output estimate '+
          (Number.isFinite(ctx.outputLatency)?Math.round(ctx.outputLatency*1000)+' ms':'unavailable')+
          (processed?' · Warning, input processing remains enabled.':' · Use headphones before monitoring.'))
        input('monitor').disabled=false
        show('listen','Stop input')
        el('effects').hidden=false
        this.updateAmp()
        reset('Browser '+(s.deviceId||'default')+' / '+ctx.sampleRate+' / '+channel+
          (output?.groupId||sink?' / output '+(output?.groupId||sink):''))
        this.restoreCaptures()
      } catch (e) { stop(e instanceof Error ? e.message+' · Retry with Start input' : 'Input failed · Retry') }
    }
    el('listen').onclick=()=>this.active || this.loading ? stop() : void start()
    for(const key of ['device','channel']) select(key).onchange=()=>{ if(this.active||this.loading) void start() }
    select('output').onchange=()=>{
      if(this.active||this.loading) void start()
      else stop()
    }
    // Never let an unexpected headphone unplug silently switch a live
    // monitoring path to the Mac speakers.
    navigator.mediaDevices?.addEventListener('devicechange',()=>{
      if(this.active || this.clickClock)
        stop('Audio route changed. Check headphones and restart input.')
    })
    input('monitor').onchange=()=>this.updateAmp()
    for(const key of ['click','count-in']) input(key).onchange=()=>{
      if(input(key).checked) void this.preparePlayback()
      else this.clearClicks()
    }
    window.addEventListener('pagehide',()=>stop())
    el('ir-open').onclick=()=>input('ir-file').click()
    input('ir-file').onchange=async()=>{
      const file=input('ir-file').files?.[0]
      input('ir-file').value=''
      const index=+select('capture').value
      const amp=this.guitar.amp
      if(!file || !amp) return
      this.chosen.add(index)
      try {
        if (await amp.load(index,file) && amp===this.guitar.amp) {
          this.captures.set(index,file.name)
          this.updateAmp()
          try { await cabinetFile(index,file) }
          catch { if(amp===this.guitar.amp) show('cab-state','Capture active for this session only. Local save failed.') }
        }
      } catch {
        if(amp===this.guitar.amp) show('cab-state','Cannot load this impulse. Choose an audible mono or stereo file up to 2 s and 8 MB. Previous sound retained.')
      }
    }
    select('capture').onchange=()=>this.updateAmp()
    el('ir-forget').onclick=async()=>{
      const index=+select('capture').value
      this.chosen.add(index)
      this.guitar.amp?.forget(index)
      this.captures.delete(index)
      this.updateAmp()
      show('cab-state','Removing stored capture…')
      try {
        await cabinetFile(index,null)
        this.updateAmp()
      } catch { show('cab-state','Removed from this session. Could not clear local storage.') }
    }
  }

  private restoreCaptures() {
    const amp=this.guitar.amp
    if(!amp) return
    mics.forEach(async (_,index)=>{
      try {
        const file=await cabinetFile(index)
        if (!file || this.chosen.has(index) || amp!==this.guitar.amp) return
        if(await amp.load(index,file) && amp===this.guitar.amp) {
          this.captures.set(index,file.name)
          this.updateAmp()
        }
      } catch {
        if(amp===this.guitar.amp && !this.chosen.has(index))
          show('cab-state','Could not restore a saved cabinet capture. Open it again.')
      }
    })
  }

  private updateAmp() {
    const active=this.guitar.amp?.update(this.settings,input('monitor').checked)
    if (!this.active) return
    show('audio-state','Dry input on  ·  '+(input('monitor').checked?'Monitoring':'Monitor muted'))
    input('ir-forget').disabled=!this.captures.has(+select('capture').value)
    const names=Array.from(this.captures,([i,file])=>mics[i]+' — '+file)
    show('cab-state',(active?'Cabinet active':this.settings.cabinet?'Bypassed · missing selected capture':'Cabinet bypassed')+
      (names.length?' · '+names.join(' · '):' · Selected IR files are kept in this browser.'))
  }

  async preparePlayback() {
    if(this.loading) return false
    if(this.active || !(this.backing.selected || input('click').checked || input('count-in').checked))
      return true
    const ctx=this.clickClock ??= new AudioContext({latencyHint:'interactive'})
    try {
      await (this.starting ??= connectOutput(ctx,select('output').value))
      return ctx===this.clickClock
    } catch (e) {
      if(ctx===this.clickClock) {
        void ctx.close()
        this.clickClock=undefined
        show('audio-state',e instanceof Error ? e.message : 'Check the playback device.')
      }
      return false
    } finally {
      if(ctx===this.clickClock || !this.clickClock) this.starting=undefined
    }
  }

  private clearClicks() {
    for(const tone of this.scheduled.values()) tone.stop()
    this.scheduled.clear()
  }

  get countIn() {
    return input('count-in').checked?4:0
  }

  frame(f:Frame) {
    const ctx=this.active ? this.guitar.context : this.starting ? undefined : this.clickClock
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
