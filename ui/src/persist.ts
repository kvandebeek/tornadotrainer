import type { Entry } from './progress.ts'
import type { Span, ChoiceHint } from './score.ts'

export interface Preferences {
  revision?: string
  zoom?: number
  concert?: number
  threshold?: number
  neck?: boolean
  offsets?: Record<string,number>
  hints?: Record<string,Record<string,ChoiceHint>>
  scores?: Record<string,{ track:number, bars:Span, anchor:number }>
}
export interface StoredTab { bytes: Uint8Array, name: string, revision: string }
export function numberIn(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) && value>=min && value<=max ? value : fallback
}
export function localPreferences(): Preferences {
  const data = JSON.parse(localStorage.getItem('trainer.settings.v1') || '{}')
  if (!data || typeof data !== 'object') throw Error('Invalid settings')
  return data
}
function counts(row: Entry['bars'][number] | Entry) {
  return row && [row.hit,row.wrong,row.missed,row.extras].every(n=>Number.isSafeInteger(n) && n>=0)
}
export function validLog(value: unknown): value is Entry[] {
  return Array.isArray(value) && value.every((e: Entry) => e && typeof e.id==='string' && e.id &&
    typeof e.group==='string' && typeof e.date==='string' && typeof e.clean==='boolean' &&
    typeof e.device==='string' && typeof e.revision==='string' && Number.isFinite(e.speed) &&
    e.speed>0 && Number.isFinite(e.accuracy) && e.accuracy>=0 && e.accuracy<=1 && counts(e) &&
    Array.isArray(e.range) && e.range.length===2 && e.range.every(Number.isFinite) &&
    Array.isArray(e.bars) && e.bars.every(b=>counts(b) && Number.isInteger(b.visit) && Number.isInteger(b.bar)))
}
function storedHistory() {
  const data = JSON.parse(localStorage.getItem('trainer.log') || '{"version":1,"entries":[]}')
  if (data?.version !== 1 || !validLog(data.entries)) throw Error('Unknown practice history format')
  return data as {version:1, entries:Entry[]}
}
export function localLog() { return storedHistory().entries }
export function appendLocal(entry: Entry) {
  const data=storedHistory()
  if (!data.entries.some(e=>e.id===entry.id)) data.entries.push(entry)
  localStorage.setItem('trainer.log',JSON.stringify(data))
  return data.entries
}

export function savedTab(value?: StoredTab | null) {
  return storeLocal('tab',value)
}

export function cabinetFile(slot:number, value?:File|null) {
  return storeLocal('cabinet-'+slot,value)
}

function storeLocal<T>(key:string, value?: T | null) {
  return new Promise<T|undefined>((resolve,reject)=>{
    const request = indexedDB.open('TornadoTrainer',1)
    request.onupgradeneeded = () => request.result.createObjectStore('practice')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('practice',value===undefined?'readonly':'readwrite')
      const store = tx.objectStore('practice')
      const result = value===undefined ? store.get(key) : value===null ? store.delete(key) : store.put(value,key)
      tx.oncomplete = () => { db.close(); resolve(value===undefined ? result.result : undefined) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  })
}
export async function fingerprint(data: Uint8Array) {
  const hash = await crypto.subtle.digest('SHA-256',new Uint8Array(data))
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
