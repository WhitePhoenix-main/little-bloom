import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CraftStreet } from '../src/craft'
import {
  craftRules as c,
  orderCount,
  episodeOf,
  orderFor,
  stock,
  plan,
  replay,
  traded,
  rate,
  enough,
  fairStart,
} from '../src/craft-rules'

function toOrder(index: number) {
  const g = new CraftStreet()
  for (let i = 0; i < index; i++) {
    if (g.deciding) assert.ok(g.choose(0))
    for (const a of g.hint()) assert.ok(g.act(a))
    assert.ok(g.deliver() && g.select(i + 1))
  }
  return g
}
test('all 64 promises reach the fair, even after missing every target and refusing every trade', () => {
  for (let path = 0; path < 64; path++) {
    const g = new CraftStreet()
    for (let i = 0; i < orderCount; i++) {
      assert.ok(g.select(i))
      assert.ok(!g.select(i + 1))
      if (g.deciding) assert.ok(g.choose((path >> g.job.hero) & 1))
      const j = g.job
      if (j.branch) {
        assert.equal(j.choice, (path >> j.hero) & 1)
        assert.equal(j.order[0], c.signature[j.hero][j.choice])
      }
      for (let k = 0; k <= g.limit; k++) assert.ok(g.act(0))
      for (const action of plan(j, g.bag, false, false).actions) assert.ok(g.act(action))
      assert.ok(!g.swapped && g.ready && g.deliver() && !g.deliver() && !g.undo())
      assert.ok(g.stars >= 1 && g.stars <= 2)
      assert.equal(g.solved, i + 1)
    }
    assert.equal(g.completed, 6)
    assert.deepEqual(CraftStreet.restore(g.snapshot(), 1).snapshot(), g.snapshot())
  }
})
test('opening another archipelago can supply a replay but cannot retroactively earn display stars', () => {
  const g = toOrder(5)
  for (const a of g.hint(false)) assert.ok(g.act(a))
  assert.ok(g.deliver() && !g.market)
  const original = g.bag
  const copy = CraftStreet.restore(g.snapshot(), 4)
  assert.deepEqual(copy.bag, original)
  assert.equal(copy.stars, 2)
  assert.equal(copy.best(5), 2)
  assert.ok(copy.restart())
  assert.equal(copy.bag[4], 1)
  for (const id of copy.hint()) assert.ok(copy.act(id))
  assert.ok(copy.deliver())
  assert.equal(copy.best(5), 3)
  const broken = copy.snapshot()
  broken.cards[10]!.bestPorts = 5
  assert.throws(() => CraftStreet.restore(broken, 4))
})
test('optional alternate stories have their own baskets and never replace the first ending', () => {
  const g = toOrder(orderCount - 1)
  for (const a of g.hint()) assert.ok(g.act(a))
  assert.ok(g.deliver())
  for (let i = 0; i < orderCount; i++) {
    if (!episodeOf(i).branch) continue
    assert.ok(g.select(i, 1))
    assert.ok(!g.won && g.act(1))
    assert.ok(g.select(i) && g.won)
    assert.ok(g.select(i, 1))
    assert.deepEqual(g.log, [1])
    assert.ok(g.undo())
    for (const a of g.hint()) assert.ok(g.act(a))
    assert.ok(g.deliver())
    assert.equal(g.best(i, 1), 3)
    assert.equal(g.best(i, 0), 3)
  }
  assert.deepEqual(g.choices, [0, 0, 0, 0, 0, 0])
  assert.equal(g.total, 126)
  assert.deepEqual(CraftStreet.restore(g.snapshot(), 1).snapshot(), g.snapshot())
})
test('every job has a complete recipe graph using only open shops, and both its order and display are attainable', () => {
  const used = new Set<number>(),
    events = new Set<number>()
  for (let i = 0; i < orderCount; i++) {
    for (const side of episodeOf(i).branch ? [0, 1] : [-1]) {
      const j = orderFor(i, side)
      events.add(j.event)
      const acts = plan(j, stock()).actions
      for (const id of acts) used.add(id)
      const bag = replay(j, acts, 1)!
      assert.ok(bag && enough(bag, j.full))
      assert.equal(rate(j, acts, bag), 3)
      assert.ok(!j.pending && j.full.every((p) => c.goods[p] < j.unlocked))
      assert.equal(j.fair, i >= fairStart)
      for (const r of j.list) {
        assert.ok(c.goods[r.product] < j.unlocked)
        assert.ok(r.needs.every((p) => c.goods[p] < j.unlocked))
      }
      if (j.trades.length) assert.equal(j.trades.length, 2)
    }
  }
  for (const id of c.recipes.keys()) assert.ok(used.has(id), 'unused recipe ' + id)
  assert.equal(events.size, 7)
})
test('barter consumes its payment once, excludes the competing neighbour, and is reversible', () => {
  const g = toOrder(4)
  const [a, b] = g.job.trades
  assert.ok(!g.act(a.id))
  for (const id of plan(g.job, g.bag, false, false, a.needs).actions) assert.ok(g.act(id))
  const before = g.bag,
    used = g.used
  assert.ok(g.act(a.id) && traded(g.log) && !g.act(b.id) && !g.act(a.id) && !g.act(b.id, 2))
  assert.equal(g.used, used)
  assert.ok(g.undo())
  assert.deepEqual(g.bag, before)
})
test('batch production is atomic, consumes full ingredients and has granular undo', () => {
  const g = toOrder(c.batchUnlock)
  assert.ok(!g.act(0, 0) && !g.act(0, 1.1) && !g.act(0, c.batchLimit + 1))
  assert.ok(g.act(0, 3) && g.act(1))
  const before = g.snapshot()
  assert.ok(!g.act(3, 3))
  assert.deepEqual(g.snapshot(), before)
  assert.ok(g.act(2, 3))
  assert.equal(g.bag[2], 3)
  assert.equal(g.used, 7)
  assert.ok(g.undo())
  assert.equal(g.used, 6)
  assert.equal(g.bag[2], 2)
  const copy = CraftStreet.restore(g.snapshot(), 1)
  assert.deepEqual(copy.bag, g.bag)
  assert.ok(!new CraftStreet().act(0, 2))
})
test('no fabricated recipes, choices, scores, duplicate barter or locked episodes restore', () => {
  const g = toOrder(7)
  const corrupt = (f: (r: ReturnType<CraftStreet['snapshot']>) => void) => {
    const r = g.snapshot()
    f(r)
    assert.throws(() => CraftStreet.restore(r, 1))
  }
  corrupt((r) => (r.cards[0]!.best = [2]))
  corrupt((r) => (r.cards[0]!.log = [10]))
  corrupt((r) => (r.cards[0]!.log = []))
  corrupt((r) => (r.cards[6]!.log = [0, 1, 26, 26]))
  corrupt((r) => (r.cards[0]!.log = Array(c.history + 1).fill(1)))
  corrupt((r) => (r.cards[82] = r.cards[0]))
  corrupt((r) => (r.cards[0] = null))
  corrupt((r) => (r.choices[0] = 1))
  corrupt((r) => (r.choices[2] = 0))
  corrupt((r) => (r.index = 44))
})
