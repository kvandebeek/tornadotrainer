import type { Frame } from './bridge'

// In Speed Only mode Logic reports project tempo. PPQ, detector time and
// attacks still share the project sample clock. Compare it to callback time
// for display and speed credit only. WebKit delivery can be late or batched.
export class HostSpeed {
  private prior?: Frame
  private points: {wall:number, elapsed:number}[] = []

  measure(f: Frame): number | null {
    const old = this.prior
    this.prior = f
    const {wall,elapsed} = f
    if (!f.playing || !f.bpm || f.ppq === undefined || wall === undefined || elapsed === undefined
        || !Number.isFinite(wall) || !Number.isFinite(elapsed) || f.change === 'unavailable') {
      this.points = []
      return null
    }
    if (!old || f.change !== 'none' || f.generation !== old.generation || f.dropped !== old.dropped
        || f.lost !== old.lost || f.sequence <= old.sequence || f.cycle?.join() !== old.cycle?.join()
        || old.wall === undefined || old.elapsed === undefined || wall <= old.wall
        || elapsed <= old.elapsed || wall - old.wall > 500) this.points = []
    // Retain independent observations, even during dense tempo automation.
    if (!this.points.length || wall - this.points.at(-1)!.wall >= 10)
      this.points.push({wall,elapsed})
    while (this.points.length && wall - this.points[0].wall > 2000) this.points.shift()
    const n = this.points.length
    if (n < 10 || wall - this.points[0].wall < 800) return null

    // Linear fit tolerates the bursty delivery of processing buffers. Reject
    // offline bounces, stalls and curves too uneven for a single speed.
    let x = 0, y = 0
    for (const p of this.points) { x += p.wall; y += p.elapsed }
    x /= n
    y /= n
    let xx = 0, xy = 0
    for (const p of this.points) {
      xx += (p.wall-x)**2
      xy += (p.wall-x)*(p.elapsed-y)
    }
    const slope = xy/xx
    if (!(slope >= .45 && slope <= 1.55)) return null
    let error = 0
    for (const p of this.points) error += (p.elapsed-y-slope*(p.wall-x))**2
    const rms = Math.sqrt(error/n)
    if (rms > 12) return null
    // Within scheduling jitter use the host's exact project rate. Keep
    // measured speed changes fractional for the practice ladder.
    return Math.abs(slope-1) <= Math.min(.005, 2*rms/Math.sqrt(xx)) ? 1 : slope
  }
}

export function effectiveTempo(frame: Frame) {
  return frame.bpm && frame.scale !== null ? frame.bpm*(frame.scale ?? 1) : undefined
}
