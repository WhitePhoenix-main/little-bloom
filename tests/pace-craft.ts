import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { CraftStreet } from '../src/craft'
import { craftRules, episodeOf, makeBag, orderCount, orderFor, plan, type Job } from '../src/craft-rules'
import { forkName, heroName } from '../src/craft-tales'

const { goods, recipes, signature, requiredChapters, shipments } = craftRules
const masks = Array.from({ length: 2 ** signature.length }, (_, i) => i)
const choices = (mask: number) => signature.map((_, hero) => (mask >> hero) & 1)
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const average = (values: number[]) => sum(values) / values.length
const spread = (values: number[]) => ({
  min: Math.min(...values),
  mean: average(values),
  max: Math.max(...values),
})
const key = (job: Job) => String(job.index + 1) + (job.choice >= 0 ? 'AB'[job.choice] : '')
const forms = Array.from({ length: orderCount }, (_, i) =>
  (episodeOf(i).branch ? [0, 1] : [-1]).map((side) => orderFor(i, side)),
).flat()

// A player works down the order card, putting each finished item aside.
// Every spare from a previous batch remains available for the next request.
function craftInOrder(job: Job, opening: number[], market: boolean, barter: boolean, batches: boolean) {
  const log: number[] = []
  const bag = opening.slice()
  let exchanged = false
  function fill(items: number[]) {
    for (const product of new Set(items)) {
      const count = items.filter((p) => p === product).length
      while (bag[product] < count) {
        const needed = count - bag[product]
        const deal = barter && !exchanged && job.trades.find((t) => t.product === product)
        const options = job.list.filter((r) => r.product === product)
        const normal = options[0]
        const batch = batches && options.find((r) => r.qty > normal.qty && r.qty <= needed)
        const chosen = deal || batch || normal
        if (deal) exchanged = true
        fill(chosen.needs)
        log.push(chosen.id)
        bag[product] += chosen.qty
      }
      bag[product] -= count
    }
  }
  fill(market ? job.full : job.order)
  return log
}

type Policy = {
  id: string
  ports?: number
  play: (job: Job, opening: number[]) => number[]
}
const policies: Policy[] = [
  { id: 'story', play: (j, b) => craftInOrder(j, b, false, false, false) },
  { id: 'stall', play: (j, b) => craftInOrder(j, b, true, false, false) },
  { id: 'firstDeal', play: (j, b) => craftInOrder(j, b, true, true, false) },
  { id: 'localBatch', play: (j, b) => craftInOrder(j, b, true, true, true) },
  { id: 'plannedStory', play: (j, b) => plan(j, b, false).actions },
  { id: 'noDeals', play: (j, b) => plan(j, b, true, false).actions },
  {
    id: 'noTechniques',
    play: (j, b) => plan({ ...j, list: j.list.filter((r) => r.id < goods.length) }, b).actions,
  },
  ...shipments.map((_, i) => ({
    id: 'ports' + (i + 1),
    ports: i + 1,
    play: (j: Job, b: number[]) => plan(j, b).actions,
  })),
]

// Replaying the same log in groups must not change its price, score or
// ingredient mix. Only production actions can repeat. Deals stay separate.
function groupedStarts(game: CraftStreet) {
  const { log, bag, stars, used } = game
  if (game.index < craftRules.batchUnlock || !log.some((id, i) => id === log[i - 1]))
    return { starts: used, multipliers: 0 }
  for (let i = log.length; i > 0; i--) assert.ok(game.undo())
  let starts = 0,
    multipliers = 0
  for (let i = 0; i < log.length;) {
    const id = log[i]
    let count = 1
    while (count < craftRules.batchLimit && log[i + count] === id) count++
    assert.ok(game.act(id, count))
    if (id < recipes.length) starts++
    if (count > 1) multipliers++
    i += count
  }
  assert.deepEqual(game.log, log)
  assert.deepEqual(game.bag, bag)
  assert.equal(game.stars, stars)
  assert.equal(game.used, used)
  return { starts, multipliers }
}

// Cache a proposal by the visible order variant, but replay every campaign
// from the first request. Neither unlocks nor deliveries are injected.
function campaign(policy: Policy, mask: number, proposals: Map<string, number[]>) {
  const game = new CraftStreet(policy.ports ?? requiredChapters)
  const sides = choices(mask)
  const logs: Row[] = []
  for (let i = 0; i < orderCount; i++) {
    assert.ok(game.select(i))
    if (game.deciding) assert.ok(game.choose(sides[game.job.hero]))
    const job = game.job
    const { branch } = episodeOf(i)
    assert.equal(job.choice, branch ? sides[job.hero] : -1)
    if (branch) assert.ok(job.order.includes(signature[job.hero][job.choice]))
    const id = key(job)
    if (!proposals.has(id)) proposals.set(id, policy.play(job, game.bag))
    for (const action of proposals.get(id)!)
      assert.ok(game.act(action), policy.id + ' ' + id + ' recipe ' + action)
    assert.ok(game.ready)
    const groups = groupedStarts(game)
    assert.ok(game.deliver())
    logs.push(measure(game, job, groups))
  }
  assert.equal(game.solved, orderCount)
  assert.deepEqual(game.choices, sides)
  assert.equal(game.total, sum(logs.map((row) => row.stars)))
  return logs
}

function measure(game: CraftStreet, job: Job, groups: ReturnType<typeof groupedStarts>) {
  const log = game.log
  const made = log.filter((a) => a < recipes.length)
  const stations = made.map((a) => goods[recipes[a][0]])
  const repeats = log.filter((id, i) => id === log[i - 1]).length
  const market = Number(game.market),
    efficient = Number(game.used <= game.limit)
  assert.equal(game.stars, 1 + market + efficient)
  assert.equal(made.length, game.used)
  return {
    id: key(job),
    chapter: job.fair ? signature.length : job.chapter,
    stars: game.stars,
    fullStars: Number(game.stars === 3),
    market,
    efficient,
    work: made.length,
    ...groups,
    actions: log.length,
    swaps: Number(game.swapped),
    techniques: made.filter((a) => a >= goods.length).length,
    spare: sum(game.bag) - job.order.length - (market ? job.bonus.length : 0),
    stations: new Set(stations).size,
    repeats,
  }
}
type Row = ReturnType<typeof measure>
const columns = [
  'stars',
  'fullStars',
  'market',
  'efficient',
  'work',
  'starts',
  'multipliers',
  'actions',
  'swaps',
  'techniques',
  'spare',
  'stations',
  'repeats',
] as const
function totals(campaigns: Row[][]) {
  return Object.fromEntries(
    columns.map((col) => [col, spread(campaigns.map((c) => sum(c.map((r) => r[col]))))]),
  )
}

function analyse(policy: Policy) {
  const proposals = new Map<string, number[]>()
  const runs = masks.map((mask) => campaign(policy, mask, proposals))
  assert.equal(proposals.size, forms.length)
  const rows = new Map(runs.flat().map((row) => [row.id, row]))
  const chapters = Array.from({ length: signature.length + 1 }, (_, i) =>
    totals(runs.map((rows) => rows.filter((r) => r.chapter === i))),
  )
  const actionLists = runs.map((run) => run.flatMap((r) => proposals.get(r.id)!))
  return {
    id: policy.id,
    ports: policy.ports ?? requiredChapters,
    campaigns: runs.length,
    overall: totals(runs),
    chapters,
    stations: signature.map((_, s) =>
      spread(
        actionLists.map((log) => log.filter((a) => a < recipes.length && goods[recipes[a][0]] === s).length),
      ),
    ),
    orders: forms.map((job) => ({ ...rows.get(key(job))!, log: proposals.get(key(job))! })),
  }
}

const cases = policies.map(analyse)
const reference = cases.find((s) => s.id === 'ports' + requiredChapters)!
assert.equal(reference.overall.stars.min, orderCount * 3)
const work = (id: string, i: number) => cases.find((c) => c.id === id)!.orders[i].work

// Keep the same request, bonus and barters when disabling the yield
// improvement. This isolates the event from the extra market item.
const baseline = makeBag(requiredChapters)
const variants = forms.map((job, i) => {
  const { log, work: cost } = reference.orders[i]
  const plain = plan({ ...job, list: job.list.map((r) => ({ ...r, qty: recipes[r.id][1] })) }, baseline)
  assert.ok(plain.cost >= cost)
  // Match each ingredient to the oldest unused item from that batch.
  const source = baseline.map((qty) => Array<number>(qty).fill(0))
  let depth = 0
  for (const a of log) {
    const step = [...job.list, ...job.trades].find((r) => r.id === a)!
    const d = 1 + Math.max(0, ...step.needs.map((p) => source[p].shift()!))
    assert.ok(Number.isInteger(d))
    source[step.product].push(...Array<number>(step.qty).fill(d))
    depth = Math.max(depth, d)
  }
  return {
    id: key(job),
    hero: job.hero,
    choice: job.choice,
    cost,
    depth,
    event: job.event,
    deals: job.trades.length,
    orderSize: job.order.length,
    dealSaving: work('noDeals', i) - cost,
    techniqueSaving: work('noTechniques', i) - cost,
    eventSaving: plain.cost - cost,
    marketCost: cost - work('plannedStory', i),
    missedBy: cases.filter((c) => c.orders[i].stars < 3).map((c) => c.id),
  }
})
for (const row of variants) {
  assert.ok(row.dealSaving >= 0 && row.techniqueSaving >= 0 && row.marketCost >= 0)
}
function effect(
  rows: typeof variants,
  field: 'dealSaving' | 'eventSaving' | 'techniqueSaving' | 'marketCost',
) {
  return {
    variants: rows.length,
    helped: rows.filter((v) => v[field] > 0).map((v) => v.id),
    work: spread(rows.map((v) => v[field])),
  }
}
const techniques = recipes.flatMap(([p], a) => {
  if (a < goods.length) return []
  const active = forms.filter((j) => j.list.some((r) => r.id === a))
  const used = reference.orders.filter((row) => row.log.includes(a)).map((row) => row.id)
  const savings = active.map((j) => {
    const ctrl = plan({ ...j, list: j.list.filter((r) => r.id !== a) }, baseline)
    return { id: key(j), n: ctrl.cost - work(reference.id, forms.indexOf(j)) }
  })
  return [{ id: a, product: p, active: active.length, used, required: savings.filter((s) => s.n > 0) }]
})
const branches = signature.map((s, hero) =>
  s.map((_, choice) => {
    const visits = variants.filter((v) => v.hero === hero && v.choice === choice)
    return {
      hero: heroName(hero),
      path: forkName(hero, choice),
      visits: visits.map((v) => v.id),
      work: sum(visits.map((v) => v.cost)),
      marketCost: sum(visits.map((v) => v.marketCost)),
      eventSaving: sum(visits.map((v) => v.eventSaving)),
      dealSaving: sum(visits.map((v) => v.dealSaving)),
    }
  }),
)
const balance = {
  paths: masks.length,
  variantsPerPath: orderCount,
  campaigns: sum(cases.map((s) => s.campaigns)),
  deliveries: sum(cases.map((s) => s.campaigns)) * orderCount,
  // Trade IDs are local slots. Include the price and quantity so that
  // two neighbours with different offers count as different operations.
  differentPlans: new Set(
    forms.map((j, i) => {
      const steps = [...j.list, ...j.trades]
      return reference.orders[i].log
        .map((a) => {
          const r = steps.find((s) => s.id === a)!
          return [r.product, r.qty, ...r.needs].join(',')
        })
        .join('|')
    }),
  ).size,
  allVariantsWork: sum(reference.orders.map((r) => r.work)),
  allA: sum(reference.orders.filter((_, i) => forms[i].choice !== 1).map((r) => r.work)),
  allB: sum(reference.orders.filter((_, i) => forms[i].choice !== 0).map((r) => r.work)),
  wastedBarters: variants.filter((_, i) => work('firstDeal', i) > work('stall', i)).map((v) => v.id),
  branches,
  techniques,
  variants,
  trade: effect(
    variants.filter((v) => v.deals > 0),
    'dealSaving',
  ),
  alternative: effect(variants, 'techniqueSaving'),
  bonus: effect(variants, 'marketCost'),
  events: craftRules.boosts.map((_, event) =>
    effect(
      variants.filter((v) => v.event === event),
      'eventSaving',
    ),
  ),
}
await mkdir('qa/stage9', { recursive: true })
await writeFile('qa/stage9/pace-craft.json', JSON.stringify({ cases, balance }, null, 2) + '\n')
console.table(
  cases.map((c) => ({
    id: c.id,
    campaigns: c.campaigns,
    ...Object.fromEntries(columns.map((col) => [col, c.overall[col].mean])),
  })),
)
console.table(branches.flat())
console.table(techniques.map((t) => ({ recipe: t.id, chosen: t.used.length, strict: t.required.length })))
