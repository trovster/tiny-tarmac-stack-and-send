import { seeded } from '../Shapes.ts'
import { Bag } from './Bag.ts'
import { BEDS, Load, shapeOf } from './Load.ts'
import type { Bed, Parcel } from './Load.ts'

export type Mode = 'shift' | 'ten' | 'today'
export interface Sent { bed: Bed['id']; share: number; pay: number; full: boolean; spilled: boolean }
export type ShiftEvent = { type: 'next' | 'move' | 'turn' | 'arrive' | 'over' } | { type: 'land'; parcel: Parcel; dropped: number } | { type: 'send'; sent: Sent } | { type: 'spill'; parcel: Parcel }

export const LIVES = 3, TRUCKS = 10, AWAY = 1.6, SPILL = 2.6
const REST = 0.4, RESETS = 8, SOFT = 0.045, SLOWEST = 1, FASTEST = 0.02
/** The first twelve trucks on a shift bring in each bed in turn. After that they come at random. */
const ORDER: Bed['id'][] = ['truck', 'truck', 'truck', 'van', 'truck', 'arches', 'van', 'truck', 'lorry', 'arches', 'truck', 'pickup']
const TEN: Bed['id'][] = ['truck', 'van', 'truck', 'arches', 'pickup', 'truck', 'lorry', 'van', 'arches', 'lorry']
/** Seconds for each square, after this many trucks. */
export const pace = (trucks: number) => Math.max(FASTEST, SLOWEST * 0.9 ** trucks)
/** Seconds a parcel lies there before it settles. This runs out too, or half-loading would go on for ever, and pay best. */
export const patience = (trucks: number) => Math.max(0.08, REST * Math.min(1, pace(trucks) / 0.12))

/** One game: the trucks, the speed, the lives and the score. No meshes, so the tests can play thousands. */
export class Shift {
  readonly mode: Mode
  readonly sent: Sent[] = []
  events: ShiftEvent[] = []
  load!: Load
  parcel!: Parcel
  next: number[]
  lives = LIVES
  total = 0
  time = 0
  phase: 'falling' | 'away' | 'over' = 'falling'
  /** The truck that is on its way in. */
  coming?: Bed
  /** Goes up with every new parcel. */
  serial = 0
  soft = false
  private bag: Bag
  private random: () => number
  private index: number
  private clock = 0
  private fall = 0
  private rest = 0
  private resets = 0

  constructor(mode: Mode = 'shift', seed = 1, first = 0) {
    this.mode = mode; this.index = first
    this.bag = new Bag(seed); this.random = seeded(seed % 2147483646 + 7); this.random()
    this.next = [this.bag.next(), this.bag.next()]
    this.load = new Load(this.bedFor(first)); this.deal()
  }
  private last?: Bed['id']
  private bedFor(i: number): Bed {
    let id = this.mode === 'shift' ? ORDER[i] : TEN[i % TEN.length]
    if (!id) { const others = (Object.keys(BEDS) as Bed['id'][]).filter(k => k !== this.last); id = others[Math.floor(this.random() * others.length)] }
    this.last = id
    return BEDS[id]
  }
  get truck() { return this.index + 1 }
  get interval() { return this.mode === 'shift' ? pace(this.index) : SLOWEST }
  private get patience() { return this.mode === 'shift' ? patience(this.index) : REST }
  get resting() { return !this.load.fits({ ...this.parcel, y: this.parcel.y - 1 }) }
  get canSend() { return this.phase === 'falling' && this.load.filled > 0 }

  private deal() { this.next.push(this.bag.next()); this.hang(this.next.shift()!); this.serial++; this.events.push({ type: 'next' }) }
  /** Puts a parcel at the end of the belt, just over the line. */
  private hang(kind: number) {
    const { cols, rows } = this.load.bed
    this.parcel = { kind, turn: 0, x: Math.floor((cols - shapeOf({ kind, turn: 0 }).w) / 2), y: rows }
    this.fall = this.rest = this.resets = 0
  }
  private change(p: Parcel | undefined, type: 'move' | 'turn') {
    if (this.phase !== 'falling' || !p || !this.load.fits(p)) return false
    this.parcel = p; this.events.push({ type })
    if (this.rest && this.resets < RESETS) { this.rest = 0; this.resets++ }
    return true
  }
  move(dx: number) { return this.change({ ...this.parcel, x: this.parcel.x + dx }, 'move') }
  turn(by: 1 | -1) { return this.change(this.load.turned(this.parcel, by), 'turn') }
  /** One square down, for a finger that is dragging it. */
  lower() { if (this.phase === 'falling' && !this.resting) { this.parcel = { ...this.parcel, y: this.parcel.y - 1 }; this.fall = 0 } }
  drop() {
    if (this.phase !== 'falling') return
    const from = this.parcel.y; this.parcel = this.load.landing(this.parcel)
    this.settle(from - this.parcel.y)
  }
  send() {
    if (!this.canSend) return false
    const { load } = this, sent = { bed: load.bed.id, share: load.filled / load.capacity, pay: load.pay, full: load.full, spilled: false }
    this.total += sent.pay; this.sent.push(sent); this.events.push({ type: 'send', sent }); this.leave(AWAY)
    return true
  }
  private settle(dropped = 0) {
    const { load, parcel } = this
    if (load.over(parcel)) {
      this.sent.push({ bed: load.bed.id, share: load.filled / load.capacity, pay: 0, full: false, spilled: true })
      if (this.mode === 'shift') this.lives--
      this.events.push({ type: 'spill', parcel }); this.leave(SPILL)
    } else { load.add(parcel); this.events.push({ type: 'land', parcel, dropped }); this.deal() }
  }
  private leave(seconds: number) {
    this.phase = 'away'; this.clock = seconds
    if (this.lives > 0 && (this.mode === 'shift' || this.sent.length < TRUCKS)) this.coming = this.bedFor(++this.index)
  }
  private arrive() {
    if (!this.coming) { this.phase = 'over'; this.events.push({ type: 'over' }); return }
    const spilled = this.sent.at(-1)!.spilled
    this.load = new Load(this.coming); this.coming = undefined; this.phase = 'falling'
    if (spilled) this.deal(); else this.hang(this.parcel.kind) // it waited on the belt
    this.events.push({ type: 'arrive' })
  }
  step(dt: number) {
    if (this.phase === 'over') return
    this.time += dt
    if (this.phase === 'away') { if ((this.clock -= dt) <= 0) this.arrive(); return }
    if (this.resting) { this.fall = 0; if ((this.rest += dt) >= this.patience) this.settle(); return }
    this.fall += dt
    const each = this.soft ? Math.min(SOFT, this.interval) : this.interval
    while (this.fall >= each && !this.resting) { this.fall -= each; this.parcel = { ...this.parcel, y: this.parcel.y - 1 } }
  }
}
