// Run from the lb10 worktree with node --import tsx qa/lb10/review-save-capacity.ts.
// Isolated model audit. No browser storage, fixtures, clocks or game files are modified.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bloomSlots, encode, encodeBloom, fileLimit, oversized, slots } from '../../src/journal'
import { countAdTime } from '../../src/lb10/ads'
import { prepareBackup } from '../../src/lb10/backup'
import { bouquet, requestVariety, saveBouquet } from '../../src/lb10/bouquet'
import { totalStars } from '../../src/lb10/campaign'
import { campaign, catalog, config, harmonyKeys, rules, studio, supplies, tier } from '../../src/lb10/catalog'
import { act, advance, allOrders } from '../../src/lb10/counter'
import { claimCalendar, mailDecorations, mailEvent } from '../../src/lb10/daily'
import { offers } from '../../src/lb10/equipment'
import { freePlan, matchingRecipes } from '../../src/lb10/free'
import { displayFlower, heartTotal, nextLandscape, repeatId, takePhoto } from '../../src/lb10/friends'
import { plant, slotsOpen } from '../../src/lb10/garden'
import { buyPavilion, pavilionOffer, pavilionUpgrades, rankRewards, renamePavilion, saveSet, setStock, stylePavilion } from '../../src/lb10/pavilion'
import { planFor } from '../../src/lb10/plan'
import { fresh, restoreBloom, type Bloom } from '../../src/lb10/profile'
import { acceptLetter, deliverLetter, swapLetter } from '../../src/lb10/requests'
import { finishShift, startShift } from '../../src/lb10/session'
import { importProfile, legacyLimit, LegacySizeError, openBloom } from '../../src/lb10/storage'
import { purchase, serve } from '../../tests/lb10-pace'

const fixture = (name: string) => JSON.parse(readFileSync('tests/fixtures/lb10/' + name + '.json', 'utf8'))
const now = new Date(2032, 0, 5, 12).getTime()
const ms = (day: number) => now + day * 86400000
const bytes = (s: string) => Buffer.byteLength(s, 'utf8')
const weight = (x: unknown) => bytes(JSON.stringify(x))
const size = (p: Bloom) => bytes(encodeBloom(p, 1, now))
const stats: Record<string, unknown> = {}
const moneyMax = Math.floor(Number.MAX_SAFE_INTEGER / 2)
const longName = '花'.repeat(rules.maxName)
const stock = ['chrysanthemum.raspberry', 'forgetmenot.raspberry', 'lavender.raspberry']
const [a, b, c] = stock

function memory(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    values,
    full: false,
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) {
      if (this.full) throw new DOMException('Full', 'QuotaExceededError')
      values.set(key, value)
    },
  }
}

function legacyAt(target: number, ascii = false) {
  // Padding is a synthetic optional field, separate from the genuine 58-level snapshot.
  const original = { ...fixture('legacy-shops58-v16').snapshot, notes: '' }
  const source = { source: 'classic', original }
  const delta = target - weight(source)
  original.notes = ascii ? 'x'.repeat(delta) : '花'.repeat(Math.floor(delta / 3)) + 'x'.repeat(delta % 3)
  assert.equal(weight(source), target)
  return encode(original, 1, now)
}

const boundary = legacyAt(legacyLimit)
const legacy = importProfile(boundary).legacy!
assert.equal(weight(legacy), legacyLimit)
assert.throws(() => importProfile(legacyAt(legacyLimit + 1)), LegacySizeError)
const sourceStore = memory({ [slots[0]]: boundary })
const migrated = openBloom(sourceStore)
assert.ok(migrated.migrated && migrated.journal.save(migrated.profile))
assert.deepEqual(openBloom(sourceStore).profile.legacy, legacy)
assert.equal(sourceStore.getItem(slots[0]), boundary)
stats.legacy = {
  sourceFile: bytes(boundary),
  original: weight(legacy.original),
  sourceRecord: weight(legacy),
  firstV17: size(migrated.profile),
}

function earned() {
  const list = fixture('earned-v17').storage.origins[0].localStorage as { name: string; value: string }[]
  const disk = memory(Object.fromEntries(list.map(({ name, value }) => [name, value])))
  const p = openBloom(disk).profile
  assert.equal(p.cleared, campaign.length)
  assert.equal(totalStars(p), 225)
  assert.equal(p.garden.known.length, catalog.size)
  assert.equal(p.garden.harmonies.length, harmonyKeys.length)
  assert.equal(p.garden.beds.flat().length, 18)
  assert.equal(heartTotal(p), 18)
  assert.equal(p.friends.visits.length, 12)
  assert.equal(p.friends.letters.length, 9)
  stats.initial = {
    sizes: bloomSlots.map((k) => bytes(disk.getItem(k)!)),
    marks: Object.keys(p.marks).length,
    stars: totalStars(p),
    harmonies: p.garden.harmonies.length,
    coins: p.coins,
  }
  return p
}

function playDays() {
  let p = earned()
  assert.ok(p.friends.photo || takePhoto(p))
  assert.ok(nextLandscape(p) && nextLandscape(p))
  assert.ok(displayFlower(p, a))
  const purchases = [0, 1, 2].map((i) => purchase(p, i, 'all'))
  for (const i of [0, 1, 2]) assert.ok(offers(p, i).every((o) => o.rank === o.max))
  const before = weight(p.marks)
  const completed = []
  const samples = []
  let spent = 0, sold = 0, peak = 0
  for (let day = 1; day <= 64; day++) {
    const time = ms(day)
    assert.ok(claimCalendar(p, time, 'cookie'))
    const plan = freePlan(p, 'own', 2)
    assert.ok(startShift(p, plan))
    serve(p.run!, 0.3, tier(p.reputation))
    countAdTime(p, p.run!)
    mailEvent(p, time, { type: 'counter', run: p.run! })
    mailEvent(p, time, { type: 'win', run: p.run! })
    assert.ok(finishShift(p)?.success)
    assert.equal(finishShift(p), undefined)
    assert.equal(p.friends.freeDays, day)
    sold += p.payout!.served
    for (const k of pavilionUpgrades) {
      const was = p.coins
      while (buyPavilion(p, k)) {}
      spent += was - p.coins
    }
    const f = p.friends
    if (f.repeat && !f.active.length) {
      assert.ok(acceptLetter(p, repeatId(f.repeat)))
      if (day === 60) assert.ok(swapLetter(p, repeatId(f.repeat)))
    }
    const backup = encodeBloom(p, day, time)
    peak = Math.max(peak, bytes(backup))
    p = importProfile(backup)
    assert.equal(p.friends.freeDays, day)
    assert.equal(p.friends.lastFreeAttempt, p.attempts)
    if (p.friends.repeat && day < 60) {
      const id = repeatId(p.friends.repeat)
      assert.ok(deliverLetter(p, id))
      assert.equal(deliverLetter(p, id), undefined)
      completed.push(day)
    }
    if ([1, 5, 32, 60, 64].includes(day)) samples.push([day, bytes(backup)])
  }
  assert.ok(pavilionUpgrades.every((k) => !pavilionOffer(p, k).cost))
  assert.equal(spent, 4500)
  assert.equal(tier(p.reputation), 10)
  assert.equal(weight(p.marks), before)
  assert.equal(p.friends.repeat?.day, 60)
  assert.equal(p.friends.repeat?.swapped, true)
  assert.deepEqual(p.friends.active, [repeatId(p.friends.repeat!)])
  assert.equal(mailDecorations(p).length, config.mail.parcels.length)
  assert.equal(rankRewards(p).length, 9)
  for (let day = 65; day <= 70; day++) assert.ok(claimCalendar(p, ms(day), 'cookie'))
  assert.equal(p.mail.history.length, config.mail.calendar.length)
  stats.days = {
    purchases, spent, sold, completed, samples, peak,
    boxes: mailDecorations(p).length, reputation: p.reputation, activeDays: p.mail.activeDays,
  }
  delete p.payout
  return restoreBloom(p)
}

function fullDisplay(p: Bloom) {
  assert.ok(renamePavilion(p, longName))
  assert.ok(stylePavilion(p, 'forest'))
  assert.ok(stylePavilion(p, 'lake', 'trim'))
  for (const hue of ['violet', 'yellow', 'orange', 'legend', 'white', 'raspberry']) {
    assert.ok(setStock(p, stock.map((id) => id.split('.')[0] + '.' + hue)))
    assert.ok(saveSet(p))
  }
  const ribbons = supplies('ribbon', campaign.length, tier(p.reputation)).sort((x, y) => y.length - x.length)
  for (let i = 0; i < studio.display[p.display.rank]; i++) {
    const value = bouquet([a, a, a, b, c], {
      id: p.display.entries[i]?.bouquet.id ?? '', name: longName, shape: 'waterfall',
      paper: 'signature', ribbon: ribbons[i], charm: 'butterfly',
    })
    p.display.draft = { from: 'display', value, selected: 7 }
    assert.equal(saveBouquet(p.display, p.garden.known), 'saved')
  }
  assert.equal(matchingRecipes(p).length, 5)
  const value = structuredClone(p.display.entries[0].bouquet)
  p.display.draft = { from: 'display', value, selected: 7 }
  stats.display = {
    sets: p.pavilion.sets.length, recipes: p.display.entries.length, utf8Name: bytes(longName),
    file: size(p), display: weight(p.display), pavilion: weight(p.pavilion), marks: weight(p.marks),
  }
  return restoreBloom(p)
}

const full = fullDisplay(playDays())


// A real generated day with 32 bouquets. Scan a small deterministic range of
// attempted day numbers, choosing the largest queue, without altering rules.
function denseDay(start: Bloom) {
  let best = 0, skip = 0
  for (let i = 0; i < 80; i++) {
    const plan = freePlan({ ...start, attempts: start.attempts + i }, 'own', 2, 'flora')
    const n = weight(plan)
    if (plan.guests.flatMap((g) => g.orders).length === 32 && n > best) {
      best = n
      skip = i
    }
  }
  assert.ok(best)
  const p = structuredClone(start)
  for (let i = 0; i < skip; i++) {
    assert.ok(startShift(p, freePlan(p, 'own', 0)))
    delete p.run // An abandoned shift advances attempts, but not freeDays.
  }
  const plan = freePlan(p, 'own', 2, 'flora', { prep: 'basket', active: 'magic' })
  assert.ok(startShift(p, plan))
  const run = p.run!
  const orders = plan.guests.flatMap((g) => g.orders)
  assert.equal(orders.length, 32)
  let peak = 0, peakProfile = p
  function measure() {
    countAdTime(p, run)
    const n = size(p)
    if (n > peak) {
      peak = n
      peakProfile = structuredClone(p)
      restoreBloom(peakProfile)
    }
  }
  measure()
  while (run.status === 'playing') {
    // Let several customers arrive together when possible.
    const next = plan.guests[run.next]
    if (run.score.served >= 23 && next && next.at > run.elapsed && next.at < 145)
      advance(run, next.at - run.elapsed + 0.0001)
    if (run.status !== 'playing') break
    const guest = run.guests[0]
    const order = guest.orders[0], design = order.bouquet
    for (const id of design.bySlot) {
      const bucket = run.buckets.find((x) => x.id === id)!
      if (!bucket.stock) advance(run, bucket.left)
      assert.ok(act(run, { type: 'stem', id }).ok)
      advance(run, 0.24)
    }
    assert.ok(act(run, { type: 'paper', id: design.paper }).ok)
    advance(run, run.tray.left * 0.45)
    measure()
    advance(run, run.tray.left)
    if (!run.tray.ribbon) {
      assert.ok(act(run, { type: 'ribbon', id: design.ribbon }).ok)
      advance(run, run.tray.left)
    }
    if (run.tray.charm !== design.charm) assert.ok(act(run, { type: 'charm', id: design.charm }).ok)
    assert.ok(act(run, { type: 'give', guest: guest.id, order: order.id }).ok)
    mailEvent(p, ms(71), { type: 'counter', run })
    measure()
  }
  mailEvent(p, ms(71), { type: 'win', run })
  measure()
  assert.ok(finishShift(p)?.success)
  assert.equal(p.friends.freeDays, 65)
  assert.equal(p.friends.repeat?.day, 60)
  assert.equal(p.friends.repeat?.swapped, true)
  assert.equal(p.payout?.signatures, run.receipts.filter((s) => s.signature).length)
  assert.equal(finishShift(p), undefined)
  const reloaded = importProfile(encodeBloom(p))
  assert.deepEqual(reloaded.friends, p.friends)
  assert.deepEqual(reloaded.display, p.display)
  assert.equal(deliverLetter(reloaded, 'day-60-a'), undefined)
  assert.ok(deliverLetter(reloaded, 'day-60-b'))
  assert.equal(deliverLetter(reloaded, 'day-60-b'), undefined)
  restoreBloom(reloaded)
  const r = peakProfile.run!
  stats.dense = {
    skip, orders: orders.length, signatures: orders.filter((o) => o.signature).length, sold: run.score.served,
    peak, plan: weight(r.plan), active: allOrders(r).length, served: r.score.served, job: r.tray.job,
    resultFile: size(p), day: p.friends.freeDays,
  }
  return peakProfile
}

// Deliberately conservative, schema-valid size stress, not a played history.
// 8 trillion days, all doubling flags, max escaped titles, 117 pending colors,
// 32 five-stem signatures and a fresh set of awards per delivery.
function stress(start: Bloom) {
  const p = structuredClone(start)
  const n = 8_000_000_000_000
  p.attempts += n
  p.wins += n
  p.lastSettlement += n
  p.friends.lastFreeAttempt += n
  p.friends.freeDays += n
  p.friends.lastLegendDay += n
  p.friends.lastDeliveryDay += n
  p.friends.repeat!.day += n
  p.friends.active = [repeatId(p.friends.repeat!)]
  p.garden.lastGrowth += n
  p.garden.lastEnergy! += n
  p.coins += 400 * n
  p.reputation += 30 * n
  p.sun += n
  p.mail.cursor.attempt += n
  for (const level of campaign) p.marks[level.shifts.at(-1)!.id].doubled = true
  const ad = p.ads
  ad.serial = ad.credited = n
  ad.breaks = 100000000
  ad.active += n * 180
  ad.day = p.mail.day
  ad.cursor.attempt += n
  ad.lastBreak = { wins: n, active: ad.active - 182 }
  ad.prompt = p.attempts
  ad.used = { ...config.ads.daily }
  ad.rewardAt = ms(70)
  p.display.serial = 9_000_000_000_000_000
  for (const [i, entry] of p.display.entries.entries()) {
    entry.sales = n
    entry.revenue = 60 * n
    entry.bouquet = bouquet([a, a, b, b, c], {
      shape: 'waterfall', paper: 'signature', ribbon: entry.bouquet.ribbon, charm: 'butterfly',
    })
    entry.bouquet.name = '\u0001'.repeat(rules.maxName)
    entry.bouquet.id = 'bouquet-' + (p.display.serial - i)
  }
  p.display.featured = p.display.entries[0].bouquet.id
  p.display.draft!.value = structuredClone(p.display.entries[0].bouquet)
  for (const id of p.garden.known) requestVariety(p.display.draft!, id)
  restoreBloom(p)
  const plan = freePlan(p, 'own', 2, 'flora', { prep: 'basket', active: 'magic' })
  const signature = plan.guests.flatMap((g) => g.orders).find((o) => o.signature)!
  assert.ok(signature)
  const first = plan.guests[0]
  plan.guests = Array.from({ length: 29 }, (_, i) => ({
    ...first, friend: ['flora', 'marta', 'rik'][i % 3], at: i * 0.123456789012345,
    orders: Array(i >= 26 ? 2 : 1).fill(signature),
  }))
  plan.maxLost = plan.guests.length
  ad.boost = { attempt: p.attempts + 1, shift: plan.id, id: 'magic' }
  assert.ok(startShift(p, plan))
  // Accumulate real order receipts while leaving six live tickets.
  const r = p.run!
  while (r.score.served < 26) {
    const g = r.guests[0], o = g.orders[0]
    for (const id of o.bouquet.bySlot) {
      const stock = r.buckets.find((bucket) => bucket.id === id)!
      if (!stock.stock) advance(r, stock.left)
      const step = act(r, { type: 'stem', id })
      assert.ok(step.ok, JSON.stringify({ served: r.score.served, reason: step.reason, status: r.status, t: r.elapsed, stock }))
    }
    assert.ok(act(r, { type: 'paper', id: o.bouquet.paper }).ok)
    advance(r, r.tray.left)
    if (!r.tray.ribbon) {
      assert.ok(act(r, { type: 'ribbon', id: o.bouquet.ribbon }).ok)
      advance(r, r.tray.left)
    }
    if (!r.tray.charm) assert.ok(act(r, { type: 'charm', id: o.bouquet.charm }).ok)
    assert.ok(act(r, { type: 'give', guest: g.id, order: o.id }).ok)
  }
  assert.equal(allOrders(r).length, config.counter.maxOrders)
  for (const id of signature.bouquet.bySlot) {
    const bucket = r.buckets.find((x) => x.id === id)!
    if (!bucket.stock) advance(r, bucket.left)
    assert.ok(act(r, { type: 'stem', id }).ok)
  }
  assert.ok(act(r, { type: 'paper', id: signature.bouquet.paper }).ok)
  advance(r, r.tray.left * 0.123456789)
  assert.equal(r.tray.job, 'paper')
  // Six possible award forms per task day. The real stamp and decor cadence
  // is considerably sparser, and the same login does not award twice.
  r.post = Array.from({ length: 33 }, () => ([
    { kind: 'coins' as const, amount: config.mail.taskCoins.at(-1)! },
    { kind: 'sun' as const, amount: config.mail.taskSun },
    { kind: 'stamp' as const, amount: 1 },
    { kind: 'booster' as const, amount: 1, id: 'cookie' as const },
    { kind: 'decor' as const, amount: 1, id: 'butterflies' },
    { kind: 'thanks' as const, amount: 1 },
  ])).flat()
  restoreBloom(p)
  stats.stress = {
    days: p.friends.freeDays, orders: 32, tickets: allOrders(r).length, receipts: r.receipts.length,
    post: weight(r.post), display: weight(p.display), state: size(p),
  }
  return p
}

const played = denseDay(full)
const extreme = stress(full)

function withPots(base: Bloom) {
  // A full album and new plants are mutually exclusive. Probe them separately.
  const p = structuredClone(base)
  const referenced = JSON.stringify([
    config.people.visits,
    config.people.letters,
    { ...p, display: { ...p.display, draft: undefined }, garden: { ...p.garden, known: [] } },
  ])
  for (const id of [...p.garden.known]) {
    if (p.garden.pots.length === slotsOpen(p)) break
    if (referenced.includes(id) || id.endsWith('.legend')) continue
    const copy = p.garden.known
    p.garden.known = copy.filter((k) => k !== id)
    if (plant(p, id) !== 'planted') p.garden.known = copy
  }
  assert.equal(p.garden.pots.length, slotsOpen(p))
  return restoreBloom(p)
}

async function testFile(profile: Bloom) {
  // The actual export uses Blob([encodeBloom(profile)]). File.text() and
  // File.size mirror the corresponding input checks without a browser.
  const text = encodeBloom(profile, 1, now)
  const blob = new Blob([text], { type: 'application/json' })
  const file = new File([blob], 'Little-Bloom.json', { type: blob.type })
  assert.equal(file.size, bytes(text))
  assert.equal(file.size, new TextEncoder().encode(text).byteLength)
  assert.equal(oversized(text), file.size > fileLimit)
  const copied = await file.text()
  assert.equal(copied, text)
  return { text: copied, size: file.size }
}

async function roundtrip(p: Bloom) {
  const profile = { ...structuredClone(p), legacy }
  const file = await testFile(profile)
  assert.ok(file.size < fileLimit)
  const local = importProfile(file.text)
  const reference = JSON.parse(JSON.stringify(profile))
  assert.deepEqual(local, reference)
  const disk = memory({ [slots[0]]: boundary })
  const view = openBloom(disk)
  assert.ok(view.journal.save(local))
  const previous = new Map(disk.values)
  const updated = structuredClone(local)
  updated.coins++
  disk.full = true
  assert.equal(view.journal.autosave(updated), false)
  assert.equal(view.journal.status, 'unavailable')
  assert.deepEqual(disk.values, previous)
  assert.deepEqual(openBloom(disk).profile, reference)
  assert.deepEqual(importProfile((await testFile(updated)).text), updated)
  disk.full = false
  assert.ok(view.journal.save(updated))
  assert.equal(view.journal.status, 'ok')
  assert.deepEqual(openBloom(disk).profile, updated)
  const pair = bloomSlots.map((k) => disk.values.get(k)!)
  assert.equal(pair.every((r) => !oversized(r)), true)
  assert.ok(view.journal.autosave(updated))
  assert.deepEqual(bloomSlots.map((k) => disk.values.get(k)), pair)
  disk.values.set(bloomSlots[1], pair[1].slice(0, -4))
  const recovered = openBloom(disk)
  assert.equal(recovered.journal.status, 'recovered')
  assert.deepEqual(recovered.profile, reference)
  assert.ok(recovered.journal.save(recovered.profile))
  assert.equal(openBloom(disk).journal.status, 'ok')
  assert.equal(disk.getItem(slots[0]), boundary)
  const { profile: resumed, journal: current } = openBloom(disk)
  const r = resumed.run!
  const guest = r.guests[0]
  const order = guest.orders[0]
  assert.equal(r.tray.job, 'paper')
  advance(r, r.tray.left)
  if (!r.tray.ribbon) {
    assert.ok(act(r, { type: 'ribbon', id: order.bouquet.ribbon }).ok)
    advance(r, r.tray.left)
  }
  if (r.tray.charm !== order.bouquet.charm)
    assert.ok(act(r, { type: 'charm', id: order.bouquet.charm }).ok)
  assert.ok(act(r, { type: 'give', guest: guest.id, order: order.id }).ok)
  assert.equal(r.score.served, local.run!.score.served + 1)
  assert.ok(current.autosave(resumed))
  assert.deepEqual(openBloom(disk).profile.run?.receipts, r.receipts)
  const unavailable = openBloom(null)
  assert.equal(unavailable.journal.status, 'unavailable')
  assert.ok(unavailable.journal.useTemporaryProfile())
  assert.equal(unavailable.journal.save(resumed), false)
  assert.deepEqual(importProfile((await testFile(resumed)).text).run?.receipts, r.receipts)
  const broken = memory({ [bloomSlots[0]]: '{', [bloomSlots[1]]: '}' })
  const repair = openBloom(broken)
  const originals = new Map(broken.values)
  broken.full = true
  assert.equal(repair.journal.save(local, true), false)
  assert.equal(repair.journal.status, 'corrupt')
  assert.deepEqual(broken.values, originals)
  broken.full = false
  assert.ok(repair.journal.save(local, true))
  assert.deepEqual(openBloom(broken).profile, reference)
  const wide = encodeBloom(profile, Number.MAX_SAFE_INTEGER - 1, 8640000000000000)
  assert.equal(oversized(wide), false)
  assert.deepEqual(importProfile(wide), reference)
  return {
    original: weight(profile.legacy.original), body: weight(profile), characters: file.text.length,
    file: file.size, available: fileLimit - file.size, wide: bytes(wide), pair: pair.map(bytes),
    utf16UnitsBothSlots: pair[0].length + pair[1].length,
    known: profile.garden.known.length, pots: profile.garden.pots.length,
    saved: true, quotaRejected: true, retry: true, recovered: true, servedAfterReload: r.score.served,
  }
}

stats.playedWithArchive = await roundtrip(played)
stats.stressWithArchive = await roundtrip(extreme)
const pots = withPots(extreme)
stats.stressWithPots = await roundtrip(pots)
const ascii = legacyAt(legacyLimit, true)
const asciiGame = { ...pots, legacy: importProfile(ascii).legacy }
const strings = [slots[0], slots[1], bloomSlots[0], bloomSlots[1], ascii, ascii, encodeBloom(asciiGame, 1, now), encodeBloom(asciiGame, 2, now)]
stats.utf16 = { charactersInFourSlotsWithKeys: strings.reduce((total, str) => total + str.length, 0) }

// Existing v17 files are not subjected to a second migration. Simulate an
// early build that retained a very large source. No current migration creates it.
function oldFile(target: number) {
  const p = structuredClone(migrated.profile)
  const source = p.legacy!.original as { notes: string }
  source.notes = ''
  const extra = target - bytes(encodeBloom(p, 1, now))
  source.notes = '花'.repeat(Math.floor(extra / 3)) + 'x'.repeat(extra % 3)
  for (let i = 0; i < 32; i++) {
    const text = encodeBloom(p, 1, now + i)
    if (bytes(text) === target) return text
    if (bytes(text) > target) source.notes = source.notes.slice(0, -1)
  }
  throw Error('Could not construct exact boundary')
}

async function rejection() {
  const exact = oldFile(fileLimit)
  const over = oldFile(fileLimit + 1)
  assert.equal(oversized(exact), false)
  assert.equal(oversized(over), true)
  assert.ok(importProfile(exact))
  assert.throws(() => importProfile(over), /Oversized save/)
  const broken = memory({ [bloomSlots[0]]: over })
  assert.equal(openBloom(broken).journal.status, 'corrupt')
  const near = oldFile(fileLimit - 32)
  const existing = memory({ [bloomSlots[0]]: near })
  const open = openBloom(existing)
  const p = open.profile
  const prior = p.attempts
  assert.equal(open.journal.status, 'ok')
  assert.deepEqual(importProfile(near), p)
  const available = fileLimit - size(p)
  assert.ok(startShift(p, planFor(p, 1, 0)))
  assert.equal(open.journal.autosave(p), false)
  assert.equal(open.journal.status, 'unavailable')
  assert.equal(existing.getItem(bloomSlots[0]), near)
  assert.equal(existing.getItem(bloomSlots[1]), null)
  const unsafe = await testFile(p)
  assert.ok(unsafe.size > fileLimit)
  assert.throws(() => importProfile(unsafe.text), /Oversized save/)
  const reload = openBloom(existing)
  assert.equal(reload.profile.attempts, prior)
  assert.equal(p.attempts, prior + 1)
  const choice = prepareBackup(p)
  assert.ok(choice.current && choice.tooLarge)
  assert.deepEqual(JSON.parse(choice.full).snapshot, JSON.parse(unsafe.text).snapshot)
  const rescued = importProfile(choice.current)
  assert.equal(rescued.legacy, undefined)
  assert.ok(p.legacy)
  assert.equal(rescued.run?.attempt, prior + 1)
  assert.equal(existing.getItem(bloomSlots[0]), near)
  stats.preexisting = {
    accepted: bytes(exact), refused: bytes(over), near: bytes(near), legacy: weight(p.legacy), available,
    afterLaunch: unsafe.size, status: open.journal.status, reimport: false,
    priorRevisionIntact: true, separateCopyWithoutArchive: size(rescued), compactReimport: true,
  }
}

await rejection()

// Numeric validation is independent of the file size. Counter limits here
// are deliberately unreachable in any ordinary calendar.
function numericEdges() {
  const cases: Record<string, (p: Bloom) => void> = {
    coins: (p) => { p.coins = moneyMax },
    attempts: (p) => { p.attempts = Number.MAX_SAFE_INTEGER - 1 },
  }
  for (const [key, prepare] of Object.entries(cases)) {
    const p = fresh()
    prepare(p)
    const disk = memory({ [bloomSlots[0]]: encodeBloom(p) })
    const { journal, profile } = openBloom(disk)
    assert.equal(journal.status, 'ok')
    assert.ok(startShift(profile, planFor(profile, 1, 0)))
    if (key === 'coins') {
      serve(profile.run!, 0.3)
      assert.ok(finishShift(profile))
    }
    const text = encodeBloom(profile)
    assert.equal(oversized(text), false)
    assert.throws(() => importProfile(text), /Invalid wallet|Invalid progress/)
    assert.equal(journal.save(profile), false)
    assert.equal(journal.status, 'unavailable')
  }
  stats.numericEdges = { moneyMax, attemptMax: Number.MAX_SAFE_INTEGER - 1 }
}

numericEdges()

// Preserve extensions once on the original user-provided recipe. Neither
// the plan nor live copies of the repeated tickets should duplicate them.
function foreignFields() {
  const clean = structuredClone(full)
  clean.display.entries.splice(1)
  const expected = freePlan(clean, 'own', 2, 'flora')
  const copies = expected.guests.flatMap((g) => g.orders).filter((o) => o.signature).length
  assert.ok(copies > 1)
  const results = []
  for (const nested of [false, true]) {
    const p = structuredClone(clean)
    const source = p.display.entries[0].bouquet
    Object.assign(nested ? source.stems[0] : source, { extra: 'x'.repeat(24000) })
    const raw = encodeBloom(p, 1, now)
    const store = memory({ [bloomSlots[0]]: raw })
    const { profile, journal } = openBloom(store)
    assert.equal(journal.status, 'ok')
    assert.deepEqual(importProfile(raw), profile)
    const original = JSON.stringify(source)
    const plan = freePlan(profile, 'own', 2, 'flora')
    assert.equal(weight(plan), weight(expected))
    assert.deepEqual(plan, expected)
    assert.ok(startShift(profile, plan))
    const control = structuredClone(clean)
    assert.ok(startShift(control, expected))
    assert.deepEqual(profile.run, control.run)
    assert.equal(JSON.stringify(profile.display.entries[0].bouquet), original)
    assert.ok(journal.autosave(profile))
    const copy = prepareBackup(profile)
    assert.equal(copy.current, undefined)
    assert.equal(copy.tooLarge, false)
    const replay = openBloom(store).profile
    assert.deepEqual(importProfile(copy.full), replay)
    assert.equal(JSON.stringify(replay.display.entries[0].bouquet), original)
    results.push({ nested, initial: bytes(raw), signatures: copies, active: size(profile) })
  }
  const last = campaign.at(-1)!
  const index = last.shifts.length - 1
  const p = structuredClone(clean)
  Object.assign(p.finale!, { extra: 'x'.repeat(12000) })
  Object.assign(p.finale!.stems[0], { extra: 'y'.repeat(12000) })
  const before = JSON.stringify(p.finale)
  const plan = planFor(p, last.level, index)
  assert.deepEqual(plan, planFor(clean, last.level, index))
  assert.ok(startShift(p, plan))
  assert.equal(JSON.stringify(importProfile(encodeBloom(p)).finale), before)
  stats.foreign = { repeated: results, finale: true }
}

foreignFields()
console.log(JSON.stringify(stats, null, 2))
