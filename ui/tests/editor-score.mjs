// Feed the installed AU test host through stdin. Keep the score, paths and
// expected positions out of the user's link registry, history and test logs.
import { readFileSync, statSync } from 'node:fs'
import { basename } from 'node:path'
import { readScore, fingerLabel, marker, ticks, referenceAt } from '../src/score.ts'
import { fingerprint } from '../src/persist.ts'

const path = process.argv[2]
if (!path || statSync(path).size > 10 * 1024 * 1024) throw Error('Expected a local score up to 10 MB.')
const bytes = readFileSync(path)
const study = readScore(bytes, path)
const tab = {name:basename(path), revision:await fingerprint(bytes), bytes:bytes.toString('base64')}
const jumps = study.bars.map((bar,i) => {
  const cue = study.cues.find(c=>c.visit===i && marker(c)) ?? study.cues.find(c=>c.visit===i)
  if (!cue) throw Error('No cursor position in bar visit '+(i+1))
  return {ppq:(cue.start-study.pickup)/ticks, bpm:referenceAt(study.tempos,cue.start) ?? 120,
    finger:fingerLabel(marker(cue))}
})
process.stdout.write(JSON.stringify({tab,jumps}))
