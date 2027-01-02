import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { bloomSlots, bloomVersion, encodeBloom, fileLimit, slots } from '../src/journal'
import { config } from '../src/lb10/catalog'
import { through } from '../src/lb10/fixtures'
import { freePlan } from '../src/lb10/free'
import { createRun } from '../src/lb10/counter'
import { plant, recipeFor, unlockBase } from '../src/lb10/garden'
import { equipUnlocked } from '../src/lb10/equipment'
import { fresh, restoreBloom, type Bloom } from '../src/lb10/profile'
import { importProfile, openBloom } from '../src/lb10/storage'
import { forInvalidProfiles, memory, opening, stamp, won } from './lb10-save-cases'

const fixture = (id: string) => readFileSync('tests/fixtures/lb10/legacy-' + id + '.json', 'utf8').trim()
const pilot = 'little-bloom:campaign5:0'
const spare = 'little-bloom:campaign5:1'
const [a, b] = bloomSlots

const damage: Record<string, string> = {
  G1: 'missing garden wish list',
  G2: 'locked non-base colour in a dormant bed',
  G3: 'unknown wishes',
  G4: 'impossible gift pot',
  S1: 'skipped morning of a two-part level',
  S2: 'future order exceeds the budget',
  S3: 'negative sales multiplier',
  S4: 'story run relabelled as free',
  S5: 'wrong shop',
  S6: 'unknown visitor',
  S7: 'locked booster',
  S8: 'different target revenue',
  S9: 'different free day ID',
  P1: 'invalid booster artwork key',
  P2: 'malformed reward flags',
  P3: 'receipt inconsistent with campaign records',
  P4: 'uncredited doubled payment',
  P5: 'story receipt relabelled as free',
  B1: 'reused recipe number',
  B2: 'rank-locked supplies in a new draft',
  B3: 'draft edits a missing recipe',
  B4: 'early finale draft',
  M1: 'mail date outside the civil calendar',
  M2: 'invalid ad reset date',
  J1: 'exhausted attempt counter',
  J2: 'unsafe wallet increment',
}

forInvalidProfiles((id, source, edit) => {
  test('Save ' + id + ' · ' + damage[id], () => {
    const clean = encodeBloom(source(), 1, stamp)
    const p = importProfile(clean)
    edit(p)
    // All corrupt records are syntactically valid and have correct checksums.
    const broken = encodeBloom(p, 2, stamp + 1)
    assert.throws(() => importProfile(broken))
    const only = memory({ [a]: broken })
    const first = openBloom(only)
    assert.equal(first.journal.status, 'corrupt')
    assert.equal(first.journal.save(first.profile), false)
    assert.equal(only.getItem(a), broken)
    assert.equal(only.getItem(b), null)
    const pair = memory({ [a]: clean, [b]: broken })
    const recovered = openBloom(pair)
    assert.equal(recovered.journal.status, 'recovered')
    assert.deepEqual(recovered.profile, importProfile(clean))
    assert.ok(recovered.journal.save(recovered.profile))
    assert.equal(pair.getItem(a), clean)
    assert.equal(openBloom(pair).journal.status, 'ok')
    const original = new Map(pair.values)
    assert.equal(recovered.journal.save(p), false)
    assert.deepEqual(pair.values, original)
  })
})

test('Save · never overwrite a future version, including large and nested headers', () => {
  const future = bloomVersion + 1
  const headers = [
    JSON.stringify({ version: future }),
    JSON.stringify({ version: future, large: 'x'.repeat(fileLimit) }),
    JSON.stringify({ version: future, large: 'Ф'.repeat(fileLimit / 2) }),
    encodeBloom({ ...fresh(), version: future }),
  ]
  for (const record of headers) {
    for (const key of [a, b]) {
      const store = memory({ [key]: record, [key === a ? b : a]: encodeBloom(through(21)) })
      const before = new Map(store.values)
      const { journal, profile } = openBloom(store)
      assert.equal(journal.status, 'newer')
      assert.equal(profile.cleared, 21)
      assert.equal(journal.save(profile, true), false)
      assert.equal(journal.useTemporaryProfile(), false)
      assert.deepEqual(store.values, before)
    }
    assert.throws(() => importProfile(record))
  }
})

test('Save · revision wins, then timestamp, and overflow preserves both records', () => {
  const early = encodeBloom(through(10), 5, stamp)
  const late = encodeBloom(through(12), 5, stamp + 5)
  for (const [left, right] of [
    [early, late],
    [late, early],
  ]) {
    const store = memory({ [a]: left, [b]: right })
    const { profile, journal } = openBloom(store)
    assert.equal(profile.cleared, 12)
    assert.equal(journal.savedAt, stamp + 5)
    assert.equal(journal.load(restoreBloom)?.cleared, 12)
    assert.ok(journal.save(profile))
    assert.equal(store.getItem(left === late ? a : b), late)
    assert.equal(JSON.parse(store.getItem(left === late ? b : a)!).revision, 6)
  }
  const store = memory({ [a]: encodeBloom(fresh(), Number.MAX_SAFE_INTEGER - 1, stamp - 1), [b]: late })
  const { journal, profile } = openBloom(store)
  assert.equal(profile.cleared, 0)
  profile.coins = 12
  assert.ok(journal.save(profile))
  assert.equal(JSON.parse(store.getItem(b)!).revision, Number.MAX_SAFE_INTEGER)
  const original = new Map(store.values)
  profile.coins++
  assert.equal(journal.save(profile), false)
  assert.equal(journal.status, 'unavailable')
  assert.deepEqual(store.values, original)
  assert.equal(openBloom(store).profile.coins, 12)
})

test('Save · serialization and quota failures keep a playable checkpoint and allow retry', () => {
  const store = memory()
  const { journal, profile } = openBloom(store)
  assert.ok(journal.save(profile))
  profile.coins = 1
  assert.ok(journal.save(profile))
  const before = new Map(store.values)
  for (const bad of [
    { ...profile, garden: undefined },
    { ...profile, coins: NaN },
    { ...profile, coins: BigInt(1) },
    { ...profile, large: 'x'.repeat(fileLimit) },
    { ...profile, version: bloomVersion + 1 },
  ]) {
    assert.equal(journal.save(bad), false)
    assert.deepEqual(store.values, before)
  }
  const write = store.setItem
  store.setItem = () => {
    throw Error('QuotaExceeded')
  }
  assert.equal(journal.save(profile), false)
  assert.deepEqual(store.values, before)
  assert.equal(openBloom(store).profile.coins, 1)
  store.setItem = write
  profile.coins++
  assert.ok(journal.save(profile))
  assert.equal(openBloom(store).profile.coins, 2)
})

test('Save · concurrent updates defeat stale replacement even after an explicit reset', () => {
  const store = memory({ [a]: '{' })
  const stale = openBloom(store)
  const winner = openBloom(store)
  assert.equal(stale.journal.status, 'corrupt')
  assert.ok(winner.journal.save(through(28), true))
  assert.equal(stale.journal.save(fresh(), true), false)
  assert.equal(stale.journal.status, 'conflict')
  assert.equal(openBloom(store).profile.cleared, 28)
})

test('Save · inaccessible legacy keys never authorize a blank replacement', () => {
  for (const [key, hit] of [
    [slots[0], 1],
    [slots[0], 2],
    [slots[1], 1],
    [pilot, 1],
    [spare, 1],
  ] as const) {
    const store = memory(
      key === slots[0] && hit === 2 ? { [key]: fixture('forest10-v16') } : { [pilot]: fixture('pilot28') },
    )
    const before = new Map(store.values)
    const read = store.getItem
    let reads = 0
    store.getItem = (k: string) => {
      if (k === key && ++reads === hit) throw Error('Read failed')
      return read(k)
    }
    const { journal, profile } = openBloom(store)
    store.getItem = read
    assert.equal(journal.status, 'unavailable')
    assert.equal(journal.save(profile, true), false)
    assert.deepEqual(store.values, before)
    assert.ok(openBloom(store).migrated)
  }
})

test('Save · mixed origins preserve both originals, including a pilot with one damaged copy', () => {
  const classic = fixture('forest10-v16'),
    candidate = fixture('pilot28')
  const store = memory({ [slots[0]]: classic, [pilot]: candidate })
  const classicFirst = openBloom(store)
  assert.equal(classicFirst.profile.legacy?.source, 'classic')
  assert.ok(classicFirst.journal.save(classicFirst.profile))
  assert.equal(store.getItem(slots[0]), classic)
  assert.equal(store.getItem(pilot), candidate)
  const fallback = memory({ [pilot]: candidate, [spare]: '{' })
  const recovered = openBloom(fallback)
  assert.equal(recovered.journal.status, 'recovered')
  assert.equal(recovered.profile.cleared, 28)
  assert.ok(recovered.journal.save(recovered.profile))
  assert.equal(fallback.getItem(pilot), candidate)
  assert.equal(fallback.getItem(spare), '{')
  const future = memory({ [pilot]: candidate, [spare]: JSON.stringify({ profile: { version: 2 } }) })
  const guarded = openBloom(future)
  assert.equal(guarded.journal.status, 'newer')
  assert.equal(guarded.journal.save(guarded.profile, true), false)
  assert.equal(future.getItem(a), null)
  const extreme = JSON.parse(candidate)
  extreme.seq++
  extreme.profile.sun = Number.MAX_SAFE_INTEGER
  const poorConversion = memory({ [pilot]: candidate, [spare]: JSON.stringify(extreme) })
  const backup = openBloom(poorConversion)
  assert.equal(backup.journal.status, 'recovered')
  assert.equal(backup.profile.cleared, 28)
  assert.equal(backup.profile.sun, recovered.profile.sun)
})

test('Save · preview v17 groups upgrade without masking missing fields in current saves', () => {
  const versions: (keyof Bloom)[][] = [
    ['pavilion', 'mail', 'ads', 'giftDeferred', 'friends', 'boosters', 'boosterChoices'],
    ['pavilion', 'mail', 'ads', 'giftDeferred'],
    ['pavilion'],
  ]
  for (const [i, absent] of versions.entries()) {
    const source: Partial<Bloom> = i === 0 ? through(20) : i === 1 ? won(4) : opening(15)
    for (const key of absent) delete source[key]
    delete source.garden!.lastEnergy
    // Both the targets and the counters arrived after this preview.
    if (source.payout) {
      delete source.payout.targets
      delete source.payout.actual
    }
    const original = structuredClone(source)
    const p = restoreBloom(source)
    assert.deepEqual(source, original)
    assert.equal(p.cleared, source.cleared)
    assert.ok(p.pavilion && p.mail && p.friends && p.ads && p.boosters)
    const text = encodeBloom(source)
    const store = memory({ [a]: text })
    const { profile, journal } = openBloom(store)
    assert.equal(journal.status, 'ok')
    assert.deepEqual(profile, importProfile(text))
    assert.ok(journal.save(profile))
    assert.equal(store.getItem(a), text)
    assert.deepEqual(openBloom(store).profile, profile)
  }
  for (const key of [
    'mail',
    'ads',
    'friends',
    'boosters',
    'boosterChoices',
    'garden',
    'gear',
    'marks',
    'display',
  ])
    assert.throws(() => importProfile(encodeBloom({ ...fresh(), [key]: undefined })), key)
  const late = through(75)
  late.reputation = 1
  assert.throws(() => importProfile(encodeBloom({ ...late, pavilion: undefined })))
})

test('Save · reject each invalid field of a paid receipt independently', () => {
  const p = won(7)
  const receipt = p.payout!
  assert.ok(receipt.booster)
  const unchanged = encodeBloom(p)
  for (const changes of [
    { targets: undefined, actual: receipt.actual },
    { actual: [] },
    { actual: [-1] },
    { actual: [0, 0, 0] },
    { goalA: 'no' },
    { goalB: 0 },
    { firstLevel: 123 },
    { firstShift: 0 },
    { success: false },
    { signatures: -1 },
    { reputation: -1 },
    { ripe: ['unknown'] },
    { discovered: null },
    { booster: { ...receipt.booster, key: 'unknown' } },
    { booster: { ...receipt.booster, count: 99 } },
    { booster: { ...receipt.booster, at: 1 } },
    { level: 6 },
    { part: 1 },
    { shop: 'own' },
    { coins: receipt.coins + 1 },
    { base: receipt.base + 1 },
    { chest: -1 },
    { extra: -1 },
    { rewards: [...receipt.rewards, { kind: 'unknown', amount: 3 }] },
    { rewards: [] },
    { doubled: 1 },
    { targets: [{ kind: 'absent', value: 1 }] },
    { freeDay: 1 },
    { gardenEnergy: -1 },
    { gardenEnergy: '4' },
    { post: [{ kind: 'booster', id: 'unknown', amount: 1 }] },
    { post: [{ kind: 'decor', id: 'unknown', amount: 1 }] },
    { post: [{ kind: 'unknown', amount: 1 }] },
  ]) {
    const changed = { ...p, payout: { ...receipt, ...changes } }
    assert.throws(() => importProfile(encodeBloom(changed)), JSON.stringify(changes))
  }
  assert.equal(encodeBloom(p, 1, stamp), encodeBloom(importProfile(unchanged), 1, stamp))
  receipt.gardenEnergy = 100.25
  receipt.post = [
    { kind: 'coins', amount: config.mail.taskCoins[0] },
    { kind: 'sun', amount: config.mail.taskSun },
    { kind: 'stamp', amount: 1 },
    { kind: 'booster', amount: 1, id: 'clock' },
    { kind: 'decor', amount: 1, id: config.mail.parcels[0] },
    { kind: 'thanks', amount: 1 },
  ]
  assert.deepEqual(importProfile(encodeBloom(p)).payout, receipt)
})

test('Save · a new base pigment must preserve the ongoing discovery duration', () => {
  const p = through(49)
  assert.equal(plant(p, 'daisy.pink'), 'planted')
  const s = p.garden.pots[0]
  assert.equal(s.discovery, true)
  const duration = s.duration
  // Peonies bring a base pink at level 51, before the second growth tick.
  const next = through(50)
  next.garden = p.garden
  unlockBase(next)
  equipUnlocked(next)
  assert.equal(recipeFor(next, s.id).type, 'transfer')
  assert.equal(importProfile(encodeBloom(next)).garden.pots[0].duration, duration)
  for (const changes of [{ duration: 1 }, { discovery: false }, { spent: config.rules.maxSpeedCost + 1 }]) {
    const bad = structuredClone(next)
    Object.assign(bad.garden.pots[0], changes)
    assert.throws(() => importProfile(encodeBloom(bad)))
  }
})

test('Save · reject future non-integral goals and dangling signatures before a sale', () => {
  const p = opening()
  p.run!.plan.goals[0].value = 0.25
  assert.throws(() => importProfile(encodeBloom(p)))
  const normal = opening()
  normal.run!.plan.guests.at(-1)!.orders[0].signature = 'bouquet-1'
  assert.throws(() => importProfile(encodeBloom(normal)))
  for (const shop of ['forest', 'lake', 'east', 'own'] as const) {
    const owner = through(75)
    owner.run = createRun(freePlan(owner, shop, 2), ++owner.attempts)
    assert.ok(importProfile(encodeBloom(owner)).run)
    const order = owner.run.plan.guests.at(-1)!.orders[0]
    order.price++
    assert.throws(() => importProfile(encodeBloom(owner)))
  }
})

test('Save · reject changed gift growth, locked wishes and invalid timestamps independently', () => {
  const p = through(20)
  assert.equal(plant(p, 'daisy.yellow'), 'planted')
  for (const invalid of [
    { duration: 500 },
    { discovery: true },
    { spent: config.rules.maxSpeedCost + 1 },
    { left: 20 },
  ]) {
    const bad = structuredClone(p)
    Object.assign(bad.garden.pots[0], invalid)
    assert.throws(() => importProfile(encodeBloom(bad)))
  }
  for (const wishes of [['unknown'], ['daisy.yellow', 'daisy.yellow'], ['lily.sky'], ['daisy.white']]) {
    const bad = structuredClone(p)
    bad.garden.wishes = wishes
    assert.throws(() => importProfile(encodeBloom(bad)))
  }
  p.ads.rewardAt = Number.MAX_SAFE_INTEGER
  assert.throws(() => importProfile(encodeBloom(p)))
})
