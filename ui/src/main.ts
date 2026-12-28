import './screen.css'
import '../../design/neck.js'
import fixture from '../../fixtures/lick.alphatex?url'
import { connect, nativeHost, PracticeClock, type Frame } from './bridge'
import { barBeat } from './position'
import { Notation } from './notation'
import {
  at, cycleTicks, fingerLabel, following, hostTick, marker, pitchName, pitchReading, readScore,
  selectTrack, ticks, type Cue, type Marker, type Span, type Study
} from './score'

declare global {
  function paintNeck(wood: HTMLCanvasElement, dots: HTMLCanvasElement, positions: Marker[]): void
}

const el = (id: string) => document.getElementById(id)!
const select = (id: string) => el(id) as HTMLSelectElement
const input = (id: string) => el(id) as HTMLInputElement
const button = (id: string) => el(id) as HTMLButtonElement
const show = (id: string, value: string) => {
  if (el(id).textContent !== value) el(id).textContent = value
}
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
  const response = await fetch(fixture)
  if (!response.ok) throw new Error('Missing practice exercise.')
  const original = readScore(new Uint8Array(await response.arrayBuffer()), 'lick.alphatex')
  let study = original
  let clock: PracticeClock | undefined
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
  const notation = new Notation(target => clock?.seek(target, now()), error)

  function update(force = false) {
    const ppq = frame.ppq
    const downbeat = host ? offset : study.pickup / ticks
    tick = ppq === undefined ? -1 : hostTick(ppq, downbeat, study.pickup)
    const range = cycleTicks(frame.cycle, downbeat, study.pickup)
    const changed = range?.join() !== cycle?.join()
    cycle = range
    const cue = at(study.cues, tick)
    if (force || changed || first || cue !== previous) {
      notation.draw(tick, cycle)
      drawNeck(cue, cue && following(study, cue, cycle))
      previous = cue
      first = false
    }
    show('position', barBeat(frame))
    show('tempo', frame.bpm ? String(Math.round(frame.bpm * 10) / 10) : '—')
    show('meter', frame.meter?.join('/') ?? '—')
    show('sync', missing ? 'Idle · play or monitor' : frame.playing === undefined || ppq === undefined ? 'Position unavailable'
      : tick < 0 ? 'Lead-in' : tick >= study.end ? 'End of tab' : frame.playing ? 'Playing' : 'Stopped')
    el('sync').dataset.playing = String(frame.playing === true)
    show('cycle', frame.looping === false ? 'Cycle off' : frame.cycle ? frame.cycle.map(n =>
      Number(n.toFixed(2))).join('–') + ' QN' : 'Cycle —')
    show('alignment', 'First downbeat at ' + Number(offset.toFixed(3)) + ' QN')
    // The initial snapshot may have been produced before the window opened.
    button('align').disabled = ppq === undefined || frame.change === 'sync'
    if (!host) {
      const playing = !!frame.playing
      el('play').setAttribute('aria-label', playing ? 'Pause' : 'Play')
      el('play-icon').setAttribute('d', playing ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M6 4v16l14-8z')
      if (!range) select('loop').value = '0'
    } else {
      show('heard', pitchReading(frame.frequency))
      const db = frame.peak ? 20 * Math.log10(frame.peak) : -Infinity
      show('level', frame.peak === undefined ? '—' : (db <= -60 ? '−∞' : Math.round(db)) + ' dB')
      meter.forEach((s, i) => { s.className = db > i * 2.5 - 60 ? i > 20 ? 'hot' : 'on' : '' })
    }
  }

  function receive(next: Frame) {
    if (next.dropped > frame.dropped && next.change !== 'sync')
      error('Some host updates were missed. Resynchronised to the latest position.')
    frame = next
    lastFrame = now()
    missing = false
    update()
  }

  function load(next: Study) {
    study = next
    offset = 0
    first = true
    error('')
    show('title', study.score.title || 'Untitled study')
    show('source', study.score === original.score ? 'Original study · 4 bars' : 'Local score · This window only')
    el('reset').hidden = study.score === original.score
    const track = select('track')
    track.replaceChildren(...study.choices.map(i => new Option(study.score.tracks[i].name || 'Track ' + (i + 1), String(i))))
    track.value = String(study.track)
    track.disabled = track.options.length <= 1
    show('tuning', study.tuning)
    el('tuning').classList.toggle('warn', study.tuning !== 'E standard')
    notation.show(study)
    if (host) {
      update(true)
      return
    }
    const loop = select('loop')
    loop.replaceChildren(new Option('Loop off', '0'), new Option('Full study', '1'))
    ranges = [undefined, [0, study.end]]
    study.bars.forEach((bar, i) => {
      const add = (title: string, end: number) => {
        loop.add(new Option(title, String(ranges.length)))
        ranges.push([bar.start, end])
      }
      add('Bar ' + (bar.index + 1), bar.end)
      const second = study.bars[i + 1]
      if (second) add('Bars ' + (bar.index + 1) + '–' + (second.index + 1), second.end)
    })
    loop.value = '1'
    clock = new PracticeClock(study, receive)
    input('speed').value = String(clock.bpm)
    clock.sync()
  }

  load(study)
  if (host) {
    connect(receive, host)
    // Logic also suspends stopped tracks. Its LCD can move without any
    // audio callbacks, so the last position is no longer safe to align to.
    window.setInterval(() => {
      if (!missing && now() - lastFrame > 500) {
        missing = true
        frame = { sequence: frame.sequence, dropped: frame.dropped, change: 'unavailable' }
        update(true)
      }
    }, 250)
  } else {
    const advance = (ms: number) => {
      if (clock?.playing && ms - lastFrame >= 1000 / 60 - 1) clock.update(ms)
      requestAnimationFrame(advance)
    }
    requestAnimationFrame(advance)
  }

  el('open').onclick = () => input('file').click()
  input('file').onchange = async () => {
    const file = input('file').files?.[0]
    if (!file) return
    input('file').value = ''
    try {
      if (file.size > 10 * 1024 * 1024) return error('Select a score smaller than 10 MB.')
      const next = readScore(new Uint8Array(await file.arrayBuffer()), file.name)
      load(next)
    } catch { error('Could not read a six-string guitar part. The previous score is still open.') }
  }
  el('reset').onclick = () => load(original)
  select('track').onchange = () => load(selectTrack(study.score, Number(select('track').value)))
  el('align').onclick = () => { if (frame.ppq !== undefined) offset = frame.ppq; update(true) }
  el('unalign').onclick = () => { offset = 0; update(true) }
  el('show-neck').onclick = () => {
    el('neck').hidden = !el('neck').hidden
    el('show-neck').setAttribute('aria-pressed', String(!el('neck').hidden))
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
  el('plus').onclick = () => changeZoom(25)
  el('minus').onclick = () => changeZoom(-25)
  el('play').onclick = () => clock?.playing ? clock.stop() : clock?.play(now())
  el('restart').onclick = () => clock?.seek(cycle?.[0] ?? 0, now())
  el('step').onclick = () => {
    const cue = at(study.cues, tick)
    clock?.stop()
    clock?.seek((cue && following(study, cue, cycle)?.start) ?? cycle?.[0] ?? 0, now())
  }
  select('loop').onchange = () => clock?.loop(ranges[Number(select('loop').value)], now())
  input('speed').oninput = () => clock?.tempo(input('speed').valueAsNumber, now())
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
