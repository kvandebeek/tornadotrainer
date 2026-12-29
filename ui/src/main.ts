import './screen.css'
import '../../design/neck.js'
import fixture from '../../fixtures/lick.alphatex?url'
import { connect, nativeHost, PracticeClock, type Frame } from './bridge'
import { BrowserAudio } from './browser'
import { Session } from './session'
import { calibration, type Entry } from './progress'
import { el, show, panel } from './panel'
import { appendLocal, fingerprint, localLog, validLog, localPreferences, numberIn, savedTab, type Preferences, type StoredTab } from './persist'
import { barBeat } from './position'
import { HostSpeed, effectiveTempo } from './host-speed'
import { Notation } from './notation'
import {
  applyHints, hintKey, at, cycleTicks, fingerLabel, following, hostTick, marker, pitchName, pitchReading, readScore,
  selection, intersection, speedAt, referenceAt, selectTrack, ticks, type Cue, type Marker, type Span, type Study
} from './score'

declare global {
  function paintNeck(wood: HTMLCanvasElement, dots: HTMLCanvasElement, positions: Marker[]): void
}

const select = (id: string) => el(id) as HTMLSelectElement
const input = (id: string) => el(id) as HTMLInputElement
const button = (id: string) => el(id) as HTMLButtonElement
const error = (msg: string) => { show('error', msg); el('error').hidden = !msg }
const now = () => performance.now()

function artwork() {
  el('art').innerHTML = '<rect width="100" height="100" fill="#322119"/>' +
    Array.from({ length: 32 }, (_, i) =>
      '<path d="M-20 ' + (4 + i * 4) + ' C15 ' + (80 + i * 2) + ',49 ' + (-55 + i * 4)
      + ',126 ' + (24 + i * 3) + '" stroke="hsl(27 100% ' + (65 - i * .8)
      + '%)" stroke-width="1.7" fill="none"/>').join('')
}

function drawNeck(cue?: Cue, next?: Cue) {
  const finger = marker(cue)
  const upcoming = marker(next)
  const positions = finger ? [finger] : []
  if (finger && upcoming) positions.push(upcoming)
  paintNeck(el('wood') as HTMLCanvasElement, el('dots') as HTMLCanvasElement, positions)
  const name = fingerLabel(finger)
  const nextName = fingerLabel(upcoming)
  el('hand').querySelectorAll('g').forEach((g, i) => g.classList.toggle('chosen', finger?.[2] === i + 1))
  show('suggestion', name)
  show('finger-source', cue?.hint?.source==='verified'?'Verified by you':cue?.hint?'Your suggestion':'Suggested finger')
  show('next-finger', !cue ? '—' : next ? 'Next ' + nextName : 'End of phrase')
  const note = cue?.beat.notes[0]
  const description = finger && note ? pitchName(note.realValue) + '  ·  String ' + (finger[0] + 1)
    + '  ·  Fret ' + finger[1] : cue ? cue.beat.isRest ? 'Rest' : 'See tab' : 'No active note'
  el('dots').setAttribute('aria-label', description + ', suggested finger ' + name)
  show('neck-label', description)
  show('detail', finger ? 'Finger ' + name + (upcoming ? '    →    ' + nextName : '') : description)
  const action = !finger || !note ? '' : note.isTieDestination ? 'Hold'
    : note.hasBend ? 'Bend' + (note.bendPoints?.at(-1)?.value === 0 ? ' and release' : '')
    : note.slideOutType ? 'Slide' : note.slideOrigin ? 'Slide destination'
    : note.isHammerPullDestination ? ((note.hammerPullOrigin?.fret ?? 0) > note.fret ? 'Pull-off' : 'Hammer-on')
    : note.isHammerPullOrigin
    ? ((note.hammerPullDestination?.fret ?? 0) > note.fret ? 'Hammer-on' : 'Pull-off') : 'Pick'
  show('technique', finger ? action + '   ·   ' + description : '')
}

async function start() {
  const host = nativeHost()
  const hostSpeed = new HostSpeed()
  const response = await fetch(fixture)
  if (!response.ok) throw new Error('Missing practice exercise.')
  const exercise = {bytes:new Uint8Array(await response.arrayBuffer()), name:'lick.alphatex'}
  let source: {bytes:Uint8Array,name:string} = exercise
  const original = readScore(exercise.bytes,exercise.name)
  let study = original
  let prefs: Preferences = {}
  let revision = 'exercise-01-v1'
  let device = host ? 'Logic' : 'Browser'
  let solo: Span = [0,original.end]
  let log: Entry[] = []
  let canWriteLog=true
  let recent: string[] = []
  let session: Session
  let blocked = false
  let cueKey = ''
  let clicks: number[] | undefined
  let strikes: number[] = []
  let proposal: number | undefined
  const unsaved = () => error('Could not save locally. The current session is still available.')
  function setup() {
    return {revision, track:study.track, device, concert:numberIn(prefs.concert,400,480,440),
      offset:numberIn(prefs.offsets?.[device],-200,200,0)}
  }
  let clock: PracticeClock | undefined
  let audio: BrowserAudio | undefined
  const when = () => audio?.time ?? now()
  let frame: Frame = { sequence: 0, change: 'sync', dropped: 0 }
  let offset = 0
  let tick = -1
  let cycle: Span | undefined
  let previous: Cue | undefined
  let zoom = 100
  let first = true
  let lastFrame = 0
  let missing = false
  let ranges: Array<Span | undefined> = []
  el('trainer').dataset.host = host ? 'logic' : 'browser'
  show('host-name', host ? 'Logic Pro · Audio Unit' : 'Browser · Silent practice')
  artwork()
  el('trainer').hidden = false
  el('startup').hidden = true
  const meter = Array.from({ length: 24 }, () => document.querySelector('.meter')!.appendChild(document.createElement('i')))
  const notation = new Notation(target => clock?.seek(target, when()), error)

  function save() {
    if (blocked) return
    const bars: Span = [study.bars.findIndex(b=>b.start===solo[0]),study.bars.findIndex(b=>b.end===solo[1])]
    prefs = {...prefs, revision, zoom, neck:!el('neck').hidden,
      scores:{...prefs.scores, [revision]:{track:study.track, bars, anchor:offset}}}
    if (host) host.emitEvent('save',prefs)
    else try { localStorage.setItem('trainer.settings.v1',JSON.stringify(prefs)) } catch { unsaved() }
  }
  function review() {
    const range = intersection(solo,cycle) ?? solo
    panel(study,tick,setup(),solo,range,log)
    cueKey = range.join() + '/' + referenceAt(study.tempos,tick)
  }
  function resetSession() {
    session = new Session(study,solo,setup())
    notation.mark(undefined,20)
    input('delay').value = String(setup().offset)
    input('concert').value = String(setup().concert)
    input('tolerance').value = String(numberIn(prefs.threshold,0,80,20))
    show('judging', host || audio?.active ? session.status : 'Silent practice')
    review()
  }

  function record(entry: Entry) {
    log.push(entry)
    if (!canWriteLog) error('Practice log unavailable. This session remains in memory.')
    else if (host) host.emitEvent('log',entry)
    else try { log = appendLocal(entry) } catch { unsaved() }
    review()
  }

  function resetCalibration() {
    input('delay').value = String(setup().offset)
    clicks = proposal = undefined
    el('accept').hidden = el('cancel').hidden = true
    show('calibrate','Calibrate')
    show('advice','Use a positive offset for late input. Timing marks use the on-time threshold for display only.')
  }
  function calibrate(f:Frame) {
    if (!clicks || f.elapsed===undefined || f.ppq===undefined || !f.bpm) return
    if (f.change==='wrap' || f.change==='seek' || !f.playing || f.bpm!==frame.bpm) {
      resetCalibration()
      show('advice','Playback changed. Retry at a steady tempo with cycle off.')
      return
    }
    const start = clicks[0]-200, finish = clicks[7]+200
    for (const signal of f.notes ?? [])
      if (signal.kind==='on' && signal.ms>=start && signal.ms<=finish) strikes.push(signal.ms)
    if (f.elapsed <= finish+50) {
      const beat = clicks.filter(t=>t<=f.elapsed!).length
      show('advice',beat ? 'Click '+beat+' / 8   ·   '+strikes.length+' attacks' : 'Get ready · eight muted attacks, one per click')
      return
    }
    const measured = calibration(clicks,strikes)
    clicks = undefined
    if (!measured) {
      resetCalibration()
      resetSession()
      show('advice','Missed or doubled a click. Retry when ready.')
      return
    }
    proposal = measured.median
    input('delay').value = String(proposal)
    el('accept').hidden = false
    show('advice','Proposed '+proposal+' ms · spread '+measured.spread+' ms. Adjust if needed, then accept.')
  }

  function update(force = false) {
    const ppq = frame.ppq
    const downbeat = host ? offset : study.pickup / ticks
    tick = ppq === undefined ? -1 : hostTick(ppq, downbeat, study.pickup)
    const range = cycleTicks(frame.cycle, downbeat, study.pickup)
    const changed = range?.join() !== cycle?.join()
    cycle = range
    const inside = frame.countUntil===undefined && tick >= solo[0] && tick < solo[1]
    const cue = inside ? at(study.cues, tick) : undefined
    const clip = range && intersection(solo,range)
    if (force || changed || first || cue !== previous) {
      notation.draw(inside ? tick : -1, clip)
      const next = cue && following(study, cue, cycle)
      drawNeck(cue, next && next.start >= solo[0] && next.start < solo[1] ? next : undefined)
      const note = cue?.beat.notes[0]
      select('hint').value = cue?.hint ? String(cue.hint.finger*(cue.hint.source==='verified'?1:-1)) : ''
      el('suggest').hidden = !!note && note.leftHandFinger>=1 && note.leftHandFinger<=4
      previous = cue
      first = false
    }
    select('hint').disabled=!!frame.playing || blocked || !cue || !marker(cue) ||
      cue.beat.notes[0].isTieDestination || !cue.beat.notes[0].fret
    const effective = effectiveTempo(frame)
    const ratio = speedAt(study.tempos,tick,effective)
    const bpm = frame.playing ? effective : frame.bpm
    show('tempo-label', host && !frame.playing ? 'Project' : host && !effective ? 'Timing' : 'Tempo')
    show('percent',ratio ? Number(ratio.toFixed(1))+'%' : '—')
    if (cueKey !== (intersection(solo,range) ?? solo).join()+'/'+referenceAt(study.tempos,tick)) review()
    show('position', barBeat(frame))
    show('tempo', bpm ? String(Math.round(bpm * 10) / 10) : '—')
    show('meter', frame.meter?.join('/') ?? '—')
    show('sync', frame.countUntil!==undefined ? 'Count in' : missing ? 'Idle · play or monitor' : frame.playing === undefined || ppq === undefined ? 'Position unavailable'
      : tick < solo[0] ? 'Lead-in' : tick >= solo[1] ? 'End of solo' : frame.playing ? 'Playing' : 'Stopped')
    el('sync').dataset.playing = String(frame.playing === true)
    show('cycle', frame.looping === false ? 'Cycle off' : frame.cycle ? frame.cycle.map(n =>
      Number(n.toFixed(2))).join('–') + ' QN' : 'Cycle —')
    show('alignment', 'First downbeat at ' + Number(offset.toFixed(3)) + ' QN')
    // The initial snapshot may have been produced before the window opened.
    button('align').disabled = ppq === undefined || frame.change === 'sync'
    if (!host) {
      const playing = !!frame.playing
      const pct = clock ? clock.ratio*100 : undefined
      select('ratio').value = pct && Math.abs(pct/5-Math.round(pct/5))<1e-8 ? String(Math.round(pct)) : ''
      if (audio?.active) {
        const db = frame.peak ? Math.round(20*Math.log10(frame.peak)) : -Infinity
        show('web-reading',pitchReading(frame.frequency,setup().concert)+'   ·   '+(db<=-60?'−∞':db)+' dB')
        el('web-reading').classList.toggle('clipped',db>=0)
      }
      el('play').setAttribute('aria-label', playing ? 'Pause' : 'Play')
      el('play-icon').setAttribute('d', playing ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M6 4v16l14-8z')
      if (!range) select('loop').value = '0'
    } else {
      show('heard', pitchReading(frame.frequency,setup().concert))
      const db = frame.peak ? 20 * Math.log10(frame.peak) : -Infinity
      show('level', frame.peak === undefined ? '—' : (db <= -60 ? '−∞' : Math.round(db)) + ' dB')
      meter.forEach((s, i) => { s.className = db > i * 2.5 - 60 ? i > 20 ? 'hot' : 'on' : '' })
    }
  }

  function receive(next: Frame) {
    if (host && next.wall !== undefined) next.scale = hostSpeed.measure(next)
    audio?.frame(next)
    if (next.dropped > frame.dropped && next.change !== 'sync')
      error('Some host updates were missed. Resynchronised to the latest position.')
    if (host && next.rate) {
      const current = 'Logic '+next.rate+' Hz / '+next.buffer
      if (device!==current) {
        if (Object.keys(prefs.offsets??{}).length && prefs.offsets?.[current] === undefined)
          error('Audio setup changed. Check the timing offset in Practice settings.')
        device=current
        resetSession()
      }
    }
    if (clicks) calibrate(next)
    if (!next.playing || next.change!=='none') notation.interpolate(-1)
    if (frame.countUntil!==undefined && next.countUntil===undefined && next.playing && next.change==='none')
      next.change='play'
    frame = next
    lastFrame = now()
    missing = false
    update()
    if ((!host && !audio?.active) || blocked) return
    for (const signal of next.notes ?? []) if (signal.kind==='on') {
      recent = [...recent.slice(-4),pitchReading(signal.hz,setup().concert).split(' ')[0]]
      show('recent-notes','Heard   '+recent.join('  ·  '))
    }
    if (clicks || proposal!==undefined) return
    if (next.countUntil!==undefined) {
      show('judging','Count in · '+Math.ceil(next.countUntil-(next.ppq??0)))
      return
    }
    const exact = next.ppq === undefined ? -1 : host ? (next.ppq-offset)*ticks + study.pickup : next.ppq*ticks
    for (const entry of session.push(next,exact,cycle)) record(entry)
    show('judging',session.status)
    el('judging').dataset.live = String(session.status==='Listening')
    notation.mark(session.display,numberIn(prefs.threshold,0,80,20))
  }

  function preparePlayback() {
    if (!audio || !clock) return
    clock.stop()
    audio.backing.prepare(study,source.bytes,source.name,clock.ratio)
  }
  function load(next: Study, reset = false) {
    audio?.backing.stop()
    study = next
    const known = prefs.scores?.[revision]
    if (!reset && known && study.choices.includes(known.track) && known.track!==study.track)
      study = selectTrack(study.score,known.track)
    if (!host && !audio?.active)
      device=log.findLast(e=>e.revision===revision && e.track===study.track)?.device ?? 'Browser'
    offset = numberIn(known?.anchor,-1000000,1000000,0)
    applyHints(study,revision,prefs.hints)
    const saved = known?.bars
    solo = [0,study.end]
    if (!reset && Array.isArray(saved)) {
      try { solo = selection(study,saved[0],saved[1]) } catch { /* Reset obsolete ranges. */ }
    }
    const occurrences = new Map<number,number>()
    const names = study.bars.map(b=>{
      const visit = 1 + (occurrences.get(b.index) ?? 0)
      occurrences.set(b.index,visit)
      return String(b.index+1)+(visit>1 ? ' · repeat '+visit : '')
    })
    for (const id of ['first','last'])
      select(id).replaceChildren(...names.map((label,i)=>new Option(label,String(i))))
    const start = study.bars.findIndex(b=>b.start===solo[0])
    const end = study.bars.findIndex(b=>b.end===solo[1])
    select('first').value = String(start)
    select('last').value = String(end)
    show('scope','Solo  '+names[start]+' – '+names[end])
    el('neck').hidden = prefs.neck===false
    el('show-neck').setAttribute('aria-pressed',String(!el('neck').hidden))
    resetCalibration()
    first = true
    error('')
    show('title', study.score.title || 'Untitled study')
    show('source', study.score === original.score ? 'Original study · 4 bars' : 'Local score · '+revision.slice(0,8))
    el('reset').hidden = study.score === original.score
    const track = select('track')
    track.replaceChildren(...study.choices.map(i => new Option(study.score.tracks[i].name || 'Track ' + (i + 1), String(i))))
    track.value = String(study.track)
    track.disabled = track.options.length <= 1
    show('tuning', study.tuning)
    el('tuning').classList.toggle('warn', study.tuning !== 'E standard')
    notation.show(study)
    resetSession()
    if (host) {
      update(true)
      return
    }
    const loop = select('loop')
    loop.replaceChildren(new Option('Loop off', '0'), new Option('Full solo', '1'))
    ranges = [undefined, solo]
    study.bars.forEach((bar, i) => {
      const add = (title: string, end: number) => {
        loop.add(new Option(title, String(ranges.length)))
        ranges.push([bar.start, end])
      }
      add('Bar ' + names[i], bar.end)
      const second = study.bars[i + 1]
      if (second) add('Bars ' + names[i] + '–' + names[i+1], second.end)
    })
    loop.value = '1'
    clock = new PracticeClock(study, receive)
    input('speed').min=String(Math.min(30,Math.floor(study.score.tempo*.25)))
    input('speed').max=String(Math.max(300,Math.ceil(study.score.tempo*1.2)))
    input('speed').value = String(clock.bpm)
    clock.loop(solo,when())
    if (audio?.backing.selected) preparePlayback()
  }

  function restore(data: Preferences) {
    prefs = data
    source = exercise
    revision = 'exercise-01-v1'
    blocked = !!prefs.revision && prefs.revision!==revision
    load(original)
    if (blocked) show('judging','Locate the saved tab or choose Original study')
    el('reset').hidden = !blocked
    changeZoom(numberIn(prefs.zoom,75,175,100)-zoom)
  }
  function openTab(tab: StoredTab, restoring = false, reviewChange = false) {
    try {
      const next = readScore(tab.bytes,tab.name)
      const changed = reviewChange || (blocked && prefs.revision!==tab.revision && !prefs.scores?.[tab.revision])
      blocked = false
      source=tab
      revision = tab.revision
      load(next)
      if (changed) {
        blocked = true
        el('settings').setAttribute('open','')
        error('Different score revision. Confirm the track and range with Set solo before scoring.')
      } else save()
      if (!host && !restoring) savedTab(tab).catch(unsaved)
    } catch { error('Could not read a six-string guitar part. The previous score is still open.') }
  }

  if (host) {
    load(study)
    host.addEventListener('preferences',restore)
    host.addEventListener('warning',error)
    host.addEventListener('tab',data => {
      const bytes = Uint8Array.from(atob(data.bytes),c=>c.charCodeAt(0))
      openTab({...data,bytes},data.restore,data.review)
    })
    host.addEventListener('history',data=>{
      if (!validLog(data)) {
        canWriteLog=false
        return error('Practice log unavailable. This session remains in memory.')
      }
      const stored = new Set(data.map(e=>e.id))
      log = data.concat(log.filter(e=>!stored.has(e.id)))
      review()
    })
    connect(receive, host)
    // Logic also suspends stopped tracks. Its LCD can move without any
    // audio callbacks, so the last position is no longer safe to align to.
    window.setInterval(() => {
      if (!missing && now() - lastFrame > 500) {
        missing = true
        session.cancel('Unscored · host idle')
        show('judging',session.status)
        if (clicks) resetCalibration()
        frame = { sequence: frame.sequence, dropped: frame.dropped, change: 'unavailable' }
        update(true)
      }
    }, 250)
  } else {
    audio = new BrowserAudio(ms=>clock?.pulse(ms),id=>{
      clock?.stop()
      if (id!=='Browser') {
        if (Object.keys(prefs.offsets??{}).length && prefs.offsets?.[id]===undefined)
          error('Audio route changed. Check the timing offset in Practice settings.')
        device=id
      }
      resetCalibration()
      resetSession()
      el('trainer').dataset.live=String(!!audio?.active)
      el('calibrate').hidden = !audio?.active
      show('host-name',audio?.active?'Browser · Guitar input':'Browser · Silent practice')
      recent=[]
      show('recent-notes','')
    })
    try { restore(localPreferences()) } catch { restore({}); unsaved() }
    try { log = localLog() } catch { canWriteLog=false; unsaved() }
    if (!blocked) {
      device=log.findLast(e=>e.revision===revision && e.track===study.track)?.device ?? 'Browser'
      resetSession()
    }
    try {
      const tab = await savedTab()
      if (tab && tab.revision===prefs.revision && tab.revision===await fingerprint(tab.bytes)) openTab(tab,true)
      else if (blocked) error('Reopen the saved tab to resume practice.')
    } catch { unsaved() }
    const advance = (ms: number) => {
      if (!audio?.active && clock?.playing && ms - lastFrame >= 1000 / 60 - 1) clock.update(ms)
      requestAnimationFrame(advance)
    }
    requestAnimationFrame(advance)
  }

  function animate(ms:number) {
    const tempo=effectiveTempo(frame)
    if (frame.playing && tempo && frame.change==='none' && frame.countUntil===undefined && !missing) {
      const dt=Math.max(0,Math.min(40,ms-lastFrame))
      const until=Math.min(solo[1],cycle?.[1]??Infinity)
      notation.interpolate(Math.min(until,tick+dt*ticks*tempo/60000))
    }
    requestAnimationFrame(animate)
  }
  requestAnimationFrame(animate)

  el('open').onclick = () => host ? host.emitEvent('openTab',{}) : input('file').click()
  let selectionId = 0
  async function importFile(file?: File) {
    if (!file || host) return
    const id = ++selectionId
    try {
      if (file.size > 10 * 1024 * 1024) return error('Select a score smaller than 10 MB.')
      const bytes = new Uint8Array(await file.arrayBuffer())
      const hash = await fingerprint(bytes)
      if (id===selectionId) openTab({bytes,name:file.name,revision:hash})
    } catch {
      if (id===selectionId) error('Could not open this file. The previous score is still open.')
    }
  }
  input('file').onchange = () => { void importFile(input('file').files?.[0]); input('file').value = '' }
  document.ondragover = e=>e.preventDefault()
  document.ondrop = e=>{e.preventDefault(); void importFile(e.dataTransfer?.files[0])}
  el('reset').onclick = () => {
    ++selectionId
    source=exercise
    revision='exercise-01-v1'
    blocked = false
    load(original)
    save()
    if (!host) savedTab(null).catch(unsaved)
  }
  select('track').onchange = () => { load(selectTrack(study.score, Number(select('track').value)),true); save() }
  el('align').onclick = () => { if (frame.ppq !== undefined) offset = frame.ppq; resetSession(); save(); update(true) }
  el('unalign').onclick = () => { offset = 0; resetSession(); save(); update(true) }
  select('hint').onchange=()=>{
    if (!previous || select('hint').disabled) return
    const key=hintKey(study,previous)
    const value=Number(select('hint').value)
    const hints={...prefs.hints?.[revision]}
    if (value) hints[key]={finger:Math.abs(value),source:value>0?'verified':'suggested'}
    else delete hints[key]
    prefs.hints={...prefs.hints,[revision]:hints}
    applyHints(study,revision,prefs.hints)
    save()
    update(true)
  }
  el('apply').onclick = () => {
    if (blocked && study===original) return error('Locate the saved tab or choose Original study.')
    try {
      solo = selection(study,+select('first').value,+select('last').value)
      blocked = false
      save()
      load(study)
      el('settings').removeAttribute('open')
    } catch { error('Select a first and last bar in playback order.') }
  }
  function applySettings() {
    if (['concert','delay','tolerance'].some(id=>!input(id).value || !input(id).checkValidity()))
      return error('Check the reference pitch, offset and on-time threshold.')
    prefs.concert = input('concert').valueAsNumber
    prefs.threshold = input('tolerance').valueAsNumber
    prefs.offsets = {...prefs.offsets,[device]:input('delay').valueAsNumber}
    resetCalibration()
    resetSession()
    save()
    update(true)
  }
  for (const id of ['concert','delay','tolerance']) input(id).onchange = () => {
    if (proposal===undefined && !clicks) applySettings()
  }
  el('calibrate').onclick = () => {
    if (!frame.playing || frame.elapsed===undefined || frame.ppq===undefined || !frame.bpm
        || frame.looping || frame.meter?.[1]!==4 || frame.bpm>150 || frame.bpm<60 || (!host && !input('click').checked))
      return show('advice','Start playback with the click on, loop off and a steady 4/4 tempo of 60–150 BPM.')
    const first = Math.ceil(frame.ppq)+4
    clicks = Array.from({length:8},(_,i)=>frame.elapsed!+(first+i-frame.ppq!)*60000/frame.bpm!)
    proposal = undefined
    strikes = []
    session.cancel('Calibrating')
    show('judging',session.status)
    show('advice','Play one muted attack per click starting at quarter note '+first+'.')
    show('calibrate','Retry')
    el('cancel').hidden = false
    el('accept').hidden = true
  }
  el('accept').onclick = applySettings
  el('cancel').onclick = () => { resetCalibration(); resetSession() }
  el('calibrate').hidden = !host
  el('show-neck').onclick = () => {
    el('neck').hidden = !el('neck').hidden
    el('show-neck').setAttribute('aria-pressed', String(!el('neck').hidden))
    save()
    update(true)
  }
  new ResizeObserver(() => update(true)).observe(el('wood'))
  function changeZoom(delta: number) {
    zoom = Math.max(75, Math.min(175, zoom + delta))
    show('scale', zoom + '%')
    button('minus').disabled = zoom === 75
    button('plus').disabled = zoom === 175
    notation.scale(zoom)
  }
  el('plus').onclick = () => { changeZoom(25); save() }
  el('minus').onclick = () => { changeZoom(-25); save() }
  el('play').onclick = async () => {
    if (clock?.playing) return clock.stop()
    // An active capture already has a confirmed route. Start synchronously
    // on that clock so a calibration click uses the same audio quantum.
    if ((audio?.active || await audio?.preparePlayback()) && !clock?.playing && !button('play').disabled)
      clock?.play(when(),audio?.countIn)
  }
  select('ratio').onchange = () => {
    const bpm = (study.score.tempo||120)*Number(select('ratio').value)/100
    if (!bpm) return
    clock?.tempo(bpm,when(),true)
    input('speed').value=String(bpm)
    if(audio?.backing.selected) preparePlayback()
  }
  el('restart').onclick = () => clock?.seek(cycle?.[0] ?? 0, when())
  el('step').onclick = () => {
    const cue = at(study.cues, tick)
    clock?.stop()
    clock?.seek((cue && following(study, cue, cycle)?.start) ?? cycle?.[0] ?? 0, when())
  }
  select('loop').onchange = () => clock?.loop(ranges[Number(select('loop').value)], when())
  input('speed').oninput = () => {
    clock?.tempo(input('speed').valueAsNumber, when())
    if(audio?.backing.selected) preparePlayback()
  }
  input('backing').onchange=input('mute-lead').onchange=preparePlayback
  el('trainer').inert=false
  if (!host) document.addEventListener('keydown', e => {
    if (e.code !== 'Space' || e.repeat || (e.target as Element).closest('button,input,select')) return
    e.preventDefault()
    el('play').click()
  })
}

start().catch(e => {
  el('startup').hidden = false
  show('startup', 'Could not start Tornado Trainer. ' + e.message)
})
