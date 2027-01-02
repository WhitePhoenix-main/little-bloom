// Run one route at a time: node --import tsx qa/lb10/review-purchases.ts base|basket|repair|bridge [--ledger]
import assert from 'node:assert/strict'
import { arrangeBed } from '../../src/lb10/beds'
import { quoteBoosters } from '../../src/lb10/boosters'
import { levelStars, totalStars } from '../../src/lb10/campaign'
import { base, campaign, config, economy, studio, sum, supplies, tier } from '../../src/lb10/catalog'
import { act, advance, type Action, type Plan, type Run } from '../../src/lb10/counter'
import { candidates, nextArrival, orderId, priceFor } from '../../src/lb10/counter-orders'
import { buy, offers } from '../../src/lb10/equipment'
import { freePlan, type Difficulty } from '../../src/lb10/free'
import { harvest, plant } from '../../src/lb10/garden'
import { buyPavilion, pavilionOffer, pavilionUpgrades, saveSet } from '../../src/lb10/pavilion'
import { planFor } from '../../src/lb10/plan'
import { fresh, restoreBloom, type Bloom } from '../../src/lb10/profile'
import { finishShift, startShift } from '../../src/lb10/session'
import { serve } from '../../tests/lb10-pace'

const mode = process.argv[2] ?? 'base'
assert.ok(['base', 'basket', 'repair', 'bridge'].includes(mode))
const weakStart = mode === 'repair' || mode === 'bridge'
const ledger = process.argv.includes('--ledger')
const wedding = { bucket: 5, bed: 4, estate: 3, paper: 4, bow: 4 }
const lines = (plan: Plan) =>
  plan.guests.flatMap((g, i) => g.orders.map((o, j) => ({ ...o, id: orderId(i + 1, j) })))
const restored = (p: Bloom) => restoreBloom(JSON.parse(JSON.stringify(p)))

class Budget {
  paid = [0, 0, 0, 0]
  spent = 0
  sales = 0
  chests = 0
  extra = 0
  skipped = 0
  costs = new Set<string>()
  constructor(readonly p: Bloom) {}

  buyAll(id: string) {
    const { p } = this
    const pay = (key: string, cost: number, purchase: () => boolean) => {
      const before = p.coins
      assert.ok(cost > 0 && before >= cost && !this.costs.has(key), key)
      assert.ok(purchase(), key)
      this.costs.add(key)
      this.spent += cost
      assert.equal(p.coins, before - cost)
      if (ledger) console.log('buy', id, key, before, '-', cost, '=', p.coins)
    }
    for (const i of [0, 1, 2]) {
      if (p.cleared < 25 * i || this.paid[i] === (i === 0 ? 35 : 32)) continue
      for (;;) {
        const o = offers(p, i)
          .filter((x) => x.available && (p.cleared >= 25 || x.rank < wedding[x.kind]))
          .sort((a, b) => a.cost - b.cost)[0]
        if (!o) break
        const { kind, index, rank, after } = o
        assert.ok(after <= p.cleared)
        pay([kind, index, rank + 1].join('/'), o.cost, () => buy(p, kind, index))
        assert.equal(p.gear[kind][index], rank + 1)
        this.paid[i]++
        const at = this.spent
        if ([5940, 8400, 21000, 37800].includes(at) || offers(p, i).every((x) => x.rank === x.max))
          console.log('stage', id, this.paid, at, p.coins)
      }
    }
    if (this.paid.slice(0, 3).join() !== '35,32,32') return
    for (;;) {
      const o = pavilionUpgrades.map((k) => pavilionOffer(p, k)).filter((x) => x.available)
        .sort((a, b) => a.cost - b.cost)[0]
      if (!o) break
      pay(o.key + '/' + (o.rank + 1), o.cost, () => buyPavilion(p, o.key))
      assert.equal(pavilionOffer(p, o.key).rank, o.rank + 1)
      this.paid[3]++
      console.log('pavilion', id, o.key, o.rank + 1, o.cost, p.coins)
    }
  }

  sell(plan: Plan, weak = false, step = 0.6) {
    const p = this.p
    const before = p.coins
    assert.ok(startShift(p, plan), plan.id)
    const r = p.run!
    if (weak) missGoals(r)
    else serve(r, step, tier(p.reputation))
    const result = finishShift(p)
    assert.ok(result?.success, [plan.id, r.status, r.score.served, r.score.lost, r.elapsed].join())
    assert.equal(p.coins, before + result.coins)
    assert.equal(finishShift(p), undefined)
    if (!plan.free && !result.firstShift) {
      assert.equal(result.base, Math.round(r.score.sales / 2))
      assert.equal(result.bonus + result.extra + result.sun, 0)
    }
    if (result.firstShift) this.skipped += plan.firstWinTargetCoins - result.base - result.bonus
    this.sales += result.base + result.bonus
    this.chests += result.chest
    this.extra += result.extra
    this.buyAll(plan.id)
    if (ledger) console.log('result', plan.id, result.coins, result.stars, p.coins, this.spent, p.sun)
    return result
  }

  snapshot(id: string) {
    const p = restored(this.p)
    assert.equal(this.spent + p.coins, this.sales + this.chests + this.extra)
    console.log(id, JSON.stringify({
      stars: totalStars(p), wins: p.wins, salesAndPremium: this.sales, chests: this.chests,
      extra: this.extra, lostSales: this.skipped, paid: this.paid, spent: this.spent,
      wallet: p.coins, sun: p.sun,
    }))
  }
}

// A weaker route needs real departures for volume, motif and sales targets.
// Select cards to leave unpaid, then let the ordinary expiration rules handle them.
function missGoals(r: Run) {
  const { plan, score } = r
  const goal = (k: string) => plan.goals.find((g) => g?.kind === k)?.value
  const cards = lines(plan)
  const shape = goal('shape'), charm = goal('charm'), sales = goal('sales')
  const leave = new Set<number>()
  const pool = cards.filter((o) => shape ? o.bouquet.shape !== 'classic' : charm ? o.bouquet.charm : true)
  const drops = shape || charm || sales || goal('guests') || goal('served') || goal('lost') === 0
  if (drops) {
    pool.sort((a, b) => sales ? b.price - a.price : a.price - b.price)
    let rest = sales
      ? sum(cards.map((c) => c.price)) - sales + 1
      : pool.length - (shape || charm || pool.length) + 1
    for (const c of pool) {
      leave.add(c.id)
      rest -= sales ? c.price : 1
      if (rest <= 0) break
    }
  }
  const time = goal('time'), quick = goal('quick'), streak = goal('streak')
  const tap = (input: Action, wrong = false) => {
    advance(r, 0.4)
    const result = act(r, input)
    assert.ok(wrong ? result.reason === 'wrong' : result.ok, [plan.id, result.reason, input.type].join())
    advance(r, r.tray.left)
  }
  while (r.status === 'playing') {
    const guest = r.guests.find((g) => g.orders.some((o) => !leave.has(o.id)))
    if (!guest) {
      const change = Math.min(nextArrival(r), ...r.guests.map((g) => g.left))
      assert.ok(Number.isFinite(change) && change > 0, plan.id)
      advance(r, change)
      continue
    }
    const card = guest.orders.find((o) => !leave.has(o.id))!
    const b = card.bouquet
    const stem = (id: string, wrong = false) => {
      const stock = r.buckets.find((x) => x.id === id)!
      if (!stock.stock) advance(r, stock.left)
      tap({ type: 'stem', id }, wrong)
    }
    for (const id of b.bySlot) stem(id)
    if ((streak && score.streak >= streak - 1) || (goal('errors') === 0 && !score.errors)) {
      const other = supplies('paper', plan.level).find((paper) => !candidates(r, { ...r.tray, paper }).length)
      if (other) tap({ type: 'paper', id: other }, true)
      else stem(b.bySlot[0], true)
    }
    tap({ type: 'paper', id: b.paper })
    if (!r.tray.ribbon) tap({ type: 'ribbon', id: b.ribbon })
    if (b.charm && !r.tray.charm) tap({ type: 'charm', id: b.charm })
    if (quick && score.quick >= quick - 1)
      advance(r, guest.left - guest.patience * config.counter.quickFraction + 0.05)
    if (time) {
      const n = cards.length - leave.size - score.served
      advance(r, (time + 0.5 - r.elapsed - (plan.paperSeconds + plan.bowSeconds + 2) * (n - 1)) / n)
    }
    tap({ type: 'give', guest: guest.id, order: card.id })
  }
}

const p = fresh()
const budget = new Budget(p)
const tokens: Record<string, number> = {}
assert.equal(p.coins, 0)
assert.ok(!buyPavilion(p, 'sets'))

for (const { level, shifts } of campaign) {
  for (const [part, shift] of shifts.entries()) {
    const plan = planFor(p, level, part)
    if (mode === 'basket') {
      const offer: Plan = { ...plan, prep: 'basket' }
      const boost = sum(lines(plan).map((o) => priceFor(offer, o) - o.price))
      if (boost >= 65) {
        const method = quoteBoosters(p, offer).basket!
        assert.ok(['stock', 'choice', 'sun'].includes(method), [shift.id, method, p.sun].join())
        tokens[method] = (tokens[method] ?? 0) + 1
        plan.prep = 'basket'
        if (ledger) console.log('basket', shift.id, method, p.sun, boost)
      }
    }
    const weak = weakStart && !(shifts.length === 3 && part === 1)
    const result = budget.sell(plan, weak)
    if (!weak) assert.equal(result.base + result.bonus, shift.firstWinTargetCoins)
    if (mode === 'basket' && result.firstLevel) {
      if (level === 5) assert.equal(plant(p, 'daisy.yellow'), 'planted')
      if (level === 6) {
        assert.equal(harvest(p, p.garden.pots[0].serial), 'daisy.yellow')
        assert.ok(arrangeBed(p, 0, [base(0), base(1), 'daisy.yellow'])?.first)
      }
      if (level === 10) assert.ok(arrangeBed(p, 0, [base(0), base(1), base(2)])?.newHarmony)
      if (level === 26) assert.ok(arrangeBed(p, 1, ['daisy.yellow', base(3), base(4)])?.first)
      if (level === 51) assert.ok(arrangeBed(p, 2, [base(5), base(6), base(7)])?.first)
    }
  }
  assert.equal(levelStars(p, level), weakStart ? 1 : 3, 'level ' + level)
  if ([5, 10, 15, 20, 23, 24, 25, 49, 50, 74, 75].includes(level)) budget.snapshot('level-' + level)
  if (mode === 'bridge' && level === 23) {
    assert.deepEqual([budget.spent, p.coins], [5100, 502])
    for (const n of [4, 11, 16, 21]) {
      const improved = budget.sell(planFor(p, n))
      assert.equal(improved.gained, 2)
      console.log('replay', n, improved.base, improved.chest, p.coins)
    }
    assert.deepEqual([p.cleared, totalStars(p), budget.spent, p.coins], [23, 31, 5940, 42])
    budget.snapshot('ready-for-24')
    break
  }
}

if (mode === 'repair') {
  for (const { level, shifts } of campaign) {
    for (const [part, s] of shifts.entries()) {
      if (p.marks[s.id].a && shifts.length > 1) continue
      const result = budget.sell(planFor(p, level, part))
      assert.ok(result.gained > 0)
    }
    assert.equal(levelStars(p, level), 3)
    if (level % 25 === 0) budget.snapshot('replay-' + level)
  }
}
if (mode !== 'bridge') {
  assert.equal(budget.chests, 6300)
  assert.deepEqual(budget.paid.slice(0, 3), [35, 32, 32])
}
if (mode === 'base') {
  assert.equal(p.coins, 0)
  assert.equal(budget.spent, 37800)
  assert.equal(p.display.entries.length, studio.display[0])
  assert.ok(saveSet(p))
  assert.equal(p.pavilion.sets.length, studio.sets[0])
  assert.ok(!saveSet(p, 1) && pavilionUpgrades.every((k) => !buyPavilion(p, k)))
  for (const difficulty of [0, 1, 2] as Difficulty[]) {
    const q = restored(p)
    const branch = new Budget(q)
    branch.paid = budget.paid.slice()
    const coins = []
    let served = 0, elapsed = 0
    while (branch.paid[3] < 6) {
      assert.ok(q.friends.freeDays < 50)
      const day = branch.sell(freePlan(q, 'own', difficulty), false, 0.6)
      coins.push(day.coins)
      served += day.served
      elapsed += day.elapsed
    }
    assert.equal(branch.spent, sum(pavilionUpgrades.flatMap((k) => economy.ownShopCosts[k])))
    assert.equal(restored(q).coins, sum(coins) - 4500)
    console.log('free', difficulty, JSON.stringify({
      days: q.friends.freeDays, served, elapsed, reputation: q.reputation, coins, wallet: q.coins,
    }))
  }
} else if (mode !== 'bridge') {
  assert.equal(budget.spent, 42300)
  assert.equal(budget.costs.size, 105)
  if (mode === 'basket') {
    assert.equal(budget.extra, 4529)
    assert.equal(p.sun, 41)
    assert.deepEqual(tokens, { stock: 3, choice: 3, sun: 49 })
    console.log('basket', tokens, 'garden', p.garden.record, p.garden.energy)
  }
}
