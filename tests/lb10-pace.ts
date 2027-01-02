import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { campaign, config, sum, supplies, type Material } from '../src/lb10/catalog'
import {
  act,
  advance,
  allOrders,
  createRun,
  outcome,
  validateRun,
  type Action,
  type Run,
} from '../src/lb10/counter'
import { settle, totalStars, validateMarks } from '../src/lb10/campaign'
import { buy, offers, type Offer } from '../src/lb10/equipment'
import { grow, unlockBase } from '../src/lb10/garden'
import { planFor } from '../src/lb10/plan'
import { fresh, restoreBloom, type Bloom } from '../src/lb10/profile'

export type Purchases = 'none' | 'wedding' | 'all'
const rehearsal = { bucket: 5, bed: 4, paper: 4, bow: 4, estate: 3 }

// One decision to read a ticket, then one per tap, including material pages.
// All waits use the real counter. No stock, timers, queue or rewards are injected.
export function serve(run: Run, step: number, rank = 1) {
  let taps = 0,
    turns = 0,
    stockWait = 0,
    peak = 0,
    read = 0
  const tick = (seconds: number) => {
    advance(run, seconds)
    peak = Math.max(peak, allOrders(run).length)
  }
  const pages = { paper: 0, ribbon: 0, charm: 0 }
  const visit = (section: Material, id: string) => {
    const ids: string[] = supplies(section, run.plan.level, rank)
    const page = Math.floor(ids.indexOf(id) / config.shopView.pageSize)
    assert.ok(page >= 0, 'Unknown ' + id)
    const gap = Math.abs(page - pages[section])
    const distance = Math.min(gap, Math.ceil(ids.length / config.shopView.pageSize) - gap)
    pages[section] = page
    turns += distance
    tick(distance * step)
  }
  while (run.status === 'playing') {
    const guest = run.guests.find((g) => !g.special)
    assert.ok(guest, run.plan.id + ' has an empty counter')
    peak = Math.max(peak, allOrders(run).length)
    const order = guest.orders[0],
      b = order.bouquet
    const present = () => run.status === 'playing' && run.guests.includes(guest)
    const tap = (action: Action) => {
      tick(step)
      if (!present()) return
      taps++
      const result = act(run, action)
      assert.ok(result.ok, [run.plan.id, order.id, action.type, result.reason].join(' '))
      tick(run.tray.left)
    }
    read++
    tick(step)
    const stems = b.bySlot.slice()
    while (stems.length && present()) {
      const stocks = stems.map((id) => run.buckets.find((bucket) => bucket.id === id)!)
      const i = stocks.findIndex((b) => b.stock > 0)
      if (i < 0) {
        const wait = Math.min(...stocks.map((b) => b.left))
        assert.ok(wait > 0, 'Missing refill')
        stockWait += wait
        tick(wait)
        continue
      }
      tap({ type: 'stem', id: stems.splice(i, 1)[0] })
    }
    if (present()) {
      visit('paper', b.paper)
      tap({ type: 'paper', id: b.paper })
    }
    if (present() && !run.tray.ribbon) {
      visit('ribbon', b.ribbon)
      tap({ type: 'ribbon', id: b.ribbon })
    }
    if (present() && b.charm && !run.tray.charm) {
      visit('charm', b.charm)
      tap({ type: 'charm', id: b.charm })
    }
    if (present()) tap({ type: 'give', guest: guest.id, order: order.id })
    if (run.status === 'playing' && run.tray.stems.length) {
      tick(step)
      taps++
      if (run.status === 'playing') assert.ok(act(run, { type: 'discard' }).ok)
    }
  }
  return { taps, turns, read, stockWait, peak }
}

export function purchase(p: Bloom, index: number, mode: Purchases) {
  let spent = 0,
    paid = 0
  if (mode === 'none') return { spent, paid }
  for (;;) {
    const candidate: Offer | undefined = offers(p, index)
      .filter(
        (o) =>
          o.available && (mode === 'all' || index !== 0 || p.cleared >= 25 || o.rank < rehearsal[o.kind]),
      )
      .sort((a, b) => a.cost - b.cost)[0]
    if (!candidate) break
    const before = p.coins
    assert.ok(buy(p, candidate.kind, candidate.index))
    assert.ok(candidate.cost > 0 && p.coins >= 0)
    assert.equal(before - p.coins, candidate.cost)
    spent += candidate.cost
    paid++
  }
  return { spent, paid }
}

export function playCampaign(step: number, mode: Purchases, seed = config.service.seed) {
  let p = fresh(),
    spent = 0,
    paid = 0,
    atWedding = 0
  let weddingGear = structuredClone(p.gear)
  const shifts = []
  for (const l of campaign) {
    if (l.level === 24) {
      atWedding = spent
      weddingGear = structuredClone(p.gear)
    }
    for (const [part, s] of l.shifts.entries()) {
      const plan = planFor(p, l.level, part, { seed })
      const run = createRun(plan, ++p.attempts)
      const actions = serve(run, step)
      validateRun(run)
      assert.equal(
        run.status,
        'won',
        `${s.id} ${step}s ${mode} ${run.failure} ${run.score.served}/${plan.required} in ${run.elapsed}s`,
      )
      const result = settle(p, run)
      assert.ok(result, s.id)
      assert.equal(settle(p, run), null, 'Duplicate settlement')
      validateMarks(p)
      grow(p.garden, run.attempt)
      unlockBase(p)
      const purchases = purchase(p, l.chapter - 1, mode)
      spent += purchases.spent
      paid += purchases.paid
      const { a, b } = outcome(run)
      shifts.push({
        ...actions,
        ...result,
        ...purchases,
        id: s.id,
        chapter: l.chapter,
        time: run.elapsed,
        target: s.targetSeconds,
        quick: run.score.quick,
        lost: run.score.lost,
        missed: !a || (plan.goals.length === 2 && !b),
        served: run.score.served,
        planned: sum(plan.guests.map((g) => g.orders.length)),
        credit: p.coins,
      })
      p = restoreBloom(JSON.parse(JSON.stringify(p)))
    }
  }
  const time = sum(shifts.map((s) => s.time))
  const summary = {
    step,
    mode,
    seed,
    levels: p.cleared,
    shifts: shifts.length,
    stars: totalStars(p),
    paid,
    spent,
    atWedding,
    chest: sum(shifts.map((s) => s.chest)),
    coins: p.coins,
    sun: p.sun,
    served: sum(shifts.map((s) => s.served)),
    losses: sum(shifts.map((s) => s.lost)),
    stockMinutes: +(sum(shifts.map((s) => s.stockWait)) / 60).toFixed(2),
    counterMinutes: +(time / 60).toFixed(2),
    withMenus: +(time / 60 + 32).toFixed(2),
  }
  return { p, shifts, summary, weddingGear }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cases: [number, Purchases][] = [
    [0.5, 'all'],
    [0.75, 'wedding'],
    [0.75, 'none'],
    [0.85, 'none'],
    [0.9, 'wedding'],
    [0.9, 'none'],
  ]
  const results = cases.map(([step, mode]) => playCampaign(step, mode))
  console.table(results.map((r) => r.summary))
  const { shifts } = results.find((r) => r.summary.step === 0.75 && r.summary.mode === 'none')!
  console.table(
    [1, 2, 3].map((chapter) => {
      const rows = shifts.filter((r) => r.chapter === chapter)
      return {
        chapter,
        shifts: rows.length,
        bouquets: sum(rows.map((r) => r.planned)),
        minutes: +(sum(rows.map((r) => r.time)) / 60).toFixed(2),
        target: sum(rows.map((r) => r.target)) / 60,
        sales: sum(rows.map((r) => r.base)),
        premium: sum(rows.map((r) => r.bonus)),
        chest: sum(rows.map((r) => r.chest)),
        total: sum(rows.map((r) => r.coins)),
        sun: sum(rows.map((r) => r.sun)),
      }
    }),
  )
  if (process.argv.includes('--details'))
    console.table(
      shifts.map(({ id, target, time, planned, lost, missed, base, bonus, chest, coins }) => ({
        id,
        target,
        time: +time.toFixed(2),
        planned,
        lost,
        missed,
        base,
        bonus,
        chest,
        coins,
      })),
    )
}
