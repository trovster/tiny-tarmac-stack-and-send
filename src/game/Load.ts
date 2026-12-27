/** The grid inside one truck: what fits where, and what it pays. Nothing here is drawn. x runs along the bed, y up from its floor. */
export type Cell = readonly [x: number, y: number]
export interface Bed { id: 'truck' | 'van' | 'arches' | 'lorry' | 'pickup'; name: string; cols: number; rows: number; fuel: number; bumps: readonly Cell[] }
export interface Parcel { kind: number; turn: number; x: number; y: number }

export const BEDS: Record<Bed['id'], Bed> = {
  truck: { id: 'truck', name: 'Truck', cols: 8, rows: 8, fuel: 40, bumps: [] },
  van: { id: 'van', name: 'Van', cols: 6, rows: 6, fuel: 20, bumps: [] },
  arches: { id: 'arches', name: 'Wheel arches', cols: 8, rows: 8, fuel: 40, bumps: [[1, 0], [2, 0], [5, 0], [6, 0]] },
  lorry: { id: 'lorry', name: 'Lorry', cols: 10, rows: 8, fuel: 40, bumps: [] },
  pickup: { id: 'pickup', name: 'Pickup', cols: 8, rows: 5, fuel: 20, bumps: [] },
}

/** Every parcel, top row first, and how many of each are in a bag of 50. */
export const KINDS: readonly { rows: string[]; count: number }[] = [
  { rows: ['#'], count: 4 },
  { rows: ['##'], count: 9 },
  { rows: ['###'], count: 7 }, { rows: ['#.', '##'], count: 7 },
  { rows: ['##', '##'], count: 5 }, { rows: ['#..', '###'], count: 5 }, { rows: ['..#', '###'], count: 4 },
  { rows: ['##.', '###'], count: 2 }, { rows: ['.##', '###'], count: 1 }, { rows: ['#..', '#..', '###'], count: 2 },
  { rows: ['###', '###'], count: 4 },
]
interface Shape { cells: Cell[]; w: number; h: number; dx: number; dy: number }
/** Each kind turned 0 to 3 times clockwise. dx and dy keep it turning about its middle, and bring it back to exactly where it was. */
const SHAPES: Shape[][] = KINDS.map(({ rows }) => {
  let cells: Cell[] = rows.flatMap((row, i) => [...row].flatMap((c, x) => c === '#' ? [[x, rows.length - 1 - i] as Cell] : []))
  const size = Math.max(rows.length, rows[0].length)
  return [0, 1, 2, 3].map(() => {
    const w = Math.max(...cells.map(c => c[0])) + 1, h = Math.max(...cells.map(c => c[1])) + 1
    const shape = { cells, w, h, dx: Math.floor((size - w) / 2), dy: Math.floor((size - h) / 2) }
    cells = cells.map(([x, y]) => [y, w - 1 - x])
    return shape
  })
})
export const shapeOf = (p: { kind: number; turn: number }) => SHAPES[p.kind][p.turn]
export const cellsOf = (p: Parcel): Cell[] => shapeOf(p).cells.map(([x, y]) => [p.x + x, p.y + y])
/** Where to try a turned parcel when it doesn't fit: off a wall, then up. */
const NUDGES: Cell[] = [[0, 0], [-1, 0], [1, 0], [0, 1], [-2, 0], [2, 0], [-1, 1], [1, 1], [0, 2]]

export class Load {
  readonly bed: Bed
  readonly capacity: number
  readonly parcels: Parcel[] = []
  filled = 0
  private taken = new Set<number>()
  constructor(bed: Bed) {
    this.bed = bed; this.capacity = bed.cols * bed.rows - bed.bumps.length
    for (const [x, y] of bed.bumps) this.taken.add(y * bed.cols + x)
  }
  free(x: number, y: number) { return x >= 0 && x < this.bed.cols && y >= 0 && !this.taken.has(y * this.bed.cols + x) }
  fits(p: Parcel) { return cellsOf(p).every(([x, y]) => this.free(x, y)) }
  turned(p: Parcel, by: 1 | -1): Parcel | undefined {
    const turn = (p.turn + by + 4) % 4, a = shapeOf(p), b = SHAPES[p.kind][turn], x = p.x - a.dx + b.dx, y = p.y - a.dy + b.dy
    return NUDGES.map(([dx, dy]) => ({ kind: p.kind, turn, x: x + dx, y: y + dy })).find(q => this.fits(q))
  }
  /** Where it lands if it falls straight down. */
  landing(p: Parcel): Parcel { let y = p.y; while (this.fits({ ...p, y: y - 1 })) y--; return { ...p, y } }
  over(p: Parcel) { return p.y + shapeOf(p).h > this.bed.rows }
  add(p: Parcel) { for (const [x, y] of cellsOf(p)) this.taken.add(y * this.bed.cols + x); this.parcels.push(p); this.filled += shapeOf(p).cells.length }
  /** Fuller pays much more, and not a gap doubles it. */
  get pay() { return payFor(this.filled, this.bed) }
  get full() { return this.filled === this.capacity }
}
export const payFor = (squares: number, bed: Bed) => {
  const pay = Math.round(squares ** 2 / 8) - bed.fuel
  return squares === bed.cols * bed.rows - bed.bumps.length ? pay * 2 : pay
}
