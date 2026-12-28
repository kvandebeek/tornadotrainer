import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const speeds = ['slow','medium','full']
const roles = ['tune','validation']
const policy = {windowMs:20, semitones:.5}
const digest = data => createHash('sha256').update(data).digest('hex')
const root = resolve(import.meta.dirname,'..')

function verify(takes,dir) {
  if (!Array.isArray(takes)) throw Error('Expected an array of takes.')
  const seen = new Set()
  return takes.map(({file,role,speed,attacks,concert=440})=>{
    if (typeof file!=='string' || basename(file)!==file || !/\.wav$/i.test(file)
        || !roles.includes(role) || !speeds.includes(speed) || !Number.isFinite(concert) || concert<400 || concert>480)
      throw Error('Provide a WAV filename, tune or validation role, speed and optional concert A.')
    if (!Array.isArray(attacks) || !attacks.length || !attacks.every((a,i)=>a && Number.isFinite(a.ms) && a.ms>=0
        && (!i || a.ms>attacks[i-1].ms) && (a.midi===null || (Number.isFinite(a.midi) && a.midi>=0 && a.midi<=127))))
      throw Error('Check ordered attack times and MIDI pitches in '+file)
    const hash=digest(readFileSync(join(dir,file)))
    if(seen.has(hash)) throw Error('Duplicate audio. Supply an independent take for '+file)
    seen.add(hash)
    return {file,role,speed,attacks,concert,hash}
  })
}

// Assign by time alone. A later correct pitch cannot hide a closer wrong one.
// Each candidate belongs to exactly one window. A midpoint goes to the right.
export function compare(labels, heard, concert=440) {
  let index=0, wrong=0, missed=0, hits=0
  const offsets=[]
  labels.forEach(({ms,midi},i)=>{
    const start=Math.max(ms-policy.windowMs, i?(labels[i-1].ms+ms)/2:-Infinity)
    const next=i+1<labels.length?(ms+labels[i+1].ms)/2:Infinity
    while(index<heard.length && heard[index].ms<start) ++index
    let best
    while(index<heard.length && heard[index].ms<next && heard[index].ms<=ms+policy.windowMs) {
      const row=heard[index++]
      if (!best || Math.abs(row.ms-ms)<Math.abs(best.ms-ms)) best=row
    }
    if(!best) { missed++; return }
    offsets.push(best.ms-ms)
    if(midi===null || (best.hz>0 && Math.abs(69+12*Math.log2(best.hz/concert)-midi)<=policy.semitones+1e-8)) hits++
    else wrong++
  })
  return {labelled:labels.length,detected:heard.length,hits,wrong,missed,extra:heard.length-offsets.length,offsets}
}

export function aggregate(rows) {
  const values=rows.flatMap(r=>r.offsets.map(Math.abs)).sort((a,b)=>a-b)
  const n=values.length
  const totals=Object.fromEntries(['labelled','detected','hits','wrong','missed','extra'].map(
    k=>[k,rows.reduce((sum,row)=>sum+row[k],0)]))
  return {...totals,precision:totals.detected?totals.hits/totals.detected:null,
    recall:totals.labelled?totals.hits/totals.labelled:null,
    medianAbsMs:n?(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2:null}
}

async function detect(path) {
  const command=process.env.TRAINER_FIXTURES?join(process.env.TRAINER_FIXTURES,'detect_wav'):join(root,'tools/detect-wav')
  const child=spawn(command,[path],{stdio:['ignore','pipe','inherit']})
  const done=new Promise(resolve=>{
    child.once('error',()=>resolve(-1))
    child.once('close',resolve)
  })
  const hits=[]
  for await (const line of createInterface({input:child.stdout})) {
    const row=JSON.parse(line)
    if (row.kind==='on') hits.push(row)
  }
  if(await done!==0) throw Error('Detector failed on '+basename(path))
  return hits
}

async function main(mode='tune',folder=join(root,'fixtures/takes'),...rest) {
  if(!['tune','freeze','validate'].includes(mode)||rest.length)
    throw Error('Usage: tools/evaluate-takes [tune|freeze|validate] [local folder]')
  const path=join(folder,'labels.json')
  const takes=verify(existsSync(path)?JSON.parse(readFileSync(path,'utf8')):[],folder)
  let complete=true
  for (const role of roles) for(const speed of speeds) {
    if(!takes.some(t=>t.role===role && t.speed===speed)) {
      console.log('Skipped · '+role+' · '+speed+' · missing labelled recording')
      complete=false
    }
  }
  if (!takes.length || (!complete && mode!=='tune')) return
  const freeze=join(folder,'frozen.json')
  const output=join(folder,'validation.json')
  const files=['plugin/core/Notes.h','plugin/core/Pitch.h','tools/detect-wav.cpp','tools/evaluate-takes.mjs']
  const inputs={policy,source:files.map(f=>digest(readFileSync(join(root,f)))),dataset:digest(JSON.stringify(takes))}
  if (mode==='freeze') {
    writeFileSync(freeze,JSON.stringify(inputs,null,2)+'\n',{flag:'wx'})
    console.log('Frozen · detector, scoring policy, take roles, labels and WAV fingerprints')
    return
  }
  if (mode==='validate') {
    if (!existsSync(freeze) || JSON.stringify(JSON.parse(readFileSync(freeze)))!==JSON.stringify(inputs))
      throw Error('A matching frozen dataset and detector are required.')
    if (existsSync(output)) throw Error('A validation report already exists. Reserve new independent takes for another run.')
  }
  const role=mode==='tune'?'tune':'validation'
  const reports=[]
  for (const speed of speeds) {
    const rows=[]
    for (const take of takes.filter(t=>t.role===role && t.speed===speed)) {
      const heard=await detect(join(folder,take.file))
      rows.push(compare(take.attacks,heard,take.concert))
    }
    if (rows.length) reports.push({role,speed,takes:rows.length,...aggregate(rows)})
  }
  if (mode==='validate') writeFileSync(output,JSON.stringify({inputs,reports},null,2)+'\n',{flag:'wx'})
  console.table(reports)
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  main(...process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1})
