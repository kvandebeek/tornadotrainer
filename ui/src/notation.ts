import {
  AlphaTabApi, Environment, FontFileFormat, LayoutMode, model, NotationElement,
  PlayerMode, Settings, StaveProfile
} from '@coderline/alphatab/core'
import bravura from '@coderline/alphatab/font/Bravura.woff2?url'
import { at, type Study, type Span } from './score'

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
  private cycleKey = ''
  private tick = -1
  private range?: Span

  constructor(seek: (tick: number) => void, error: (msg: string) => void) {
    this.api.error.on(() => error('Could not render this part. Try a different guitar track.'))
    this.api.postRenderFinished.on(() => {
      this.cycleKey = ''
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

  draw(tick: number, cycle?: Span) {
    this.tick = tick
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
