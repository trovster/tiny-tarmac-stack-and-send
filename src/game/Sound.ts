const MASTER = 0.75
type Wave = OscillatorType

/** Everything is synthesised: cardboard, an engine and a horn. Never changes the game. */
export class Sound {
  private ctx: AudioContext
  private master: GainNode
  private noise: AudioBuffer
  private wait: Record<string, number> = {}

  /** Construct inside a tap or key press, which iOS needs before it will play sound. */
  constructor(muted: boolean) {
    const ctx = this.ctx = new AudioContext()
    this.master = ctx.createGain(); this.master.gain.value = muted ? 0 : MASTER; this.master.connect(ctx.destination)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    void ctx.resume()
  }
  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : MASTER, this.ctx.currentTime, 0.03) }
  wake() { void this.ctx.resume() }
  private tone(type: Wave, from: number, to: number, length: number, level: number, delay = 0) {
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.008); g.gain.setValueAtTime(level, t + Math.max(0.01, length * 0.35)); g.gain.exponentialRampToValueAtTime(0.0005, t + length)
    o.connect(g).connect(this.master); o.start(t); o.stop(t + length + 0.02)
  }
  private crunch(frequency: number, length: number, level: number, delay = 0, type: BiquadFilterType = 'lowpass') {
    const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain()
    s.buffer = this.noise; f.type = type; f.frequency.value = frequency
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0005, t + length)
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + length)
  }
  /** A diesel pulling away. The heavier it is, the lower and the longer. */
  private engine(weight: number) {
    const t = this.ctx.currentTime, length = 1.5 + weight * 0.5, g = this.ctx.createGain(), f = this.ctx.createBiquadFilter(), low = 46 - weight * 12
    f.type = 'lowpass'; f.frequency.setValueAtTime(320, t); f.frequency.linearRampToValueAtTime(900, t + length)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.2 + weight * 0.08, t + 0.12); g.gain.setValueAtTime(0.2, t + length * 0.5); g.gain.exponentialRampToValueAtTime(0.0005, t + length)
    f.connect(g).connect(this.master)
    for (const [k, level] of [[1, 0.5], [2.01, 0.3], [0.5, 0.5]]) {
      const o = this.ctx.createOscillator(), v = this.ctx.createGain()
      o.type = 'sawtooth'; v.gain.value = level
      o.frequency.setValueAtTime(low * k, t); o.frequency.linearRampToValueAtTime(low * 1.9 * k, t + length * 0.45); o.frequency.setValueAtTime(low * 1.35 * k, t + length * 0.47); o.frequency.linearRampToValueAtTime(low * 2.3 * k, t + length)
      o.connect(v).connect(f); o.start(t); o.stop(t + length + 0.02)
    }
  }
  play(name: 'move' | 'turn' | 'land' | 'send' | 'full' | 'spill' | 'coin' | 'brake' | 'over' | 'tap' | 'best', power = 1) {
    const t = this.ctx.currentTime
    if (t < (this.wait[name] ?? 0)) return
    this.wait[name] = t + 0.03
    switch (name) {
      case 'move': this.crunch(1500, 0.03, 0.07); break
      case 'turn': this.crunch(1100, 0.05, 0.12); this.tone('triangle', 300, 380, 0.05, 0.05); break
      case 'land': this.crunch(620 - power * 60, 0.1 + power * 0.015, 0.22 + power * 0.04); this.tone('sine', 170 - power * 14, 60, 0.12 + power * 0.015, 0.22 + power * 0.04); break // deeper for bigger parcels
      case 'send': this.engine(power); break
      case 'full': for (const d of [0, 0.2, 0.32]) for (const f of [392, 494, 587]) this.tone('square', f, f, d === 0.32 ? 0.5 : 0.13, 0.04, d); break // the horn
      case 'coin': [784, 1047, 1319].forEach((f, i) => this.tone('triangle', f, f, 0.14, 0.12, 0.12 + i * 0.07)); break
      case 'brake': this.crunch(3200, 0.28, 0.07, 0, 'highpass'); this.tone('sine', 95, 55, 0.14, 0.2); break
      case 'spill': this.tone('sawtooth', 220, 70, 0.5, 0.1); for (let i = 0; i < 9; i++) { this.crunch(380 + Math.random() * 500, 0.14, 0.3, 0.35 + i * 0.09); this.tone('sine', 140 - i * 6, 55, 0.13, 0.2, 0.35 + i * 0.09) } break
      case 'over': [392, 330, 262, 196].forEach((f, i) => this.tone('triangle', f, f * 0.98, i === 3 ? 0.7 : 0.2, 0.17, i * 0.2)); break
      case 'best': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, i === 5 ? 0.6 : 0.17, 0.17, i * 0.12)); break
      case 'tap': this.tone('triangle', 520, 640, 0.07, 0.09); break
    }
  }
  dispose() { void this.ctx.close() }
}
