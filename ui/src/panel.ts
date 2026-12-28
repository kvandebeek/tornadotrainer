import { group, ladder, type Entry, type Setup } from './progress.ts'
import { referenceAt, type Span, type Study } from './score.ts'

export const el = (id: string) => document.getElementById(id)!
export const show = (id: string, value: string) => {
  if (el(id).textContent !== value) el(id).textContent = value
}
const percent = (n: number) => Number(n.toFixed(1)) + '%'
const row = (value: string) => {
  const node = document.createElement('div')
  node.textContent = value
  return node
}
const date = (d: string) => new Date(d).toLocaleDateString(undefined, {day:'numeric', month:'short',year:'numeric'})

export function panel(study: Study, tick: number, setup: Setup, solo: Span, range: Span, log: Entry[]) {
  const full = group(setup,solo), key = group(setup,range)
  const data = ladder(log,key)
  const all = key === full ? data : ladder(log,full)
  const entry = data.recent[0]
  show('pass-meta', entry ? (entry.clean ? 'Clean  ·  ' : '') + percent(entry.speed) : 'Awaiting first pass')
  show('accuracy', entry ? Math.round(entry.accuracy*100)+'%' : '—')
  for (const field of ['hit','wrong','missed','extras'] as const) show(field, entry ? String(entry[field]) : '—')
  let hardest = '', count = 0
  el('breakdown').replaceChildren(...(entry?.bars ?? []).map(b=>{
    const errors = b.wrong + b.missed + b.extras
    const name = 'Bar '+b.bar+' · visit '+(b.visit+1)
    if (errors > count) { count = errors; hardest = name }
    return row(name+'   ·   '+b.hit+' hit, '+b.wrong+' wrong, '+b.missed+' missed, '+b.extras+' extra')
  }))
  show('action',entry ? (hardest || 'All targets hit')+'  ·  '+entry.timingOnly+' timing only  ·  '+entry.grouped+' grouped'
    : 'Finish the range in one take to score a pass.')
  const {next} = data
  show('streak',(key===full?'Full solo':'Loop')+'  ·  '+(next ? next.streak + '/3 clean' : 'Complete'))
  el('steps').replaceChildren(...data.steps.map(step=>{
    const node = row(String(step.speed))
    node.className = 'step' + (step.cleared ? ' past' : next === step ? ' current' : '')
    node.title = step.speed+'% · '+(step.cleared ? 'Cleared '+date(step.cleared) : step.streak+'/3 clean')
    return node
  }))
  const ref = referenceAt(study.tempos,Math.max(range[0],Math.min(tick,range[1]-1)))
  show('goal', !ref ? 'Reference tempo missing · speed credit off' : next
    ? 'Next  '+next.speed+'%   ·   '+Number((ref*next.speed/100).toFixed(1))+' BPM' : 'All steps cleared')
  show('best','Best clean  '+(data.best ? percent(data.best) : '—') + (key!==full ?
    '   ·   Full solo '+(all.next ? percent(all.next.speed)+' next  ·  '+all.next.streak+'/3' : 'complete') : ''))
  show('mastered',all.mastered ? 'Mastered  ·  '+date(all.mastered) : '')
  el('mastered').hidden = !all.mastered
  el('recent').replaceChildren(...data.recent.map(e=>row(date(e.date)+'  ·  '+percent(e.speed)+' speed  ·  '+
    percent(e.accuracy*100)+' hit  ·  '+(e.clean ? 'Clean' : e.extras+' extra'))))
}
