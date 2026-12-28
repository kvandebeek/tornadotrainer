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
export function localLog(): Entry[] {
  const data = JSON.parse(localStorage.getItem('trainer.log') || '{"version":1,"entries":[]}')
  if (data.version !== 1 || !Array.isArray(data.entries) ||
      !data.entries.every((e: Entry) => e && typeof e.id==='string' && typeof e.group==='string' &&
        Array.isArray(e.bars) && Number.isFinite(e.speed) && Number.isFinite(e.accuracy)))
    throw Error('Unknown practice history format')
  return data.entries
}
export function appendLocal(entry: Entry) {
  const items = localLog()
  if (!items.some(e=>e.id===entry.id)) items.push(entry)
  localStorage.setItem('trainer.log',JSON.stringify({version:1, entries:items}))
  return items
}

export async function savedTab(value?: StoredTab | null) {
  return new Promise<StoredTab|undefined>((resolve,reject)=>{
    const request = indexedDB.open('TornadoTrainer',1)
    request.onupgradeneeded = () => request.result.createObjectStore('practice')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('practice',value===undefined?'readonly':'readwrite')
      const store = tx.objectStore('practice')
      const result = value===undefined ? store.get('tab') : value===null ? store.delete('tab') : store.put(value,'tab')
      tx.oncomplete = () => { db.close(); resolve(value===undefined ? result.result : undefined) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  })
}
export async function fingerprint(data: Uint8Array) {
  const hash = await crypto.subtle.digest('SHA-256',new Uint8Array(data))
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
