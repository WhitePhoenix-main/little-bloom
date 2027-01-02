import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  bloomSlots,
  bloomVersion,
  decode,
  encode,
  encodeBloom,
  fileLimit,
  Journal,
  slots,
} from '../src/journal'
import { arrange } from '../src/layout'
import { Profile } from '../src/profile'
import { basketOffer, expandBasket } from '../src/purchases'
import { shops } from '../src/catalogue'
import { totalStars } from '../src/lb10/campaign'
import { campaign } from '../src/lb10/catalog'
import { advance } from '../src/lb10/counter'
import { freePlan } from '../src/lb10/free'
import { freeEvents } from '../src/lb10/order'
import { pavilionOpen } from '../src/lb10/pavilion'
import { planFor } from '../src/lb10/plan'
import { finishShift, startShift } from '../src/lb10/session'
import { importProfile, openBloom, LegacySizeError, legacyLimit, migrate } from '../src/lb10/storage'
import { LegacyProfile } from './legacy-profile'
import { serve } from './lb10-pace'
const layout = arrange(false)
const source = (name: string) => readFileSync('tests/fixtures/lb10/' + name + '.json', 'utf8').trim()
const early = (name: string) => source('early/v' + name)
function disk(values: Record<string, string>) {
  const files = new Map(Object.entries(values))
  const store = {
    getItem: (key: string) => files.get(key) ?? null,
    setItem: (key: string, text: string) => {
      files.set(key, text)
    },
  }
  return { files, store }
}
type Case = [
  label: string,
  text: string,
  version: number | 'pilot',
  cleared: number,
  coins: number,
  sun: number,
  level: string,
]
function cases(): Case[] {
  const rows: Case[] = []
  for (const [name, coins, sun] of [
    ['1', 421, 2],
    ['2', 421, 2],
    ['2-spent', 1133, 0],
    ['3', 421, 8],
    ['4', 421, 8],
    ['5', 421, 7],
    ['5-spent', 3983, 0],
    ['6', 421, 13],
    ['7', 421, 17],
    ['8', 421, 20],
    ['8-active', 1237, 19],
  ] as const) {
    rows.push(['0.11 v' + name, early(name), Number(name[0]), 25, coins, sun, 'L26-S1'])
  }
  // Rewritten with the original ce338c9 writer. New shifts and a welcome
  // gift could change the version without retiring any earned rewards.
  for (const [name, coins, sun] of [
    ['2-pier', 421, 2],
    ['2-rewritten', 421, 2],
    ['2-rewritten-spent', 1133, 0],
    ['11-mail', 3983, 0],
    ['15-festival', 426, 21],
  ] as const) {
    rows.push(['ce338c9 v' + name, early(name), Number(name.split('-')[0]), 25, coins, sun, 'L26-S1'])
  }
  // Actual automatic desk switches in 03a38b2 and ce338c9. Only a
  // completed sale earns a new cleared level beyond the inherited pier.
  rows.push(['03a38b2 resumed trail', early('9-resumed'), 9, 25, 1133, 0, 'L26-S1'])
  rows.push(['ce338c9 resumed festival', early('11-festival'), 11, 25, 1237, 19, 'L26-S1'])
  rows.push(['ce338c9 first trail sale', early('14-trail'), 14, 26, 539, 3, 'L27-S1'])
  rows.push(['ce338c9 first festival sale', early('14-festival'), 14, 26, 1611, 19, 'L27-S1'])
  // The writer also used version 2 for the first two shops with no trail.
  const town = new LegacyProfile(layout)
  rows.push(['classic v2', encode(town.snapshot()), 2, 0, 0, 0, 'L01-S1'])
  const pier = JSON.parse(early('1')).snapshot
  pier.campaign = { selected: null, outlets: shops.map(() => null) }
  rows.push(['classic v9', encode(pier), 9, 25, 421, 2, 'L26-S1'])
  assert.ok(town.shift.prepare())
  rows.push(['classic v11', encode(town.snapshot()), 11, 0, 0, 0, 'L01-S1'])
  assert.ok(town.claimWelcome())
  rows.push(['classic v15', encode(town.snapshot()), 15, 0, 5, 1, 'L01-S1'])
  // Use the short three-customer shift, a basket upgrade, and a claimed
  // award to exercise the old writers. The v10–13 layouts predate trays.
  const first = new LegacyProfile(layout)
  assert.ok(first.game.plant(0))
  for (let i = 0; i < 200 && !first.shift.state.stock[0]; i++) first.tick(0.5)
  function oldLayout(p: LegacyProfile) {
    const saved = p.snapshot()
    Reflect.deleteProperty(saved.shifts.forest, 'trays')
    Reflect.deleteProperty(saved.shifts.lake, 'trays')
    delete saved.shifts.forest.shortIntro
    return saved
  }
  const short = oldLayout(first)
  short.shifts.forest.tickets.splice(2)
  const original = LegacyProfile.restore(short, layout)
  for (let i = 0; i < 600 && !original.shift.done; i++) {
    original.tick(0.5)
    for (const t of [...original.shift.state.tickets]) {
      original.shift.pack(original.game, t)
      original.shift.serve(original.game, t, original.tipBoost)
    }
  }
  assert.ok(original.shift.done)
  rows.push(['classic v10', encode(oldLayout(original)), 10, 1, 52, 1, 'L02-S1'])
  assert.ok(expandBasket(original.game, basketOffer(original.game)!.cost))
  rows.push(['classic v12', encode(oldLayout(original)), 12, 1, 27, 1, 'L02-S1'])
  assert.ok(original.collectAward('bouquets'))
  rows.push(['classic v13', encode(oldLayout(original)), 13, 1, 27, 2, 'L02-S1'])
  for (const [file, version, level, coins, sun, id] of [
    ['pier-v14', 14, 26, 635, 4, 'L27-S1'],
    ['forest10-v16', 16, 9, 1483, 9, 'L10-S2'],
    ['shops36-v16', 16, 36, 11920, 36, 'L37-S1'],
    ['shops58-v16', 16, 58, 21154, 55, 'L59-S1'],
    ['pilot10-garden', 'pilot', 9, 1553, 9, 'L10-S2'],
    ['pilot28', 'pilot', 28, 9567, 29, 'L29-S1'],
    ['pilot50-part3', 'pilot', 49, 3692, 49, 'L50-S3'],
    ['pilot125', 'pilot', 75, 51769, 126, 'L75-S1'],
    ['pilot125-garden', 'pilot', 75, 53589, 125, 'L75-S1'],
  ] as const)
    rows.push([file, source('legacy-' + file), version, level, coins, sun, id])
  return rows
}
for (const [label, text, version, cleared, coins, sun, next] of cases()) {
  test('P8 · historical continuation through level 75 · ' + label, (t) => {
    const old = JSON.parse(text)
    const key = version === 'pilot' ? 'little-bloom:campaign5:' + (old.seq % 2) : slots[1]
    assert.equal(old.version ?? 'pilot', version)
    const source = version === 'pilot' ? old.profile : old.snapshot
    const { files, store } = disk({ [key]: text })
    let restored = openBloom(store)
    assert.equal(restored.migrated, true)
    assert.equal(restored.journal.status, 'ok')
    let p = restored.profile
    assert.deepEqual(p, importProfile(text))
    assert.deepEqual(p.legacy?.original, source)
    assert.deepEqual([p.cleared, p.coins, p.sun, planFor(p).id], [cleared, coins, sun, next])
    assert.equal(files.size, 1)
    let saves = 0,
      bytes = 0
    function reload() {
      assert.ok(restored.journal.save(p))
      saves++
      const result = openBloom(store)
      assert.equal(result.migrated, false)
      assert.equal(result.journal.status, 'ok')
      assert.deepEqual(result.profile, JSON.parse(JSON.stringify(p)))
      assert.equal(store.getItem(key), text)
      assert.deepEqual(result.profile.legacy?.original, source)
      bytes = Math.max(bytes, Buffer.byteLength(encodeBloom(p)))
      restored = result
      p = result.profile
    }
    reload()
    let shifts = 0,
      oldShifts = 0
    const available = new Set<number>()
    for (const level of campaign)
      for (const [part, shift] of level.shifts.entries()) {
        const plan = planFor(p, level.level, part)
        assert.equal(plan.id, shift.id)
        assert.ok(plan.buckets.every((b) => p.garden.known.includes(b.id)))
        available.add(plan.level)
        if (p.marks[plan.id]) {
          // Replays must be launchable without first returning to a later shop.
          assert.ok(startShift({ ...p }, plan))
          oldShifts++
          continue
        }
        const first = shifts === 0
        if (first) assert.equal(plan.id, next)
        assert.deepEqual([plan.level, plan.part], [p.cleared + 1, part])
        assert.ok(startShift(p, plan))
        const checkpoint = first || plan.level % 25 === 0
        if (checkpoint) {
          advance(p.run!, 0.125)
          reload()
          assert.equal(p.run!.plan.id, plan.id)
          assert.equal(p.run!.elapsed, 0.125)
        }
        serve(p.run!, 0.75)
        assert.equal(p.run!.status, 'won')
        if (first) reload()
        const result = finishShift(p)
        assert.ok(result?.success)
        assert.equal(finishShift(p), undefined)
        shifts++
        if (checkpoint) {
          reload()
          assert.equal(finishShift(p), undefined)
        }
      }
    assert.equal(available.size, 75)
    assert.equal(oldShifts + shifts, 144)
    assert.ok(pavilionOpen(p))
    assert.equal(p.cleared, 75)
    assert.ok(totalStars(p) >= 75)
    if (!shifts) {
      // A completed 125-level pilot already covers every story shift.
      assert.ok(startShift(p, planFor(p)))
      reload()
      serve(p.run!, 0.75)
      assert.ok(finishShift(p)?.success)
      reload()
    }
    assert.ok(startShift(p, freePlan(p, 'own', 0)))
    advance(p.run!, 0.125)
    reload()
    serve(p.run!, 0.75)
    assert.ok(finishShift(p)?.success)
    reload()
    assert.ok(bloomSlots.every((k) => files.has(k)))
    assert.equal(p.friends.freeDays, 1)
    assert.ok(bytes < fileLimit)
    assert.deepEqual(importProfile(encodeBloom(p)).legacy?.original, source)
    t.diagnostic(JSON.stringify({ oldShifts, shifts, saves, bytes }))
  })
}

// Issue test envelopes from the historic v1 test recipe. This exercises the
// reader after integrity checks, including invalid but complete snapshots.
function issue(version: number, snapshot: unknown, revision = 1, savedAt = 1712345678901) {
  const body = { version, revision, savedAt, snapshot }
  const text = JSON.stringify(body)
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return JSON.stringify({ ...body, checksum: (hash >>> 0).toString(16) })
}

function quarantine(text: string) {
  assert.throws(() => importProfile(text))
  const { store, files } = disk({ [slots[0]]: text })
  const result = openBloom(store)
  assert.equal(result.migrated, false)
  assert.equal(result.journal.status, 'corrupt')
  assert.equal(result.journal.save(result.profile), false)
  assert.equal(result.journal.useTemporaryProfile(), false)
  assert.deepEqual([...files], [[slots[0], text]])
}

test('retired areas · archive privileges apply only to the same verified locations', () => {
  const trail = JSON.parse(early('9-resumed')).snapshot
  const first = JSON.parse(early('14-trail')).snapshot
  const late = JSON.parse(early('14-festival')).snapshot
  assert.equal(first.campaign.selected, 0)
  assert.equal(late.campaign.selected, 6)
  // The contemporary reader must keep the original shop locks.
  assert.throws(() => Profile.readSnapshot(structuredClone(first), layout), /Shop locked/)
  assert.throws(() => Profile.readSnapshot(structuredClone(late), layout), /Shop locked/)
  for (const [v, s] of [
    [9, { ...trail, trail: null, claimed: 0 }],
    [14, { ...first, campaign: late.campaign }],
    [14, { ...late, festival: null }],
  ] as const) {
    const text = issue(v, s)
    assert.throws(() => importProfile(text), /Shop locked/)
    quarantine(text)
  }
  quarantine(issue(9, { ...trail, trail: { ...trail.trail, active: true } }))
  quarantine(issue(14, { ...late, mail: null }))
  const original = early('14-festival')
  const { store } = disk({ [slots[0]]: original })
  const loaded = openBloom(store)
  assert.ok(loaded.journal.save(loaded.profile))
  const backup = encodeBloom(loaded.profile)
  const edited = importProfile(backup)
  edited.legacy!.original = null
  const reopened = openBloom(store)
  assert.equal(reopened.migrated, false)
  assert.deepEqual(reopened.profile.legacy?.original, late)
  assert.deepEqual(importProfile(backup), reopened.profile)
  assert.equal(store.getItem(slots[0]), original)
})

test('retired areas · v2 needs its original shop, timing and reward fields', () => {
  const trail = JSON.parse(early('2')).snapshot
  for (const key of ['active', 'goals', 'dewMode', 'sunLeft', 'claimed', 'lake', 'forest']) {
    const incomplete = { ...trail }
    delete incomplete[key]
    quarantine(issue(2, incomplete))
  }
  for (const extra of [
    { trail: false },
    { trail: 0 },
    { campaign: null },
    { shifts: null },
    { forestIncome: 0 },
    { awards: [] },
    { welcomeSun: 0 },
    { claimed: 4 },
    { claimed: 1.5 },
  ]) {
    quarantine(issue(2, { ...trail, ...extra }))
  }
  quarantine(issue(1, trail))
  quarantine(issue(3, trail))
  const rewritten = JSON.parse(early('2-rewritten')).snapshot
  for (const key of ['shifts', 'campaign', 'forestIncome']) {
    const partial = { ...rewritten }
    delete partial[key]
    quarantine(issue(2, partial))
  }
  const both = JSON.parse(early('15-festival')).snapshot
  quarantine(issue(15, { ...both, mail: null }))
  quarantine(issue(15, { ...both, welcomeSun: undefined }))
  quarantine(issue(8, both))
})

test('retired areas · replay rejects impossible paths, claimed victories, deliveries and show receipts', () => {
  const invalid = [
    (p: Record<string, unknown>) => {
      p.park = null
    },
    (p) => {
      p.trail.active = false
    },
    (p) => {
      p.trail.boards[0].best.path = [3, 5]
    },
    (p) => {
      p.claimed = 22
    },
    (p) => {
      p.forest.coins++
    },
    (p) => {
      p.lake.game.coins++
    },
    (p) => {
      p.nursery.contracts[0].best.moves = []
    },
    (p) => {
      p.stream.boards[0].best.moves[0].pour[0] = 4
    },
    (p) => {
      p.mail.routes[0].best.path = ''
    },
    (p) => {
      p.mail.routes[0].run.extra.turn = 1
    },
    (p) => {
      p.craft.cards[0].best = []
    },
    (p) => {
      p.park.pages[0].best = 'Ā'.repeat(25)
    },
    (p) => {
      p.festival.books[0].best.entries[0].sail = []
    },
    (p) => {
      p.festival.books[0].best.entries[0].sow = []
    },
    (p) => {
      p.festival.books[0].best.acts[0].steps = []
    },
    (p) => {
      p.festival.books[1].best.acts[0].seed = 256
    },
    (p) => {
      p.festival.books[2].best.layout.fill(0)
    },
    (p) => {
      p.festival.books[0].best.props[0].supplies = [-1, 0, 4]
    },
  ] satisfies Array<(p: ReturnType<typeof JSON.parse>) => void>
  for (const edit of invalid) {
    const p = JSON.parse(early('8-active')).snapshot
    edit(p)
    assert.throws(() => importProfile(issue(8, p)), String(edit))
    quarantine(issue(8, p))
  }
})

test('archive · every version v1–8 opens from either slot by revision then date, with unchanged originals', () => {
  for (let v = 1; v <= 8; v++)
    for (const target of [0, 1]) {
      const s = JSON.parse(early(String(v))).snapshot
      const base = JSON.parse(early('1')).snapshot
      const old = issue(1, base, target === 0 ? 48 : 49, target === 0 ? 1712345678902 : 1712345678900)
      const recent = issue(v, s, 49)
      if (v >= 3) assert.throws(() => decode(recent, migrate))
      const { store, files } = disk({ [slots[target]]: recent, [slots[1 - target]]: old })
      const historic = new Journal(store, 'archive')
      assert.deepEqual(historic.load(migrate), importProfile(recent))
      assert.equal(historic.savedAt, 1712345678901)
      assert.equal(historic.save(s, true), false)
      const result = openBloom(store)
      assert.equal(result.migrated, true)
      assert.equal(result.journal.status, 'ok')
      assert.deepEqual(result.profile.legacy?.original, s)
      assert.ok(result.journal.save(result.profile))
      assert.equal(files.get(slots[target]), recent)
      assert.equal(files.get(slots[1 - target]), old)
      assert.deepEqual(openBloom(store).profile, result.profile)
    }
})

test('archive · a future sibling locks even a working copy, independently of slot order and byte size', () => {
  for (const newer of [
    JSON.stringify({ version: bloomVersion }),
    JSON.stringify({ version: bloomVersion + 1 }),
    JSON.stringify({ version: 9000, notes: 'ю'.repeat(fileLimit / 2) }),
  ]) {
    assert.throws(() => importProfile(newer))
    for (const target of [0, 1]) {
      const { files, store } = disk({ [slots[target]]: newer, [slots[1 - target]]: early('8') })
      const before = new Map(files)
      const result = openBloom(store)
      assert.equal(result.journal.status, 'newer')
      assert.equal(result.journal.save(result.profile), false)
      assert.equal(result.journal.save(result.profile, true), false)
      assert.equal(result.journal.useTemporaryProfile(true), false)
      assert.deepEqual(files, before)
    }
  }
})

test('archive · recovered sibling and simultaneous conversions preserve both historic records', () => {
  const broken = early('8').slice(0, -5)
  const { store, files } = disk({ [slots[0]]: broken, [slots[1]]: early('2-spent') })
  const first = openBloom(store)
  const other = openBloom(store)
  for (const entry of [first, other]) {
    assert.equal(entry.journal.status, 'recovered')
    assert.deepEqual([entry.profile.coins, entry.profile.sun], [1133, 0])
  }
  assert.ok(first.journal.save(first.profile))
  const before = new Map(files)
  assert.equal(other.journal.save(importProfile(early('8')), true), false)
  assert.equal(other.journal.status, 'conflict')
  assert.equal(other.journal.useTemporaryProfile(), false)
  assert.deepEqual(files, before)
  assert.equal(files.get(slots[0]), broken)
  assert.equal(files.get(slots[1]), early('2-spent'))
  assert.deepEqual(openBloom(store).profile, first.profile)
})

function withLegacyBytes(target: number) {
  const original = JSON.parse(early('8')).snapshot
  original.notes = ''
  const remaining = target - Buffer.byteLength(JSON.stringify({ source: 'classic', original }))
  original.notes = 'ю'.repeat(Math.floor(remaining / 2)) + 'x'.repeat(remaining % 2)
  const text = issue(8, original)
  assert.ok(Buffer.byteLength(text) < fileLimit)
  return text
}

test('migration size · an unsaveable or over-budget conversion is rejected without changing either store', () => {
  assert.equal(legacyLimit, 192 * 1024)
  assert.equal(fileLimit, 256 * 1024)
  for (const amount of [legacyLimit + 1, fileLimit - 200]) {
    const text = withLegacyBytes(amount)
    assert.throws(() => importProfile(text), LegacySizeError)
    quarantine(text)
  }
  // Existing v17 backups keep their full byte limit. Do not re-migrate them.
  const large = importProfile(early('2'))
  large.legacy!.original = JSON.parse(withLegacyBytes(legacyLimit + 1)).snapshot
  assert.deepEqual(importProfile(encodeBloom(large)), large)
})

test('migration size · 192 KiB archive leaves room for 117 varieties, all 144 queues and 12 event variants', (t) => {
  const text = withLegacyBytes(legacyLimit)
  const { store } = disk({ [slots[0]]: text })
  const first = openBloom(store)
  assert.equal(first.journal.status, 'ok')
  assert.equal(first.migrated, true)
  assert.equal(Buffer.byteLength(JSON.stringify(first.profile.legacy)), legacyLimit)
  assert.ok(first.journal.save(first.profile))
  assert.deepEqual(openBloom(store).profile, first.profile)
  const earned = JSON.parse(source('earned-v17')).storage.origins[0].localStorage as {
    name: string
    value: string
  }[]
  const complete = importProfile(earned.find((k) => k.name === bloomSlots[0])!.value)
  assert.equal(complete.garden.known.length, 117)
  assert.equal(complete.cleared, 75)
  const ready = Buffer.byteLength(encodeBloom(complete))
  let maximum = 0,
    checked = 0
  function measure(plan: ReturnType<typeof planFor>) {
    const trial = structuredClone(complete)
    assert.ok(startShift(trial, plan))
    const bytes = Buffer.byteLength(encodeBloom(trial))
    if (bytes > maximum) {
      maximum = bytes
      trial.legacy = first.profile.legacy
      assert.ok(first.journal.save(trial))
      const read = openBloom(store)
      assert.equal(read.journal.status, 'ok')
      assert.equal(read.profile.garden.known.length, 117)
      assert.deepEqual(read.profile.legacy, first.profile.legacy)
      assert.equal(read.profile.run?.plan.id, plan.id)
    }
    checked++
  }
  for (const level of campaign)
    for (const part of level.shifts.keys()) measure(planFor(complete, level.level, part))
  for (const difficulty of [0, 1, 2] as const)
    for (const event of freeEvents) measure(freePlan(complete, 'own', difficulty, event))
  assert.equal(checked, 156)
  assert.ok(maximum < fileLimit - legacyLimit)
  assert.equal(store.getItem(slots[0]), text)
  t.diagnostic(JSON.stringify({ ready, maximum, checked, legacyLimit }))
})
