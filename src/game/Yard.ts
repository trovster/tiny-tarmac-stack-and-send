import { Group, Mesh, MeshBasicMaterial, Points, PointsMaterial, BufferAttribute, BufferGeometry, Quaternion, Vector3 } from 'three'
import type { Scene } from 'three'
import { CARD, CREAM, DARK, FLOOR, FRONT, RED, STEEL, truck, words, YELLOW } from '../models'
import { Batch, flat, seeded, shade, snow, snowy } from '../Shapes'
import type { Colour } from '../Shapes'
import { cellsOf, shapeOf } from './Load'
import type { Bed, Cell, Parcel } from './Load'
import type { Light } from './Mood'
import { Puffs } from './Puffs'
import type { Shift } from './Shift'

const DEEP = 2.4, WALL = 0.4, SMALL = 0.62
/** How far over the line the belt runs. */
const BELT = 2.3
const PAINT = [0xd29a5b, 0x3fae9a, 0xe8743b, 0x8a6fd6, 0xf0b52f, 0x4f9fd8, 0xe0608f]
/** By the order they came in, not by shape. */
const paint = (serial: number) => PAINT[(serial * 5 + Math.floor(serial / 7) * 3) % 7]
const TRUCKS: Record<Bed['id'], number> = { truck: RED, van: 0xf0a92c, arches: 0x3f9a5f, lorry: 0x3a78c2, pickup: 0xd9628c }
const ease = (t: number) => 1 - (1 - t) ** 3

/** A parcel made of one-metre squares, with tape along it and a label. */
function parcel(b: Batch, cells: readonly Cell[], colour: Colour, x = 0, y = 0) {
  const has = (c: number, r: number) => cells.some(([u, v]) => u === c && v === r), g = 0.045, z = DEEP / 2
  for (const [c, r] of cells) {
    const l = has(c - 1, r) ? 0 : g, e = has(c + 1, r) ? 0 : g, d = has(c, r - 1) ? 0 : g, u = has(c, r + 1) ? 0 : g
    b.box(colour, 1 - l - e, 1 - d - u, DEEP, { x: x + c + 0.5 + (l - e) / 2, y: y + r + d })
    if (has(c - 1, r) || has(c + 1, r)) b.box(shade(colour, 1.45), 1 - l - e, 0.2, 0.02, { x: x + c + 0.5 + (l - e) / 2, y: y + r + 0.4, z })
    else if (has(c, r - 1) || has(c, r + 1) || cells.length === 1) b.box(shade(colour, 1.45), 0.2, 1 - d - u, 0.02, { x: x + c + 0.5, y: y + r + d, z })
  }
  const [c, r] = cells[0]
  b.box(CREAM, 0.42, 0.28, 0.03, { x: x + c + 0.32, y: y + r + 0.12, z }).box(0x6b6e75, 0.28, 0.04, 0.035, { x: x + c + 0.32, y: y + r + 0.28, z }).box(0x6b6e75, 0.2, 0.04, 0.035, { x: x + c + 0.28, y: y + r + 0.2, z })
  return b
}

interface Loose { mesh: Mesh; v: Vector3; spin: Vector3; age: number }
/** One truck and what is in it. Its bed is centred on x = 0, and it sinks on its springs. */
export class Rig {
  readonly root = new Group()
  readonly body = new Group()
  readonly load = new Group()
  readonly bed: Bed
  sink = 0
  tilt = 0
  private vSink = 0
  private vTilt = 0
  /** Seconds since it set off, or since it came into view. */
  leaving = -1
  coming = -1
  constructor(bed: Bed, material: ReturnType<typeof flat>) {
    this.bed = bed
    const { cols, rows } = bed, colour = TRUCKS[bed.id], model = truck({ colour, bed: cols, material, cut: true }), [chassis, body] = model.children, b = new Batch(), left = -cols / 2
    for (const m of [chassis, body]) { m.rotation.y = Math.PI / 2; m.position.x = cols / 2 - FRONT }
    b.box(0xe9dcc3, cols, rows + WALL, 0.1, { y: FLOOR, z: -DEEP / 2 - 0.1 }).box(shade(colour, 0.72), cols + 0.4, 0.34, 0.12, { y: FLOOR - 0.36, z: DEEP / 2 + 0.2 })
    for (let i = 1; i < cols; i++) b.box(0xd6c6a8, 0.05, rows + WALL, 0.02, { x: left + i, y: FLOOR, z: -DEEP / 2 - 0.04 })
    for (let i = 1; i < rows; i++) b.box(0xd6c6a8, cols, 0.05, 0.02, { y: FLOOR + i, z: -DEEP / 2 - 0.04 })
    for (const s of [-1, 1]) b.box(shade(colour, 0.85), 0.2, rows + WALL + 0.1, DEEP + 0.5, { x: s * (cols / 2 + 0.1), y: FLOOR })
    for (let i = 0; i < cols * 2; i++) b.box(i % 2 ? DARK : YELLOW, 0.5, 0.2, 0.16, { x: left + (i + 0.5) / 2, y: FLOOR + rows - 0.02, z: -DEEP / 2 }) // full to here
    for (const [x, y] of bed.bumps) b.box(shade(colour, 0.6), 1, 0.96, DEEP, { x: left + x + 0.5, y: FLOOR + y }).box(shade(colour, 0.9), 1, 0.08, DEEP + 0.04, { x: left + x + 0.5, y: FLOOR + y + 0.92 })
    const box = b.mesh(material)
    this.load.position.set(left, FLOOR, 0)
    this.body.add(body, box, this.load); this.root.add(chassis, this.body)
  }
  add(mesh: Mesh) { this.load.add(mesh) }
  /** A parcel has landed `x` along the bed, from -1 to 1. */
  jolt(x: number, weight: number) { this.vSink -= 0.5 + weight * 0.5; this.vTilt -= x * weight * 0.05 }
  update(dt: number, share: number) {
    for (let t = dt; t > 0; t -= 1 / 120) {
      const d = Math.min(t, 1 / 120)
      this.vSink += ((-0.3 * share - this.sink) * 130 - this.vSink * 9) * d; this.sink += this.vSink * d
      this.vTilt += (-this.tilt * 120 - this.vTilt * 8) * d; this.tilt += this.vTilt * d
    }
    this.sink = Math.max(-0.42, this.sink)
    this.body.position.y = this.sink; this.body.rotation.z = this.tilt
    if (this.leaving >= 0) { this.leaving += dt; const t = Math.max(0, this.leaving - 0.12); this.root.position.x = 26 * t * t; if (t > 0) this.tilt += dt * 0.12 * (1 - Math.min(1, t)) }
    else if (this.coming >= 0) { this.coming += dt; this.root.position.x = -42 * (1 - ease(Math.min(1, this.coming / 1.05))) }
  }
}

/** Everything that is drawn. It follows the shift, and never changes it. */
export class Yard {
  readonly puffs = new Puffs()
  rig!: Rig
  private scene: Scene
  private light: Light
  private material = flat()
  private leaving: Rig[] = []
  private falling = new Group()
  private body?: Mesh
  private ghost = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 }))
  private belt = new Group()
  private queue: Mesh[] = []
  private loose: Loose[] = []
  private town: MeshBasicMaterial
  private orb: MeshBasicMaterial
  private windows: MeshBasicMaterial
  private flakes: Points<BufferGeometry, PointsMaterial>
  private shape = ''
  private outline = ''
  private serial = 0
  private spin = 0

  constructor(scene: Scene, light: Light) {
    this.scene = scene; this.light = light
    const b = new Batch(), sky = new Batch(), lit = new Batch(), rand = seeded(8), ground = snowy()
    // The town, each layer paler than the one in front.
    for (const [z, colour, low, high] of [[-70, 0xe0b98f, 7, 15], [-55, 0xc99a80, 4, 10]] as const) for (let x = -90; x < 90;) {
      const w = 4 + rand() * 6, h = low + rand() * (high - low)
      sky.box(shade(colour, 0.96 + rand() * 0.08), w, h, 1, { x: x + w / 2, z })
      if (rand() < 0.6) sky.gable(shade(colour, 0.92), shade(colour, 0.97), w, 2.4, 1, { x: x + w / 2, y: h, z })
      for (let y = 1.4; y < h - 1; y += 2) for (let u = 1; u < w - 1; u += 1.6) if (rand() < 0.4) lit.box(rand() < 0.7 ? 0xffd27a : 0xffb45a, 0.7, 0.9, 0.1, { x: x + u + 0.3, y, z: z + 0.56 })
      x += w + 0.2
    }
    b.box(0x5a5b67, 260, 1, 180, { y: -1, z: 48 }).box(0xb3a899, 220, 0.18, 7, { z: -15 }).box(0xcdbfae, 220, 0.2, 0.3, { z: -11.5 })
    for (let i = 0; i < 60; i++) b.quad(shade(0x5a5b67, 0.86 + rand() * 0.24), 2 + rand() * 7, 0.5 + rand() * 1.6, -45 + rand() * 90, -9 + rand() * 22, 0.004 + i * 0.0005)
    for (let x = -60; x < 60; x += 5) b.quad(0xd8d2c4, 2.6, 0.22, x, 5.2, 0.04)
    b.box(0x8f93a6, 34, 9, 6, { x: -13, z: -20 }).box(0x6c7180, 35, 0.7, 6.6, { x: -13, y: 9, z: -20 }).box(0xc9543f, 34, 0.9, 0.1, { x: -13, y: 7.2, z: -16.95 })
    for (let i = 0; i < 4; i++) {
      const x = -26 + i * 8
      b.box(0x5f6478, 5.6, 5.4, 0.2, { x, z: -16.95 })
      for (let k = 0; k < 9; k++) b.box(i === 2 ? 0x3c3f4e : 0xd9d4c8, 5, 0.5, 0.12, { x, y: 0.1 + k * 0.56, z: -16.8 })
      lit.box(0xffdf9e, 1.1, 0.24, 0.3, { x, y: 5.75, z: -16.7 })
    }
    for (const x of [10, 15.5, 21, 27, 34]) {
      b.cylinder(0x6b5140, 0.3, 3.4, { x, z: -14 }, 7).blob(0x8f9f45, 2.2, { x, y: 4.6, z: -14 }).blob(0xa3b24c, 1.5, { x: x - 0.7, y: 5.8, z: -13.7 }).blob(0xb1be58, 1.1, { x: x + 0.9, y: 5.5, z: -13.4 })
    }
    for (const [x, z] of [[-9.4, 3.4], [15.4, 3.4], [-17, 3.2]]) b.box(DARK, 0.9, 0.08, 0.9, { x, z }).cone(0xe5772e, 0.36, 1.1, { x, z, y: 0.08 }, 12).cylinder(CREAM, 0.26, 0.2, { x, z, y: 0.45 }, 12, 0.2)
    const depot = words('DEPOT 9', '#fff6e4', 5.4); depot.position.set(-13.4, 7.65, -16.85)
    this.town = new MeshBasicMaterial({ vertexColors: true }); this.windows = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0 }); this.orb = new MeshBasicMaterial()
    const orb = new Mesh(new Batch().disc(0xffffff, 5, 0, 0, 0, 40).geometry(), this.orb); orb.rotation.x = Math.PI / 2; orb.position.set(17, 23, -88)
    // The belt. The parcels on it are smaller, so that two fit on a phone.
    const r = new Batch()
    r.box(0x34353f, 60, 0.3, 1.8, { x: -30.6, y: 0.15 }).box(STEEL, 60, 0.5, 0.14, { x: -30.6, z: 0.95 }).box(YELLOW, 60, 0.1, 0.18, { x: -30.6, y: 0.5, z: 0.95 }).cylinder(STEEL, 0.34, 1.9, { x: -0.5, y: 0.25, z: -0.95, rx: Math.PI / 2 }, 16)
    for (const x of [-8.6, -20, -32]) r.box(0x5d616b, 0.4, 12, 0.4, { x, y: -12, z: -0.6 })
    this.belt.add(r.mesh(this.material)); this.belt.position.z = -2.9
    const g = new BufferGeometry(), n = 420, at = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) at.set([(rand() - 0.5) * 60, rand() * 24, -12 + rand() * 18], i * 3)
    g.setAttribute('position', new BufferAttribute(at, 3))
    this.flakes = new Points(g, new PointsMaterial({ color: 0xffffff, size: 0.2, transparent: true, opacity: 0 })); this.flakes.frustumCulled = false
    scene.add(b.mesh(ground), sky.mesh(this.town, false), lit.mesh(this.windows, false), orb, depot, this.belt, this.falling, this.ghost, this.flakes, this.puffs.mesh)
  }

  /** The height the belt runs at, over this bed. */
  private get high() { return FLOOR + this.rig.bed.rows + BELT }
  private mesh(kind: number, turn: number, serial: number) { return parcel(new Batch(), shapeOf({ kind, turn }).cells, paint(serial)).mesh(this.material) }

  /** Starts again with an empty truck, already parked. */
  reset(run: Shift) {
    for (const r of [...this.leaving, ...this.rig ? [this.rig] : []]) this.remove(r.root)
    for (const l of this.loose) this.remove(l.mesh)
    this.leaving = []; this.loose = []; this.serial = 0; this.shape = ''
    this.scene.add((this.rig = new Rig(run.load.bed, this.material)).root)
    this.belt.position.y = this.high
    this.deal(run, true)
  }
  private remove(o: Group | Mesh) { o.removeFromParent(); o.traverse(m => { if (m instanceof Mesh) m.geometry.dispose() }) }

  /** The next parcel comes off the belt, and the others move up. */
  deal(run: Shift, now = false) {
    this.serial = run.serial; this.shape = ''
    for (const m of this.queue) this.remove(m)
    this.queue = run.next.map((kind, i) => {
      const m = this.mesh(kind, 0, run.serial + 1 + i), { w } = shapeOf({ kind, turn: 0 })
      m.scale.setScalar(SMALL); m.userData.x = -1.55 - i * 2.05 - w * SMALL / 2; m.position.set(m.userData.x - (now ? 0 : 2), 0.5, 0)
      this.belt.add(m); return m
    })
  }
  land(p: Parcel, dropped: number, serial: number) {
    const m = this.mesh(p.kind, p.turn, serial), { cells, w } = shapeOf(p), { cols } = this.rig.bed
    m.position.set(p.x, p.y, 0); this.rig.add(m); this.rig.jolt((p.x + w / 2) / cols * 2 - 1, cells.length * (dropped > 2 ? 1.2 : 0.6))
    this.shape = ''
    if (dropped > 1) for (const [x, y] of cellsOf(p)) if (!cells.some(([u, v]) => u + p.x === x && v + p.y === y - 1)) for (const s of [-1, 1])
      this.puffs.add(x + 0.5 - cols / 2 + s * 0.4, FLOOR + y + 0.1, DEEP / 2 + 0.1, 0xfff6e4, 0.16 + Math.random() * 0.1, 0.4, s * 1.6, 0.6, 0.6)
  }
  send(full: boolean) {
    this.rig.leaving = 0; this.leaving.push(this.rig)
    if (full) this.puffs.burst(0, FLOOR + this.rig.bed.rows, 1.5, PAINT, 60, 0.2, 9)
  }
  /** Everything comes out over the tailgate: only drawn, from the parcels that were already there. */
  spill(run: Shift, p: Parcel, serial: number) {
    const last = this.mesh(p.kind, p.turn, serial); last.position.set(p.x, p.y, 0); this.rig.add(last)
    const { cols } = this.rig.bed
    for (const m of [...this.rig.load.children] as Mesh[]) {
      const up = m.position.y / this.rig.bed.rows
      this.scene.attach(m)
      this.loose.push({ mesh: m, age: -(1 - up) * 0.35, v: new Vector3(-5 - Math.random() * 5 - (m.position.x + cols / 2) * 0.35, 4 + up * 5 + Math.random() * 3, 1.5 + Math.random() * 5), spin: new Vector3(Math.random() - 0.5, Math.random() - 0.5, 1 + Math.random() * 2).multiplyScalar(3) })
    }
    this.rig.tilt = 0.16; this.rig.jolt(-1, 3); this.rig.leaving = -0.9; this.leaving.push(this.rig); this.shape = 'gone'
    this.puffs.burst(-cols / 2, FLOOR + run.load.bed.rows / 2, 1, [CARD, CREAM, YELLOW], 40, 0.22, 8)
  }
  /** The next truck starts rolling in. */
  arrive(bed: Bed) { this.scene.add((this.rig = new Rig(bed, this.material)).root); this.rig.coming = 0; this.rig.root.position.x = -42 }

  update(run: Shift, dt: number, time: number) {
    const { rig } = this, active = run.phase === 'falling', share = run.load.bed === rig.bed ? run.load.filled / run.load.capacity : 0
    for (const r of this.leaving) if (r !== rig) r.update(dt, 0.9)
    if (this.leaving.includes(rig) && rig.leaving < 0) { rig.leaving = Math.min(0, rig.leaving + dt); rig.root.position.x = 0 } // it lets the load go first
    rig.update(dt, share)
    this.leaving = this.leaving.filter(r => r.root.position.x < 60 || (this.remove(r.root), false))
    // The belt goes up and down to suit the truck.
    this.belt.position.y += (this.high - this.belt.position.y) * (1 - Math.exp(-dt * 6))
    for (const m of this.queue) m.position.x += (m.userData.x - m.position.x) * (1 - Math.exp(-dt * 9))
    this.hold(run, dt, active)
    this.outlines(run, active, time)
    for (const l of this.loose) {
      if ((l.age += dt) < 0) continue
      const { mesh, v, spin } = l
      v.y -= 22 * dt; mesh.position.addScaledVector(v, dt)
      mesh.quaternion.premultiply(turning.setFromAxisAngle(axis.copy(spin).normalize(), spin.length() * dt))
      if (mesh.position.y < 0.5 && v.y < 0) { mesh.position.y = 0.5; if (v.y < -4) this.puffs.add(mesh.position.x, 0.3, mesh.position.z, 0xcfb98f, 0.5, 0.5); v.y *= -0.3; v.x *= 0.6; v.z *= 0.5; spin.multiplyScalar(0.4) }
      if (l.age > 2) mesh.scale.setScalar(Math.max(0.001, 1 - (l.age - 2) * 2.5))
    }
    this.loose = this.loose.filter(l => l.age < 2.4 || (this.remove(l.mesh), false))
    this.puffs.update(dt)
    const { light } = this, flakes = this.flakes.geometry.attributes.position
    this.town.color.copy(light.town); this.orb.color.copy(light.orb); this.windows.opacity = light.glow.value; this.windows.visible = light.glow.value > 0.02
    this.flakes.material.opacity = snow.value * 0.9; this.flakes.visible = this.flakes.material.opacity > 0.02
    if (this.flakes.visible) {
      for (let i = 0; i < flakes.count; i++) { const y = flakes.getY(i) - dt * (1.6 + i % 5 * 0.3); flakes.setXYZ(i, flakes.getX(i) + Math.sin(time + i) * dt * 0.5, y < 0 ? 24 : y, flakes.getZ(i)) }
      flakes.needsUpdate = true
    }
    const moving = this.leaving.at(-1)
    if (moving && moving.leaving > 0 && Math.random() < dt * 34) this.puffs.add(moving.root.position.x - moving.bed.cols / 2 - Math.random() * 1.5, 0.3 + Math.random() * 0.7, Math.random() * 1.6, 0x9a9694, 0.2 + Math.random() * 0.5, 0.5 + Math.random() * 0.6, -2, 1)
  }
  /** The parcel that is falling. It slides from square to square. */
  private hold(run: Shift, dt: number, active: boolean) {
    const { parcel: p } = run, left = -run.load.bed.cols / 2, shape = `${p.kind},${p.turn},${this.serial}`, { falling } = this
    if (this.shape === 'gone') { falling.visible = false; return }
    falling.visible = run.phase !== 'over'
    const x = left + p.x, y = FLOOR + p.y + this.rig.sink
    if (shape !== this.shape) {
      const fresh = !this.shape
      if (this.body) this.remove(this.body)
      const { w, h } = shapeOf(p)
      falling.add(this.body = this.mesh(p.kind, p.turn, this.serial)); this.body.position.set(-w / 2, -h / 2, 0)
      if (fresh) { falling.position.set(-1.6, this.high + 1, -2.2); falling.scale.setScalar(SMALL); this.spin = 0 }
      else { const before = this.shape.split(',').map(Number)[1]; this.spin = (p.turn - before + 4) % 4 === 3 ? -Math.PI / 2 : Math.PI / 2; falling.position.x = x + w / 2; falling.position.y = Math.min(falling.position.y, y + h / 2 + 1) }
      this.shape = shape
    }
    const { w, h } = shapeOf(p), k = 1 - Math.exp(-dt * 26), slow = 1 - Math.exp(-dt * (run.interval < 0.3 ? 40 : 14))
    const up = active ? 0 : 0.35 + Math.sin(performance.now() / 300) * 0.06
    falling.position.x += (x + w / 2 - falling.position.x) * k; falling.position.y += (y + h / 2 + up - falling.position.y) * slow; falling.position.z += -falling.position.z * k
    falling.scale.setScalar(falling.scale.x + (1 - falling.scale.x) * k)
    this.spin *= 1 - k; falling.rotation.z = this.spin
  }
  /** Dashes round where it will land: red if that is over the line. */
  private outlines(run: Shift, active: boolean, time: number) {
    const { ghost } = this
    ghost.visible = active && this.shape !== 'gone'
    if (!ghost.visible) { this.outline = ''; return }
    const { load } = run, p = load.landing(run.parcel), over = load.over(p), key = `${p.kind},${p.turn},${p.x},${p.y},${load.parcels.length},${this.serial}`
    ghost.material.opacity = 0.7 + Math.sin(time * 6) * 0.25; ghost.position.y = this.rig.sink
    if (key === this.outline) return
    this.outline = key
    const b = new Batch(), cells = cellsOf(p), has = (x: number, y: number) => cells.some(([u, v]) => u === x && v === y), left = -load.bed.cols / 2
    for (const [grow, colour, z] of [[0.05, DARK, 0], [0, over ? 0xff5a48 : 0xfff6e4, 0.03]] as const) for (const [x, y] of cells) for (const i of [0.18, 0.5, 0.82]) {
      const u = left + x, v = FLOOR + y, t = 0.08 + grow, l = 0.2 + grow
      if (!has(x, y - 1)) b.box(colour, l, t, 0.03, { x: u + i, y: v + 0.02 - grow / 2, z }); if (!has(x, y + 1)) b.box(colour, l, t, 0.03, { x: u + i, y: v + 0.9 - grow / 2, z })
      if (!has(x - 1, y)) b.box(colour, t, l, 0.03, { x: u + 0.06, y: v + i - l / 2, z }); if (!has(x + 1, y)) b.box(colour, t, l, 0.03, { x: u + 0.94, y: v + i - l / 2, z })
    }
    ghost.geometry.dispose(); ghost.geometry = b.geometry(); ghost.position.z = DEEP / 2 + 0.05
  }
  /** Where to put words about the load. */
  get over() { return new Vector3(0, FLOOR + this.rig.bed.rows * 0.6, DEEP / 2) }
}
const turning = new Quaternion(), axis = new Vector3()
