import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, parse, resolve } from 'node:path'
import { exportMidi, parseScore } from '../ui/src/score.ts'

try {
  const [, , path, ...extra] = process.argv
  if (!path || extra.length) throw Error('Usage: tools/tab2midi <local score>')
  const folder = resolve(import.meta.dirname, '../content')
  const target = join(folder, parse(path).name + '.mid')
  const data = exportMidi(parseScore(readFileSync(path), path))
  mkdirSync(folder, { recursive: true })
  writeFileSync(target, data, { flag: 'wx' })
  console.log(target)
} catch (error) {
  console.error(error.code === 'EEXIST' ? 'Export exists. Rename the previous MIDI file first.' : error.message)
  process.exitCode = 1
}
