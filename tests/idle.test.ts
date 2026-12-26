import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'
import { legacyRate, claimIdle } from '../src/idle'
import { encode, Journal, slots } from '../src/journal'
import { arrange } from '../src/layout'
import { LegacyProfile as Profile } from './legacy-profile'
import { balance } from '../src/shop'

const layout = arrange(false)
const hour = 3600000

beforeEach(() => {
  const now = Date.now()
  mock.method(Date, 'now', () => now)
})
afterEach(() => mock.reset())

function newShop() {
  const profile = new Profile(layout)
  profile.shift.refill(profile.game)
  return profile
}

function saved(profile: Profile, elapsed: number) {
  const records = new Map<string, string>([[slots[0], encode(profile.snapshot(), 1, Date.now() - elapsed)]])
  const store = {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
  }
  return () => {
    const journal = new Journal(store)
    const loaded = journal.load((data) => Profile.restore(data, layout))
    assert.ok(loaded)
    return { journal, loaded }
  }
}

test('garden grows from a fresh start, pauses when full and never sells a flower', () => {
  const p = newShop()
  const events = p.tick(300, false)
  assert.ok(events.every((e) => e.type === 'pick'))
  assert.equal(p.game.harvests, Math.ceil(balance.shifts.basket / balance.shifts.stemsAtHarvest))
  assert.equal(p.game.sales, 0)
  assert.equal(p.game.coins, 0)
  assert.equal(p.shift.available(p.game, 0), balance.shifts.basket)
  assert.equal(p.shift.state.tickets[0].patience, p.shift.patience)
  assert.equal(p.shift.state.served, 0)
  assert.deepEqual(p.tick(120, false), [])
  const g = p.game
  assert.ok(p.shift.place(g, p.shift.state.tickets[0], 0))
  p.tick(25, false)
  assert.equal(p.shift.available(g, 0), balance.shifts.basket - 1)
  assert.ok(p.shift.undo(g, p.shift.state.tickets[0]))
  assert.equal(p.shift.available(g, 0), balance.shifts.basket)
  assert.equal(legacyRate(p), 0)
})

test('offline harvest fills available space only once and keeps the open order and wallet', () => {
  const p = newShop()
  assert.ok(p.game.plant(0))
  p.tick(balance.beds[0].seconds)
  assert.ok(p.shift.cut(p.game, 0))
  assert.ok(p.shift.place(p.game, p.shift.state.tickets[0], 0))
  const reopen = saved(p, hour * (balance.idle.maxHours + 1))
  const { journal, loaded } = reopen()
  const t = loaded.shift.state.tickets[0]
  const before = structuredClone(t)
  const free = balance.shifts.basket - 1 - loaded.shift.available(loaded.game, 0)
  loaded.game.paused = true
  assert.equal(claimIdle(loaded, journal), free)
  assert.equal(claimIdle(loaded, journal), 0)
  assert.deepEqual(t, before)
  assert.ok(loaded.game.paused)
  assert.equal(loaded.game.coins, 0)
  loaded.game.paused = false
  assert.ok(loaded.shift.undo(loaded.game, t))
  assert.equal(loaded.shift.available(loaded.game, 0), balance.shifts.basket)
  const after = reopen()
  assert.equal(claimIdle(after.loaded, after.journal), 0)
  assert.deepEqual(after.loaded.shift.state.tickets[0], before)
  assert.equal(after.loaded.shift.available(after.loaded.game, 0), balance.shifts.basket - 1)
})

test('a saved retail handoff before payment becomes a delivery to the shop with no sale', () => {
  const p = newShop()
  p.game.plant(0)
  for (let i = 0; i < 200 && p.game.bear.flower === null; i++) p.game.tick(0.05)
  assert.equal(p.game.bear.flower, 0)
  const copy = Profile.restore(p.snapshot(), layout)
  for (let i = 0; i < 200; i++) {
    copy.tick(0.05, false)
    if (copy.game.bear.phase === 'give' && copy.game.bear.progress >= balance.contact) break
  }
  assert.equal(copy.game.bear.phase, 'give')
  assert.equal(copy.game.bear.flower, null)
  const after = Profile.restore(copy.snapshot(), layout)
  after.tick(25, false)
  assert.equal(after.game.sales, 0)
  assert.equal(after.game.coins, 0)
})

test('dew boosts the yield in the basket without crediting a sale', () => {
  const p = newShop()
  const g = p.game
  g.dew = 1
  assert.ok(p.shift.canEnrich(g, 0))
  assert.ok(g.plant(0) && g.water(0))
  p.tick(5, false)
  const target = Math.min(balance.shifts.basket, balance.shifts.stemsAtHarvest * balance.dew.multiplier)
  assert.equal(p.shift.available(g, 0), target)
  assert.equal(g.coins, 0)
  assert.equal(g.dew, 0)
  assert.ok(!p.shift.canEnrich(g, 0))
  assert.deepEqual(Profile.restore(p.snapshot(), layout).snapshot(), p.snapshot())
})

test('a full store earns nothing while away, including a legacy handoff in progress', () => {
  const p = newShop()
  const g = p.game
  g.plant(0)
  for (let i = 0; i < 200 && g.bear.flower === null; i++) g.tick(0.05)
  assert.equal(g.bear.flower, 0)
  const { loaded, journal } = saved(p, hour)()
  assert.equal(claimIdle(loaded, journal), balance.shifts.basket)
  assert.equal(loaded.game.coins, 0)
  assert.equal(loaded.game.sales, 0)
  const full = saved(loaded, hour)()
  assert.equal(claimIdle(full.loaded, full.journal), 0)
  assert.equal(full.loaded.game.coins, 0)
})

test('brief pauses and future saves grant nothing', () => {
  const profile = newShop()
  for (const elapsed of [-hour, 0, (balance.idle.minimumSeconds - 1) * 1000, hour / 4]) {
    const { journal, loaded } = saved(profile, elapsed)()
    assert.equal(claimIdle(loaded, journal), elapsed === hour / 4 ? balance.shifts.basket : 0)
  }
})

test('no extra harvest for a stale tab, a temporary import or a rejected save', () => {
  const profile = newShop()
  const reopen = saved(profile, hour)
  const first = reopen()
  const stale = reopen()
  const temporary = reopen()
  const blocked = reopen()
  temporary.journal.useTemporaryProfile()
  assert.equal(claimIdle(temporary.loaded, temporary.journal), 0)
  blocked.journal.save = () => false
  assert.equal(claimIdle(blocked.loaded, blocked.journal), 0)
  assert.deepEqual(blocked.loaded.snapshot(), profile.snapshot())
  assert.equal(claimIdle(first.loaded, first.journal), balance.shifts.basket)
  assert.equal(claimIdle(stale.loaded, stale.journal), 0)
  assert.equal(stale.journal.status, 'conflict')
  assert.deepEqual(stale.loaded.snapshot(), profile.snapshot())
  assert.deepEqual(reopen().loaded.snapshot(), first.loaded.snapshot())
})
