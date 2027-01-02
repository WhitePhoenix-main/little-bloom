import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bloomSlots } from '../src/journal'
import { bouquet, saveBouquet, type Bouquet } from '../src/lb10/bouquet'
import {
  campaign,
  config,
  harmony,
  kind,
  materialIds,
  shades,
  shapes,
  species,
  supplies,
} from '../src/lb10/catalog'
import { act, advance, allOrders, createRun, validateRun } from '../src/lb10/counter'
import { priceFor } from '../src/lb10/counter-orders'
import { buy } from '../src/lb10/equipment'
import { completeAlbum } from '../src/lb10/fixtures'
import { eventDay, freeEvents, freePlan, matchingRecipes } from '../src/lb10/free'
import { stockRisk } from '../src/lb10/freeSupply'
import { setWorking } from '../src/lb10/garden'
import type { Difficulty, OrderPlan, Plan, Run } from '../src/lb10/order'
import {
  buyPavilion,
  pavilionLook,
  pavilionStock,
  pavilionUpgrades,
  pieces,
  saveSet,
  setStock,
  stylePavilion,
  styles,
  useSet,
} from '../src/lb10/pavilion'
import { planFor } from '../src/lb10/plan'
import { restoreBloom, type Bloom } from '../src/lb10/profile'
import { startShift, finishShift } from '../src/lb10/session'
import { openBloom } from '../src/lb10/storage'
import { purchase, serve } from './lb10-pace'
import { memory } from './lb10-save-cases'

const modes: Difficulty[][] = [
  [0, 1, 2],
  [2, 1, 0],
  [1, 2, 0],
  [0, 2, 1],
  [1, 0, 2],
  [2, 0, 1],
]
const papers = supplies('paper', 75, 10),
  ribbons = supplies('ribbon', 75, 10),
  pins = supplies('charm', 75, 10)
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x))
function* assortments() {
  // Each species occurs 28 times across C(9,3). Rotate all its pigments twice.
  const next = species.map((_, i) => i * 3)
  for (let i = 0; i < species.length; i++)
    for (let j = i + 1; j < species.length; j++)
      for (let k = j + 1; k < species.length; k++)
        yield [i, j, k].map((n) => species[n] + '.' + shades[next[n]++ % shades.length])
}
function keep(p: Bloom, b: Bouquet) {
  p.display.draft = { value: b, selected: kind(b.main), from: 'display' }
  assert.equal(saveBouquet(p.display, p.garden.known), 'saved')
}
function collection(p: Bloom, ids: string[], n: number, count = 3) {
  assert.ok(setStock(p, ids))
  for (let i = 0; i < count; i++) {
    const plants = Array.from({ length: 5 }, (_, k) => ids[k % (i + 1)])
    const recipe = bouquet(plants, {
      name: 'Signature ' + (n + 1) + '-' + (i + 1),
      id: p.display.entries[i]?.bouquet.id ?? '',
      shape: shapes[(n + i) % shapes.length],
      paper: papers[(n + i) % papers.length],
      ribbon: ribbons[(n + i) % ribbons.length],
      charm: pins[(n + i) % pins.length],
    })
    keep(p, recipe)
  }
  assert.equal(matchingRecipes(p).length, count)
}
// Check the gestures, price and the exact object that is going to be drawn
// independently of actionKey(), the canonicalizer used by the generator.
const gestures = (b: Bouquet) => [b.bySlot.slice().sort().join(','), b.paper, b.ribbon, b.charm].join('|')
// A weak bed can move ordinary work toward the beginning of the day. Keep
// the same visitors, group sizes, full quotations and signature sequence.
const contents = (s: Plan) => ({
  bookings: s.guests.map(({ orders, ...g }) => ({ ...g, count: orders.length })),
  cards: s.guests.flatMap((g) => g.orders.map((o) => JSON.stringify(o))).sort(),
  signatures: s.guests.flatMap((g) => g.orders.filter((o) => o.signature).map((o) => o.signature)),
})
function audit(plan: Plan, p: Bloom) {
  const reserved = new Map(p.display.entries.map((e) => [gestures(e.bouquet), e.bouquet]))
  const seen = new Map<string, OrderPlan>()
  const expected = new Map<number, { price: number; paid: number; signature?: string }>()
  const d = plan.day!.difficulty
  const ids = pavilionStock(p)
  let first = true
  for (const [index, g] of plan.guests.entries()) {
    assert.ok(g.orders.length > 0 && g.orders.length <= 3)
    assert.ok(g.at >= 0 && g.at < plan.limit! && (!index || plan.guests[index - 1].at < g.at))
    assert.ok(
      !plan.guests.slice(Math.max(0, index - plan.seats + 1), index).some((prev) => prev.friend === g.friend),
    )
    for (const [i, o] of g.orders.entries()) {
      const b = o.bouquet,
        key = gestures(b)
      if (seen.has(key)) assert.deepEqual(o, seen.get(key))
      seen.set(key, o)
      const signature = reserved.get(key)
      assert.equal(o.signature, signature?.id)
      if (signature) {
        assert.deepEqual(b, signature)
        if (first) assert.equal(o.signature, p.display.featured)
        first = false
      }
      assert.ok(b.bySlot.every((id) => ids.includes(id)))
      assert.ok(
        papers.includes(b.paper) && ribbons.includes(b.ribbon) && (!b.charm || pins.includes(b.charm)),
      )
      const price = 8 + 4 * b.bySlot.length + (b.charm ? 3 : 0)
      const boost = [0, 5, 10, 15][harmony(b.stems.map((s) => s.id)).points]
      const paid = Math.round((price * (100 + boost + (signature ? 20 : 0) + (d === 2 ? 15 : 0))) / 100)
      assert.equal(o.price, price)
      assert.equal(priceFor(plan, o), paid)
      expected.set(3 * index + i + 1, { price, paid, signature: o.signature })
    }
  }
  return expected
}
function counters() {
  return {
    plans: 0,
    planned: 0,
    min: Infinity,
    short: 0,
    lost: 0,
    sold: 0,
    signatures: 0,
    coins: 0,
    wait: 0,
    minutes: 0,
  }
}
function account(p: Bloom, r: Run, expected: ReturnType<typeof audit>, row: ReturnType<typeof counters>) {
  const before = { coins: p.coins, sun: p.sun, days: p.friends.freeDays, rep: p.reputation }
  const recipes = copy(p.display.entries)
  const freq = new Set<number>()
  let signatures = 0,
    coins = 0,
    base = 0
  for (const item of r.receipts) {
    const { order, price, paid, signature } = item
    assert.ok(!freq.has(order))
    freq.add(order)
    assert.deepEqual({ price, paid, signature }, expected.get(order))
    base += price
    coins += paid
    if (signature) {
      const recipe = recipes.find((e) => e.bouquet.id === signature)!
      recipe.sales++
      recipe.revenue += paid
      signatures++
    }
  }
  assert.equal(r.status, 'won')
  const served = freq.size,
    d = r.plan.day!.difficulty
  const success = served >= [4, 6, 8][d]
  const points = success
    ? [10, 15, 20][d] +
      5 *
        (Number(served >= Math.ceil(0.9 * expected.size)) + Number(!r.score.errors) + Number(signatures >= 3))
    : 0
  const result = finishShift(p)
  assert.ok(result)
  assert.equal(result.difficulty, d)
  assert.equal(result.success, success)
  assert.equal(result.served, served)
  assert.equal(result.signatures, signatures)
  assert.equal(result.base, base)
  assert.equal(result.extra, coins - base)
  assert.equal(result.coins, coins)
  assert.equal(result.reputation, points)
  assert.equal(p.reputation, before.rep + points)
  assert.equal(p.coins, before.coins + coins)
  assert.equal(p.friends.freeDays, before.days + Number(success))
  assert.equal(p.sun, before.sun + (success && p.friends.freeDays % 3 === 0 ? 2 : 0))
  assert.deepEqual(p.display.entries, recipes)
  assert.equal(finishShift(p), undefined)
  row.plans++
  row.planned += expected.size
  row.short += Number(!success)
  row.sold += served
  row.min = Math.min(row.min, served)
  row.lost += r.score.lost
  row.signatures += signatures
  row.coins += coins
  row.minutes += r.elapsed / 60
}

test('H · 84 stock triples × all difficulties preserve 1/2/3-species recipes, two checkpoints and old campaign queues', (t) => {
  let p = completeAlbum()
  // Isolate rank-unlocked stock. Actual purchases are made through the same
  // gates as the UI. Compare each plan with the same profile at starting gear.
  p.reputation = 1600
  p.coins = 42300
  const standard = structuredClone(p.gear)
  for (const key of pavilionUpgrades) for (let i = 0; i < 2; i++) assert.ok(buyPavilion(p, key))
  assert.equal(p.coins, 37800)
  for (let chapter = 0; chapter < 3; chapter++) purchase(p, chapter, 'all')
  assert.equal(p.coins, 0)
  const original = p.garden.active.slice()
  const story = () => campaign.flatMap((l) => l.shifts.map((_, part) => planFor(p, l.level, part)))
  const before = story()
  const marks = copy(p.marks)
  const store = memory()
  let saved = openBloom(store),
    maxBytes = 0,
    checkpoints = 0
  function reopen() {
    assert.ok(saved.journal.save(p))
    saved = openBloom(store)
    assert.equal(saved.journal.status, 'ok')
    assert.deepEqual(saved.profile, copy(p))
    maxBytes = Math.max(maxBytes, ...bloomSlots.map((k) => Buffer.byteLength(store.getItem(k) ?? '')))
    checkpoints++
    p = saved.profile
  }
  const samples = Array.from({ length: 6 }, counters)
  const assort = new Set<string>(),
    pigments = new Set<string>(),
    looks = new Set<string>(),
    switches = new Set<string>(),
    actors = new Set<string>()
  const materials = [new Set<string>(), new Set<string>(), new Set<string>(), new Set<string>()]
  const themes = new Set<string>()
  let count = 0,
    day = 0,
    prior: number | undefined
  for (const ids of assortments()) {
    const n = count++
    assort.add(ids.map(kind).join(','))
    ids.forEach((id) => pigments.add(id))
    pieces.forEach((piece, i) =>
      assert.ok(stylePavilion(p, styles[Math.floor(n / styles.length ** i) % styles.length], piece)),
    )
    looks.add(JSON.stringify(pavilionLook(p)))
    collection(p, ids, n)
    assert.ok(saveSet(p, n % 6))
    assert.ok(setStock(p, ids.slice().reverse()))
    assert.ok(useSet(p, n % 6))
    assert.deepEqual(pavilionStock(p), ids)
    const sales = p.display.entries.map((e) => e.sales)
    for (const d of modes[n % modes.length]) {
      if (prior !== undefined) switches.add(prior + '-' + d)
      prior = d
      assert.equal(eventDay(p), day % 4 === 0)
      const theme = day % 4 === 0 ? freeEvents[(day / 4) % freeEvents.length] : undefined
      if (theme) themes.add(theme)
      p.display.featured = p.display.entries[d].bouquet.id
      const baseline = { ...structuredClone(p), gear: standard }
      const plan = freePlan(p, 'own', d, theme)
      const trial = freePlan(baseline, 'own', d, theme)
      assert.deepEqual(contents(plan), contents(trial))
      const quoted = audit(plan, p)
      const starting = audit(trial, baseline)
      for (const g of plan.guests) {
        actors.add(g.friend)
        for (const { bouquet: b } of g.orders) {
          materials[0].add(b.paper)
          materials[1].add(b.ribbon)
          if (b.charm) materials[2].add(b.charm)
          materials[3].add(b.shape)
        }
      }
      assert.ok(startShift(baseline, trial))
      const low = baseline.run!
      const a = serve(low, 0.75, 10)
      validateRun(low)
      assert.ok(a.peak <= 6)
      if (low.score.served < trial.required) {
        const warning = p.display.entries.map((e) => stockRisk(trial, e.bouquet)).find(Boolean)
        assert.ok(warning)
        const improved = structuredClone({ ...p, gear: standard })
        const cost = improved.coins
        assert.ok(buy(improved, 'bucket', kind(warning.bucket.id)))
        const repeat = createRun(freePlan(improved, 'own', d, theme), low.attempt)
        const after = serve(repeat, 0.75, 10)
        assert.ok(repeat.score.served >= trial.required)
        t.diagnostic(
          JSON.stringify({
            trial: trial.id,
            attempt: low.attempt,
            stock: ids,
            sold: low.score.served,
            lost: low.score.lost,
            wait: a.stockWait,
            bucket: warning.bucket.id,
            cost: cost - improved.coins,
            after: repeat.score.served,
            afterWait: after.stockWait,
          }),
        )
      }
      samples[d].wait += a.stockWait
      account(baseline, low, starting, samples[d])
      restoreBloom(copy(baseline))
      assert.ok(startShift(p, plan))
      reopen()
      assert.deepEqual(p.run!.plan.guests, plan.guests)
      const b = serve(p.run!, 0.75, 10)
      assert.ok(b.peak <= 6)
      samples[d + 3].wait += b.stockWait
      reopen()
      account(p, p.run!, quoted, samples[d + 3])
      reopen()
      assert.equal(finishShift(p), undefined)
      assert.equal(p.friends.freeDays, ++day)
    }
    assert.ok(
      p.display.entries.every((e, i) => e.sales > sales[i]),
      'every recipe sold with ' + ids,
    )
  }
  assert.equal(assort.size, 84)
  assert.equal(pigments.size, 117)
  assert.equal(looks.size, 64)
  assert.equal(switches.size, 9)
  assert.deepEqual(actors, new Set(Object.keys(config.service.meet)))
  assert.deepEqual(themes, new Set(freeEvents))
  assert.deepEqual(materials, [
    new Set(materialIds('paper')),
    new Set(materialIds('ribbon')),
    new Set(materialIds('charm')),
    new Set(shapes),
  ])
  for (const [d, low] of samples.slice(0, 3).entries()) {
    const full = samples[d + 3]
    assert.equal(full.plans, 84)
    assert.equal(full.planned, low.planned)
    assert.equal(full.short, 0)
    assert.ok(full.sold > low.sold && full.coins > low.coins && full.wait < low.wait)
  }
  assert.deepEqual(p.marks, marks)
  assert.equal(checkpoints, 756)
  assert.ok(bloomSlots.every((key) => store.values.has(key)))
  for (const id of original) if (p.garden.active[kind(id)] !== id) assert.ok(setWorking(p, id))
  assert.deepEqual(story(), before)
  for (const plan of story()) {
    const run = createRun(plan, p.attempts + 1)
    serve(run, 0.75)
    validateRun(run)
    assert.equal(run.status, 'won', plan.id)
  }
  t.diagnostic(
    JSON.stringify({ samples, days: day, checkpoints, maxBytes, actors: actors.size, story: before.length }),
  )
})

test('H · showcase odds on every three-species selection, with and without matching colours', (t) => {
  const p = completeAlbum()
  p.coins = 1500
  p.reputation = 1600
  const rates = []
  for (const [rank, chance] of [10, 20, 30].entries()) {
    if (rank) assert.ok(buyPavilion(p, 'display'))
    const ordinary = { orders: 0, hits: 0 },
      exhibition = { orders: 0, hits: 0 }
    let misses = 0,
      n = 0
    for (const ids of assortments()) {
      collection(p, ids, n++, rank === 0 ? 1 : 3)
      for (const d of [0, 1, 2] as const) {
        // Independent deterministic draws from ordinary and event-day previews.
        for (const flora of [false, true]) {
          p.attempts++
          p.friends.freeDays = flora ? 0 : 1
          const plan = freePlan(p, 'own', d, flora ? 'flora' : undefined)
          const row = flora ? exhibition : ordinary
          for (const g of plan.guests)
            for (const o of g.orders) {
              row.orders++
              if (o.signature) row.hits++
            }
        }
      }
      const replacement = species[kind(ids[0])] + '.' + (ids[0].endsWith('.red') ? 'yellow' : 'red')
      assert.ok(setWorking(p, replacement))
      assert.deepEqual(matchingRecipes(p), [])
      for (const o of freePlan(p, 'own', 1, 'flora').guests.flatMap((g) => g.orders)) {
        assert.equal(o.signature, undefined)
        misses++
      }
    }
    for (const [index, row] of [ordinary, exhibition].entries()) {
      const target = (index ? 40 : chance) / 100
      const deviation = Math.sqrt(row.orders * target * (1 - target))
      assert.ok(Math.abs(row.hits - row.orders * target) < 5 * deviation)
    }
    rates.push({ rank, chance, ordinary, exhibition, misses })
  }
  t.diagnostic(JSON.stringify(rates))
})

function lastCard(r: Run) {
  // Prefer the newest guest unless the oldest guest is about to leave.
  const g = r.guests[0].left < 5 ? r.guests[0] : r.guests.at(-1)!
  const o = g.orders.at(-1)!
  const b = o.bouquet
  for (const id of b.bySlot.slice().reverse()) {
    const stock = r.buckets.find((item) => item.id === id)!
    if (!stock.stock) advance(r, stock.left)
    assert.ok(act(r, { type: 'stem', id }).ok)
  }
  assert.ok(act(r, { type: 'paper', id: b.paper }).ok)
  advance(r, r.tray.left)
  if (!r.tray.ribbon) {
    assert.ok(act(r, { type: 'ribbon', id: b.ribbon }).ok)
    advance(r, r.tray.left)
  }
  if (r.tray.charm !== b.charm) assert.ok(act(r, { type: 'charm', id: b.charm }).ok)
  const result = act(r, { type: 'give', guest: g.id, order: o.id })
  assert.ok(
    result.ok,
    JSON.stringify({
      result,
      elapsed: r.elapsed,
      guest: g.id,
      left: g.left,
      live: r.guests.map((g) => g.id),
    }),
  )
  assert.deepEqual(result.bouquet, b)
  assert.equal(result.sale?.order, o.id)
  assert.equal(result.sale?.paid, priceFor(r.plan, o))
  assert.equal(result.sale?.signature, o.signature)
  validateRun(r)
}

test('H · five saved ribbon variants leave ordinary choices, reverse handoff and every new arrival unambiguous', (t) => {
  const p = completeAlbum()
  p.coins = 39300
  p.reputation = 1600
  assert.ok(buyPavilion(p, 'display') && buyPavilion(p, 'display'))
  for (let i = 0; i < 3; i++) purchase(p, i, 'all')
  const ids = pavilionStock(p)
  for (const [i, ribbon] of ribbons.slice(0, 5).entries()) {
    keep(
      p,
      bouquet(ids, {
        name: 'Shared ' + i,
        ribbon,
        paper: papers[1],
        shape: shapes[i % shapes.length],
        main: ids[i % ids.length],
      }),
    )
  }
  let alternatives = 0,
    orders = 0,
    peak = 0,
    totalSold = 0
  const sold = new Set<string>()
  for (let i = 0; i < 80; i++) {
    p.attempts++
    p.display.featured = p.display.entries[i % 5].bouquet.id
    const plan = freePlan(p, 'own', 1, 'rainbow')
    const scheduled = plan.guests.flatMap((g) => g.orders)
    const second = scheduled[1]
    if (!second.signature) {
      // The second rainbow order originally calls for pink paper, ribbon 2
      // and no brooch. Variants 1 through 5 are all reserved in this profile.
      assert.equal(second.bouquet.paper, papers[1])
      assert.equal(second.bouquet.charm, null)
      assert.equal(second.bouquet.ribbon, ribbons[5])
      alternatives++
    }
    audit(plan, p)
    orders += scheduled.length
    const r = createRun(plan, p.attempts + 1)
    advance(r, Math.min(plan.guests[2].at, r.guests[0].left - 6))
    assert.ok(r.guests.length >= 2)
    peak = Math.max(peak, allOrders(r).length)
    const oldest = r.guests[0].id
    lastCard(r)
    assert.equal(r.guests[0].id, oldest)
    while (r.status === 'playing') {
      const visible = allOrders(r)
      assert.ok(r.guests.length <= 3 && visible.length <= 6)
      assert.equal(new Set(r.guests.map((g) => g.friend)).size, r.guests.length)
      assert.equal(new Set(visible.map((o) => o.id)).size, visible.length)
      peak = Math.max(peak, visible.length)
      lastCard(r)
    }
    assert.equal(r.status, 'won')
    totalSold += r.receipts.length
    for (const receipt of r.receipts) if (receipt.signature) sold.add(receipt.signature)
  }
  assert.ok(alternatives > 0)
  assert.equal(sold.size, 5)
  assert.equal(peak, 6)
  assert.equal(totalSold, orders)
  t.diagnostic(JSON.stringify({ orders, totalSold, alternatives, peak }))
})
