import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { aggregate,compare } from './evaluate-takes.mjs'

test('nearest label wins without favouring pitch, exact midpoint goes right',()=>{
  const labels=[{ms:30,midi:69},{ms:60,midi:69},{ms:100,midi:null},{ms:140,midi:57}]
  const heard=[{ms:1,hz:440},{ms:21,hz:440},{ms:29,hz:220},{ms:45,hz:440},{ms:106}]
  const row=compare(labels,heard)
  assert.deepEqual(row,{labelled:4,detected:5,hits:2,wrong:1,missed:1,extra:2,offsets:[-1,-15,6]})
  assert.deepEqual(aggregate([row,compare([{ms:0,midi:69}],[{ms:12,hz:460}],460)]),
    {labelled:5,detected:6,hits:3,wrong:1,missed:1,extra:2,precision:.5,recall:.6,medianAbsMs:9})
  assert.equal(aggregate([compare(labels,[])]).precision,null)
})

// The six signals are independent single-tone probes, never player data.
function probe(hz) {
  const size=12000, wav=Buffer.alloc(44+size*2)
  wav.write('RIFF')
  wav.write('WAVEfmt ',8)
  wav.write('data',36)
  for(const [offset,n] of [[4,wav.length-8],[16,16],[24,48000],[28,96000],[40,size*2]]) wav.writeUInt32LE(n,offset)
  for(const [offset,n] of [[20,1],[22,1],[32,2],[34,16]]) wav.writeUInt16LE(n,offset)
  for(let i=0;i<7200;i++) wav.writeInt16LE(9000*Math.sin(i*2*Math.PI*hz/48000),44+(2400+i)*2)
  return wav
}

test('complete labelled set, duplicate detection, changed labels and one frozen evaluation',t=>{
  const dir=mkdtempSync(join(tmpdir(),'trainer-takes-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const run=(mode,status=0)=>{
    const p=spawnSync('tools/evaluate-takes',[mode,dir],{encoding:'utf8'})
    assert.equal(p.status,status,p.stderr+p.stdout)
    return p.stderr+p.stdout
  }
  assert.equal(run('tune').match(/Skipped/g)?.length,6)
  const rows=[]
  const save=()=>writeFileSync(join(dir,'labels.json'),JSON.stringify(rows))
  for (const role of ['tune','validation']) for(const speed of ['slow','medium','full']) {
    const file=rows.length+'.wav'
    const concert=440+rows.length
    writeFileSync(join(dir,file),probe(concert))
    rows.push({file,concert,speed,role,attacks:[{ms:50,midi:69}]})
  }
  save()
  writeFileSync(join(dir,'5.wav'),probe(440))
  assert.match(run('tune',1),/Duplicate audio/)
  writeFileSync(join(dir,'5.wav'),probe(445))
  assert.doesNotMatch(run('tune'),/validation/)
  assert.match(run('validate',1),/matching frozen/)
  run('freeze')
  rows[5].attacks[0].ms=52
  save()
  assert.match(run('validate',1),/matching frozen/)
  rows[5].attacks[0].ms=50
  save()
  run('validate')
  const {reports}=JSON.parse(readFileSync(join(dir,'validation.json')))
  assert.equal(reports.length,3)
  for (const r of reports) {
    assert.equal(r.role,'validation')
    assert.equal(r.recall,1)
    assert.equal(r.precision,1)
    assert(r.medianAbsMs<1)
  }
  assert.match(run('validate',1),/already exists/)
})
