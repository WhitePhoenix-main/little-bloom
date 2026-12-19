import assert from 'node:assert/strict'
import { test } from 'node:test'
import balance from '../BALANCE.json' with { type: 'json' }
import pack from '../src/crosses.json' with { type: 'json' }
import metrics from '../qa/stage6/difficulty.json' with { type: 'json' }

// Independent of the nursery, the hint search and the content generator.
// Construct a result by replacing bits. For each desired result, search
// for compatible parents independently of the precomputed recipe table.
type Order = (typeof pack)[number]
const all = Array.from({ length: 24 }, (_, i) => i)
const bits = [24, 6, 1]
const mix = ([a, b, t]: number[]) => (a & ~bits[t]) | (b & bits[t])
const same = (a: number, b: number) => bits.filter((band) => (a & band) === (b & band)).length
function allowed(task: Order, stock: number[], left: number, right: number, trait: number) {
  const step = stock.length - task.sources.length
  const prev = stock.at(-1)!
  if (task.mode.includes('kin') && same(left, right) !== 1) return false
  if (task.mode.includes('relay') && step > 0 && prev !== left && prev !== right) return false
  return !task.mode.includes('cycle') || (task.offset + step) % 3 === trait
}
function options(task: Order, stock: number[]) {
  return all.filter(
    (id) =>
      !stock.includes(id) &&
      stock.some((a) => {
        if (same(a, id) !== 2) return false
        const t = bits.findIndex((band) => ((a ^ id) & band) !== 0)
        return stock.some((b) => ((b ^ id) & bits[t]) === 0 && allowed(task, stock, a, b, t))
      }),
  )
}

function replay(task: Order, route: number[][]) {
  const stock = task.sources.slice()
  const families = new Map<number, string>()
  const branching: number[] = []
  const effects = { kin: 0, relay: 0, cycle: 0 }
  for (const cross of route) {
    assert.ok(
      task.goals.some((id) => !stock.includes(id)),
      'move after completion',
    )
    assert.equal(cross.length, 3)
    const [a, b, t] = cross
    assert.ok(stock.includes(a) && stock.includes(b) && [0, 1, 2].includes(t))
    assert.ok(allowed(task, stock, a, b, t))
    const result = mix(cross)
    const choices = options(task, stock)
    assert.ok(choices.includes(result))
    branching.push(choices.length)
    for (const rule of ['kin', 'relay', 'cycle'] as const) {
      if (!task.mode.includes(rule)) continue
      const relaxed = { ...task, mode: task.mode.replace(rule, '') }
      effects[rule] += options(relaxed, stock).length - choices.length
    }
    families.set(result, [a, b].sort((x, y) => x - y).join(','))
    stock.push(result)
  }
  assert.ok(task.goals.every((id) => families.has(id)))
  return { families, branching, effects }
}

// Count shortest sequences of distinct offspring, independent of how many
// parental pairs could produce the same next flower. The published solution
// gives an upper bound only. A shorter route would be counted in preference.
function search(order: Order) {
  const memo = new Map<string, { length: number; paths: number; first: number }>()
  function visit(stock: number[]) {
    const missing = order.goals.filter((id) => !stock.includes(id))
    if (!missing.length) return { length: 0, paths: 1, first: 0 }
    if (missing.length + stock.length > order.solution.length + order.sources.length) return
    const key =
      stock
        .slice()
        .sort((a, b) => a - b)
        .join(',') + (order.mode.includes('relay') ? '/' + stock.at(-1) : '')
    if (memo.has(key)) return memo.get(key)
    const best = { length: Infinity, paths: 0, first: 0 }
    for (const id of options(order, stock)) {
      const next = visit([...stock, id])
      if (!next?.paths || next.length + 1 > best.length) continue
      if (next.length + 1 < best.length) {
        best.length = next.length + 1
        best.paths = 0
        best.first = 0
      }
      best.paths += next.paths
      best.first++
    }
    memo.set(key, best)
    return best
  }
  return { ...visit(order.sources), nodes: memo.size }
}

test('12 stories form a connected progression and request every cultivar', () => {
  assert.equal(pack.length, 12 * balance.nursery.tasksPerStory)
  assert.equal(metrics.length, pack.length)
  assert.deepEqual(pack[0].solution, [[0, 10, 1]])
  assert.equal(pack[0].sources[0], 0)
  assert.deepEqual(new Set(pack.flatMap((task) => task.goals)), new Set(all))
  const keys = new Set<string>()
  for (const [i, t] of pack.entries()) {
    assert.ok(t.sources.length >= 3 && t.sources.length <= 5)
    assert.ok(t.goals.length >= 1 && t.goals.length <= 4)
    const stock = t.sources.concat(t.goals)
    assert.equal(new Set(stock).size, stock.length)
    assert.ok(stock.every((n) => all.includes(n)))
    assert.ok(['open', 'kin', 'relay', 'cycle', 'kin-relay', 'kin-cycle', 'relay-cycle'].includes(t.mode))
    assert.ok(t.mode.includes('cycle') ? [0, 1, 2].includes(t.offset) : t.offset === 0)
    assert.ok(t.solution.length >= 1 && t.solution.length <= 9)
    if (i > 0) {
      assert.ok(pack[i - 1].goals.includes(t.sources[0]))
      assert.ok(t.solution.some(([a, b]) => a === t.sources[0] || b === t.sources[0]))
    }
    keys.add(t.sources.slice().sort().join(',') + '/' + t.goals.slice().sort().join(','))
  }
  assert.equal(keys.size, pack.length)
})

test('all shortest paths, available results and effects of each special rule agree', () => {
  for (const [i, task] of pack.entries()) {
    const { id, length, paths, first, nodes, branching, effects } = metrics[i]
    assert.equal(id, i + 1)
    const actual = replay(task, task.solution)
    assert.deepEqual(actual.branching, branching)
    assert.deepEqual(actual.effects, effects)
    for (const rule of ['kin', 'relay', 'cycle'] as const)
      assert.equal(effects[rule] > 0, task.mode.includes(rule))
    assert.deepEqual(search(task), { length, paths, first, nodes }, 'order ' + id)
    assert.equal(task.solution.length, length)
    if (length > 1) assert.ok(paths > 1)
  }
})

test('each requested flower has two distinct unordered parent pairs on complete routes', () => {
  const recorded = all.map(() => new Set<string>())
  for (const [i, task] of pack.entries()) {
    const standard = replay(task, task.solution)
    for (const [result, family] of standard.families) recorded[result].add(family)
    const other = replay(task, metrics[i].alternate)
    assert.ok(metrics[i].alternate.length <= task.solution.length + 2)
    for (const id of task.goals) {
      assert.notEqual(
        standard.families.get(id),
        other.families.get(id),
        'same parents for ' + id + ' in order ' + (i + 1),
      )
    }
  }
  assert.ok(recorded.every((pairs) => pairs.size >= balance.nursery.recipesPerVariety))
})

test('the six late discoveries cannot be produced even by off-route crosses in earlier orders', () => {
  const { gardenSamples, starterSamples } = balance.nursery
  for (const [id, n] of [
    [21, 28],
    [20, 31],
    [6, 37],
    [7, 37],
    [14, 47],
    [15, 56],
  ]) {
    assert.ok(!gardenSamples.includes(id) && !starterSamples.includes(id))
    assert.ok(pack[n - 1].goals.includes(id))
    for (const task of pack.slice(0, n - 1)) {
      // Recombination can never introduce a value missing from all parents.
      assert.ok(bits.some((band) => task.sources.every((s) => ((id ^ s) & band) !== 0)))
    }
  }
})

test('one garden sample and the initial free stock suffice to discover all 24 and record two families each', () => {
  const { gardenSamples, starterSamples, requiredBlooms, recipesPerVariety } = balance.nursery
  const stock = gardenSamples.slice(0, requiredBlooms).concat(starterSamples)
  const free = { ...pack[0], sources: stock, mode: 'open' }
  for (;;) {
    const ids = options(free, stock)
    if (!ids.length) break
    stock.push(...ids)
  }
  assert.deepEqual(new Set(stock), new Set(all))
  for (const id of all) {
    const pairs = new Set<string>()
    for (const a of stock)
      for (const b of stock)
        for (const t of bits.keys()) {
          if (a !== id && b !== id && mix([a, b, t]) === id) pairs.add([a, b].sort().join())
        }
    assert.ok(pairs.size >= recipesPerVariety)
  }
})

test('targeted free hints find two recipes for each cultivar from every starting garden allowance', async () => {
  const { Nursery } = await import('../src/nursery')
  const { requiredBlooms, gardenSamples, recipesPerVariety } = balance.nursery
  for (let blooms = requiredBlooms; blooms <= gardenSamples.length; blooms++) {
    for (const id of all) {
      const n = new Nursery(blooms)
      const label = 'target ' + id + ', garden flowers ' + blooms
      assert.ok(n.experiment(id), label)
      for (let step = 0; n.recipes(id).length < recipesPerVariety; step++) {
        assert.ok(step < 4, label)
        assert.ok(n.acceptHint(), label)
        assert.ok(n.pollinate()?.added, label)
      }
      const pairs = n.recipes(id).map(([a, b]) => [a, b].sort().join())
      assert.equal(new Set(pairs).size, recipesPerVariety, label)
      assert.equal(n.target, id, label)
      assert.equal(Nursery.restore(n.snapshot(), blooms).recipes(id).length, recipesPerVariety, label)
    }
  }
})
