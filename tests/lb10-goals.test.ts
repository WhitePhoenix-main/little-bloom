import assert from 'node:assert/strict'
import test from 'node:test'
import { language, setLanguage } from '../src/i18n'
import { campaign, config, rules, shapeName, shapes, supplies } from '../src/lb10/catalog'
import {
  createRun,
  act,
  advance,
  outcome,
  validateRun,
  type Plan,
  type Run,
  type Target,
  type Action,
} from '../src/lb10/counter'
import { candidates, orderId, nextArrival } from '../src/lb10/counter-orders'
import { settle, levelStars, totalStars } from '../src/lb10/campaign'
import { grow, unlockBase } from '../src/lb10/garden'
import { goalHint } from '../src/lb10/goalHints'
import { fresh, restoreBloom, type Bloom } from '../src/lb10/profile'
import { planFor } from '../src/lb10/plan'
import { serve } from './lb10-pace'

const labels = (plan: Plan) => plan.goals.filter((g): g is Target => !!g)
const tickets = (plan: Plan) =>
  plan.guests.flatMap((g, i) => g.orders.map((o, j) => ({ ...o, id: orderId(i + 1, j) })))
const isMarked = (item: ReturnType<typeof tickets>[number], kind: Target['kind']) =>
  kind === 'charm' ? !!item.bouquet.charm : item.bouquet.shape !== 'classic'
function mask(run: Run) {
  const result = outcome(run)
  return Number(result.a) + 2 * Number(result.b)
}
function pay(p: Bloom, run: Run) {
  assert.equal(p.attempts + 1, run.attempt)
  ++p.attempts
  assert.ok(settle(p, run), run.plan.id)
  grow(p.garden, run.attempt)
  unlockBase(p)
}

test('RU and EN hints cover all goals, the actual shapes, patience and both clock deadlines', () => {
  const p = fresh()
  const previous = language()
  let count = 0
  try {
    for (const level of campaign)
      for (const part of level.shifts.keys()) {
        const plan = planFor(p, level.level, part)
        for (const lang of ['ru', 'en'] as const) {
          setLanguage(lang)
          for (const target of labels(plan)) {
            const hint = goalHint(target, plan)
            assert.ok(hint.trim().length && !/undefined|NaN/.test(hint), plan.id)
            assert.equal(/[а-яё]/i.test(hint), lang === 'ru', plan.id)
            if (target.kind === 'quick')
              assert.ok(hint.includes(Math.round(config.counter.quickFraction * 100) + '%'), plan.id)
            if (target.kind === 'shape')
              for (const shape of shapes) {
                const appears = shape !== 'classic' && tickets(plan).some((o) => o.bouquet.shape === shape)
                assert.equal(hint.includes(shapeName(shape)), appears, plan.id + ' ' + shape)
              }
            if (target.kind === 'time')
              for (const prep of [undefined, 'clock'] as const) {
                const bonus = prep === 'clock' ? config.counter.clockSeconds : 0
                const expected = [target.value + bonus]
                if (plan.limit) expected.push(plan.limit + bonus)
                const displayed = goalHint(target, { ...plan, prep })
                  .match(/\d+/g)
                  ?.map(Number)
                assert.deepEqual(displayed, expected, plan.id)
              }
            count++
          }
        }
        const run = createRun(plan, p.attempts + 1)
        serve(run, 0.75)
        pay(p, run)
      }
    assert.equal(count, 168 * 2)
  } finally {
    setLanguage(previous)
  }
})

type Style = { skip?: number[]; error?: 'once' | 'repeat'; slow?: 'time' | 'quick' }

// All alternate wins use the same plan, attempt and gameplay actions. A
// skipped card remains in the queue until its owner actually leaves.
function vary(plan: Plan, attempt: number, style: Style): Run {
  const run = createRun(plan, attempt)
  const { skip = [], error, slow } = style
  const pace = 0.4
  const time = labels(plan).find((g) => g.kind === 'time')?.value
  const quick = labels(plan).find((g) => g.kind === 'quick')?.value
  const total = tickets(plan).length
  for (let turn = 0; run.status === 'playing'; turn++) {
    assert.ok(turn < total * 6, plan.id + ' counter stalled')
    const guest = run.guests.find((g) => g.orders.some((o) => !skip.includes(o.id)))
    if (!guest) {
      const change = Math.min(nextArrival(run), ...run.guests.map((g) => g.left))
      assert.ok(Number.isFinite(change) && change > 0, plan.id)
      advance(run, change)
      continue
    }
    const card = guest.orders.find((o) => !skip.includes(o.id))!
    const b = card.bouquet
    const here = () => run.status === 'playing' && run.guests.includes(guest)
    const tap = (input: Action, wrong = false) => {
      advance(run, pace)
      if (!here()) return false
      const result = act(run, input)
      if (wrong) return result.reason === 'wrong'
      assert.ok(result.ok, plan.id + ' ' + input.type + ' ' + result.reason)
      advance(run, run.tray.left)
      return true
    }
    for (const id of b.bySlot) {
      const bucket = run.buckets.find((item) => item.id === id)!
      if (!bucket.stock) advance(run, bucket.left)
      if (!tap({ type: 'stem', id })) return run
    }
    if (error === 'repeat' || (error === 'once' && !run.score.errors)) {
      // Prefer a wrong unlocked wrapper. With just one wrapper on the
      // first shift wait for the daisy to refill, then try a second one.
      const wrong = supplies('paper', plan.level).find(
        (paper) => !candidates(run, { ...run.tray, paper }).length,
      )
      if (wrong) {
        if (!tap({ type: 'paper', id: wrong }, true)) return run
      } else if (run.tray.stems.length < rules.maxStems) {
        const bucket = run.buckets.find(
          (b) => !candidates(run, { ...run.tray, stems: [...run.tray.stems, b.id] }, true).length,
        )
        if (bucket) {
          if (!bucket.stock) advance(run, bucket.left)
          if (!tap({ type: 'stem', id: bucket.id }, true)) return run
        }
      }
    }
    if (!tap({ type: 'paper', id: b.paper })) return run
    if (!run.tray.ribbon && !tap({ type: 'ribbon', id: b.ribbon })) return run
    if (b.charm && !run.tray.charm && !tap({ type: 'charm', id: b.charm })) return run
    if (slow === 'quick' && quick && run.score.quick >= quick - 1) {
      advance(run, guest.left - guest.patience * config.counter.quickFraction + 0.05)
    }
    if (slow === 'time' && time) {
      const remaining = total - skip.length - run.score.served
      const per = plan.paperSeconds + plan.bowSeconds + pace * 5
      advance(run, (time + 0.5 - run.elapsed - per * (remaining - 1)) / remaining)
    }
    if (!tap({ type: 'give', guest: guest.id, order: card.id })) return run
  }
  return run
}

function* options(plan: Plan): Generator<Style> {
  const goals = labels(plan).map((g) => g.kind)
  const errors = goals.includes('streak') || goals.includes('errors')
  const slow = goals.includes('quick') ? 'quick' : goals.includes('time') ? 'time' : undefined
  const styles: Style[] = [{}]
  if (errors) styles.push({ error: 'once' }, { error: 'repeat' })
  if (slow) styles.push(...styles.map<Style>((style) => ({ ...style, slow })))
  yield* styles.slice(1)
  const missing = tickets(plan).length - plan.required
  const drops = goals.some((k) => ['lost', 'guests', 'served', 'sales', 'charm', 'shape'].includes(k))
  if (!drops || !missing) return
  const orders = tickets(plan).reverse()
  const marked = goals.find((k) => k === 'shape' || k === 'charm')
  if (marked) orders.sort((a, b) => Number(isMarked(b, marked)) - Number(isMarked(a, marked)))
  else if (goals.includes('sales')) orders.sort((a, b) => b.price - a.price)
  for (const [i, o] of orders.entries()) {
    if (missing > 1)
      for (const other of orders.slice(i + 1)) for (const s of styles) yield { ...s, skip: [o.id, other.id] }
    for (const s of styles) yield { ...s, skip: [o.id] }
  }
}

function* combinations(parts: Run[][]): Generator<Run[]> {
  if (!parts.length) {
    yield []
    return
  }
  for (const run of parts[0]) for (const tail of combinations(parts.slice(1))) yield [run, ...tail]
}

for (const seed of [config.service.seed, 42])
  test(`Seed ${seed}: 168 optional goals, 1, 2 or 3 earned stars on every level`, () => {
    const p = fresh()
    let shifts = 0,
      goals = 0
    const stuck: string[] = [],
      unavailable: string[] = []
    for (const level of campaign) {
      const initial = structuredClone(p)
      const parts: Run[][] = []
      for (const [part, s] of level.shifts.entries()) {
        const plan = planFor(p, level.level, part, { seed })
        const perfect = createRun(plan, p.attempts + 1)
        serve(perfect, 0.75)
        validateRun(perfect)
        assert.equal(perfect.status, 'won', s.id)
        const full = (1 << plan.goals.length) - 1
        assert.equal(mask(perfect), full, s.id + ' perfect route')
        const variants = new Map<number, Run>([[full, perfect]])
        const enough = () => variants.has(0) && (full === 1 || variants.has(1) || variants.has(2))
        for (const style of options(plan)) {
          const run = vary(plan, perfect.attempt, style)
          if (run.status !== 'won' || variants.has(mask(run))) continue
          validateRun(run)
          variants.set(mask(run), run)
          if (enough()) break
        }
        for (const [i, goal] of labels(plan).entries()) {
          goals++
          if ([...variants.keys()].every((m) => m & (1 << i)))
            stuck.push(s.id + ' ' + goal.kind + ' ' + goal.value)
        }
        parts.push([...variants.values()])
        pay(p, perfect)
        shifts++
      }
      const stars = new Set<number>()
      for (const group of combinations(parts)) {
        const branch = structuredClone(initial)
        for (const run of group) pay(branch, run)
        const restored = restoreBloom(JSON.parse(JSON.stringify(branch)))
        stars.add(levelStars(restored, level.level))
      }
      if (stars.size !== 3 || ![1, 2, 3].every((n) => stars.has(n)))
        unavailable.push(level.level + ' -> ' + [...stars].sort().join(','))
    }
    assert.deepEqual([campaign.length, shifts, goals, p.coins, totalStars(p)], [75, 144, 168, 37800, 225])
    assert.deepEqual({ stuck, unavailable }, { stuck: [], unavailable: [] })
  })
