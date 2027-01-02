// Independent counter audit. All elapsed times are model seconds.
// Build purchase histories through victories before comparing identical queues.
import assert from 'node:assert/strict'
import { actionKey } from '../../src/lb10/bouquet'
import { campaign, cap, config, sum, supplies, type Material } from '../../src/lb10/catalog'
import {
  type Action,
  type Plan,
  type Run,
  act,
  advance,
  allOrders,
  createRun,
  outcome,
  validateRun,
} from '../../src/lb10/counter'
import { buy, newEquipment, offers, type Upgrade } from '../../src/lb10/equipment'
import { planFor } from '../../src/lb10/plan'
import { fresh, restoreBloom, type Bloom } from '../../src/lb10/profile'
import { startShift, finishShift } from '../../src/lb10/session'
import { totalStars } from '../../src/lb10/campaign'
import { purchase, serve, type Purchases } from '../../tests/lb10-pace'
import { visitFor } from '../../src/lb10/requests'

const branch = (id: string) => config.queues[id as keyof typeof config.queues]
const count = <T>(a: T[], extract: (v: T) => string) =>
  a.reduce(
    (out, x) => {
      const k = extract(x)
      out[k] = (out[k] ?? 0) + 1
      return out
    },
    {} as Record<string, number>,
  )
const n = (x: number) => +x.toFixed(2)
const chapters = [1, 2, 3]
const modes = ['none', 'wedding', 'all'] as const
const kinds = Object.keys(newEquipment()) as Upgrade[]
const seed = config.service.seed

// In-memory counterfactual only. No file or browser data is modified.
// Keep each guest group, bouquet length, nominal prices and race timer.
if (process.argv.includes('--trial')) {
  Object.assign(config.service.recipes, {
    D: '000',
    E: '111',
    F: '222',
    G: '0001',
    H: '1112',
    I: '0222',
    K: '01112',
    L: '01222',
  })
  const changes: Record<string, string> = {
    'L35-S2': 'cf b a e D b fd c E a',
    'L36-S1': 'g a e b f d g c D f e g',
    'L37-S2': 'F g f de i g b D c ge b',
    'L39-S1': 'b g c G d h f H a e',
    'L39-S2': 'a G c g b i a H c I d f',
    'L40-S2': 'i g e H f b F d g e h',
    'L43-S3': 'fg ed ca g f e bc F D d',
    'L44-S1': 'g i f D d g E a e k g p',
    'L46-S1': 'e g h f c G e g b I f d a',
    'L47-S2': 'e g c f H d g b E f e d a g',
    'L49-S1': 'g F d f G e i g c g y',
    'L49-S2': 'g e I d c f D o g e d g y',
    'L50-S3': 'g f G d g e i b g I f c g y',
    'L57-S2': 'c f F d e b h c D f a d g e',
    'L58-S1': 'e d g f a D e b E c h',
    'L60-S1': 'f g e d E c f D d g a',
    'L62-S1': 'afd g c eFb d f e D',
    'L65-S1': 'q g H d h g f I e g x',
    'L66-S1': 'f g e E c d g f G b e g I',
    'L69-S2': 'g i G e L f g H d j c f b x',
    'L71-S1': 'e g d D c g I f a g x',
    'L74-S1': 'g f D d q g e E b h y',
    'L74-S2': 'd g e K f i g q c h d g f z',
  }
  for (const [id, queue] of Object.entries(changes)) {
    const info = branch(id)
    assert.equal(info.queue.length, queue.length, id)
    const recipes: Record<string, string> = config.service.recipes
    for (const [i, c] of [...queue].entries()) {
      assert.equal(recipes[c]?.length, recipes[info.queue[i]]?.length, id + ' ' + i)
    }
    info.queue = queue
  }
  console.log('trial queue changes', Object.keys(changes).length)
}

// A slower human policy. Read once before a ticket. Follow the visible flower
// order literally, waiting for a duplicate instead of skipping ahead. Charge for
// each page tap and discard remaining materials if the selected visitor leaves.
function literal(r: Run, step: number, read: number) {
  const pages = { paper: 0, ribbon: 0, charm: 0 }
  let stockWait = 0,
    turns = 0,
    taps = 0,
    peak = 0
  const tick = (s: number) => {
    advance(r, s)
    peak = Math.max(peak, allOrders(r).length)
  }
  while (r.status === 'playing') {
    const guest = r.guests.find((g) => !g.special)
    assert.ok(guest)
    const order = guest.orders[0],
      b = order.bouquet
    const here = () => r.status === 'playing' && r.guests.includes(guest)
    const tap = (action: Action) => {
      if (!here()) return
      tick(step)
      if (!here()) return
      taps++
      const result = act(r, action)
      assert.ok(result.ok, r.plan.id + ' ' + action.type + ' ' + result.reason)
      tick(r.tray.left)
    }
    const turn = (section: Material, id: string) => {
      if (!here()) return
      const stock: string[] = supplies(section, r.plan.level)
      const target = Math.floor(stock.indexOf(id) / config.shopView.pageSize)
      assert.ok(target >= 0)
      const diff = Math.abs(target - pages[section])
      const clicks = Math.min(diff, Math.ceil(stock.length / config.shopView.pageSize) - diff)
      pages[section] = target
      turns += clicks
      tick(step * clicks)
    }
    tick(read)
    for (const id of b.bySlot) {
      if (!here()) break
      const item = r.buckets.find((x) => x.id === id)!
      if (!item.stock) {
        stockWait += item.left
        tick(item.left)
      }
      tap({ type: 'stem', id })
    }
    turn('paper', b.paper)
    tap({ type: 'paper', id: b.paper })
    if (!r.tray.ribbon) {
      turn('ribbon', b.ribbon)
      tap({ type: 'ribbon', id: b.ribbon })
    }
    if (b.charm && !r.tray.charm) {
      turn('charm', b.charm)
      tap({ type: 'charm', id: b.charm })
    }
    tap({ type: 'give', guest: guest.id, order: order.id })
    if (r.status === 'playing' && r.tray.stems.length) {
      tick(step)
      if (r.status === 'playing') {
        taps++
        assert.ok(act(r, { type: 'discard' }).ok)
      }
    }
  }
  return { stockWait, turns, taps, peak }
}

type Strategy = Purchases | 'stations' | 'stock' | 'helpers'
function budget(p: Bloom, index: number, mode: Strategy) {
  if (mode === 'none' || mode === 'all' || mode === 'wedding') return purchase(p, index, mode).spent
  const wish: Upgrade[] =
    mode === 'stations' ? ['paper', 'bow'] : mode === 'stock' ? ['bucket', 'bed'] : ['estate']
  let spent = 0
  for (;;) {
    const option = offers(p, index)
      .filter((o) => o.available && wish.includes(o.kind))
      .sort((a, b) => a.cost - b.cost)[0]
    if (!option) break
    assert.ok(buy(p, option.kind, option.index))
    spent += option.cost
  }
  return spent
}
function route(mode: Strategy) {
  let p = fresh(),
    spent = 0,
    wedding = 0
  const profiles: Bloom[] = []
  for (const l of campaign) {
    assert.equal(cap(p.cleared), l.level)
    if (l.level === 24) wedding = spent
    for (const [part, shift] of l.shifts.entries()) {
      profiles.push(structuredClone(p))
      assert.ok(startShift(p, planFor(p, l.level, part)))
      serve(p.run!, 0.75)
      const result = finishShift(p)
      assert.ok(result, shift.id)
      assert.equal(result.base + result.bonus, shift.firstWinTargetCoins)
      spent += budget(p, l.chapter - 1, mode)
      p = restoreBloom(structuredClone(p))
    }
  }
  return { mode, profiles, spent, wedding, stars: totalStars(p), coins: p.coins }
}
type Route = ReturnType<typeof route>
function inputs(history: Route, variation = seed, omit?: Upgrade) {
  return campaign.flatMap((l) =>
    l.shifts.map((shift, part) => {
      const p = structuredClone(history.profiles[shift.sequence - 1])
      if (omit) {
        const initial = newEquipment()
        if (omit === 'estate')
          initial.estate = initial.estate.map((_, i) => Number(config.balance.estateAfter[i][0] <= p.cleared))
        p.gear[omit] = initial[omit]
      }
      return planFor(p, l.level, part, { seed: variation })
    }),
  )
}
function row(plan: Plan, step: number, reading?: number) {
  const run = createRun(plan)
  const { stockWait, peak, taps, turns } =
    reading !== undefined ? literal(run, step, reading) : serve(run, step)
  validateRun(run)
  const answers = outcome(run),
    goals = plan.goals.filter((g, i) => g && !(i ? answers.b : answers.a)).map((g) => g!.kind)
  const { served, lost } = run.score
  const total = sum(plan.guests.map((g) => g.orders.length))
  const chapter = campaign[plan.level - 1].chapter
  return {
    id: plan.id,
    chapter,
    level: plan.level,
    guests: plan.guests.length,
    total,
    taps,
    turns,
    peak,
    served,
    lost,
    goals,
    pace: branch(plan.id).pace,
    actual: run.elapsed,
    target: plan.targetSeconds,
    fail: run.failure,
    stockWait,
    spare: plan.limit === undefined ? null : plan.limit - run.elapsed,
  }
}
type Rows = ReturnType<typeof row>[]
function summary(rows: Rows) {
  const failed = rows.filter((x) => x.fail),
    goals = rows.flatMap((x) => x.goals)
  const races = rows.filter((x) => x.spare !== null).sort((a, b) => a.spare! - b.spare!)
  const split = (filter: (item: Rows[number]) => number) =>
    chapters.map((i) => n(sum(rows.filter((x) => x.chapter === i).map(filter))))
  return {
    shop: n(sum(rows.map((x) => x.actual)) / 60),
    byShop: split((x) => x.actual / 60),
    stock: n(sum(rows.map((x) => x.stockWait)) / 60),
    byStock: split((x) => x.stockWait / 60),
    lost: sum(rows.map((x) => x.lost)),
    served: sum(rows.map((x) => x.served)),
    failed: failed.length,
    reasons: count(failed, (x) => x.fail!),
    firstLosses: failed.slice(0, 24).map((x) => x.id),
    goalMisses: count(goals, (x) => x),
    raceCount: races.length,
    raceFailures: races.filter((x) => x.fail).map((x) => x.id),
    tight: races.slice(0, 3).map((x) => x.id + ' ' + n(x.spare!)),
  }
}

const histories = new Map<Strategy, Route>()
const data = new Map<Strategy, Plan[]>()
for (const mode of [...modes, 'stations', 'stock', 'helpers'] as const) {
  const history = route(mode)
  histories.set(mode, history)
  data.set(mode, inputs(history))
  console.log('route', mode, history.spent, history.wedding, history.stars, history.coins)
}
const none = data.get('none')!,
  all = data.get('all')!
const rows = none.map((plan) => row(plan, 0.75))
function extremes(a: Rows) {
  const report: Record<string, unknown> = {}
  for (const key of ['actual', 'turns', 'peak', 'stockWait'] as const)
    report[key] = [...a]
      .sort((a, b) => b[key] - a[key])
      .slice(0, 4)
      .map((x) => x.id + ' ' + n(x[key]))
  return report
}
for (const c of chapters) {
  const a = rows.filter((x) => x.chapter === c)
  const group = none.filter((plan) => campaign[plan.level - 1].chapter === c)
  const orders = group.flatMap((plan) => plan.guests.flatMap((g) => g.orders))
  const recipes = group.map(
    (plan) => new Set(plan.guests.flatMap((g) => g.orders.map((o) => actionKey(o.bouquet)))).size,
  )
  console.log(
    'chapter',
    c,
    JSON.stringify({
      shifts: a.length,
      goals: count(group.flatMap((p) => p.goals).filter(Boolean), (g) => g!.kind),
      paces: count(a, (x) => x.pace),
      types: count(
        group.flatMap((p) => p.guests),
        (g) => String(g.orders.length),
      ),
      stems: count(orders, (o) => String(o.bouquet.bySlot.length)),
      brooch: orders.filter((o) => !!o.bouquet.charm).length,
      target: n(sum(a.map((x) => x.target)) / 60),
      actual: n(sum(a.map((x) => x.actual)) / 60),
      turns: sum(a.map((x) => x.turns)),
      taps: sum(a.map((x) => x.taps)),
      bouquets: orders.length,
      distinctWithin: sum(recipes),
      six: a.filter((x) => x.peak === 6).length,
      max: extremes(a),
    }),
  )
}
const first = none.flatMap((p) =>
  p.guests.map((g) =>
    g.orders
      .map((o) =>
        o.bouquet.bySlot
          .map((id) => p.buckets.findIndex((b) => b.id === id))
          .sort()
          .join(''),
      )
      .join('+'),
  ),
)
const skeleton = (p: Plan) =>
  p.guests
    .map((g) =>
      g.orders
        .map((o) =>
          o.bouquet.bySlot
            .map((id) => p.buckets.findIndex((b) => b.id === id))
            .sort()
            .join(''),
        )
        .join('+'),
    )
    .join(' ')
console.log(
  'unique queue shapes',
  new Set(none.map(skeleton)).size,
  'guest shapes',
  new Set(first).size,
  'total guests',
  first.length,
)
console.log('taps', sum(rows.map((x) => x.taps)), 'turns', sum(rows.map((x) => x.turns)))
const after = campaign
  .filter((l) => l.event && l.level < campaign.length)
  .map((l) => {
    const event = rows.filter((x) => x.level === l.level),
      next = rows.filter((x) => x.level === l.level + 1)
    const sec = (a: Rows) => n(sum(a.map((x) => x.actual)))
    return [
      l.level,
      sec(event),
      sec(next),
      n((100 * sec(next)) / sec(event)),
      n((100 * sec(next) * event.length) / (sec(event) * next.length)),
    ]
  })
console.log('after events', JSON.stringify(after))
console.log(
  'peaks vs target',
  JSON.stringify(
    [...rows]
      .sort((a, b) => b.actual / b.target - a.actual / a.target)
      .slice(0, 7)
      .map((x) => [x.id, n(x.actual / x.target), n(x.actual), x.target]),
  ),
)
for (const [mode, plans] of data)
  for (const step of [0.75, 1, 1.2]) {
    console.log('baseline', mode, step, JSON.stringify(summary(plans.map((plan) => row(plan, step)))))
  }
for (const step of [0.5, 0.75, 0.9, 1, 1.1, 1.3, 1.5, 1.8])
  for (const mode of ['none', 'all'] as const) {
    console.log(
      'literal',
      mode,
      step,
      JSON.stringify(summary(data.get(mode)!.map((plan) => row(plan, step, 1.5)))),
    )
  }
for (const omit of kinds) {
  const plans = inputs(histories.get('all')!, seed, omit)
  console.log('without', omit, JSON.stringify(summary(plans.map((plan) => row(plan, 0.75)))))
}
for (const variation of [0, 1, 42, 8675309]) {
  const plans = inputs(histories.get('none')!, variation)
  console.log('seed', variation, JSON.stringify(summary(plans.map((plan) => row(plan, 0.9)))))
}
const visits = histories.get('none')!.profiles.flatMap((p, i) => {
  const plan = none[i],
    special = visitFor(p, plan.level, plan.part)
  if (!special) return []
  const run = createRun({ ...plan, special })
  serve(run, 0.9)
  validateRun(run)
  return [plan.id + ' ' + run.special + '/' + run.status]
})
console.log('visits left unanswered', visits)
