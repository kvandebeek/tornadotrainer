import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preset } from './logic-preset.mjs'
import { fingerprint } from '../ui/src/persist.ts'

test('AU preset recalls the approved revision without embedding private data or replacing links',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'trainer-preset-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const folder=join(dir,'content'),links=join(dir,'links')
  const file=join(dir,'My tab & more.alphatex')
  copyFileSync('fixtures/lick.alphatex',file)
  const revision=await fingerprint(readFileSync(file))
  const output=await preset(file,folder,links)
  const xml=readFileSync(output,'utf8')
  assert(!xml.includes('My tab') && !xml.includes(dir))
  const state=JSON.parse(Buffer.from(xml.match(/<data>(.+)<\/data>/)[1],'base64').toString())
  assert.deepEqual(state,{revision,scores:{[revision]:{track:0,bars:[0,3],anchor:0}}})
  await assert.rejects(preset(file,folder,links),/Preset exists/)
  assert.equal(readFileSync(output,'utf8'),xml)
  const moved=join(dir,'moved.tex')
  copyFileSync(file,moved)
  await assert.rejects(preset(moved,folder,links),/different link/)
  assert.equal(readFileSync(join(links,revision),'utf8'),realpathSync(file))
  assert(!existsSync(join(folder,'moved.aupreset')))
  const bad=join(dir,'invalid.gp')
  writeFileSync(bad,'bad input')
  await assert.rejects(preset(bad,folder,links))
  assert(!existsSync(join(folder,'invalid.aupreset')))
})
