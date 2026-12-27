import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [L, { Bag }, { Shift, LIVES, TRUCKS, pace, patience }, { Bot }, { Rig }, { praise }] } = await modules(['game/Load', 'game/Bag', 'game/Shift', 'game/Bot', 'game/Yard', 'ui/UI'])
after(() => server.close())
const { BEDS, KINDS, Load, cellsOf, payFor, shapeOf } = L, DT = 1 / 30
const play = (seed, at, mode = 'shift', look = () => {}) => {
  const run = new Shift(mode, seed), bot = new Bot(run, at)
  while (run.phase !== 'over' && run.time < 1200) { bot.step(DT); run.step(DT); look(run) }
  return run
}

test('every parcel turns four ways and comes back to where it was', () => {
  const load = new Load(BEDS.truck)
  KINDS.forEach((_, kind) => {
    const start = { kind, turn: 0, x: 3, y: 4 }
    for (const by of [1, -1]) { let p = start; for (let i = 0; i < 4; i++) p = load.turned(p, by); assert.deepEqual(p, start) }
  })
})
test('a parcel turned against a wall moves off it, and never ends up outside', () => {
  const load = new Load(BEDS.van)
  KINDS.forEach((_, kind) => {
    for (let turn = 0; turn < 4; turn++) for (const x of [0, load.bed.cols - shapeOf({ kind, turn }).w]) for (const by of [1, -1]) {
      const p = load.turned({ kind, turn, x, y: 3 }, by)
      assert.ok(p && load.fits(p), `kind ${kind}, turn ${turn}, x ${x}`)
    }
  })
})
test('pay matches the plan, and nobody gains by splitting a load', () => {
  assert.deepEqual([16, 32, 48, 56, 64].map(n => payFor(n, BEDS.truck)), [-8, 88, 248, 352, 944])
  for (const bed of Object.values(BEDS)) {
    const all = bed.cols * bed.rows - bed.bumps.length, whole = payFor(all, bed)
    for (let n = 1; n < all; n++) assert.ok(payFor(n, bed) + payFor(all - n, bed) < whole, `${bed.name} split at ${n}`)
  }
})
test('a parcel up to the line is safe, and one over it spills', () => {
  const run = new Shift('shift', 3), pair = 1
  const place = (kind, turn, x) => { run.parcel = { kind, turn, x, y: 8 }; run.drop() }
  for (let i = 0; i < 4; i++) place(pair, 1, 0) // four pairs on end: 8 high
  assert.equal(run.load.filled, 8); assert.equal(run.lives, LIVES)
  place(0, 0, 0)
  assert.equal(run.lives, LIVES - 1); assert.equal(run.phase, 'away'); assert.equal(run.total, 0)
  assert.equal(run.events.filter(e => e.type === 'spill').length, 1)
})
test('sending works until the moment it settles, and the parcel waits for the next truck', () => {
  const run = new Shift('shift', 3)
  assert.equal(run.send(), false, 'an empty truck stays')
  for (let i = 0; i < 4; i++) { run.parcel = { kind: 1, turn: 1, x: 3, y: 8 }; run.drop() }
  run.parcel = { kind: 0, turn: 0, x: 3, y: 8 }
  run.step(patience(0) - 0.01)
  assert.equal(run.phase, 'falling'); assert.ok(run.send()); assert.equal(run.lives, LIVES)
  for (let i = 0; i < 100; i++) run.step(DT)
  assert.equal(run.parcel.kind, 0); assert.equal(run.load.filled, 0); assert.equal(run.truck, 2)
})
test('moving a parcel gives more time, but not for ever', () => {
  const run = new Shift('shift', 3)
  run.parcel = { kind: 0, turn: 0, x: 3, y: 0 }
  const { serial } = run
  let t = 0
  for (let i = 0; run.serial === serial && t < 20; i++, t += DT) { run.step(DT); if (i % 5 === 0) run.move(i % 10 ? 1 : -1) }
  assert.ok(t > 1 && t < 4.5, `${t}`)
})
test('nothing is ever inside anything else or outside the bed, over 1,000 random games', () => {
  let seed = 1
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let game = 0; game < 1000; game++) {
    const run = new Shift(game % 2 ? 'shift' : 'ten', game, Math.floor(random() * 12))
    for (let i = 0; i < 400 && run.phase !== 'over'; i++) {
      const r = random()
      if (r < 0.3) run.move(random() < 0.5 ? 1 : -1); else if (r < 0.5) run.turn(random() < 0.5 ? 1 : -1); else if (r < 0.6) run.drop(); else if (r < 0.605) run.send()
      run.soft = random() < 0.3; run.step(0.1)
      if (run.phase === 'falling') assert.ok(run.load.fits(run.parcel))
    }
    const { load } = run, { bed } = load, cells = [...bed.bumps, ...load.parcels.flatMap(cellsOf)]
    assert.equal(new Set(cells.map(String)).size, cells.length)
    assert.equal(load.filled, cells.length - bed.bumps.length)
    for (const [x, y] of cells) assert.ok(x >= 0 && x < bed.cols && y >= 0 && y < bed.rows)
  }
})
test('the same seed gives the same bag, in the same shares every 50', () => {
  const a = new Bag(7), b = new Bag(7), c = new Bag(8), take = bag => Array.from({ length: 50 }, () => bag.next())
  const first = take(a)
  assert.deepEqual(first, take(b)); assert.notDeepEqual(first, take(c))
  for (const list of [first, take(a)]) KINDS.forEach((k, i) => assert.equal(list.filter(n => n === i).length, k.count))
  assert.equal(KINDS.reduce((n, k) => n + k.count, 0), 50)
})
test('it speeds up with trucks, not time', () => {
  for (let i = 1; i < 30; i++) assert.ok(pace(i) < pace(i - 1))
  assert.equal(new Shift('ten', 1, 9).interval, 1)
})
test('ten trucks is ten trucks, and a spill only loses the load', () => {
  const run = play(4, 2, 'ten')
  assert.equal(run.sent.length, TRUCKS); assert.equal(run.total, 0); assert.equal(run.lives, LIVES)
})
test('waiting for a fuller load pays best, and never sending pays nothing', () => {
  const total = at => { let n = 0; for (let seed = 0; seed < 25; seed++) n += play(seed, at).total; return n / 25 }
  const half = total(0.5), most = total(0.85), never = total(2)
  assert.ok(most > half * 1.8, `85%: £${most}, half: £${half}`); assert.equal(never, 0); assert.ok(half > 0)
})
test('every game ends', () => { for (const at of [0.3, 0.5, 0.85]) assert.equal(play(11, at).phase, 'over') })
test('a truck that rolled in stops at the belt, and drives off when it is sent', () => {
  const rig = new Rig(BEDS.truck), run = seconds => { for (let t = 0; t < seconds; t += DT) rig.update(DT, 0.9) }
  rig.coming = 0; run(2)
  assert.ok(Math.abs(rig.root.position.x) < 0.01, `${rig.root.position.x}`)
  rig.leaving = 0; run(2)
  assert.ok(rig.root.position.x > 60, `${rig.root.position.x}`)
})
test('only a load that loses money is mostly air', () => {
  for (const bed of Object.values(BEDS)) {
    const all = bed.cols * bed.rows - bed.bumps.length
    for (let n = 1; n <= all; n++) { const pay = payFor(n, bed); assert.equal(praise({ share: n / all, pay }) === 'Mostly air', pay < 0, `${bed.name}, ${n} squares, £${pay}`) }
  }
})
