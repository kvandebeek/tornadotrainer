import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { parseScore, selectTrack, pitchName } from '../ui/src/score.ts'
import { targets } from '../ui/src/targets.ts'
import { Performance, judge } from '../ui/src/judge.ts'
import { elapsedAt, timeline } from '../ui/src/session.ts'

try {
  const [, , file, wav, ms = '0', hz = '440', part, ...rest] = process.argv
  if (!file || !wav || rest.length || !Number.isFinite(+ms) || !(+hz>=400 && +hz<=480))
    throw Error('Usage: tools/tab-check <tab> <stem.wav> [start-ms] [A4-hz] [one-based-track]')
  const study = selectTrack(parseScore(readFileSync(file),file),part===undefined?undefined:Number(part)-1)
  if (study.tempos[0]?.tick !== 0 || study.tempos.some(t=>!(t.bpm>0))) throw Error('Supply a score with a reference tempo at the start.')
  const segments = []
  for (const t of study.tempos) {
    const previous = segments.at(-1)
    segments.push({...t, ms:previous ? elapsedAt(previous,t.tick) : +ms})
  }
  const time = timeline(segments)
  const p = new Performance()
  const child = spawn(process.env.TRAINER_FIXTURES ? join(process.env.TRAINER_FIXTURES,'detect_wav') : join(import.meta.dirname,'detect-wav'),[wav],{stdio:['ignore','pipe','inherit']})
  const done = new Promise((resolve,reject)=>{child.on('close',resolve); child.on('error',reject)})
  for await (const line of createInterface({input:child.stdout})) p.add(JSON.parse(line),0,+hz)
  if ((await done)!==0) throw Error('Detector did not finish.')
  const result = judge(targets(study),p.attacks.values(),time,+ms,time(study.end),Infinity)
  console.log('Listening prompts only. Verify alignment at the start, middle and end before editing a tab.')
  study.bars.forEach((bar,i)=>{
    const rows = result.marks.filter(m=>m.target.visit===i)
    const extras = result.extras.filter(a=>a.ms>=time(bar.start)&&a.ms<time(bar.end))
    const issues = rows.filter(m=>m.state!=='hit').map(m=>{
      const expected = m.target.options.map(o=>o.pitch===undefined?'attack':pitchName(Math.round(o.pitch))).join('/')
      const heard = m.state==='missed'?'missing':m.heard===undefined?'uncertain':pitchName(Math.round(m.heard))
      return '  '+Math.round(time(m.target.start))+' ms  '+expected+' → '+heard+(m.failure?' ('+m.failure+')':'')
    })
    console.log('Bar '+(bar.index+1)+' · visit '+(i+1)+' · '+(rows.length-issues.length)+'/'+rows.length+
      ' matched · '+extras.length+' extra · '+extras.filter(e=>e.pitch===undefined).length+' uncertain extras')
    for (const issue of issues) console.log(issue)
  })
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
