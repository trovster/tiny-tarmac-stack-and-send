import { cellsOf, shapeOf } from './Load.ts'
import type { Load, Parcel } from './Load.ts'
import type { Shift } from './Shift.ts'

/** How good a place is: touching things, low down, and with nothing trapped underneath. */
function rate(load: Load, p: Parcel, extra?: Set<string>) {
  const cells = cellsOf(p), mine = new Set(cells.map(String)), free = (x: number, y: number) => load.free(x, y) && !extra?.has(`${x},${y}`)
  let touch = 0, sides = 0, trapped = 0
  for (const [x, y] of cells) {
    for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1]]) if (!mine.has(`${u},${v}`)) { sides++; if (!free(u, v)) touch++ }
    for (let v = y - 1; v >= 0 && free(x, v) && !mine.has(`${x},${v}`); v--) trapped++
  }
  return touch / sides * 3 - trapped * 2.4 - (p.y + shapeOf(p).h) * 0.55
}
function* places(load: Load, kind: number, y: number) {
  for (let turn = 0; turn < 4; turn++) for (let x = 0; x + shapeOf({ kind, turn }).w <= load.bed.cols; x++) {
    const p = load.landing({ kind, turn, x, y })
    if (!load.over(p)) yield p
  }
}
/** The best place for this parcel, or nothing if it would spill wherever it went. */
export function best(load: Load, kind: number, y: number) {
  let found: Parcel | undefined, top = -Infinity
  for (const p of places(load, kind, y)) { const score = rate(load, p); if (score > top) { top = score; found = p } }
  return found
}

/** Plays a shift: behind the title, and in the tests. It sends at `at` of a full load, or when nothing more will go in. */
export class Bot {
  private run: Shift
  private at: number
  private hands: number
  private wait = 0
  private serial = -1
  private plan?: Parcel
  constructor(run: Shift, at = 0.85, hands = 0.16) { this.run = run; this.at = at; this.hands = hands }
  /** Does one thing every `hands` seconds, as a person would. */
  step(dt: number) {
    const { run } = this
    if (run.phase !== 'falling' || (this.wait -= dt) > 0) return
    this.wait = this.hands
    const { load, parcel } = run
    if (load.filled / load.capacity >= this.at) { run.send(); return }
    if (this.serial !== run.serial || !load.parcels.length) { this.serial = run.serial; this.plan = best(load, parcel.kind, parcel.y) }
    if (!this.plan) { if (this.at <= 1) run.send(); else run.drop(); return }
    if (parcel.turn !== this.plan.turn) { if (!run.turn((this.plan.turn - parcel.turn + 4) % 4 === 3 ? -1 : 1)) run.drop() }
    else if (parcel.x !== this.plan.x) { if (!run.move(Math.sign(this.plan.x - parcel.x))) run.drop() }
    else run.drop()
  }
}
