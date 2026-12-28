import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const command = fileURLToPath(new URL('./tab-diff', import.meta.url))
const base = ':4 0.1 2.1 3.1 5.1'
for (const [label, tex, bars, status, pattern] of [
  ['different offsets', ':1 r | ' + base, '2', 0, /No differences/],
  ['same note divided by a tie', ':8 0.1 -.1 :4 2.1 3.1 5.1', '1', 0, /No differences/],
  ['articulation on a continuation', ':8 0.1 -.1{v} :4 2.1 3.1 5.1', '1', 1, /— technique$/],
  ['re-picked instead of tied', ':8 0.1 0.1 :4 2.1 3.1 5.1', '1', 1, /rhythm, pitch sequence/],
  ['pitch', ':4 0.1 2.1 3.1 6.1', '1', 1, /— pitch$/],
  ['rhythm', ':8 0.1 :4 2.1 3.1 :8 5.1 :4 r', '1', 1, /— rhythm$/],
  ['same pitch on the B string', ':4 5.2 2.1 3.1 5.1', '1', 1, /— fingering$/],
  ['missing bar', base, '1-2', 2, /missing bar/],
  ['different bar counts', base + ' | :1 r', '1-2', 1, /Unaligned/],
  ['pickup', String.raw`\ac :4 0.1`, '1', 1, /Unaligned/],
  ['repeat', String.raw`\ro \rc 2 :4 0.1 2.1 3.1 5.1`, '1', 1, /Unaligned/],
]) {
  test(label, t => {
    const dir = mkdtempSync(join(tmpdir(), 'trainer-diff-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const files = ['first', 'second'].map(name => join(dir, name + ' score.alphatex'))
    writeFileSync(files[0], base)
    writeFileSync(files[1], tex)
    const result = spawnSync(command, [files[0] + ':1:1', files[1] + ':1:' + bars], { encoding: 'utf8' })
    const log = (result.stdout + result.stderr).trim()
    assert.equal(result.status, status, log)
    assert.match(log, pattern)
  })
}
