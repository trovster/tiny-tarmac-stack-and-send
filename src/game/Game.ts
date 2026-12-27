import { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { FLOOR } from '../models'
import { Haptics } from '../Haptics'
import { UI } from '../ui/UI'
import { best, Bot } from './Bot'
import { Input } from './Input'
import { shapeOf } from './Load'
import type { Bed } from './Load'
import { Light } from './Mood'
import { AWAY, Shift, SPILL } from './Shift'
import type { Mode, ShiftEvent } from './Shift'
import { Sound } from './Sound'
import { loadMuted, loadTaught, saveBest, saveMuted, saveTaught, seedFor, today } from './Storage'
import { Yard } from './Yard'

const STEP = 1 / 120, FOV = 18, ROLL = 1.05
const ABOUT: Partial<Record<Bed['id'], string>> = { van: 'A van: six by six', arches: 'Wheel arches: mind the bumps', lorry: 'A lorry: ten wide', pickup: 'A pickup: only five high' }
/** What to do, in the order it is taught. */
const LESSONS = [
  { event: 'move', keys: '← → to move it', touch: 'Drag to move it' },
  { event: 'turn', keys: '↑ to turn it', touch: 'Tap to turn it' },
  { event: 'land', keys: 'Space to drop it', touch: 'Flick down to drop it' },
  { event: 'half', keys: '', touch: '' },
  { event: 'send', keys: 'Fuller pays much more. Press Enter to send it when you like', touch: 'Fuller pays much more. Press Send when you like' },
]
type Screen = 'title' | 'playing' | 'paused' | 'results'

export class Game {
  readonly renderer: WebGLRenderer
  readonly ui: UI
  run!: Shift
  mode: Screen = 'title'
  private scene = new Scene()
  private camera = new PerspectiveCamera(FOV, 1, 1, 400)
  private light: Light
  private yard: Yard
  private input: Input
  private haptics: Haptics
  private sound?: Sound
  private muted = loadMuted()
  private bot?: Bot
  private lesson = loadTaught() ? LESSONS.length : 0
  /** Seconds until the next truck starts to roll in. */
  private roll = 0
  private ending = 0
  private shake = 0
  private accumulator = 0
  private last = 0
  private time = 0
  private view = { x: 0, y: 0, unit: 0.02 }
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer); this.yard = new Yard(this.scene, this.light)
    this.ui = new UI(parent, {
      start: m => this.start(m), send: () => this.send(), resume: () => this.pause(), restart: () => this.start(this.run.mode), menu: () => this.title(), pause: () => this.pause(), mute: () => this.mute(),
    })
    this.ui.muted(this.muted)
    this.haptics = new Haptics(this.ui.field)
    const live = (f: () => void) => { if (this.mode === 'playing') f() }
    this.input = new Input(this.ui.field, {
      move: by => live(() => this.run.move(by)), turn: by => live(() => this.run.turn(by)), lower: () => live(() => this.run.lower()), soft: on => { this.run.soft = on && this.mode === 'playing' },
      drop: () => live(() => { this.run.drop(); this.react() }), send: () => live(() => this.send()), pause: () => { if (this.mode === 'playing' || this.mode === 'paused') this.pause() }, mute: () => this.mute(),
    }, () => 1 / this.view.unit)
    const { signal } = this.controller
    const sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    const wake = () => { if (this.mode === 'playing') this.wake() }
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.title()
    this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h; this.look(1); this.draw()
  }
  /** Fits the bed and the belt into the room that the buttons leave. `k` is how far to go: 1 is straight there. */
  private look(k: number) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, [top, right, bottom, left] = this.ui.room, { cols, rows } = this.run.load.bed, small = this.mode === 'title'
    const wide = small ? cols + 7 : Math.max(9.3, cols + 1), high = FLOOR + rows + 4.9 + 0.7, { view } = this
    const unit = Math.max(wide / Math.max(80, w - left - right), high / Math.max(80, h - top - bottom))
    const x = (small ? 1.6 : 0) + (right - left) / 2 * unit, y = high / 2 - 0.7 + (top - bottom) / 2 * unit
    view.unit += (unit - view.unit) * k; view.x += (x - view.x) * k; view.y += (y - view.y) * k
    const far = view.unit * h / 2 / Math.tan(FOV * Math.PI / 360), jolt = this.shake * 0.25
    this.camera.position.set(view.x + (Math.random() - 0.5) * jolt, view.y + far * 0.06 + (Math.random() - 0.5) * jolt, far); this.camera.lookAt(view.x, view.y, 0)
    this.camera.updateProjectionMatrix()
  }
  private wake() { try { this.sound ??= new Sound(this.muted); this.sound.wake() } catch { /* sound is optional */ } }
  private load(run: Shift) {
    this.run = run; run.events = []
    this.yard.reset(run); this.light.set(run.truck - 1, true)
    this.accumulator = this.ending = this.roll = this.shake = 0; this.last = performance.now()
  }
  /** The bot packs trucks behind the title. */
  title() {
    this.mode = 'title'; this.haptics.stop()
    this.load(new Shift('ten', Math.floor(Math.random() * 1e6))); this.bot = new Bot(this.run, 0.88, 0.3)
    while (this.run.load.parcels.length < 9) { this.bot.step(STEP); this.run.step(STEP); this.catchUp() }
    this.ui.title(); this.look(1)
  }
  /** Draws what has already happened, without the fuss. */
  private catchUp() { for (const e of this.run.events.splice(0)) if (e.type === 'land') this.yard.land(e.parcel, 0, this.run.serial - 1); else if (e.type === 'next') this.yard.deal(this.run, true) }
  start(mode: Mode, seed = mode === 'today' ? seedFor(today()) : Math.floor(Math.random() * 1e9), truck = 0) {
    this.mode = 'playing'; this.bot = undefined
    this.wake(); this.sound?.play('tap')
    this.load(new Shift(mode, seed, truck)); this.ui.play(); this.ui.update(this.run); this.input.clear(); this.look(1); this.teach()
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(); this.haptics.stop() }
    else if (this.mode === 'paused') { this.mode = 'playing'; this.ui.resume(); this.last = performance.now() }
    this.input.clear()
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  private send() { if (this.mode === 'playing' && this.run.send()) this.react() }
  /** The first time only: one thing at a time, until it is done. */
  private teach(done?: string) {
    if (done && LESSONS[this.lesson]?.event === done) { this.lesson++; if (this.lesson === LESSONS.length) saveTaught() }
    const l = LESSONS[this.lesson]
    this.ui.hint(l ? document.body.classList.contains('touch') ? l.touch : l.keys : '')
  }
  private react() { for (const e of this.run.events.splice(0)) this.show(e) }
  private show(e: ShiftEvent) {
    const { run, yard, sound: s } = this, quiet = this.mode === 'title', sound = (...a: Parameters<Sound['play']>) => { if (!quiet) s?.play(...a) }
    if (!quiet && e.type !== 'next') this.teach(e.type)
    switch (e.type) {
      case 'move': case 'turn': sound(e.type); break
      case 'next': yard.deal(run); break
      case 'land': {
        const size = shapeOf(e.parcel).cells.length
        yard.land(e.parcel, e.dropped, run.serial - 1); sound('land', size)
        if (e.dropped > 2) this.shake = Math.max(this.shake, 0.2 + size * 0.05)
        if (!quiet) { this.haptics.play([14 + size * 5]); if (run.load.filled / run.load.capacity >= 0.45) this.teach('half') }
        break
      }
      case 'send':
        yard.send(e.sent.full); this.roll = AWAY - ROLL; sound('send', e.sent.share); if (e.sent.pay > 0) sound('coin'); if (e.sent.full) sound('full')
        if (!quiet) { const p = yard.over.project(this.camera); this.ui.paid(e.sent, (p.x + 1) / 2 * this.canvas.clientWidth, (1 - p.y) / 2 * this.canvas.clientHeight); this.haptics.play(e.sent.full ? [60, 50, 60, 50, 140] : [40]) }
        break
      case 'spill':
        yard.spill(run, e.parcel, run.serial); this.roll = SPILL - ROLL; sound('spill'); this.shake = 1.4
        if (!quiet) { this.haptics.play([220, 60, 120, 60, 80]); this.ui.toast(run.mode !== 'shift' ? 'It’s all come out!' : run.lives > 1 ? 'It’s all come out! Two left' : run.lives ? 'It’s all come out! Last one' : 'It’s all come out!', true) }
        break
      case 'arrive': sound('brake'); break
      case 'over': this.ending = 0.5; break
    }
  }
  private finish() {
    const { run } = this, { best: top, record } = saveBest(run.mode, run.total, run.sent.length)
    this.mode = 'results'; this.input.clear(); this.sound?.play(record ? 'best' : 'over'); this.ui.results(run, top, record)
  }
  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw), { run, yard } = this
    this.last = now
    if (this.mode === 'paused' || document.hidden) return
    this.time += dt; this.accumulator += dt
    while (this.accumulator >= STEP) {
      if (this.mode === 'playing') this.input.step(STEP)
      this.bot?.step(STEP); run.step(STEP); this.accumulator -= STEP
    }
    this.react()
    if (this.roll > 0 && (this.roll -= dt) <= 0 && run.coming) {
      yard.arrive(run.coming); this.light.set(run.truck - 1)
      const about = ABOUT[run.coming.id]
      if (about && this.mode === 'playing') this.ui.toast(about)
    }
    this.light.update(dt); yard.update(run, dt, this.time)
    this.shake *= Math.exp(-dt * 9)
    this.look(1 - Math.exp(-dt * 5))
    if (this.mode === 'playing') { this.ui.update(run); if (run.phase === 'over' && (this.ending -= dt) <= 0) this.finish() }
    else if (this.mode === 'title' && run.phase === 'over') this.title()
    this.draw(); this.adapt(raw)
  }
  private draw() { this.renderer.render(this.scene, this.camera) }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.resize() }
  }
  /** For artwork and screenshots: lets the bot fill this truck, then hands it over. */
  pack(share: number) {
    const { run } = this, bot = new Bot(run, 3, 0.02)
    while (run.load.filled / run.load.capacity < share && best(run.load, run.parcel.kind, run.load.bed.rows)) { bot.step(STEP); this.run.step(STEP); this.catchUp() }
  }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); this.renderer.dispose(); this.ui.root.remove() }
}
export const isMode = (m: string | null): m is Mode => m === 'shift' || m === 'ten' || m === 'today'
