import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { shopCount } from '../src/campaign'
import { bloomSlots, decode, encode, encodeBloom, slots } from '../src/journal'
import { arrange } from '../src/layout'
import { Profile } from '../src/profile'
import { contents } from '../src/lb10/bouquet'
import { totalStars } from '../src/lb10/campaign'
import { campaign } from '../src/lb10/catalog'
import type { readPilot } from '../src/lb10/pilot-reader'
import { act, advance, type Action, type Run } from '../src/lb10/counter'
import { nextPart, planFor } from '../src/lb10/plan'
import { restoreBloom, type Bloom } from '../src/lb10/profile'
import { finishShift, startShift } from '../src/lb10/session'
import { importProfile, migrate, openBloom } from '../src/lb10/storage'

// Generated through the source games' normal actions and checked by their
// native readers. No dependency on another checkout or any live user profile.
const fixture = (id: string) => readFileSync('tests/fixtures/lb10/legacy-' + id + '.json', 'utf8').trim()
const pilot = ['little-bloom:campaign5:0', 'little-bloom:campaign5:1']
function store(records: Record<string, string>) {
  const values = new Map(Object.entries(records))
  const writes: string[] = []
  return {
    values,
    writes,
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => {
      writes.push(k)
      values.set(k, v)
    },
  }
}
function roundTrip(p: Bloom) {
  const copy = decode(encodeBloom(p), restoreBloom, true).value
  assert.deepEqual(copy, JSON.parse(JSON.stringify(p)))
  return copy
}
function use(r: Run, a: Action) {
  const result = act(r, a)
  assert.ok(result.ok, JSON.stringify([r.plan.id, r.elapsed, a, result]))
}
function finishOrder(r: Run) {
  const guest = r.guests.find((g) => !g.special)!
  const order = guest.orders[0]
  const b = order.bouquet
  if (!r.tray.stems.length) {
    for (const id of contents(b)) {
      const bucket = r.buckets.find((x) => x.id === id)!
      if (!bucket.stock) advance(r, bucket.left)
      use(r, { type: 'stem', id })
    }
    use(r, { type: 'paper', id: b.paper })
  }
  advance(r, r.tray.left)
  if (!r.tray.ribbon) {
    use(r, { type: 'ribbon', id: b.ribbon })
    advance(r, r.tray.left)
  }
  if (r.tray.charm !== b.charm) use(r, { type: 'charm', id: b.charm })
  use(r, { type: 'give', guest: guest.id, order: order.id })
}

test('E · v16 late shops pool all tills, preserve stars and migrate once without changing the source records', () => {
  for (const [id, location, cleared, stars, coins, sun] of [
    ['shops36-v16', 4, 36, 107, 11920, 36],
    ['shops58-v16', 8, 58, 164, 21154, 55],
  ] as const) {
    const text = fixture(id)
    const snapshot = JSON.parse(text).snapshot
    const source = decode(text, (data) => Profile.readSnapshot(data, arrange(false))).value
    assert.equal(source.location, location)
    assert.equal(source.completed, cleared)
    const indices = Array.from({ length: shopCount }, (_, i) => i)
    assert.equal(
      indices.reduce((n, i) => n + (source.gameAt(i)?.coins ?? 0), source.collected),
      coins,
    )
    assert.equal(
      indices.reduce((n, i) => n + source.stars(i), 0),
      stars,
    )
    assert.equal(source.sunshine, sun)
    const memory = store({ [slots[0]]: fixture('forest10-v16'), [slots[1]]: text })
    const first = openBloom(memory)
    assert.equal(first.migrated, true)
    assert.equal(first.journal.status, 'ok')
    assert.deepEqual(memory.writes, [])
    const p = first.profile
    assert.deepEqual(p.legacy, { source: 'classic', original: snapshot })
    assert.deepEqual([p.cleared, totalStars(p), p.coins, p.sun], [cleared, stars, coins, sun])
    assert.equal(p.wins, campaign.slice(0, cleared).flatMap((l) => l.shifts).length)
    assert.equal(p.attempts, p.wins)
    assert.deepEqual(importProfile(text), p)
    assert.deepEqual(migrate(snapshot), p)
    assert.deepEqual(snapshot, JSON.parse(text).snapshot)
    assert.ok(first.journal.save(p))
    const next = openBloom(memory)
    assert.equal(next.migrated, false)
    assert.deepEqual(next.profile, p)
    next.profile.coins++
    assert.ok(next.journal.save(next.profile))
    assert.equal(first.journal.save(p), false)
    assert.equal(first.journal.status, 'conflict')
    assert.equal(openBloom(memory).profile.coins, coins + 1)
    assert.deepEqual(memory.writes, [...bloomSlots])
    assert.equal(memory.getItem(slots[0]), fixture('forest10-v16'))
    assert.equal(memory.getItem(slots[1]), text)
  }
})

test('E · old three-day forest with pier access remains able to use the lake after the longer first chapter', () => {
  const text = fixture('pier-v14')
  const original = JSON.parse(text)
  assert.equal(original.version, 14)
  const p = roundTrip(importProfile(text))
  assert.equal(p.cleared, 26)
  assert.equal(planFor(p).shop, 'lake')
  assert.deepEqual([p.coins, p.sun], [635, 4])
  assert.deepEqual(p.legacy?.original, original.snapshot)
})

test('E · two occupied trays and a paid first part survive as source data, the next part resumes and pays once', () => {
  const text = fixture('forest10-v16')
  const raw = JSON.parse(text).snapshot
  const old = decode(text, (data) => Profile.readSnapshot(data, arrange(true))).value
  const { trays, run } = old.shifts.forest.state
  assert.deepEqual(
    trays.map((t) => t.packed),
    [
      [1, 1, 0],
      [1, 0, 0],
    ],
  )
  assert.equal(trays[0].wrapping, 1.25)
  assert.equal(run?.rounds.length, 1)
  assert.equal(run?.phase, 'playing')
  const memory = store({ [slots[0]]: text })
  const first = openBloom(memory)
  const p = first.profile
  assert.deepEqual([p.cleared, totalStars(p), p.coins, p.sun], [9, 27, 1483, 9])
  assert.equal(nextPart(p, 10), 1)
  const [morning, evening] = campaign[9].shifts
  assert.equal(p.marks[morning.id].paid, 0)
  assert.equal(p.marks[evening.id], undefined)
  assert.equal(p.run, undefined)
  assert.ok(startShift(p, planFor(p)))
  advance(p.run!, 1000)
  assert.equal(finishShift(p), undefined)
  assert.equal(p.coins, 1483)
  delete p.run
  assert.ok(startShift(p, planFor(p)))
  const current = p.run as Run | undefined
  assert.ok(current)
  const target = current.guests[0].orders[0].bouquet
  for (const id of contents(target)) use(current, { type: 'stem', id })
  use(current, { type: 'paper', id: target.paper })
  advance(current, current.tray.left / 2)
  assert.ok(first.journal.save(p))
  const { profile: resumed, journal } = openBloom(memory)
  assert.equal(resumed.run?.plan.id, evening.id)
  assert.deepEqual(resumed.run?.tray, current.tray)
  assert.deepEqual(resumed.legacy?.original, raw)
  while (resumed.run!.status === 'playing') finishOrder(resumed.run!)
  assert.equal(resumed.run!.status, 'won')
  assert.ok(journal.save(resumed))
  const result = openBloom(memory)
  const payout = finishShift(result.profile)!
  assert.ok(payout.firstLevel)
  assert.equal(payout.base + payout.bonus, evening.firstWinTargetCoins)
  assert.equal(result.profile.coins, 1483 + payout.coins)
  assert.equal(result.profile.cleared, 10)
  assert.equal(result.profile.marks[morning.id].paid, 0)
  assert.ok(result.journal.save(result.profile))
  const after = openBloom(memory).profile
  assert.equal(finishShift(after), undefined)
  assert.equal(after.coins, result.profile.coins)
  assert.equal(after.sun, result.profile.sun)
  assert.deepEqual(after.legacy?.original, raw)
  assert.equal(memory.getItem(slots[0]), text)
})

test('E · pilot v1 keeps the original mid-order and all five shops even when 125 best scores map to 75', () => {
  const mid = fixture('pilot28'),
    last = fixture('pilot125')
  const pending = JSON.parse(mid).profile
  assert.equal(pending.run.level, 4)
  assert.deepEqual(pending.run.trays[0].stems, [0])
  for (const [records, expected, cleared, coins, sun, stars] of [
    [{ [pilot[0]]: mid }, mid, 28, 9567, 29, 84],
    [{ [pilot[0]]: mid, [pilot[1]]: '{' }, mid, 28, 9567, 29, 84],
    [{ [pilot[0]]: mid, [pilot[1]]: last }, last, 75, 51769, 126, 225],
  ] as const) {
    const memory = store(records)
    const { profile: p, journal, migrated } = openBloom(memory)
    assert.ok(migrated)
    assert.deepEqual([p.cleared, p.coins, p.sun, totalStars(p)], [cleared, coins, sun, stars])
    assert.deepEqual(p.legacy, { source: 'campaign5', original: JSON.parse(expected).profile })
    assert.deepEqual(memory.writes, [])
    assert.ok(journal.save(p))
    const next = openBloom(memory)
    assert.equal(next.migrated, false)
    assert.deepEqual(next.profile, p)
    assert.deepEqual(memory.writes, [bloomSlots[0]])
    for (const [key, input] of Object.entries(records)) assert.equal(memory.getItem(key), input)
  }
})

test('E · malformed source records, broken receipts and unknown versions are protected from default saves', () => {
  const old = fixture('forest10-v16')
  const corrupt = JSON.parse(old).snapshot
  corrupt.forest.coins++
  const impossible = JSON.parse(old).snapshot
  impossible.shifts.forest.trays[1].arrangement.order = [2]
  const badPilot = JSON.parse(fixture('pilot28'))
  badPilot.profile.shops[0].best[1] = 4
  const badCurrent = importProfile(old)
  badCurrent.coins = -1
  const damaged: Record<string, string>[] = [
    { [slots[0]]: '{' },
    { [slots[0]]: encode(corrupt) },
    { [slots[0]]: encode(impossible) },
    { [pilot[0]]: JSON.stringify(badPilot) },
    { [pilot[1]]: fixture('pilot28') },
    { [slots[0]]: old, [bloomSlots[0]]: encodeBloom(badCurrent) },
  ]
  for (const records of damaged) {
    const memory = store(records)
    const { journal, migrated, profile } = openBloom(memory)
    assert.equal(migrated, false)
    assert.equal(journal.status, 'corrupt')
    assert.equal(journal.save(profile), false)
    assert.deepEqual(memory.writes, [])
  }
  const future = JSON.stringify({ ...JSON.parse(old), version: 999 })
  for (const key of [slots[0], bloomSlots[1]]) {
    const memory = store({ [key]: future })
    const { journal, profile } = openBloom(memory)
    assert.equal(journal.status, 'newer')
    assert.equal(journal.save(profile, true), false)
    assert.deepEqual(memory.writes, [])
  }
  const invalid = encode(corrupt)
  const fallback = store({ [slots[0]]: old, [slots[1]]: invalid })
  const result = openBloom(fallback)
  assert.equal(result.journal.status, 'recovered')
  assert.equal(result.profile.cleared, 9)
  assert.ok(result.journal.save(result.profile))
  assert.equal(fallback.getItem(slots[1]), invalid)
  assert.deepEqual(fallback.writes, [bloomSlots[0]])
})

test('Pilot files preserve partial chapters, all upgrades and the original research ledger', () => {
  for (const [name, cleared, part, coins, sun] of [
    ['pilot10-garden', 9, 1, 1553, 9],
    ['pilot50-part3', 49, 2, 3692, 49],
    ['pilot125-garden', 75, 0, 53589, 125],
  ] as const) {
    const text = fixture(name)
    const source = JSON.parse(text)
    const p = roundTrip(importProfile(text))
    assert.deepEqual([p.cleared, p.coins, p.sun], [cleared, coins, sun])
    assert.deepEqual(p.legacy, { source: 'campaign5', original: source.profile })
    if (part) {
      assert.equal(nextPart(p, cleared + 1), part)
      assert.equal(planFor(p).part, part)
      for (const s of campaign[cleared].shifts.slice(0, part)) assert.equal(p.marks[s.id].paid, 0)
    }
    const memory = store({ [pilot[source.seq % 2]]: text })
    assert.deepEqual(openBloom(memory).profile, p)
    assert.deepEqual(memory.writes, [])
  }
})

test('Pilot refund for a retired second forest tray appears once and the old receipt remains intact', () => {
  const entry = JSON.parse(fixture('pilot28'))
  const forest = entry.profile.shops[0]
  forest.coins -= 25
  forest.owned.push('tray2')
  const original = JSON.stringify(entry)
  const memory = store({ [pilot[0]]: original })
  const { profile, journal } = openBloom(memory)
  assert.equal(profile.coins, 9567)
  assert.deepEqual(profile.legacy?.original, entry.profile)
  assert.deepEqual(importProfile(original), profile)
  assert.ok(journal.save(profile))
  assert.equal(openBloom(memory).profile.coins, 9567)
  assert.equal(importProfile(encodeBloom(profile)).coins, 9567)
  assert.equal(memory.getItem(pilot[0]), original)
})

test('Pilot validation checks progress, clocks, trays, orders, stock, upgrades, garden and active visits', () => {
  type Pilot = ReturnType<typeof readPilot>['profile']
  const changes: Array<(p: Pilot) => void> = [
    (p) => (p.attempts = -1),
    (p) => (p.location = 4),
    (p) => p.shops[0].best.push(1),
    (p) => (p.shops[4].coins = 1),
    (p) => p.shops[4].best.push(1),
    (p) => (p.shops[1].stock[0] = 20),
    (p) => (p.shops[0].owned = ['basket1', 'basket1']),
    (p) => (p.sunMs = 60001),
    (p) => p.plots.push(null),
    (p) => p.known.push('unknown'),
    (p) => p.crystals++,
    (p) => (p.run!.visit = { id: 'bad', kind: 'coral', step: 0 }),
    (p) => (p.run!.trays[0].stems = [4]),
    (p) => (p.run!.combo = -1),
    (p) => (p.run!.boat.loaded = 20),
    (p) => (p.run!.used.fake = 1),
    (p) => (p.run!.seats[0].arrival = -1),
    (p) => (p.run!.seats[0].order = 999),
    (p) => p.run!.wrapQueue.push(0),
    (p) => (p.run!.checkpoint.supply.dew = 4),
    (p) => (p.result = { level: 1, rows: [], bonus: 0, extra: 0, stars: 1 }),
  ]
  const valid = fixture('pilot28')
  for (const modify of changes) {
    const row = JSON.parse(valid)
    modify(row.profile)
    const invalid = JSON.stringify(row)
    assert.throws(() => importProfile(invalid), String(modify))
    const memory = store({ [pilot[0]]: invalid })
    const { profile, journal } = openBloom(memory)
    assert.equal(journal.status, 'corrupt')
    assert.equal(journal.save(profile), false)
    assert.deepEqual(memory.writes, [])
  }
})
