// The artwork: a truck being filled, from the side. Staged for scripts/artwork.mjs until the game can be photographed.
import { Color, MeshBasicMaterial } from 'three'
import { CREAM, DARK, FLOOR, FRONT, RED, STEEL, truck, YELLOW } from '../src/models.ts'
import { Batch, seeded, shade } from '../src/Shapes.ts'
import type { Colour } from '../src/Shapes.ts'
import { ready, social, stage, words } from './stage.ts'

/** The load, top row first: a letter for each parcel. */
const LOAD = ['......J.', 'EE..GGJ.', 'EEFFGIJJ', 'ADDDBICC', 'AAKBBHCC']
const COLOURS: Record<string, number> = { A: 0xd29a5b, B: 0x3fae9a, C: 0xe8743b, D: 0x8a6fd6, E: 0xf0b52f, F: 0x4f9fd8, G: 0xd29a5b, H: 0xe0608f, I: 0xf0b52f, J: 0x3fae9a, K: 0xe0608f, L: 0xe8743b }
const COLS = 8, WALL = 6.4, X = 9.2, DEEP = 2.4, rand = seeded(8)
const BACK = X + FRONT - COLS // the left end of the bed

/** A parcel made of one-metre squares, as [column, row] cells counted from the bottom left. */
function parcel(b: Batch, cells: [number, number][], colour: Colour, x: number, y: number) {
  const has = (c: number, r: number) => cells.some(([u, v]) => u === c && v === r), g = 0.045, z = DEEP / 2
  for (const [c, r] of cells) {
    const l = has(c - 1, r) ? 0 : g, e = has(c + 1, r) ? 0 : g, d = has(c, r - 1) ? 0 : g, u = has(c, r + 1) ? 0 : g
    b.box(colour, 1 - l - e, 1 - d - u, DEEP, { x: x + c + 0.5 + (l - e) / 2, y: y + r + d })
    if (has(c - 1, r) || has(c + 1, r)) b.box(shade(colour, 1.45), 1 - l - e, 0.2, 0.02, { x: x + c + 0.5 + (l - e) / 2, y: y + r + 0.4, z }) // tape
    else if (has(c, r - 1) || has(c, r + 1) || cells.length === 1) b.box(shade(colour, 1.45), 0.2, 1 - d - u, 0.02, { x: x + c + 0.5, y: y + r + d, z })
  }
  const [c, r] = cells[0]
  b.box(CREAM, 0.42, 0.28, 0.03, { x: x + c + 0.32, y: y + r + 0.12, z }).box(0x6b6e75, 0.28, 0.04, 0.035, { x: x + c + 0.32, y: y + r + 0.28, z }).box(0x6b6e75, 0.2, 0.04, 0.035, { x: x + c + 0.28, y: y + r + 0.2, z })
}

ready(() => {
  const { scene, shoot } = stage({ sun: 0xffe2b8, power: 3.1, from: [-0.5, 0.95, 0.75], sky: 0xc4cbea, earth: 0x9a7f86, fill: 1.35 }, 30)
  scene.background = new Color(0xf3c98a)
  const b = new Batch(), lit = new Batch(), sky = new Batch()
  // Sky, sun and the town behind, each layer paler than the one in front.
  for (let i = 0; i < 12; i++) sky.box(new Color(0xffdf9e).lerp(new Color(0x6fb3c4), i / 11), 240, 4, 0.1, { y: -4 + i * 4, z: -90 - i * 0.01 })
  sky.add(new Batch().disc(0xfff3cf, 6, 0, 0, 0, 40).geometry(), 0xfff1c4, { x: 27, y: 25, z: -88, rx: Math.PI / 2 })
  for (const [z, colour, low, high] of [[-70, 0xe0b98f, 7, 15], [-55, 0xc99a80, 4, 10]] as const) for (let x = -70; x < 70;) {
    const w = 4 + rand() * 6, h = low + rand() * (high - low)
    sky.box(shade(colour, 0.96 + rand() * 0.08), w, h, 1, { x: x + w / 2, z })
    if (rand() < 0.6) sky.gable(shade(colour, 0.92), shade(colour, 0.97), w, 2.4, 1, { x: x + w / 2, y: h, z })
    x += w + 0.2
  }
  // The yard and the depot's wall.
  b.box(0x5a5b67, 160, 1, 60, { y: -1, z: -12 }).box(0xb3a899, 160, 0.18, 7, { z: -15 }).box(0xcdbfae, 160, 0.2, 0.3, { z: -11.5 })
  for (let i = 0; i < 40; i++) b.quad(shade(0x5a5b67, 0.86 + rand() * 0.24), 2 + rand() * 7, 0.5 + rand() * 1.6, -30 + rand() * 60, -9 + rand() * 22, 0.004 + i * 0.0005)
  for (let x = -40; x < 40; x += 5) b.quad(0xd8d2c4, 2.6, 0.22, x, 5.2, 0.03)
  b.box(0x8f93a6, 34, 9, 6, { x: -15, z: -20 }).box(0x6c7180, 35, 0.7, 6.6, { x: -15, y: 9, z: -20 }).box(0xc9543f, 34, 0.9, 0.1, { x: -15, y: 7.2, z: -16.95 })
  for (let i = 0; i < 4; i++) {
    const x = -28 + i * 8
    b.box(0x5f6478, 5.6, 5.4, 0.2, { x, z: -16.95 })
    for (let k = 0; k < 9; k++) b.box(i === 2 ? 0x3c3f4e : 0xd9d4c8, 5, 0.5, 0.12, { x, y: 0.1 + k * 0.56, z: -16.8 })
  }
  for (const x of [15.5, 21]) { // trees along the pavement
    b.cylinder(0x6b5140, 0.3, 3.4, { x, z: -14 }, 7).blob(0x8f9f45, 2.2, { x, y: 4.6, z: -14 }).blob(0xa3b24c, 1.5, { x: x - 0.7, y: 5.8, z: -13.7 }).blob(0xb1be58, 1.1, { x: x + 0.9, y: 5.5, z: -13.4 })
  }
  // The truck, with the near side of its bed cut away.
  const t = truck({ colour: RED, bed: COLS })
  t.rotation.y = Math.PI / 2; t.position.set(X, 0, 0); scene.add(t)
  const mid = BACK + COLS / 2
  b.box(0xe9dcc3, COLS, WALL, 0.1, { x: mid, y: FLOOR, z: -DEEP / 2 - 0.1 })
  for (let i = 1; i < COLS; i++) b.box(0xd6c6a8, 0.05, WALL, 0.02, { x: BACK + i, y: FLOOR, z: -DEEP / 2 - 0.04 })
  for (let i = 1; i < WALL; i++) b.box(0xd6c6a8, COLS, 0.05, 0.02, { x: mid, y: FLOOR + i, z: -DEEP / 2 - 0.04 })
  for (const x of [BACK - 0.1, BACK + COLS + 0.1]) b.box(shade(RED, 0.85), 0.2, WALL + 0.1, DEEP + 0.5, { x, y: FLOOR })
  for (let i = 0; i < 16; i++) b.box(i % 2 ? DARK : YELLOW, COLS / 16, 0.2, 0.16, { x: BACK + (i + 0.5) * COLS / 16, y: FLOOR + 6, z: -DEEP / 2 }) // full to here
  const cells = new Map<string, [number, number][]>()
  LOAD.forEach((row, i) => [...row].forEach((c, x) => { if (c !== '.') cells.set(c, [...cells.get(c) ?? [], [x, LOAD.length - 1 - i]]) }))
  cells.forEach((list, c) => parcel(b, list, COLOURS[c], BACK, FLOOR))
  // The next parcel on its way down, and where it will land.
  const next: [number, number][] = [[2, 0], [3, 0], [3, 1]], high = FLOOR + 7.1
  parcel(b, next, COLOURS.L, BACK, high)
  for (const [c, r] of next) for (const [dx, dy, w, h] of [[0.5, 0.02, 0.9, 0.07], [0.5, 0.91, 0.9, 0.07], [0.05, 0.05, 0.07, 0.9], [0.95, 0.05, 0.07, 0.9]]) {
    if (r === 0 && c === 2 && dx === 0.95 || c === 3 && r === 0 && (dx === 0.05 || dy === 0.91) || r === 1 && dy === 0.02) continue // only round the outside
    lit.box(0xe8743b, w, h, 0.05, { x: BACK + c + dx, y: FLOOR + 3 + r + dy, z: DEEP / 2 })
  }
  for (const [c, l] of [[2.2, 1.5], [2.7, 0.9], [3.3, 1.2], [3.8, 1.8]]) lit.box(0xfff6e4, 0.09, l, 0.05, { x: BACK + c, y: high + (c < 3 ? 1.35 : 2.35), z: 0 })
  // The belt it fell from.
  b.box(0x34353f, 30, 0.35, 2.2, { x: BACK - 13.6, y: high + 1.5 }).box(STEEL, 30, 0.55, 0.16, { x: BACK - 13.6, y: high + 1.35, z: 1.15 }).box(YELLOW, 30, 0.1, 0.2, { x: BACK - 13.6, y: high + 1.9, z: 1.15 })
  b.cylinder(STEEL, 0.4, 2.3, { x: BACK + 1.35, y: high + 1.65, z: -1.15, rx: Math.PI / 2 }, 16)
  for (const x of [BACK - 4, BACK - 14]) b.box(0x5d616b, 0.4, high + 1.4, 0.4, { x, z: -0.6 })
  parcel(b, [[0, 0], [1, 0]], COLOURS.F, BACK - 2.2, high + 1.88); parcel(b, [[0, 0], [1, 0], [0, 1]], COLOURS.B, BACK - 6.2, high + 1.88); parcel(b, [[0, 0]], COLOURS.H, BACK - 8.6, high + 1.88)
  for (const [x, z] of [[-1.5, 3], [15.4, 3.4]]) b.box(DARK, 0.9, 0.08, 0.9, { x, z }).cone(0xe5772e, 0.36, 1.1, { x, z, y: 0.08 }, 12).cylinder(CREAM, 0.26, 0.2, { x, z, y: 0.45 }, 12, 0.2)
  const depot = words('DEPOT 9', '#fff6e4', 5.4); depot.position.set(-8.6, 7.65, -16.85); if (!social) scene.add(depot) // the logo covers it on the card
  const glow = new MeshBasicMaterial({ vertexColors: true })
  scene.add(b.mesh(), sky.mesh(glow, false), lit.mesh(glow, false))
  const x = social ? 0.2 : -0.6
  shoot({ from: [x, 8.6, 46], at: [x, 5.6, 0], fov: social ? 19.5 : 18 })
})
