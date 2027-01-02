// QA only. Run without flags to check current campaign data.
// --candidate previews the proposed goals in memory. --trial additionally
// loads the queue and recipe experiment from review-pace.ts.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { campaign, config, rules, supplies } from '../../src/lb10/catalog'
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
} from '../../src/lb10/counter'
import { candidates, orderId, nextArrival } from '../../src/lb10/counter-orders'
import { settle, levelStars, totalStars } from '../../src/lb10/campaign'
import { grow, unlockBase } from '../../src/lb10/garden'
import { fresh, restoreBloom, type Bloom } from '../../src/lb10/profile'
import { planFor } from '../../src/lb10/plan'
import { serve } from '../../tests/lb10-pace'
import changes from './review-campaign-goals.json'

const candidate = process.argv.includes('--candidate')
const trial = process.argv.includes('--trial')
const seed = Number(process.argv.find((arg) => arg.startsWith('--seed='))?.slice(7) ?? config.service.seed)
assert.ok(Number.isSafeInteger(seed) && seed >= 0)
const script = (id: string) => config.queues[id as keyof typeof config.queues]
if (candidate) {
  for (const { id, before, after } of changes) {
    const row = script(id)
    if (JSON.stringify(row.goals) === JSON.stringify(after)) continue
    assert.deepEqual(row.goals, before, id)
    row.goals = after.slice()
  }
}
if (trial) {
  // Read just the two literal tables and require exactly the expected variant.
  const source = readFileSync(new URL('./review-pace.ts', import.meta.url), 'utf8')
  const excerpt = source
    .split("if (process.argv.includes('--trial')) {")[1]
    .split('for (const [id, queue]')[0]
  let recipes = 0,
    queues = 0
  for (const [, key, value] of excerpt.matchAll(/^    '?([A-Z0-9-]+)'?: '([^']+)',/gm)) {
    if (key.length === 1) {
      const map: Record<string, string> = config.service.recipes
      map[key] = value
      recipes++
    } else {
      script(key).queue = value
      queues++
    }
  }
  assert.deepEqual([recipes, queues], [8, 23])
}

const labels = (plan: Plan) => plan.goals.filter((g): g is Target => !!g)
const tickets = (plan: Plan) =>
  plan.guests.flatMap((g, i) => g.orders.map((o, j) => ({ ...o, id: orderId(i + 1, j) })))
const isMarked = (item: ReturnType<typeof tickets>[number], kind: Target['kind']) =>
  kind === 'charm' ? !!item.bouquet.charm : item.bouquet.shape !== 'classic'
function adjust(plan: Plan) {
  const orders = tickets(plan)
  const missing = orders.length - plan.required
  for (const g of labels(plan))
    if (g.kind === 'charm' || g.kind === 'shape') {
      const k = orders.filter((o) => isMarked(o, g.kind)).length
      if (missing > 0 && candidate) g.value = Math.max(g.value, k - missing + 1)
    }
}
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
type Style = { skip?: number[]; error?: 'once' | 'repeat'; slow?: 'time' | 'quick'; pace?: number }

// All alternate wins use the same plan, attempt and gameplay actions. A
// skipped card remains in the queue until its owner actually leaves.
function vary(plan: Plan, attempt: number, style: Style): Run {
  const run = createRun(plan, attempt)
  const { skip = [], error, slow, pace = 0.4 } = style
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

test('144 playable shifts, 168 optional goals and 1, 2 or 3 earned stars on each of 75 levels', () => {
  const p = fresh()
  let shifts = 0,
    goals = 0,
    alternatives = 0
  const stuck: string[] = [],
    unavailable: string[] = [],
    details: string[] = []
  for (const level of campaign) {
    const initial = structuredClone(p)
    const parts: Run[][] = []
    for (const [part, s] of level.shifts.entries()) {
      const plan = planFor(p, level.level, part, { seed })
      adjust(plan)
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
        alternatives++
        details.push(
          [
            s.id,
            mask(run),
            JSON.stringify(style),
            run.score.served,
            run.score.lost,
            Math.round(run.elapsed),
          ].join(' '),
        )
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
  if (process.argv.includes('--witnesses')) console.log(details.join('\n'))
  console.log({
    candidate,
    trial,
    seed,
    shifts,
    goals,
    alternatives,
    coins: p.coins,
    stars: totalStars(p),
    stuck,
    unavailable,
  })
  assert.deepEqual([campaign.length, shifts, goals, p.coins, totalStars(p)], [75, 144, 168, 37800, 225])
  assert.deepEqual({ stuck, unavailable }, { stuck: [], unavailable: [] })
})
