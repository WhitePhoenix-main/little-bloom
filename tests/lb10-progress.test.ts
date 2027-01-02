import assert from 'node:assert/strict'
import { test } from 'node:test'
import { campaign } from '../src/lb10/catalog'
import { createRun, outcome } from '../src/lb10/counter'
import { epsilon, settings } from '../src/lb10/counter-orders'
import { through } from '../src/lb10/fixtures'
import { actualScore, clockText, targetMet, withClock } from '../src/lb10/goalProgress'
import { planFor } from '../src/lb10/plan'
import { fresh, restoreBloom } from '../src/lb10/profile'
import { finishShift, startShift } from '../src/lb10/session'
import { serve } from './lb10-pace'

test('E · on the last tick the clock, star and time bonus agree for all timed objectives', () => {
  assert.equal(clockText(-1), '0:00')
  assert.equal(clockText(0), '0:00')
  assert.equal(clockText(0.001), '0:01')
  assert.equal(clockText(59.501), '1:00')
  assert.equal(clockText(125.1), '2:06')
  const seen = new Set<string>()
  for (const level of campaign) {
    const p = through(level.level - 1)
    for (const i of level.shifts.keys()) {
      for (const prep of [undefined, 'clock'] as const) {
        const plan = planFor(p, level.level, i, { prep })
        const r = createRun(plan, p.attempts + 1)
        for (const [j, g] of plan.goals.entries()) {
          if (!g) continue
          const target = withClock(g, plan)
          if (g.kind !== 'time') {
            assert.deepEqual(target, g)
            continue
          }
          seen.add(plan.id)
          assert.equal(target.value, g.value + (prep ? settings.clockSeconds : 0))
          for (const delta of [-0.5, 0, epsilon / 2, epsilon * 2, 0.1]) {
            r.elapsed = target.value + delta
            const met = j === 0 ? outcome(r).a : outcome(r).b
            assert.equal(met, delta <= epsilon)
            assert.equal(targetMet(target, actualScore(r, g.kind)), met)
          }
        }
      }
    }
  }
  assert.ok(seen.size > 0)
})

test('E · 144 paid receipts include the 168 achieved results, survive reload and tolerate older receipts', () => {
  let p = fresh(),
    counted = 0
  for (const l of campaign)
    for (const [part, shift] of l.shifts.entries()) {
      const plan = planFor(p, l.level, part)
      assert.ok(startShift(p, plan))
      const run = p.run!
      serve(run, 0.75)
      const result = finishShift(p)
      assert.ok(result?.actual && result.targets)
      counted += result.actual.length
      assert.deepEqual(
        result.actual,
        result.targets.map((t) => actualScore(run, t.kind)),
      )
      assert.equal(result.targets.length, plan.goals.length)
      p = restoreBloom(structuredClone(p))
      assert.deepEqual(p.payout, result, shift.id)
      const old = structuredClone(p)
      delete old.payout!.actual
      assert.deepEqual(restoreBloom(old).payout, old.payout)
      const saved = structuredClone(p)
      assert.equal(finishShift(p), undefined)
      assert.deepEqual(p, saved)
      if (result.targets.some((t) => t.kind === 'time')) {
        const tampered = structuredClone(p)
        tampered.payout!.actual![result.targets.findIndex((t) => t.kind === 'time')] = 0
        assert.throws(() => restoreBloom(tampered), /goal progress/)
      }
    }
  assert.equal(counted, 168)
})

test('E · the bonus is applied once to the recorded star time and once to the hard deadline', () => {
  const p = through(44)
  const plan = planFor(p, 45, 0, { prep: 'clock' })
  assert.ok(startShift(p, plan))
  const r = p.run!
  assert.equal(r.limit, plan.limit! + settings.clockSeconds)
  serve(r, 0.75)
  const result = finishShift(p)!
  assert.equal(result.targets?.[0].value, plan.goals[0].value + settings.clockSeconds)
  assert.equal(result.actual?.[0], Math.ceil(r.elapsed - epsilon))
  assert.deepEqual(restoreBloom(structuredClone(p)).payout, result)
})
