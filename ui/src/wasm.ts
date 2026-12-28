import type { Signal } from './judge'

interface Detector {
  _initialize(): void
  memory: WebAssembly.Memory
  samples(): number
  events(): number
  prepare(rate: number): void
  process(count: number): number
}

// Each AudioWorklet gets its own instance, heap and detector state. The
// standalone build links libc diagnostics but never uses a file system.
export function analyser(module: WebAssembly.Module, rate: number) {
  const fail = () => -1
  const instance = new WebAssembly.Instance(module,{
    wasi_snapshot_preview1:{fd_write:fail,fd_seek:fail,fd_close:fail}
  })
  const api = instance.exports as unknown as Detector
  api._initialize()
  api.prepare(rate)
  const input = new Float32Array(api.memory.buffer,api.samples(),2048)
  const rows = new Float64Array(api.memory.buffer,api.events(),256*4)
  const kinds = ['on','pitch','off'] as const
  return (data: Float32Array, emit:(event:Signal)=>void) => {
    input.set(data)
    const n = api.process(data.length)
    if (n<0) throw Error('Detector queue overflow')
    for(let i=0; i<n*4; i+=4) emit({
      kind:kinds[rows[i]], id:rows[i+1], ms:rows[i+2]*1000/rate, hz:rows[i+3]
    })
  }
}
