import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Profile } from '../src/profile'
import { LegacyProfile } from './legacy-profile'
import { levelCount } from '../src/campaign'
import { forestLevels, ratingFor, totals, type Round } from '../src/forest'
import { place, wrap, tie, useTool, undo } from '../src/free-trays'
import { arrange } from '../src/layout'
import { expandBasket } from '../src/purchases'
import { encode, decode } from '../src/journal'
import { playForest } from './play-forest'
import { serveStep } from './serve-step'

const layout = arrange(false)
function reload(p: Profile) {
  const snapshot = p.snapshot()
  const file = encode(snapshot)
  assert.equal(JSON.parse(file).version, 16)
  const copy = decode(file, (d) => Profile.restore(d, arrange(true))).value
  assert.deepEqual(copy.snapshot(), snapshot)
  return copy
}
function decline(p: Profile) {
  if (p.shift.visit) {
    p.shift.visit.open = true
    assert.ok(p.shift.decide(p.game, false))
  }
}
function begin(p: Profile) {
  if (p.shift.done) assert.ok(p.shift.next(p.game, true))
  p.tick(45, false)
  assert.ok(p.shift.start(p.game))
}
function serve(p: Profile, j = 0, ms = 1500) {
  const { shift: s, game: g } = p
  const t = s.state.tickets[j],
    tray = s.state.trays[0]
  t.need.forEach((v, i) => {
    for (let k = 0; k < v; k++) assert.ok(place(p, tray, i))
  })
  assert.ok(wrap(p, tray, t.design.paper))
  p.tick(ms / 1000)
  decline(p)
  assert.ok(tie(p, tray, t.design.ribbon))
  if (t.design.charm) assert.ok(useTool(p, tray, t.design.charm))
  const receipt = s.give(g, tray, t, p.tipBoost)
  assert.ok(receipt)
  return receipt
}
const profiles = [new Profile(layout).snapshot()]
function before(id: number) {
  while (profiles.length < id) {
    const p = Profile.restore(profiles.at(-1), layout)
    playForest(p)
    p.shift.next(p.game, true)
    profiles.push(p.snapshot())
  }
  return Profile.restore(profiles[id - 1], layout)
}
function finishPart(p: Profile) {
  const s = p.shift,
    r = s.state.run!
  for (let n = 0; r.phase === 'playing' && n < 500; n++) {
    p.tick(0.42)
    decline(p)
    if (r.phase === 'playing') serveStep(p)
  }
  decline(p)
  assert.notEqual(r.phase, 'playing')
}
function forceVisit(p: Profile, kind = 0) {
  const s = p.shift,
    b = s.state.chapter!
  // Choose the next draw, never the requested flower, price or inventory.
  for (let seed = 0; seed < 1000000; seed++) {
    const step = (v: number) => (Math.imul(v, 1664525) + 1013904223) >>> 0
    const a = step(seed)
    if (a / 2 ** 32 >= s.story!.special.probabilityPerSec) continue
    let x = (step(a) / 2 ** 32) * 100
    const draw = Object.values(s.story!.special.weights).findIndex((v) => (x -= v) < 0)
    if (draw !== kind) continue
    b.seed = seed
    p.tick(0.001)
    assert.equal(s.visit?.kind, kind)
    return s.visit!
  }
  throw Error('No matching draw')
}

test('first three orders fit one automatic crop, payment waits for a successful part', () => {
  let p = new Profile(layout)
  const { game, shift } = p
  assert.equal(levelCount(0), 25)
  assert.equal(levelCount(1), 3)
  assert.equal(shift.selectForest(1), false)
  assert.equal(shift.goal, 3)
  assert.ok(shift.start(game))
  assert.equal(shift.state.tickets.length, 1)
  while (!shift.state.stock[0]) p.tick(0.1)
  assert.deepEqual(shift.state.stock, [3, 0, 0])
  assert.ok(!shift.buyTray(game) && !game.upgrade(1))
  assert.ok(!shift.pack(game, shift.state.tickets[0]))
  serve(p)
  assert.equal(game.coins, 0)
  assert.equal(shift.pending, 7)
  p = reload(p)
  serve(p)
  serve(p)
  assert.equal(p.shift.completed, 1)
  assert.equal(p.shift.rating, 3)
  assert.equal(p.shift.state.run!.rounds[0].base, 15)
  assert.equal(p.game.coins, 15 + 2 + 4 + 6 + 15 + 10)
  assert.ok(p.shift.buyTray(p.game))
  assert.ok(!p.shift.buyTray(p.game))
  assert.equal(reload(p).game.coins, 27)
})
test('real orders, base basket, all 29 parts, one tray, 75 stars, pier and free shift', () => {
  let p = new Profile(layout)
  let guests = 0,
    parts = 0
  for (const l of forestLevels) {
    assert.ok(!p.go(1, layout) && !p.travel(layout))
    playForest(p, 0.45, true, (p) => {
      const s = p.shift,
        part = l.phases[s.state.run?.part ?? 0]
      const need = [0, 0, 0]
      for (const row of s.preparation(p.game)) need[row.i] = row.need
      assert.deepEqual(need, totals([part]))
      assert.equal(s.goal, part.orders.length)
      assert.equal(s.state.trays.length, 1)
      assert.equal(p.game.capacity, 6)
      guests += s.goal
      parts++
    })
    assert.equal(p.cleared(0), l.id)
    assert.equal(p.shift.servedTotal, guests)
    assert.equal(p.game.beds[1].level, Number(l.id >= 2))
    assert.equal(p.game.beds[2].level, Number(l.id >= 10))
    p = reload(p)
  }
  assert.deepEqual([guests, parts], [252, 29])
  assert.equal(p.stars(0), 75)
  const book = p.shift.state.chapter!
  assert.ok(book.wreath)
  assert.equal(book.plots.length, 4)
  assert.ok(p.shift.next(p.game, true) && p.shift.selectForest(0))
  playForest(p)
  assert.equal(p.shift.bonus, 0)
  assert.equal(p.stars(0), 75)
  assert.equal(p.shift.completed, 25)
  assert.ok(p.shift.next(p.game, true))
  assert.equal(p.shift.story, undefined)
  playForest(p)
  assert.equal(book.free, 1)
  assert.equal(p.shift.bonus, 0)
  assert.equal(p.stars(0), 75)
  assert.ok(p.go(1, layout, true))
  assert.equal(p.game.coins, 60)
  assert.ok(p.go(0, layout, true) && p.go(1, layout, true))
  assert.equal(reload(p).game.coins, 60)
})
test('tip and combo boundaries are strict, garden, pause and total shortage freeze time', () => {
  for (const [ms, quick] of [
    [27999, 1],
    [28000, 0],
  ]) {
    const p = before(1)
    begin(p)
    serve(p, 0, ms)
    assert.equal(p.shift.state.fast, quick)
  }
  for (const [ms, combo] of [
    [11999, 2],
    [12000, 1],
  ]) {
    const p = before(1)
    assert.ok(p.shift.start(p.game))
    p.tick(1)
    assert.equal(p.shift.round.ms, 0)
    p.tick(30, false)
    serve(p)
    const t = p.shift.round.ms
    p.game.paused = true
    p.tick(31)
    p.game.paused = false
    p.tick(40, false)
    assert.equal(p.shift.round.ms, t)
    serve(p, 0, ms)
    assert.equal(p.shift.combo, combo)
  }
})
test('a better replay pays only new stars, a worse replay keeps the best result', () => {
  let p = before(1)
  for (const [wait, stars, bonus] of [
    [28000, 1, 15],
    [1500, 3, 10],
    [28000, 2, 0],
  ]) {
    begin(p)
    serve(p, 0, wait)
    serve(p, 0, wait)
    serve(p, 0, stars === 2 ? 1500 : wait)
    assert.equal(p.shift.rating, stars)
    assert.equal(p.shift.bonus, bonus)
    assert.equal(p.shift.completed, 1)
    p = reload(p)
    assert.ok(p.shift.next(p.game, true) && p.shift.selectForest(0))
  }
  assert.equal(p.stars(0), 3)
})
test('a wrong unlocked material or handoff costs one error, disabled actions and undo are free', () => {
  let p = before(2)
  begin(p)
  const { shift: s } = p,
    tray = s.state.trays[0]
  assert.ok(place(p, tray, 0) && undo(p, tray) && place(p, tray, 0))
  const t = s.state.tickets[0]
  assert.ok(!wrap(p, tray, 'lilac'))
  assert.ok(wrap(p, tray, t.design.paper))
  assert.ok(!tie(p, tray, 'mint'))
  assert.equal(s.round.errors, 0)
  p = reload(p)
  p.tick(1.5)
  const work = p.shift.state.trays[0]
  const stockBefore = p.shift.state.stock.slice()
  assert.ok(!tie(p, work, t.design.ribbon === 'mint' ? 'berry' : 'mint'))
  assert.equal(work.arrangement?.finish, 'paper')
  assert.equal(p.shift.round.errors, 1)
  assert.ok(tie(p, work, t.design.ribbon))
  assert.equal(p.shift.give(p.game, work, p.shift.state.tickets[1], 0), null)
  assert.equal(p.shift.round.errors, 2)
  assert.deepEqual(p.shift.state.stock, stockBefore)
  assert.ok(p.shift.give(p.game, work, p.shift.state.tickets[0], 0))
  assert.ok(!p.shift.give(p.game, work, p.shift.state.tickets[0], 0))
  reload(p)
})
test('thresholds are cumulative and phase-local, including zero errors and inclusive deadlines', () => {
  const row = (quick: number, combo = quick, errors = 0, ms = 0): Round => ({
    quick,
    combo,
    errors,
    ms,
    pins: 0,
    tips: 0,
    base: 0,
    neighbors: 0,
  })
  const rating = (n: number, ...r: Round[]) => ratingFor(forestLevels[n - 1], r)
  assert.deepEqual(
    [2, 3].map((q) => rating(5, row(q))),
    [0, 1],
  )
  assert.equal(rating(10, row(4), row(3, 2)), 0)
  assert.equal(rating(10, row(4), row(3)), 3)
  assert.deepEqual(
    [0, 1, 2, 3].map((e) => rating(15, row(8, 4, e))),
    [3, 2, 1, 0],
  )
  assert.deepEqual(
    [68000, 68001].map((ms) => rating(18, row(8, 4, 0, ms))),
    [3, 2],
  )
  assert.deepEqual(
    [2, 3].map((e) => rating(20, row(4), row(4, 4, e))),
    [1, 0],
  )
  assert.deepEqual(forestLevels[23].phases[0].orders.at(-1), forestLevels[24].phases[2].orders[0])
})
test('wedding retries just the last part, no second payment, exact deadline and one growth step', () => {
  let p = before(25)
  assert.ok(p.shift.plantHybrid(0, 1))
  for (let part = 0; part < 2; part++) {
    begin(p)
    finishPart(p)
    assert.equal(p.shift.state.run?.part, part + 1)
    assert.ok(!p.unlocked(1))
    p = reload(p)
  }
  const wallet = p.game.coins,
    guests = p.shift.servedTotal
  assert.equal(p.shift.state.chapter!.plots[0]?.growth, 0)
  begin(p)
  assert.equal(p.shift.patience, 14)
  p.tick(18.001)
  decline(p)
  assert.equal(p.shift.state.run?.phase, 'retry')
  p = reload(p)
  assert.ok(p.shift.retry(p.game))
  assert.equal(p.game.coins, wallet)
  assert.equal(p.shift.servedTotal, guests)
  begin(p)
  const receipt = serve(p, 0, 18000)
  assert.equal(p.shift.round.ms, 18000)
  assert.equal(p.shift.state.run!.rounds[2].quick, 0)
  assert.equal(p.game.coins, wallet + receipt.amount)
  assert.ok(p.unlocked(1))
  assert.equal(reload(p).shift.state.chapter!.plots[0]?.growth, 1)
})
test('seeds, independent plots, rare sales, refusal and rollback share no consumable', () => {
  let p = before(6)
  p.tick(50, false)
  assert.ok(p.shift.plantHybrid(0, 0))
  const stock = [...p.shift.state.stock]
  assert.ok(!p.shift.plantHybrid(0, 0))
  assert.deepEqual(stock, p.shift.state.stock)
  playForest(p)
  assert.ok(p.shift.cutHybrid(0))
  assert.ok(p.shift.next(p.game, true) && p.shift.selectForest(5))
  begin(p)
  const visit = forceVisit(p, 1)
  assert.equal(visit.available, false)
  visit.open = true
  p = reload(p)
  const frozen = p.snapshot()
  p.tick(60)
  assert.deepEqual(p.snapshot(), frozen)
  assert.ok(!p.shift.decide(p.game, true))
  decline(p)
  assert.equal(p.shift.state.chapter!.rare[0].stock, 1)
  assert.ok(p.shift.abandon(p.game) && p.shift.selectForest(4))
  begin(p)
  const cash = p.game.coins
  const v = forceVisit(p, 0)
  v.open = true
  v.step = 3
  assert.ok(p.shift.decide(p.game, true))
  assert.ok(!p.shift.decide(p.game, true))
  assert.equal(p.game.coins, cash + 45)
  assert.ok(p.shift.state.chapter!.rare[1].known)
  p.tick(40)
  for (let i = 0; i < 7; i++) serve(p, 0, 20000)
  assert.equal(p.shift.state.run!.phase, 'retry')
  p = reload(p)
  assert.ok(p.shift.retry(p.game))
  assert.equal(p.game.coins, cash + 45)
  assert.equal(p.shift.state.chapter!.rare[0].stock, 0)
  assert.equal(p.shift.state.run!.visits.length, 1)
  playForest(p)
  assert.equal(p.shift.state.chapter!.plots.length, 1)
  assert.equal(reload(p).shift.state.chapter!.plots[0]?.growth, 1)
})
test('hybrids need no luck and no parents are charged on a full garden', () => {
  const p = before(11),
    s = p.shift
  p.tick(60, false)
  assert.ok(s.plantHybrid(0, 0) && s.plantHybrid(1, 1))
  for (let n = 0; n < 5; n++) playForest(p)
  assert.ok(s.cutHybrid(0) && s.cutHybrid(1))
  const b = s.state.chapter!
  assert.ok(!s.plantHybrid(0, 2, true))
  assert.deepEqual(
    b.rare.map((v) => v.stock),
    [1, 1, 0],
  )
  for (let n = 0; n < 5; n++) playForest(p)
  assert.ok(s.plantHybrid(2, 2))
  assert.deepEqual(
    b.rare.map((v) => v.stock),
    [0, 0, 0],
  )
  for (let n = 0; n < 3; n++) playForest(p)
  assert.ok(s.cutHybrid(2))
  assert.equal(reload(p).shift.state.chapter!.rare[2].stock, 1)
})
test('a visit at the last handoff has priority over the result and resolves once after import', () => {
  let p = before(1)
  begin(p)
  forceVisit(p, 0)
  for (let i = 0; i < 100 && !p.shift.blocked; i++) {
    p.tick(0.5)
    serveStep(p)
  }
  assert.equal(p.shift.state.run?.phase, 'decision')
  assert.equal(p.shift.completed, 0)
  p = reload(p)
  decline(p)
  assert.equal(p.shift.completed, 1)
  assert.ok(!p.shift.decide(p.game, false))
  reload(p)
})
test('all seven purchases are gated, no auto planting shortcut, bad imports rejected', () => {
  let p = before(1)
  for (let id = 1; id <= 24; id++) {
    playForest(p)
    assert.ok(!p.go(1, layout) && !p.travel(layout))
    if (id === 1) assert.ok(p.shift.buyTray(p.game))
    if (id === 4) assert.ok(expandBasket(p.game, 25))
    if (id === 5) assert.ok(p.game.buy('speed'))
    if (id === 9) assert.ok(p.game.buy('hire'))
    if (id === 11) assert.ok(expandBasket(p.game, 45))
    if (id === 15) assert.ok(p.game.buy('auto'))
    if (id === 16) assert.ok(expandBasket(p.game, 65))
    p = reload(p)
  }
  assert.ok(p.game.auto)
  begin(p)
  assert.ok(!p.game.upgrade(0) && !p.shift.plantHybrid(0, 1))
  const bad = p.snapshot()
  bad.forest.earned++
  assert.throws(() => Profile.restore(bad, layout))
  const corrupt = p.snapshot()
  corrupt.shifts.forest.tickets[0].design.paper = 'invalid' as 'sky'
  assert.throws(() => Profile.restore(corrupt, layout))
  const forged = p.snapshot()
  forged.shifts.forest.chapter!.rare[0].stock++
  assert.throws(() => Profile.restore(forged, layout))
  const cp = p.snapshot()
  cp.shifts.forest.run!.checkpoint!.game.coins++
  assert.throws(() => Profile.restore(cp, layout))
})
test('legacy mid-shift, paid tulips and forty free days migrate only at the next preparation', () => {
  const old = new LegacyProfile(layout)
  old.shift.prepare()
  playForest(old)
  assert.ok(old.game.upgrade(1))
  begin(old)
  serveStep(old)
  const original = old.snapshot()
  const read = (p: Profile) => decode(encode(p.snapshot()), (d) => Profile.restore(d, layout)).value
  let p = read(old)
  assert.deepEqual(p.snapshot(), original)
  playForest(p)
  const cash = p.game.coins
  assert.ok(p.shift.next(p.game, true))
  assert.equal(p.shift.state.day, 2)
  assert.deepEqual(p.shift.state.chapter!.freeBeds, [])
  assert.equal(reload(p).game.coins, cash)
  playForest(old)
  playForest(old)
  p = read(old)
  assert.ok(p.unlocked(1))
  for (let i = 0; i < 40; i++) playForest(old)
  old.shift.next(old.game, true)
  p = read(old)
  assert.equal(p.cleared(0), 3)
  assert.equal(p.shift.state.day, 3)
  assert.equal(p.stars(0), old.stars(0))
  assert.ok(reload(p).go(1, layout, true))
})

test('order 22 can be served in reverse within each pair, one tray and one charge per guest', () => {
  let p = before(22)
  begin(p)
  for (let i = 0; i < 14; i += 2) {
    p.tick(30, false)
    const s = p.shift,
      [a, b] = s.state.tickets
    assert.deepEqual(a.need, b.need)
    assert.notDeepEqual(a.design, b.design)
    assert.equal(b.key, '0-' + (i + 1))
    const initial = s.state.stock.slice()
    serve(p, 1)
    assert.equal(s.state.tickets[0].key, '0-' + i)
    assert.equal(s.state.run!.receipts.at(-1)?.guest, i + 1)
    assert.ok(s.state.stock.every((n, k) => n >= initial[k] - b.need[k]))
    p = reload(p)
    serve(p, 0)
    assert.equal(p.shift.state.run!.receipts.at(-1)?.guest, i)
  }
  assert.equal(p.shift.completed, 22)
  const rows = p.shift.story!.phases[0].orders
  const bill = rows.reduce((n, o) => n + o.need.reduce((v, count, k) => v + count * p.game.price(k), 0), 0)
  assert.equal(p.shift.state.run!.rounds[0].base, bill)
  reload(p)
})
test('bosses 10 and 20 retry the second part only, preserving the first receipt and visit cap', () => {
  for (const id of [10, 20]) {
    let p = before(id)
    p.shift.state.chapter!.seed = 4 // No visitor during the first part.
    begin(p)
    finishPart(p)
    assert.equal(p.shift.state.run!.part, 1)
    const first = p.shift.state.run!.rounds[0]
    const balance = p.game.coins,
      paid = p.shift.servedTotal
    begin(p)
    const r = p.shift.state.run!
    if (id === 10) {
      for (const dt of [1500, 1500, 12000, 1500, 12000]) serve(p, 0, dt)
      assert.equal(p.shift.state.best, 2)
    } else {
      p.tick(Math.max(0, (r.nextRoll - r.elapsed - 1) / 1000))
      const v = forceVisit(p)
      assert.equal(v.available, false)
      for (let j = 0; j < 3; j++) p.shift.mistake(p.game)
      assert.equal(r.phase, 'decision')
      p = reload(p)
      decline(p)
    }
    assert.equal(p.shift.state.run!.phase, 'retry')
    p = reload(p)
    assert.ok(p.shift.retry(p.game))
    assert.equal(p.game.coins, balance)
    assert.deepEqual(p.shift.state.run!.rounds, [first])
    assert.equal(p.shift.servedTotal, paid)
    assert.equal(p.shift.goal, id === 10 ? 5 : 8)
    playForest(p)
    assert.equal(p.shift.completed, id)
    assert.equal(p.shift.servedTotal, paid + p.shift.goal)
    assert.equal(
      p.game.coins,
      balance + p.shift.state.revenue - (first.base + first.tips + first.pins + first.neighbors),
    )
    reload(p)
  }
})
test('a visit and a wrapping timer resume together, then respect the cooldown and visit limit', () => {
  let p = before(17)
  begin(p)
  const t = p.shift.state.tickets[0]
  const tray = p.shift.state.trays[0]
  t.need.forEach((v, i) => {
    for (let k = 0; k < v; k++) assert.ok(place(p, tray, i))
  })
  assert.ok(wrap(p, tray, t.design.paper))
  const v = forceVisit(p)
  v.open = true
  p = reload(p)
  const left = p.shift.state.trays[0].wrapping
  p.tick(120)
  assert.equal(p.shift.state.trays[0].wrapping, left)
  decline(p)
  const r = p.shift.state.run!
  const next = r.nextRoll
  p.tick((next - r.elapsed - 1) / 1000)
  assert.equal(p.shift.visit, undefined)
  forceVisit(p)
  decline(p)
  p.tick(150)
  assert.equal(r.visits.length, 2)
  assert.equal(reload(p).shift.visit, undefined)
})
test('a replay selection keeps later levels unlocked and free shifts preserve the pin cursor', () => {
  let p = before(25)
  playForest(p)
  playForest(p)
  const next = p.shift.state.nextCharm
  assert.ok(p.shift.next(p.game, true) && p.shift.selectForest(0))
  p = reload(p)
  assert.ok(p.shift.selectForest(24) && p.shift.selectForest(25))
  assert.equal(p.shift.state.nextCharm, next)
  assert.equal(p.shift.completed, 25)
  assert.equal(reload(p).shift.story, undefined)
})
test('old in-progress work imports twice, retains pending bouquet and migrates on next preparation', () => {
  const old = new LegacyProfile(layout)
  old.shift.prepare()
  begin(old)
  for (const t of old.shift.state.tickets.slice(0, 2)) {
    assert.ok(old.shift.place(old.game, t, 0))
    assert.ok(old.shift.wrap(old.game, t, t.design.paper))
  }
  const save = old.snapshot()
  Reflect.deleteProperty(save.shifts.forest, 'trays')
  save.shifts.forest.tickets.splice(2)
  let p = Profile.restore(save, layout)
  p.shift.migrateTrays(p.game)
  assert.ok(p.shift.state.pendingTray)
  p = decode(encode(p.snapshot()), (d) => Profile.restore(d, layout)).value
  p.tick(1.5)
  for (const t of p.shift.state.tickets.slice(0, 2)) {
    const tray = p.shift.state.trays[0]
    assert.ok(tie(p, tray, t.design.ribbon))
    assert.ok(p.shift.give(p.game, tray, t, 0))
  }
  assert.equal(p.shift.state.pendingTray, undefined)
  playForest(p)
  assert.ok(p.shift.next(p.game, true))
  assert.equal(reload(p).shift.story!.id, 2)
})

test('every phase can pause for a visitor on arrival, during wrapping or before the last handoff', () => {
  let probes = 0
  for (const l of forestLevels) {
    const start = before(l.id)
    for (const phase of l.phases) {
      begin(start)
      const story = start.shift.state.chapter!
      story.seed = 4
      for (const moment of ['arrival', 'wrapping', 'last']) {
        const p = Profile.restore(start.snapshot(), layout)
        const s = p.shift,
          r = s.state.run!
        if (moment === 'last') {
          while (s.state.served < s.goal - 1) {
            p.tick(35, false)
            serve(p)
          }
          p.tick(35, false)
        } else assert.equal(s.state.tickets.length, phase.seats)
        const tray = s.state.trays[0]
        if (moment !== 'arrival') {
          const t = s.state.tickets[0]
          t.need.forEach((v, i) => {
            for (let k = 0; k < v; k++) assert.ok(place(p, tray, i))
          })
          assert.ok(wrap(p, tray, t.design.paper))
          if (moment === 'last') {
            p.tick(1.5)
            assert.ok(tie(p, tray, t.design.ribbon))
            if (t.design.charm) assert.ok(useTool(p, tray, t.design.charm))
          }
        }
        p.tick(Math.max(0, (r.nextRoll - r.elapsed - 1) / 1000))
        const v = forceVisit(p)
        assert.ok(!v.available)
        if (moment === 'wrapping') assert.ok(tray.wrapping > 0)
        if (moment === 'last') {
          assert.ok(s.give(p.game, tray, s.state.tickets[0], 0))
          assert.equal(r.phase, 'decision')
        }
        v.open = true
        const paused = reload(p)
        const frozen = paused.snapshot()
        paused.tick(35)
        assert.deepEqual(paused.snapshot(), frozen)
        assert.ok(!paused.shift.decide(paused.game, true))
        decline(paused)
        if (moment === 'last') {
          assert.ok(paused.shift.done || paused.shift.preparing)
          assert.equal(paused.shift.state.run!.rounds.length, r.part + 1)
        } else {
          assert.deepEqual(paused.shift.state.tickets, s.state.tickets)
          assert.deepEqual(paused.shift.state.trays, s.state.trays)
          assert.deepEqual(paused.shift.round, s.round)
          assert.equal(paused.game.coins, p.game.coins)
          assert.deepEqual(paused.shift.state.stock, s.state.stock)
        }
        reload(paused)
        probes++
      }
      finishPart(start)
      assert.ok(start.shift.preparing || start.shift.done)
    }
  }
  assert.equal(probes, 87)
})
test('a visit and a no-visit run yield identical main progress and receipts', () => {
  const a = before(17),
    b = before(17)
  begin(a)
  begin(b)
  forceVisit(a)
  decline(a)
  b.shift.state.chapter!.seed = 4
  b.tick(0.001)
  assert.equal(b.shift.visit, undefined)
  playForest(a)
  playForest(b)
  assert.deepEqual(a.shift.state.run!.rounds, b.shift.state.run!.rounds)
  assert.deepEqual(a.shift.state.run!.result, b.shift.state.run!.result)
  assert.deepEqual(a.game.snapshot(), b.game.snapshot())
  assert.deepEqual(a.shift.state.stock, b.shift.state.stock)
})
test('two purchased trays can wrap at once and give in either order across an import', () => {
  let p = before(2)
  assert.ok(p.shift.buyTray(p.game))
  begin(p)
  for (const [i, t] of p.shift.state.tickets.entries()) {
    const tray = p.shift.state.trays[i]
    for (let n = 0; n < t.need[0]; n++) assert.ok(place(p, tray, 0))
    assert.ok(wrap(p, tray, t.design.paper))
  }
  p = reload(p)
  p.tick(1.5)
  for (const i of [1, 0]) {
    const s = p.shift,
      t = s.state.tickets[i],
      tray = s.state.trays[i]
    assert.ok(tie(p, tray, t.design.ribbon))
    assert.ok(s.give(p.game, tray, t, 0))
  }
  playForest(p)
  assert.equal(reload(p).game.beds[1].level, 1)
  assert.deepEqual(p.shift.state.chapter!.freeBeds, [1])
})
