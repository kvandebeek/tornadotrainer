import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import assert from 'node:assert/strict'

test('WAV review reports a deliberate tab change at the right visit',()=>{
  const folder=mkdtempSync(join(tmpdir(),'trainer-check-'))
  try {
    const dry=readFileSync(join(process.env.TRAINER_FIXTURES ?? 'build','exercise-100.f32'))
    const wav=join(folder,'original.wav')
    const tab=join(folder,'modified.tex')
    const header=Buffer.alloc(44)
    header.write('RIFF')
    header.writeUInt32LE(dry.length+36,4)
    header.write('WAVEfmt ',8)
    header.writeUInt32LE(16,16)
    header.writeUInt16LE(3,20)
    header.writeUInt16LE(1,22)
    header.writeUInt32LE(48000,24)
    header.writeUInt32LE(48000*4,28)
    header.writeUInt16LE(4,32)
    header.writeUInt16LE(32,34)
    header.write('data',36)
    header.writeUInt32LE(dry.length,40)
    writeFileSync(wav,Buffer.concat([header,dry]))
    const original=readFileSync('fixtures/lick.alphatex','utf8')
    writeFileSync(tab,original.replace('8.1{h lf 5}','9.1{h lf 5}'))
    const report=execFileSync('tools/tab-check',[tab,wav],{encoding:'utf8'})
    assert.match(report,/Bar 1 · visit 1 · 8\/8 matched/)
    assert.match(report,/Bar 2 · visit 2 · 7\/8 matched/)
    assert.match(report,/1500 ms +C♯5 → C5/)
    assert.match(report,/Bar 3 · visit 3 · 7\/7 matched/)
    assert.match(report,/Bar 4 · visit 4 · 7\/7 matched/)
  } finally { rmSync(folder,{recursive:true,force:true}) }
})
