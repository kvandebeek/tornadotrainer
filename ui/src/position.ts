/** Host coordinates are in quarter notes, independent of tempo. */
export interface Position {
  samples?: number
  ppq?: number
  bpm?: number
  meter?: [number, number]
  barIndex?: number
  barStart?: number
  playing?: boolean
  looping?: boolean
  cycle?: [number, number]
  peak?: number
  frequency?: number
  confidence?: number
}

export function barBeat(p: Position): string {
  if (p.ppq === undefined || !p.meter) return '—'
  const [beats, unit] = p.meter
  if (beats <= 0 || unit <= 0) return '—'
  const beatLength = 4 / unit
  const length = beats * beatLength
  const start = p.barStart ?? Math.floor(p.ppq / length) * length
  const beat = Math.floor((p.ppq - start) / beatLength + 1e-8) + 1
  if (beat < 1 || beat > beats) return '—'
  // AUv2 may provide the current downbeat but no bar number. A meter
  // change elsewhere makes inference unsafe. Label the estimate explicitly.
  const index = p.barIndex ?? Math.floor(start / length)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (p.barIndex === undefined || p.barStart === undefined ? '≈' : '')
    + pad(index + 1) + '.' + pad(beat)
}
