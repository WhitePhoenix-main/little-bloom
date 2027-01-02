import assert from 'node:assert/strict'
import { bouquet, saveBouquet } from '../../src/lb10/bouquet'
import { config, kind, shapes, supplies } from '../../src/lb10/catalog'
import { act, advance, createRun, validateRun, type Action, type Run } from '../../src/lb10/counter'
import { completeAlbum } from '../../src/lb10/fixtures'
import { freePlan, productive, reputationFor } from '../../src/lb10/free'
import { stockRisk } from '../../src/lb10/freeSupply'
import { buyPavilion, setStock } from '../../src/lb10/pavilion'
import { serve } from '../../tests/lb10-pace'

// One reproducible queue from the contract test, not a save file or a cohort.
// Group 8 (zero based), second shift, highest reputation unlocks and showcase.
// No purchased buckets, beds, packaging, boosts or three-heart benefits.
const ids = ['daisy.sky', 'lavender.sky', 'iris.white']
const p = completeAlbum()
p.attempts = 169
p.friends.freeDays = 25
p.reputation = 1600
p.coins = 4500
assert(buyPavilion(p, 'display') && buyPavilion(p, 'display'))
assert(setStock(p, ids))
for (let i = 0; i < 3; i++) {
  const part = 8 + i
  const material = (section: 'paper' | 'ribbon' | 'charm') => {
    const pool = supplies(section, 75, 10)
    return pool[part % pool.length]
  }
  const b = bouquet(
    Array.from({ length: 5 }, (_, k) => ids[k % (i + 1)]),
    {
      name: 'Signature 9-' + (i + 1),
      shape: shapes[part % shapes.length],
      paper: material('paper'),
      ribbon: material('ribbon'),
      charm: material('charm'),
    },
  )
  p.display.draft = { value: b, selected: kind(b.main), from: 'display' }
  assert.equal(saveBouquet(p.display, p.garden.known), 'saved')
}
p.display.featured = p.display.entries[2].bouquet.id
p.coins = 0
const plan = freePlan(p, 'own', 2)
assert.equal(plan.id, 'free-own-26-2-regular')
const attempt = p.attempts + 1

// Preserve the timing, material paging and stem selection of tests/lb10-pace.ts.
// The only alternative decision is taken while the tray is empty. The player
// sees quantities on all currently seated cards and does not see later orders.
function play(run: Run, deferFive: boolean) {
  const page = { paper: 0, ribbon: 0, charm: 0 }
  const trace: { start: number; order: number; end: number; sold: boolean; wait: number; other: number[] }[] =
    []
  const step = 0.75
  let stockWait = 0
  while (run.status === 'playing') {
    const choices = run.guests.flatMap((guest) => guest.orders.map((order) => ({ guest, order })))
    const other = choices.map(({ order }) => order.id)
    const firstAlternative =
      deferFive && choices.find(({ order }) => order.bouquet.stems.every((s) => s.count < 5))
    const { guest, order } = firstAlternative || choices[0]
    const b = order.bouquet
    const here = () => run.status === 'playing' && run.guests.includes(guest)
    const start = run.elapsed
    const before = stockWait
    const tap = (action: Action) => {
      advance(run, step)
      if (!here()) return
      assert(act(run, action).ok)
      advance(run, run.tray.left)
    }
    function pageTo(section: keyof typeof page, id: string) {
      const ids: string[] = supplies(section, 75, 10)
      const width = config.shopView.pageSize
      const next = Math.floor(ids.indexOf(id) / width)
      assert(next >= 0)
      const diff = Math.abs(page[section] - next)
      page[section] = next
      advance(run, step * Math.min(diff, Math.ceil(ids.length / width) - diff))
    }
    advance(run, step)
    const stems = b.bySlot.slice()
    while (here() && stems.length) {
      const buckets = stems.map((id) => run.buckets.find((x) => x.id === id)!)
      const i = buckets.findIndex((x) => x.stock > 0)
      if (i < 0) {
        const wait = Math.min(...buckets.map((x) => x.left))
        assert(wait > 0)
        stockWait += wait
        advance(run, wait)
      } else tap({ type: 'stem', id: stems.splice(i, 1)[0] })
    }
    if (here()) {
      pageTo('paper', b.paper)
      tap({ type: 'paper', id: b.paper })
    }
    if (here() && !run.tray.ribbon) {
      pageTo('ribbon', b.ribbon)
      tap({ type: 'ribbon', id: b.ribbon })
    }
    if (here() && b.charm && !run.tray.charm) {
      pageTo('charm', b.charm)
      tap({ type: 'charm', id: b.charm })
    }
    if (here()) tap({ type: 'give', guest: guest.id, order: order.id })
    trace.push({
      start,
      order: order.id,
      end: run.elapsed,
      sold: run.receipts.some((o) => o.order === order.id),
      wait: stockWait - before,
      other,
    })
    if (run.status === 'playing' && run.tray.stems.length) {
      advance(run, step)
      if (run.status === 'playing') assert(act(run, { type: 'discard' }).ok)
    }
  }
  validateRun(run)
  return { stockWait, trace }
}

const warning = p.display.entries.map(({ bouquet }) => stockRisk(plan, bouquet)).find(Boolean)
assert(warning)
assert.deepEqual(
  [warning.bucket.id, warning.bucket.capacity, warning.count, warning.bucket.seconds, warning.wait],
  ['daisy.sky', 1, 5, 4, 16],
)
assert.equal(plan.limit, 180)
assert.equal(plan.required, 8)

// Confirm that our independent FIFO trace follows the original runner exactly.
const reference = createRun(plan, attempt)
const original = serve(reference, 0.75, 10)
const runs = [false, true].map((deferFive) => {
  const run = createRun(plan, attempt)
  const { stockWait, trace } = play(run, deferFive)
  return {
    policy: deferFive ? 'prefer fewer than five of one species' : 'FIFO',
    served: run.score.served,
    lost: run.score.lost,
    errors: run.score.errors,
    stockWait,
    coins: run.score.revenue,
    points: reputationFor(run),
    productive: productive(run),
    signatures: run.receipts.filter((r) => r.signature).length,
    orderIds: run.receipts.map((o) => o.order),
    trace,
  }
})
const [fifo, alternate] = runs
assert.deepEqual(
  fifo.orderIds,
  reference.receipts.map((o) => o.order),
)
assert.equal(fifo.stockWait, original.stockWait)
assert.deepEqual(
  [fifo.served, fifo.lost, fifo.stockWait, fifo.coins, fifo.points, fifo.productive],
  [7, 5, 70.25, 250, 0, false],
)
assert.deepEqual(
  [
    alternate.served,
    alternate.lost,
    alternate.stockWait,
    alternate.coins,
    alternate.points,
    alternate.productive,
  ],
  [13, 3, 37, 432, 30, true],
)
assert.equal(fifo.errors + alternate.errors, 0)
const change = fifo.trace.findIndex((t, i) => t.order !== alternate.trace[i]?.order)
assert.equal(change, 4)
assert.equal(fifo.trace[change].start, 48)
assert.deepEqual(fifo.trace[change].other, alternate.trace[change].other)

// Optimistic minimum work for the 90% bonus at the tested pace, not a limit
// on human play. Include reading, stems, paper tap, handoff and paper time.
// Deliberately omit bows, charms, pages, all stock waits and guest absences.
const cards = plan.guests.flatMap((g) => g.orders)
const needed = plan.goals[0].value
const fewestStems = cards
  .map((o) => o.bouquet.bySlot.length)
  .sort((a, b) => a - b)
  .slice(0, needed)
  .reduce((a, b) => a + b, 0)
const fast = Math.floor(needed / config.counter.beeEvery[plan.helpers[0] - 1])
const optimistic =
  (fewestStems + 3 * needed) * 0.75 + (needed - fast) * plan.paperSeconds + fast * config.counter.beeSeconds
assert.equal(plan.speedBonus, 0)
assert.deepEqual([cards.length, needed, fewestStems, optimistic], [31, 28, 116, 186.6])
const output = {
  plan: plan.id,
  attempt,
  buckets: plan.buckets,
  required: plan.required,
  limit: plan.limit,
  target: { cards: cards.length, needed, fewestStems, optimistic },
  observed: runs.map(({ trace, ...score }) => ({
    ...score,
    firstChoice: trace[change],
    minimumReached: trace.filter((t) => t.sold)[plan.required - 1]?.end ?? null,
  })),
}
console.log(JSON.stringify(process.argv.includes('--trace') ? { ...output, runs } : output, null, 2))
