import {
  AlphaTabApi, Environment, FontFileFormat, LayoutMode, model, NotationElement,
  PlayerMode, Settings, StaveProfile
} from '@coderline/alphatab/core'
import bravura from '@coderline/alphatab/font/Bravura.woff2?url'
import { possibleFret } from './targets'
import { timing } from './judge'
import type { Snapshot } from './session'
import { show } from './panel'
import { at, pitchName, type Study, type Span } from './score'

function disabled(): never { throw new Error('The score viewer runs without workers or player audio.') }
Environment.initializeMain(disabled, disabled)

function settings() {
  const s = new Settings()
  s.core.engine = 'svg'
  s.core.useWorkers = false
  s.core.includeNoteBounds = true
  s.core.enableLazyLoading = false
  s.core.smuflFontSources = new Map([[FontFileFormat.Woff2, new URL(bravura, document.baseURI).href]])
  s.player.playerMode = PlayerMode.Disabled
  s.player.enableCursor = false
  s.display.staveProfile = StaveProfile.Tab
  s.display.layoutMode = LayoutMode.Horizontal
  s.display.padding = [20, 12, 20, 10]
  const palette = s.display.resources
  palette.mainGlyphColor = new model.Color(248, 249, 253)
  palette.secondaryGlyphColor = new model.Color(185, 197, 213)
  palette.staffLineColor = new model.Color(112, 122, 139)
  palette.barSeparatorColor = new model.Color(171, 183, 199)
  palette.barNumberColor = new model.Color(255, 171, 74)
  palette.scoreInfoColor = new model.Color(180, 193, 212)
  for (const element of [
    NotationElement.EffectTempo, NotationElement.TrackNames,
    NotationElement.GuitarTuning, NotationElement.EffectFingering,
  ]) s.notation.elements.set(element, false)
  return s
}

function place(el: HTMLElement, x: number, y: number, w: number, h: number) {
  Object.assign(el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' })
}

export class Notation {
  private viewport = document.getElementById('viewport')!
  private cursor = document.getElementById('cursor')!
  private focus = document.getElementById('focus-note')!
  private bands = document.getElementById('bands')!
  private api = new AlphaTabApi(document.getElementById('notation')!, settings())
  private study!: Study
  private layer = document.getElementById('marks')!
  private feedback?: Snapshot
  private threshold = 20
  private painted = ''
  private badges = new Map<string,HTMLElement>()
  private cycleKey = ''
  private tick = -1
  private range?: Span

  constructor(seek: (tick: number) => void, error: (msg: string) => void) {
    this.api.error.on(() => error('Could not render this part. Try a different guitar track.'))
    this.api.postRenderFinished.on(() => {
      this.cycleKey = ''
      this.painted = ''
      this.mark(this.feedback, this.threshold)
      this.draw(this.tick, this.range)
    })
    this.api.beatMouseDown.on(beat => {
      const match = this.study.cues.filter(c => c.beat === beat)
      const current = at(this.study.bars, this.tick)
      const cue = match.find(c => this.study.bars[c.visit] === current) ?? match[0]
      if (cue) seek(cue.start)
    })
  }

  show(study: Study) {
    this.study = study
    this.mark(undefined,20)
    this.viewport.scrollLeft = 0
    this.api.renderScore(study.score, [study.track])
  }

  scale(percent: number) {
    this.api.settings.display.scale = percent / 100
    this.api.updateSettings()
    this.api.render()
  }

  private paintCycle(range?: Span) {
    const lookup = this.api.boundsLookup
    if (!lookup) return
    const key = range?.join('/') ?? 'off'
    if (this.cycleKey === key) return
    this.cycleKey = key
    this.bands.replaceChildren()
    if (!range) return
    const painted = new Set<number>()
    for (const bar of this.study.bars) {
      if (bar.end <= range[0] || bar.start >= range[1] || painted.has(bar.index)) continue
      const box = lookup.findMasterBarByIndex(bar.index)?.realBounds
      if (!box) continue
      const edge = (tick: number) => {
        if (tick <= bar.start) return box.x
        if (tick >= bar.end) return box.x + box.w
        const cue = at(this.study.cues, tick)
        const bounds = cue && lookup.findBeat(cue.beat)?.realBounds
        return cue && bounds ? bounds.x + bounds.w * (tick - cue.start) / (cue.end - cue.start)
          : box.x + box.w * (tick - bar.start) / (bar.end - bar.start)
      }
      const band = document.createElement('i')
      place(band, edge(range[0]), box.y, edge(range[1]) - edge(range[0]), box.h)
      this.bands.append(band)
      painted.add(bar.index)
    }
  }

  mark(snapshot: Snapshot | undefined, threshold: number) {
    this.feedback = snapshot
    this.threshold = threshold
    const lookup = this.api.boundsLookup
    if (!snapshot || !lookup) {
      this.layer.replaceChildren()
      this.badges.clear()
      this.painted = ''
      show('last-mark','')
      return
    }
    const {result, atMs} = snapshot
    const seen = new Set<number>()
    const marks = result.marks.filter(m=>m.state !== 'pending')
    const last = marks.at(-1)
    const key = [marks.length, result.extras.length, last?.target.start, last?.error, last?.state, threshold,
      snapshot.start, at(this.study.bars,this.tick)?.start].join('/')
    if (this.painted === key) return
    this.painted = key
    // Read geometry before any mutations. Reuse earlier marks across frames
    // and remove obsolete ones on a repeat, zoom or change of judgement.
    const height = this.layer.clientHeight
    const keep = new Set<string>()
    const add = document.createDocumentFragment()
    const badge = (id:string,x:number,y:number,w:number,h:number,state:string,icon:string,label:string,detail:string) => {
      const signature = [id,x,y,w,h,height,state,icon,label,detail].join('/')
      keep.add(signature)
      if (this.badges.has(signature)) return
      const node = document.createElement('span')
      node.className = state
      node.title = detail
      node.setAttribute('aria-label',detail)
      const glyph = node.appendChild(document.createElement('b'))
      glyph.textContent = icon
      if (state!=='extra') {
        const bottom = height-y-30
        glyph.style.top = bottom+'px'
        node.style.setProperty('--reading',bottom+14+'px')
      }
      if (label) node.appendChild(document.createElement('small')).textContent = label
      place(node,x,y,w,h)
      this.badges.set(signature,node)
      add.appendChild(node)
    }
    let latest = ''
    const current = at(this.study.cues,this.tick)
    for (const mark of marks.reverse()) {
      const cue = at(this.study.cues,mark.target.start)
      if (!cue || seen.has(cue.beat.id) ||
        (current && current.visit > cue.visit && this.study.bars[current.visit].index === mark.target.bar-1)) continue
      seen.add(cue.beat.id)
      const bounds = lookup.findBeat(cue.beat)
      if (!bounds) continue
      const fret = possibleFret(cue,mark.heard)
      const note = mark.heard === undefined ? '?' : pitchName(Math.round(mark.heard))
      const signed = Math.round(mark.error ?? 0)
      const time = (signed>0?'+':'')+signed
      const hit = mark.state === 'hit'
      const wrong = mark.state === 'wrong'
      const label = hit ? time : wrong ? mark.failure==='flat' ? '♭' : mark.failure==='sharp' ? '♯'
        : mark.failure ? '…' : note : ''
      const icon = hit ? '✓'+timing(mark.error!,threshold) : wrong ? '×' : '–'
      const detail = 'Bar '+mark.target.bar+' · '+(hit ? 'Hit '+time+' ms' : wrong ?
        mark.failure ?? 'Heard '+note+(fret === undefined ? '' : ' · Possible fret '+fret) : 'Missed')
      latest ||= detail
      for (const n of bounds.notes ?? []) {
        const h = n.noteHeadBounds
        badge(String(n.note.id),h.x-4,h.y-3,h.w+8,h.h+6,mark.state,icon,label,detail)
      }
    }
    for (const a of result.extras) {
      const cue = this.study.cues.findLast(c=>atMs(c.start)<=a.ms)
      const box = cue && lookup.findBeat(cue.beat)?.realBounds
      if (!cue || !box) continue
      const ratio = (a.ms-atMs(cue.start))/(atMs(cue.end)-atMs(cue.start))
      badge('extra-'+a.id,box.x+box.w*ratio,box.y+10,7,7,'extra','+','','Extra attack')
    }
    for (const [key,node] of this.badges) if (!keep.has(key)) {
      node.remove()
      this.badges.delete(key)
    }
    this.layer.append(add)
    show('last-mark',latest)
  }

  // Only the translucent playhead moves between host frames. The note
  // outline, fretting advice and judgement stay on authoritative ticks.
  interpolate(tick:number) {
    const cue=at(this.study.cues,this.tick)
    if (!cue || this.cursor.hidden) return
    const box=this.api.boundsLookup?.findBeat(cue.beat)
    if (!box) return
    const next=at(this.study.cues,cue.end)
    const nextX=next && next.visit===cue.visit ? this.api.boundsLookup?.findBeat(next.beat)?.onNotesX : undefined
    const finish=nextX ?? box.realBounds.x+box.realBounds.w
    const fraction=Math.min(1,Math.max(0,(tick-cue.start)/(cue.end-cue.start)))
    this.cursor.style.transform='translateX('+Math.max(0,finish-box.onNotesX)*fraction+'px)'
  }

  draw(tick: number, cycle?: Span) {
    this.tick = tick
    this.cursor.style.transform=''
    this.range = cycle
    this.paintCycle(cycle)
    const cue = at(this.study.cues, tick)
    const bounds = cue && this.api.boundsLookup?.findBeat(cue.beat)
    this.cursor.hidden = this.focus.hidden = true
    if (!bounds || !cue) return
    const box = bounds.realBounds
    const x = bounds.onNotesX
    this.cursor.hidden = false
    place(this.cursor, x - 12, box.y, 24, box.h)
    if (bounds.notes?.length === 1) {
      const head = bounds.notes[0].noteHeadBounds
      this.focus.hidden = false
      place(this.focus, head.x - 4, head.y - 3, head.w + 8, head.h + 6)
    }
    const view = this.viewport
    if (x < view.scrollLeft + 16 || x > view.scrollLeft + view.clientWidth - 32)
      view.scrollLeft = Math.max(0, x - view.clientWidth * 0.25)
  }
}
