import { legacyLevelCount as levelCount } from './legacy-profile'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shopCount } from '../src/campaign'
import { claimIdle } from '../src/idle'
import { decode, encode, Journal, slots } from '../src/journal'
import { arrange } from '../src/layout'
import { LegacyProfile as Profile } from './legacy-profile'
import { balance } from '../src/shop'

const layout = arrange(false)
function reload(p: Profile) {
  const snapshot = p.snapshot()
  const profile = decode(encode(snapshot), (data) => Profile.restore(data, arrange(true))).value
  assert.deepEqual(profile.snapshot(), snapshot)
  return profile
}
function fresh() {
  const p = new Profile(layout)
  assert.ok(p.shift.prepare())
  return p
}
function totals(p: Profile) {
  const need = p.game.beds.map(() => 0)
  for (const row of p.shift.preparation(p.game)) need[row.i] = row.need
  return need
}
function finish(p: Profile, reverse = false) {
  const { shift, game } = p
  const used = game.beds.map(() => 0)
  for (let i = 0; i < 1200 && !shift.done; i++) {
    p.tick(0.5)
    const tickets = [...shift.state.tickets]
    if (reverse) tickets.reverse()
    for (const t of tickets) {
      shift.pack(game, t)
      if (t.design.charm && !t.wrapping && t.arrangement?.finish === 'paper') {
        assert.ok(shift.tie(game, t, t.design.ribbon))
        assert.ok(shift.useTool(game, t, t.design.charm))
      }
      const result = shift.serve(game, t, p.tipBoost)
      if (result) result.need.forEach((n, j) => (used[j] += n))
    }
  }
  assert.ok(shift.done, 'stalled at ' + p.location + '/' + shift.state.day)
  return used
}

test('planning is read-only and waits for an explicit start after an idle harvest', () => {
  const p = fresh()
  const { shift, game } = p
  const before = p.snapshot()
  assert.equal(JSON.parse(encode(before)).version, 11)
  assert.deepEqual(shift.preparation(game), [{ i: 0, need: 5, have: 0, target: 5, missing: 5, later: 0 }])
  shift.refill(game)
  assert.deepEqual(p.snapshot(), before)
  assert.ok(game.plant(0))
  p.tick(game.growSeconds(0))
  assert.ok(shift.cut(game, 0))
  assert.deepEqual(shift.state.tickets, [])
  const data = new Map<string, string>([[slots[0], encode(p.snapshot(), 1, Date.now() - 3600000)]])
  const journal = new Journal({
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  })
  const copy = journal.load((v) => Profile.restore(v, layout))!
  assert.ok(claimIdle(copy, journal) > 0)
  assert.equal(claimIdle(copy, journal), 0)
  assert.equal(copy.shift.preparing, true)
  assert.equal(copy.shift.state.tickets.length, 0)
  assert.equal(copy.game.coins, 0)
  assert.equal(copy.shift.preparation(copy.game)[0].missing, 0)
  copy.game.paused = true
  assert.ok(!copy.shift.start(copy.game))
  copy.game.paused = false
  assert.ok(copy.shift.start(copy.game))
  assert.ok(!copy.shift.start(copy.game) && !copy.shift.prepare())
  assert.equal(copy.shift.state.tickets[0].patience, copy.shift.patience)
  assert.deepEqual(finish(copy), [5, 0, 0])
})

test('opening a bed during planning updates demand, opening one after start keeps the promised totals', () => {
  for (const early of [false, true]) {
    let p = fresh()
    p.shift.start(p.game)
    finish(p)
    assert.ok(p.shift.next(p.game, true))
    assert.deepEqual(totals(p), [5, 0, 0])
    if (early) assert.ok(p.game.upgrade(1))
    const expected = totals(p)
    if (early) assert.deepEqual(expected, [3, 4, 0])
    assert.equal(p.shift.state.nextCharm, undefined)
    assert.ok(p.shift.start(p.game))
    if (!early) assert.ok(p.game.upgrade(1))
    p = reload(p)
    assert.equal(!!p.shift.state.tickets[0].design.charm, early)
    assert.deepEqual(finish(p, true), expected)
    assert.ok(p.shift.next(p.game, true))
    assert.ok(totals(p)[1] > 0)
  }
})

test('preview equals actual receipts across all 36 levels and nine free shifts with either tray served first', () => {
  let p = fresh()
  for (let i = 0; i < shopCount; i++) {
    if (i) assert.ok(p.go(i, layout, true))
    for (let day = 0; day <= levelCount(i); day++) {
      if (day) assert.ok(p.shift.next(p.game, true))
      assert.ok(p.shift.preparing)
      const required = totals(p)
      p.tick(12, false)
      assert.equal(p.shift.state.tickets.length, 0)
      for (const row of p.shift.preparation(p.game)) {
        assert.equal(
          row.target,
          Math.min(row.need, p.location === 1 ? p.lake!.capacity : balance.shifts.basket),
        )
        assert.equal(row.later + row.target, row.need)
        assert.equal(row.missing, Math.max(0, row.target - row.have))
      }
      p = reload(p)
      assert.deepEqual(totals(p), required)
      assert.ok(p.shift.start(p.game))
      p = reload(p)
      assert.deepEqual(finish(p, day % 2 === 0), required)
    }
  }
})

function pier() {
  const p = fresh()
  for (let i = 0; i < levelCount(0); i++) {
    if (i) p.shift.next(p.game, true)
    p.shift.start(p.game)
    finish(p)
  }
  assert.ok(p.go(1, layout, true))
  return p
}

test('a pinned pier bouquet, changing priority and unlocking another voyage never replace planned orders', () => {
  let p = pier()
  assert.ok(p.lake!.improve('retail'))
  assert.ok(p.lake!.selectRecipe(0))
  assert.deepEqual(totals(p), [5, 5, 5])
  for (let day = 0; day < 4; day++) {
    if (day) p.shift.next(p.game, true)
    const expected = totals(p)
    p.shift.start(p.game)
    if (!day) assert.ok(p.lake!.selectRecipe(1))
    if (day === 1) assert.ok(p.lake!.improve('wrap'))
    p = reload(p)
    assert.deepEqual(finish(p, true), expected)
    assert.equal(p.lake!.manifest, undefined)
  }
  assert.ok(p.lake!.stars > 1)
  reload(p)
})

test('a guest stays on the old pier menu across a mid-shift unlock and reload', () => {
  let p = pier()
  assert.ok(p.lake!.improve('basket'))
  for (let n = 0; n < 2; n++) {
    if (n) p.shift.next(p.game, true)
    p.shift.start(p.game)
    finish(p)
  }
  assert.ok(p.lake!.delivered >= balance.lake.voyages[1].goal.flowers)
  assert.equal(p.lake!.stars, 1)
  p.shift.next(p.game, true)
  const expected = totals(p)
  p.shift.start(p.game)
  p.tick(35)
  const t = p.shift.state.tickets[1]
  assert.ok(p.shift.place(p.game, t, 0))
  assert.ok(p.lake!.improve('wrap'))
  p.shift.refill(p.game)
  assert.equal(p.lake!.stars, 2)
  p = reload(p)
  assert.deepEqual(p.shift.state.tickets[1], t)
  assert.deepEqual(
    p.lake!.offers.map((o) => o.id),
    [0, 1, 2],
  )
  p.tick(10)
  for (const [i, n] of t.need.entries()) {
    while (p.shift.state.tickets[1].packed[i] < n)
      assert.ok(p.shift.place(p.game, p.shift.state.tickets[1], i))
  }
  const ticket = p.shift.state.tickets[1]
  assert.ok(p.shift.wrap(p.game, ticket, ticket.design.paper))
  p.tick(p.shift.wrapTime(p.game))
  assert.ok(p.shift.tie(p.game, ticket, ticket.design.ribbon))
  assert.ok(p.shift.serve(p.game, ticket, p.tipBoost))
  const rest = finish(reload(p))
  assert.deepEqual(
    rest.map((amount, i) => amount + t.need[i]),
    expected,
  )
  finish(p)
  assert.deepEqual(
    p.lake!.offers.map((o) => o.id),
    [3, 4, 5],
  )
})

test('reject invalid prep, active tickets in a plan and malformed pier manifests', () => {
  const p = fresh()
  p.shift.start(p.game)
  const bad = p.snapshot()
  bad.shifts.forest.preparing = true
  assert.throws(() => Profile.restore(bad, layout))
  delete bad.shifts.forest.preparing
  bad.shifts.forest.forestTier = 1
  assert.throws(() => Profile.restore(bad, layout))
  const lake = pier()
  lake.shift.start(lake.game)
  for (const ids of [[0], [1, 1, 1], [0, 1, 3], [0, 1, -1], [0, 1, 99]]) {
    const s = lake.snapshot()
    s.lake!.extra.manifest = ids
    assert.throws(() => Profile.restore(s, layout))
  }
})

test('legacy mid-assembly saves skip preparation and keep the original tray', () => {
  const p = new Profile(layout)
  p.tick(25)
  const t = p.shift.state.tickets[0]
  assert.ok(p.shift.place(p.game, t, 0))
  const restored = reload(p)
  assert.ok(!restored.shift.prepare())
  assert.deepEqual(restored.shift.state.tickets[0], t)
})
