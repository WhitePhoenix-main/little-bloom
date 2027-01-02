import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  chapterStars,
  levelBase,
  levelStars,
  nextPart,
  settle,
  totalStars,
  validateMarks,
} from '../src/lb10/campaign'
import { campaign, economy, sum } from '../src/lb10/catalog'
import { act, advance, createRun } from '../src/lb10/counter'
import { through } from '../src/lb10/fixtures'
import { grow, unlockBase } from '../src/lb10/garden'
import { planFor } from '../src/lb10/plan'
import { fresh, restoreBloom, type Bloom } from '../src/lb10/profile'
import { startShift, finishShift } from '../src/lb10/session'
import { serve } from './lb10-pace'

function win(p: Bloom, run = createRun(planFor(p), ++p.attempts)) {
  serve(run, 0.5)
  assert.equal(run.status, 'won')
  const result = settle(p, run)
  assert.ok(result)
  assert.equal(settle(p, run), null)
  validateMarks(p)
  unlockBase(p)
  grow(p.garden, run.attempt)
  return result
}
function reload(p: Bloom) {
  return restoreBloom(JSON.parse(JSON.stringify(p)))
}

test('E · the profile transaction restores live shifts and settled results for all 144 consecutive wins', () => {
  let p = fresh()
  for (const l of campaign)
    for (const [part, s] of l.shifts.entries()) {
      const plan = planFor(p)
      assert.equal(plan.id, s.id)
      assert.ok(startShift(p, plan))
      assert.ok(!startShift(p, plan))
      p = reload(p)
      assert.ok(p.run)
      serve(p.run, 0.75)
      p = reload(p)
      assert.equal(p.run?.status, 'won')
      const won = finishShift(p)
      assert.ok(won)
      assert.equal(won.level, l.level)
      assert.equal(won.part, part)
      assert.equal(won.base + won.bonus, s.firstWinTargetCoins)
      assert.equal(won.firstLevel, part === l.shifts.length - 1)
      assert.equal(won.firstShift, true)
      p = reload(p)
      assert.equal(p.payout?.attempt, s.sequence)
      const snapshot = JSON.stringify(p)
      assert.equal(finishShift(p), undefined)
      assert.equal(JSON.stringify(p), snapshot)
    }
  assert.equal(p.cleared, 75)
  assert.equal(totalStars(p), 225)
  assert.equal(p.wins, 144)
  assert.equal(p.garden.lastGrowth, 144)
})

test('E · a partial shift, failure or abandoned attempt pays nothing, and a delayed callback is stale', () => {
  const p = fresh()
  const run = createRun(planFor(p), ++p.attempts)
  assert.equal(settle(p, run), null)
  const id = 'daisy.white'
  for (const action of [
    { type: 'stem', id },
    { type: 'paper', id: 'cream' },
    { type: 'ribbon', id: 'red' },
    { type: 'give', guest: 1 },
  ] as const) {
    assert.ok(act(run, action).ok)
    advance(run, run.tray.left)
  }
  assert.ok(run.score.sales > 0)
  advance(run, run.guests[0].left + 1)
  assert.equal(run.status, 'failed')
  assert.equal(settle(p, run), null)
  assert.equal(p.coins, 0)
  assert.equal(p.wins, 0)
  assert.deepEqual(p.marks, {})
  const delayed = createRun(planFor(p), ++p.attempts)
  serve(delayed, 0.5)
  const latest = createRun(planFor(p), ++p.attempts)
  assert.equal(settle(p, delayed), null)
  assert.equal(win(p, latest).coins, 30)
  assert.equal(settle(reload(p), latest), null)
  assert.equal(p.coins, 30)
})

test('E · a missed bouquet reduces first pay, a replay grants only half the base and keeps both records', () => {
  const p = through(3)
  const plan = planFor(p)
  const run = createRun(plan, ++p.attempts)
  advance(run, run.guests[0].left + 0.1)
  assert.equal(run.score.lost, 1)
  const result = win(p, run)
  assert.equal(result.stars, 2)
  assert.equal(result.base + result.bonus, plan.firstWinTargetCoins - plan.guests[0].orders[0].price)
  const paid = levelBase(p, 4)
  const retry = createRun(planFor(p, 4), ++p.attempts)
  const improved = win(p, retry)
  assert.equal(improved.stars, 3)
  assert.equal(improved.gained, 1)
  assert.equal(improved.firstShift, false)
  assert.equal(improved.firstLevel, false)
  assert.equal(improved.coins, Math.round(retry.score.sales / 2))
  assert.equal(improved.bonus + improved.sun, 0)
  assert.equal(levelBase(p, 4), paid)
  assert.equal(p.cleared, 4)
  assert.equal(p.marks[plan.id].seconds, retry.elapsed)
})

test('E · first sale bonus is additive, per-receipt rounded and excluded from level doubling and replays', () => {
  const p = through(20)
  const plan = planFor(p, 21, 0, { prep: 'basket', bonus: 3 })
  const run = createRun(plan, ++p.attempts)
  const result = win(p, run)
  assert.equal(result.base, run.score.sales)
  assert.equal(result.base + result.bonus, plan.firstWinTargetCoins)
  const expected = sum(run.receipts.map((s) => Math.round(s.price * 1.33) - s.price))
  assert.ok(expected > 0)
  assert.equal(result.extra, expected)
  assert.equal(result.coins - result.chest, plan.firstWinTargetCoins + expected)
  assert.equal(levelBase(p, 21), plan.firstWinTargetCoins)
  const again = win(p, createRun(plan, ++p.attempts))
  assert.equal(again.extra + again.bonus + again.chest + again.sun, 0)
  assert.equal(again.coins, Math.round(result.base / 2))
  assert.equal(levelBase(p, 21), plan.firstWinTargetCoins)
})

test('E · earning a previously missed star opens one chapter chest, even when replaying a single earlier shift', () => {
  let p = fresh()
  const first = createRun(planFor(p), ++p.attempts)
  assert.ok(act(first, { type: 'stem', id: 'daisy.white' }).ok)
  assert.equal(act(first, { type: 'paper', id: 'sky' }).ok, false)
  assert.ok(act(first, { type: 'discard' }).ok)
  assert.equal(win(p, first).stars, 2)
  while (p.cleared < 10) {
    assert.equal(win(p).chest, 0)
    p = reload(p)
  }
  assert.equal(chapterStars(p, 0), 29)
  const before = p.sun
  const better = win(p, createRun(planFor(p, 1), ++p.attempts))
  assert.equal(better.gained, 1)
  assert.equal(better.chest, 140)
  assert.deepEqual(
    better.rewards.filter((r) => r.kind === 'chest'),
    [{ kind: 'chest', amount: 140 }],
  )
  assert.equal(totalStars(p), 30)
  p = reload(p)
  const same = win(p, createRun(planFor(p, 1), ++p.attempts))
  assert.equal(same.gained + same.chest, 0)
  assert.equal(p.sun, before)
  assert.equal(totalStars(p), 30)
})

test('E · double and triple shifts merge only the best bonus result of each part', () => {
  const p = through(60)
  for (const l of campaign.slice(58, 60)) for (const s of l.shifts) p.marks[s.id].a = false
  for (const level of [59, 60]) {
    const row = campaign[level - 1]
    assert.equal(levelStars(p, level), 1)
    for (const [i] of row.shifts.entries()) {
      const result = win(p, createRun(planFor(p, level, i), ++p.attempts))
      assert.equal(result.stars, row.shifts.length === 2 ? i + 2 : i + 1)
      assert.equal(result.firstLevel, false)
      assert.equal(result.firstShift, false)
    }
    assert.equal(levelStars(p, level), 3)
  }
  assert.equal(totalStars(p), 180)
})

test('E · every chapter finale resumes at the right part on every restart, with no second payment', () => {
  for (const level of [25, 50, 75]) {
    let p = through(level - 1)
    const row = campaign[level - 1]
    const balance = p.coins,
      sun = p.sun
    let paid = 0
    for (const [part, s] of row.shifts.entries()) {
      assert.equal(nextPart(p, level), part)
      assert.equal(levelStars(p, level), 0)
      const aborted = createRun(planFor(p), ++p.attempts)
      advance(aborted, 1)
      assert.equal(settle(p, aborted), null)
      p = reload(p)
      const failed = createRun(planFor(p), ++p.attempts)
      advance(failed, 1e4)
      assert.equal(failed.status, 'failed')
      assert.equal(settle(p, failed), null)
      p = reload(p)
      assert.equal(p.coins, balance + paid)
      assert.equal(planFor(p).id, s.id)
      assert.equal(levelBase(p, level), paid)
      const run = createRun(planFor(p), ++p.attempts)
      const won = win(p, run)
      paid += s.firstWinTargetCoins
      assert.equal(won.firstLevel, part === 2)
      assert.equal(won.stars, part === 2 ? 3 : 0)
      assert.equal(p.cleared, part === 2 ? level : level - 1)
      assert.equal(levelBase(p, level), paid)
      p = reload(p)
      assert.equal(settle(p, run), null)
      assert.equal(p.sun, sun + (part === 2 ? economy.bossSun[row.chapter - 1] : 0))
    }
    assert.equal(p.coins, balance + paid + economy.starChest[row.chapter - 1])
    const again = win(p, createRun(planFor(p, level, 2), ++p.attempts))
    assert.equal(again.sun + again.bonus + again.chest, 0)
  }
})

test('E · saved marks accept zero legacy payouts and a winning prefix, while gaps, overpayments and unknown IDs fail', () => {
  const p = through(24)
  for (const m of Object.values(p.marks)) m.paid = m.seconds = 0
  win(p)
  validateMarks(p)
  assert.equal(p.cleared, 24)
  assert.equal(nextPart(p, 25), 1)
  const next = campaign[24].shifts[1].id
  for (const corrupt of [
    (x: Bloom) => {
      delete x.marks['L01-S1']
    },
    (x: Bloom) => {
      x.marks.other = x.marks['L01-S1']
    },
    (x: Bloom) => {
      x.marks['L01-S1'].seconds = -1
    },
    (x: Bloom) => {
      x.marks['L01-S1'].paid = 31
    },
    (x: Bloom) => {
      x.marks['L01-S1'].bonus = 31
    },
    (x: Bloom) => {
      x.marks['L01-S1'].chest = 1
    },
    (x: Bloom) => {
      x.marks['L01-S1'].chest = 14000
    },
    (x: Bloom) => {
      x.cleared--
    },
    (x: Bloom) => {
      x.wins--
    },
  ]) {
    const copy = structuredClone(p)
    corrupt(copy)
    assert.throws(() => validateMarks(copy))
  }
  const rejected = createRun(planFor(p, 25, 2), ++p.attempts)
  serve(rejected, 0.5)
  assert.equal(settle(p, rejected), null)
  assert.equal(planFor(p).id, next)
})
