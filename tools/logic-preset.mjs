import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, parse, resolve } from 'node:path'
import { readScore } from '../ui/src/score.ts'
import { fingerprint } from '../ui/src/persist.ts'

const fourCC = name=>Buffer.from(name,'ascii').readUInt32BE()

// Only the explicitly selected, parsed local file gets a link. The AU
// still checks the exact revision on every restore, including preset load.
export async function preset(path,folder,links) {
  const local=realpathSync(path)
  const {size}=statSync(local)
  if(!size || size>10*1024*1024 || !statSync(local).isFile()) throw Error('Choose a guitar score up to 10 MB.')
  const bytes=readFileSync(local)
  if(bytes.length!==size) throw Error('File changed while reading.')
  const study=readScore(bytes,local)
  const revision=await fingerprint(bytes)
  const name=parse(local).name
  const link=join(links,revision)
  const destination=join(folder,name+'.aupreset')
  const state={revision,scores:{[revision]:{track:study.track,bars:[0,study.bars.length-1],anchor:0}}}
  const xml=`<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>version</key><integer>0</integer>
  <key>type</key><integer>${fourCC('aufx')}</integer>
  <key>subtype</key><integer>${fourCC('TnTr')}</integer>
  <key>manufacturer</key><integer>${fourCC('Kvda')}</integer>
  <key>name</key><string>Practice ${revision.slice(0,8)}</string>
  <key>jucePluginState</key><data>${Buffer.from(JSON.stringify(state)).toString('base64')}</data>
</dict></plist>\n`
  mkdirSync(folder,{recursive:true})
  mkdirSync(links,{recursive:true,mode:0o700})
  if(existsSync(destination)) throw Error('Preset exists. Choose a new name or move the existing export first.')
  writeFileSync(destination,xml,{flag:'wx',mode:0o600})
  try {
    if(existsSync(link)) {
      if(readFileSync(link,'utf8')!==local) throw Error('This revision already has a different link. Relink it in the AU first.')
    } else writeFileSync(link,local,{flag:'wx',mode:0o600})
  } catch(e) {
    unlinkSync(destination)
    throw e
  }
  return destination
}

if(import.meta.main) {
  try {
    if(process.argv.length!==3) throw Error('Usage: tools/logic-preset <local score>')
    console.log(await preset(process.argv[2],resolve(import.meta.dirname,'../content'),
      join(homedir(),'Library/Application Support/TornadoTrainer/links')))
  } catch(e) { console.error(e.message); process.exitCode=1 }
}
