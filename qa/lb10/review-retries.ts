// node --import tsx qa/lb10/review-retries.ts
// Only model time advances. No DOM, sleeps, saved fixtures or scripted payouts.
import assert from 'node:assert/strict'
import { campaign, cap, config, materialIds, supplies, type Material } from '../../src/lb10/catalog'
import { fresh, restoreBloom, type Bloom } from '../../src/lb10/profile'
import { nextPart, planFor } from '../../src/lb10/plan'
import { levelStars, replaySales, totalStars } from '../../src/lb10/campaign'
import { buy, offers } from '../../src/lb10/equipment'
import { act, advance, validateRun, type Action, type Preparation, type Run } from '../../src/lb10/counter'
import { nextArrival } from '../../src/lb10/counter-orders'
import { mailEvent, updateMail } from '../../src/lb10/daily'
import { startShift, finishShift } from '../../src/lb10/session'
import { friendBonuses } from '../../src/lb10/friends'
import { visitFor } from '../../src/lb10/requests'
import { plant } from '../../src/lb10/garden'
import { purchase, type Purchases } from '../../tests/lb10-pace'

const day = new Date(2027, 0, 2, 12).getTime()
const round = (n: number) => +n.toFixed(3)
const restore = (p: Bloom): Bloom => restoreBloom(JSON.parse(JSON.stringify(p)))
type Style = {
  read: number
  tap: number
  every?: number
  details?: boolean
  aimWhileBusy?: boolean
  priority?: 'patience' | 'stems'
}
const standard: Style = { read: 0.75, tap: 0.75 }
const hesitant: Style = { read: 2.5, tap: 1.25, every: 3 }

// Every Nth ticket attempts a neighbouring unlocked ribbon on that page.
// If it belongs to a different customer the game may accept the ribbon.
// This player then discards and rebuilds. Only the engine counts mistakes.
function play(p: Bloom, r: Run, style: Style, stopAfter = Infinity) {
  const pageSize = config.shopView.pageSize
  const selected = { paper: 0, ribbon: 0, charm: 0 }
  const pages = (group: Material): string[] => {
    const available = new Set<string | null>(supplies(group, r.plan.level))
    for (const g of r.plan.guests) for (const o of g.orders) available.add(o.bouquet[group])
    if (r.plan.special) available.add(r.plan.special.bouquet[group])
    return materialIds(group).filter((id) => available.has(id))
  }
  const confused = new Set<number>()
  let readings = 0,
    taps = 0,
    turns = 0,
    discarded = 0,
    outside = 0
  const tick = (seconds: number) => advance(r, seconds)
  const discard = () => {
    if (!r.tray.stems.length || r.status !== 'playing') return
    if (r.tray.job) tick(r.tray.left)
    tick(style.tap)
    if (r.status !== 'playing') return
    assert(act(r, { type: 'discard' }).ok)
    taps++
    discarded++
  }
  while (r.status === 'playing') {
    assert(readings < 200, r.plan.id + ' stalled')
    const waiting = r.guests.filter((g) => !g.special)
    if (style.priority === 'patience') waiting.sort((a, b) => a.left / a.patience - b.left / b.patience)
    if (style.priority === 'stems')
      waiting.sort((a, b) => a.orders[0].bouquet.bySlot.length - b.orders[0].bouquet.bySlot.length)
    const g = waiting[0]
    if (!g || r.score.served >= stopAfter) {
      const dt = Math.min(
        nextArrival(r),
        ...waiting.map((g) => g.left),
        r.limit === null ? Infinity : r.limit - r.elapsed,
      )
      assert(dt > 0 && Number.isFinite(dt))
      tick(dt)
      continue
    }
    const o = g.orders[0],
      b = o.bouquet
    const here = () => r.status === 'playing' && r.guests.includes(g)
    const tap = (action: Action, allowWrong = false) => {
      tick(style.tap)
      if (!here()) return false
      assert(!r.tray.job, 'No clicks during wrapping or tying')
      const result = act(r, action)
      taps++
      if (!result.ok) {
        assert(allowWrong && result.reason === 'wrong', r.plan.id + ' ' + action.type + ' ' + result.reason)
        return false
      }
      if (result.sale) mailEvent(p, day, { type: 'counter', run: r })
      // The baseline waits and only then starts moving. In the separate
      // sensitivity check, movement to the next control can overlap a job.
      tick(Math.max(0, r.tray.left - (style.aimWhileBusy ? style.tap : 0)))
      return true
    }
    function browse(group: Material, id: string) {
      const ids: string[] = pages(group)
      const index = ids.indexOf(id)
      assert(index >= 0)
      const dest = Math.floor(index / pageSize)
      while (selected[group] !== dest && here()) {
        tick(style.tap)
        if (!here()) break
        selected[group] = (selected[group] + 1) % Math.ceil(ids.length / pageSize)
        turns++
        taps++
      }
    }
    readings++
    if (style.details) {
      // The first click opens the ticket on an empty tray. Reading and
      // closing it pause the counter. Charge both in the separate wall model.
      tick(style.tap)
      if (here()) {
        outside += style.read + style.tap
        taps += 2
      }
    } else tick(style.read)
    const needed = b.bySlot.slice()
    while (needed.length && here()) {
      const stock = needed.map((id) => r.buckets.find((x) => x.id === id)!)
      const index = stock.findIndex((x) => x.stock > 0)
      if (index < 0) {
        const left = Math.min(...stock.map((x) => x.left))
        assert(left > 0)
        tick(left)
      } else tap({ type: 'stem', id: needed.splice(index, 1)[0] })
    }
    if (here()) {
      browse('paper', b.paper)
      if (here()) tap({ type: 'paper', id: b.paper })
    }
    if (here() && !r.tray.ribbon) {
      browse('ribbon', b.ribbon)
      if (here() && style.every && readings % style.every === 0 && !confused.has(o.id)) {
        const wrong = materialIds('ribbon').find(
          (id) =>
            id !== b.ribbon &&
            pages('ribbon').includes(id) &&
            Math.floor(pages('ribbon').indexOf(id) / pageSize) === selected.ribbon,
        )
        if (wrong) {
          confused.add(o.id)
          const accepted = tap({ type: 'ribbon', id: wrong }, true)
          if (here()) tick(style.read)
          if (accepted) {
            discard()
            continue
          }
        }
      }
      if (here()) tap({ type: 'ribbon', id: b.ribbon })
    }
    if (here() && b.charm && !r.tray.charm) {
      browse('charm', b.charm)
      if (here()) tap({ type: 'charm', id: b.charm })
    }
    if (here()) tap({ type: 'give', guest: g.id, order: o.id })
    discard()
  }
  return { readings, taps, turns, discarded, wrongTried: confused.size, paused: round(outside) }
}
type Options = { prep?: Preparation; stopAfter?: number }
function attempt(p: Bloom, level: number, part: number, style: Style, opt: Options = {}) {
  assert(level <= cap(p.cleared))
  updateMail(p, day)
  const before = {
    coins: p.coins,
    marks: structuredClone(p.marks),
    wins: p.wins,
    last: p.lastSettlement,
    growth: p.garden.lastGrowth,
    cleared: p.cleared,
  }
  const plan = planFor(p, level, part, {
    ...friendBonuses(p),
    specialVisit: visitFor(p, level, part),
    prep: opt.prep,
  })
  assert(startShift(p, plan))
  const r = p.run!
  const actions = play(p, r, style, opt.stopAfter)
  validateRun(r)
  if (r.status === 'won') mailEvent(p, day, { type: 'win', run: r })
  const mail = (r.post ?? []).reduce((n, x) => n + (x.kind === 'coins' ? x.amount : 0), 0)
  assert.equal(mail, p.coins - before.coins)
  const pay = finishShift(p)
  if (r.status === 'won') {
    assert(pay)
    assert.equal(pay.firstShift, !before.marks[plan.id])
    assert.equal(p.wins, before.wins + 1)
    if (!pay.firstShift) {
      assert.equal(pay.base, replaySales(r.score.sales))
      assert.equal(pay.bonus + pay.extra, 0)
    }
    assert.equal(finishShift(p), undefined)
    assert.equal(restore(p).payout?.coins, pay.coins)
    delete p.payout
  } else {
    assert.equal(r.status, 'failed')
    assert.equal(pay, undefined)
    assert.deepEqual(p.marks, before.marks)
    assert.equal(p.wins, before.wins)
    assert.equal(p.cleared, before.cleared)
    assert.equal(p.lastSettlement, before.last)
    assert.equal(p.garden.lastGrowth, before.growth)
    const reopened = restore(p)
    assert.equal(reopened.run?.failure, r.failure)
    assert.equal(reopened.run?.attempt, r.attempt)
    assert.equal(reopened.run?.score.sales, r.score.sales)
    assert.equal(reopened.coins, p.coins)
    assert.equal(reopened.sun, p.sun)
    assert.deepEqual(reopened.marks, p.marks)
    assert.deepEqual(reopened.boosters, p.boosters)
    // Both Back and Retry release the failed run in shifts.ts.
    delete p.run
  }
  assert.equal(p.coins, before.coins + mail + (pay?.coins ?? 0))
  assert(p.coins >= 0 && p.sun >= 0)
  return {
    id: plan.id,
    won: !!pay,
    reason: r.failure,
    attempt: r.attempt,
    sec: round(r.elapsed),
    limit: r.limit,
    served: r.score.served,
    need: plan.required,
    lost: r.score.lost,
    errors: r.score.errors,
    ...actions,
    sales: r.score.sales,
    reward: pay?.coins ?? 0,
    bonus: pay?.bonus ?? 0,
    chest: pay?.chest ?? 0,
    mail,
    coins: p.coins,
    sun: p.sun,
    clocks: p.boosters.clock,
    stars: pay?.gained ?? 0,
  }
}

type Row = ReturnType<typeof attempt>
// A single style stops at first failure. A sequence changes one habit
// after two identical failures, via normal retries on the recovered profile.
function journey(style: Style | Style[], until = 23, mode: Purchases = 'none') {
  const habits = Array.isArray(style) ? style : [style]
  let p = fresh(),
    spent = 0,
    reserve = 0,
    stage = 0,
    misses = 0
  const rows: Row[] = []
  for (const l of campaign.slice(0, until)) {
    for (const [part] of l.shifts.entries()) {
      for (;;) {
        const row = attempt(p, l.level, part, habits[stage])
        rows.push(row)
        reserve += row.mail
        if (row.won) {
          // Keep the entire daily bonus untouched. Postpone a batch if it
          // would dip into that reserve, without rewriting the real wallet.
          if (mode !== 'none') {
            const batch = purchase(structuredClone(p), l.chapter - 1, mode)
            if (batch.spent <= p.coins - reserve) spent += purchase(p, l.chapter - 1, mode).spent
          }
          assert(p.coins >= reserve)
          misses = 0
          break
        }
        if (stage === habits.length - 1) return { p, rows, spent }
        p = restore(p)
        if (++misses === 2) {
          stage++
          misses = 0
        }
      }
    }
  }
  return { p, rows, spent }
}
type Journey = ReturnType<typeof journey>
function describe({ p, rows, spent }: Journey) {
  const last = rows.at(-1)!
  const earned = rows.reduce((n, r) => n + r.reward, 0)
  const mail = rows.reduce((n, r) => n + r.mail, 0)
  const failed = rows.filter((r) => !r.won)
  assert.equal(p.coins, earned + mail - spent)
  assert.equal(p.wins, rows.length - failed.length)
  assert.equal(p.attempts, rows.length)
  return {
    cleared: p.cleared,
    won: p.wins,
    failed: failed.length,
    failedAt: failed.map((x) => x.id).join(','),
    failedSec: round(failed.reduce((n, r) => n + r.sec, 0)),
    failedPausedSec: round(failed.reduce((n, r) => n + r.paused, 0)),
    blocked: last.won ? '' : last.id,
    reason: last.reason,
    lastServed: last.served + '/' + last.need,
    errors: rows.reduce((n, r) => n + r.errors, 0),
    discarded: rows.reduce((n, r) => n + r.discarded, 0),
    lost: rows.reduce((n, r) => n + r.lost, 0),
    stars: totalStars(p),
    earned,
    chests: rows.reduce((n, r) => n + r.chest, 0),
    mail,
    spent,
    coins: p.coins,
    sun: p.sun,
  }
}

function firstTray() {
  const p = fresh()
  assert(startShift(p, planFor(p, 1, 0)))
  const r = p.run!
  const b = r.buckets[0]
  const ticket = r.guests[0].orders[0].bouquet
  assert(act(r, { type: 'stem', id: b.id }).ok)
  advance(r, 1)
  const early = act(r, { type: 'ribbon', id: ticket.ribbon })
  assert.deepEqual(early, { ok: false, reason: 'paper' })
  assert.equal(r.score.errors, 0)
  advance(r, b.left)
  const stock = b.stock
  const wrong = act(r, { type: 'stem', id: b.id })
  assert.deepEqual(wrong, { ok: false, reason: 'wrong' })
  assert.equal(r.score.errors, 1)
  assert.equal(b.stock, stock)
  assert.deepEqual(r.tray.stems, [b.id])
  assert(act(r, { type: 'undo' }).ok)
  assert.equal(r.tray.stems.length, 0)
  assert.equal(b.stock, b.capacity)
  assert.equal(r.score.sales, 0)
  validateRun(r)
  return { early, wrong, errors: r.score.errors, stock: b.stock }
}

function broke() {
  let p = fresh()
  const rows: Row[] = []
  for (const level of [1, 2]) {
    for (let i = 0; i < 3; i++) {
      const row = attempt(p, level, 0, standard, { stopAfter: level })
      assert.equal(row.reason, 'lost')
      assert(row.sales > 0)
      assert.equal(row.coins + row.sun + row.reward, 0)
      rows.push(row)
      p = restore(p)
    }
    if (level === 1) {
      rows.push(attempt(p, 1, 0, standard))
      assert.equal(p.coins, 30)
      assert(buy(p, 'bucket', 0))
      assert.equal(p.coins, 0)
    }
  }
  const first = attempt(p, 2, 0, { read: 2.5, tap: 1.2, every: 2 })
  assert.deepEqual([first.errors, first.reward, first.stars], [2, 45, 1])
  const improved = attempt(p, 2, 0, standard),
    repeated = attempt(p, 2, 0, standard)
  assert.deepEqual([improved.stars, repeated.stars, levelStars(p, 2)], [2, 0, 3])
  assert.equal(improved.reward, 13)
  assert.equal(repeated.reward, 13)
  return [...rows, first, improved, repeated]
}

function interrupted() {
  let p = journey(standard, 4).p
  const first = attempt(p, 5, 0, hesitant)
  assert(first.won)
  const mark = structuredClone(p.marks[first.id])
  const rows = [first]
  for (let i = 0; i < 3; i++) {
    const row = attempt(p, 5, 1, hesitant)
    rows.push(row)
    assert.equal(row.reason, 'time')
    assert.equal(row.sales, 60)
    assert.equal(row.coins, first.coins)
    p = restore(p)
    assert.deepEqual(p.marks[first.id], mark)
    assert.deepEqual([p.cleared, nextPart(p, 5), levelStars(p, 5), p.boosters.clock], [4, 1, 0, 0])
  }
  const second = attempt(p, 5, 1, { ...hesitant, details: true })
  assert(second.won)
  assert.deepEqual(
    [second.served, second.need, first.reward, second.reward, p.boosters.clock],
    [11, 11, 48, 74, 2],
  )
  assert.deepEqual(p.marks[first.id], mark)
  assert.equal(p.cleared, 5)
  assert.equal(plant(p, 'daisy.yellow'), 'planted')
  const failed = attempt(p, 5, 0, standard, { prep: 'clock', stopAfter: 0 })
  p = restore(p)
  assert.equal(failed.reason, 'lost')
  assert.deepEqual([p.boosters.clock, p.garden.pots[0].left], [1, 1])
  const retry = attempt(p, 5, 0, standard)
  assert(retry.won)
  assert.deepEqual([p.boosters.clock, p.garden.pots[0].left, retry.reward], [1, 0, 24])
  return [...rows, second, failed, retry]
}

function postOnFailure() {
  let p = journey(standard, 4).p
  const rows = []
  for (let i = 0; i < 3; i++) {
    const row = attempt(p, 5, 0, { read: 3, tap: 1.5 })
    assert.equal(row.reason, 'time')
    assert.equal(row.reward, 0)
    assert(row.sales > 0)
    rows.push(row)
    p = restore(p)
  }
  assert.deepEqual(
    rows.map((x) => [x.mail, x.coins, x.sun]),
    [
      [20, 255, 0],
      [0, 255, 1],
      [0, 255, 1],
    ],
  )
  assert.equal(p.mail.activeDays, 1)
  assert.deepEqual(
    p.mail.tasks.filter((x) => x.progress === x.target).map((x) => [x.id, x.target]),
    [
      ['deliveries', 10],
      ['species', 2],
    ],
  )
  return rows
}

function saveForBow() {
  const { p, spent } = journey(standard, 4, 'wedding')
  const quote = offers(p, 0).find((o) => o.kind === 'bow')!
  assert.deepEqual([spent, p.coins, quote.cost], [180, 55, 90])
  assert.equal(buy(p, 'bow', 0), false)
  const repeat = attempt(p, 4, 0, standard)
  assert.deepEqual([repeat.reward, repeat.mail, p.coins], [30, 20, 105])
  const paid = structuredClone(p)
  const without = structuredClone(p)
  assert(buy(paid, 'bow', 0))
  assert.equal(paid.coins, 15)
  // The same route can afford the station without depending on mail.
  const topUp = attempt(p, 1, 0, standard)
  assert(55 + repeat.reward + topUp.reward >= quote.cost)
  assert(buy(p, 'bow', 0))
  const style: Style = { read: 1.5, tap: 1.5, every: 3 }
  const first = attempt(without, 5, 0, style)
  const second = attempt(without, 5, 1, style)
  const bought = attempt(paid, 5, 0, style)
  const cleared = attempt(paid, 5, 1, style)
  assert(first.won && bought.won)
  assert.equal(second.reason, 'time')
  assert(cleared.won)
  assert(buy(without, 'bow', 0))
  const rescued = attempt(without, 5, 1, style)
  assert(rescued.won)
  assert.equal(rescued.reward, cleared.reward)
  return { repeat, topUp, first, second, bought, cleared, rescued }
}

function compare() {
  const base = journey(standard, 4).p
  const second = structuredClone(base)
  assert(attempt(second, 5, 0, standard).won)
  const methods = ['normal', 'shortOrders', 'patience', 'ticket', 'bows', 'bowsTicket'] as const
  const rows = []
  for (const read of [1.5, 2, 2.5, 3, 4, 5])
    for (const tap of [1, 1.25, 1.5, 1.75])
      for (const every of [0, 3]) {
        for (const [part, p] of [base, second].entries()) {
          const scores = methods.map((method) => {
            const q = structuredClone(p)
            if (method === 'bows' || method === 'bowsTicket') assert(buy(q, 'bow', 0))
            const row = attempt(q, 5, part, {
              read,
              tap,
              every,
              priority: method === 'patience' ? 'patience' : method === 'shortOrders' ? 'stems' : undefined,
              details: method === 'ticket' || method === 'bowsTicket',
            })
            return row
          })
          rows.push({ read, tap, every, part, scores })
        }
      }
  const comparison = []
  for (const part of [0, 1])
    for (const every of [0, 3]) {
      const group = rows.filter((x) => x.part === part && x.every === every)
      for (const [index, method] of methods.entries())
        comparison.push({
          part: part + 1,
          every,
          method,
          won: group.filter((x) => x.scores[index].won).length,
          recovered: group.filter((x) => x.scores[index].won && !x.scores[0].won).length,
          worse: group.filter((x) => !x.scores[index].won && x.scores[0].won).length,
          tested: group.length,
        })
    }
  return { rows, comparison }
}

function slowHands() {
  const first = journey(standard, 4).p
  const samples = []
  for (const tap of [1.75, 2, 2.25])
    for (const every of [0, 3])
      for (const aimWhileBusy of [false, true]) {
        const p = structuredClone(first)
        const style = { read: 4, tap, every, details: true, aimWhileBusy }
        const a = attempt(p, 5, 0, style)
        const b = a.won ? attempt(p, 5, 1, style) : null
        samples.push({
          tap,
          every,
          aimWhileBusy,
          first: a.served,
          second: b?.served,
          firstSec: a.sec,
          secondSec: b?.sec,
          cleared: p.cleared,
        })
      }
  return samples
}

function routes() {
  const details = { ...hesitant, details: true }
  const profiles: Record<string, Style | Style[]> = {
    reference: standard,
    slower: { read: 1.75, tap: 1 },
    mistakes: { read: 1.75, tap: 1, every: 3 },
    reading: { read: 2.5, tap: 1.25 },
    hesitant,
    details,
    verySlow: { read: 3, tap: 1.5 },
    verySlowDetails: { read: 3, tap: 1.5, details: true },
    learn: [hesitant, details, { ...details, every: 0 }],
  }
  const rows = []
  for (const [name, style] of Object.entries(profiles))
    for (const mode of ['none', 'wedding'] as const) {
      const j = journey(style, 23, mode)
      const result = describe(j)
      if (name === 'learn') {
        assert.equal(result.cleared, 23)
        assert(result.earned >= 5940)
        assert.equal(result.spent, mode === 'none' ? 0 : 5940)
      }
      rows.push({ name, mode, ...result })
    }
  return rows
}

const route = routes()
const grid = compare()
const cases = {
  firstTray: firstTray(),
  broke: broke(),
  interrupted: interrupted(),
  post: postOnFailure(),
  bow: saveForBow(),
  movement: slowHands(),
}
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ route, grid, cases }))
} else {
  console.table(route, [
    'name',
    'mode',
    'cleared',
    'blocked',
    'failed',
    'errors',
    'stars',
    'earned',
    'mail',
    'spent',
    'coins',
  ])
  console.table(grid.comparison)
  console.table(cases.movement)
  console.log(cases.firstTray)
  for (const [label, rows] of Object.entries({
    broke: cases.broke,
    interrupted: cases.interrupted,
    post: cases.post,
    bow: cases.bow,
  })) {
    console.log(label)
    console.table(rows, [
      'id',
      'reason',
      'sec',
      'served',
      'need',
      'errors',
      'sales',
      'reward',
      'mail',
      'coins',
      'sun',
      'clocks',
      'stars',
    ])
  }
}
