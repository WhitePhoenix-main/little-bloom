import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CraftStreet } from '../src/craft'
import { craftRules, episodeOf, orderCount, orderFor, plan, type Job } from '../src/craft-rules'
import { decode, encode, fileLimit } from '../src/journal'

const { recipes, techniques, boosts, extra, unlocks, goods, shipments, history } = craftRules
const variants = Array.from({ length: orderCount }, (_, i) =>
  (episodeOf(i).branch ? [0, 1] : [-1]).map((side) => orderFor(i, side)),
).flat()
function random(seed: number) {
  return (range: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 4294967296) * range)
  }
}
function counts(items: number[]) {
  return goods.map((_, k) => items.filter((i) => i === k).length)
}

// Represent each unit separately, independently of the game's stock and recipe helpers.
function remove(items: number[], needed: number[]) {
  const left = items.slice()
  for (const item of needed) {
    const i = left.indexOf(item)
    if (i < 0) return null
    left.splice(i, 1)
  }
  return left
}
function processOrder(j: Job, opening: number[], ids: number[], canTrade: boolean) {
  let items = opening.slice(),
    cost = 0,
    swapped = false
  for (const id of ids) {
    let recipe
    if (id >= recipes.length) {
      assert.ok(canTrade && !swapped)
      recipe = j.trades.find((t) => t.id === id)
      assert.ok(recipe)
      swapped = true
    } else {
      const [product, n, ...needs] = recipes[id]
      assert.ok(unlocks[goods[product]] <= j.index)
      assert.ok(id < goods.length || techniques[id - goods.length] <= j.index)
      recipe = { product, qty: n + (boosts[j.event].includes(product) ? extra : 0), needs }
      cost++
    }
    const next = remove(items, recipe.needs)
    assert.ok(next, 'missing ingredients in request ' + j.index + ' for recipe ' + id)
    items = next.concat(Array<number>(recipe.qty).fill(recipe.product))
  }
  return { items, cost, swapped }
}

// Enumerate feasible counts of whole batches for each recipe. The graph is
// acyclic even with barter, so a feasible net balance can be built in order.
// No minimum consumes a batch removable without creating another shortage.
function optimum(j: Job, bag: number[], need: number[], canTrade: boolean) {
  const outputs = goods.map((_, product) => j.list.filter((r) => r.product === product))
  const sorted: number[] = []
  const visiting = new Set<number>()
  function visit(item: number) {
    if (sorted.includes(item)) return
    assert.ok(!visiting.has(item), 'cycle at ' + item)
    visiting.add(item)
    for (const recipe of [...outputs[item], ...j.trades.filter((t) => t.product === item)])
      for (const i of recipe.needs) visit(i)
    sorted.push(item)
  }
  for (const item of need) visit(item)
  sorted.reverse()

  let best = Infinity,
    length = Infinity
  for (const offer of [null, ...(canTrade ? j.trades : [])]) {
    if (offer && !sorted.includes(offer.product)) continue
    const left = bag.slice()
    for (const item of need) left[item]--
    if (offer) {
      for (const ingredient of offer.needs) left[ingredient]--
      left[offer.product] += offer.qty
    }
    function search(k: number, cost: number) {
      if (cost >= best) return
      while (k < sorted.length && left[sorted[k]] >= 0) k++
      if (k === sorted.length) {
        best = cost
        length = cost + Number(Boolean(offer))
        return
      }
      const item = sorted[k]
      const choices = outputs[item]
      function combinations(option: number, batches: number) {
        if (left[item] >= 0) return search(k + 1, cost + batches)
        if (option >= choices.length) return
        const { needs, qty } = choices[option]
        const max = Math.ceil(-left[item] / qty)
        for (let n = option === choices.length - 1 ? max : 0; n <= max; n++) {
          left[item] += n * qty
          for (const ingredient of needs) left[ingredient] -= n
          combinations(option + 1, batches + n)
          for (const ingredient of needs) left[ingredient] += n
          left[item] -= n * qty
        }
      }
      combinations(0, 0)
    }
    search(0, 0)
  }
  return { cost: best, length }
}

function verify(j: Job, items: number[], market: boolean, canTrade: boolean, target?: number[]) {
  const need = target ?? (market ? j.full : j.order)
  const bag = counts(items)
  const { cost, actions } = plan(j, bag, market, canTrade, target)
  assert.deepEqual(bag, counts(items))
  const result = processOrder(j, items, actions, canTrade)
  assert.ok(remove(result.items, need))
  assert.equal(cost, result.cost)
  assert.deepEqual(
    { cost, length: actions.length },
    optimum(j, bag, need, canTrade),
    JSON.stringify({ order: j.index, side: j.choice, items, need, canTrade }),
  )
  return actions
}

test('all story variants have optimal plans on opening stocks and arbitrary partial inventories', () => {
  const roll = random(92131)
  for (const j of variants) {
    const samples = shipments.map((_, k) => shipments.slice(0, k + 1).flat())
    const products = j.list.map((r) => r.product)
    for (let k = 0; k < 4; k++) {
      const randomBag = Array.from({ length: 3 + roll(21) }, () => products[roll(products.length)])
      samples.push(randomBag)
      verify(j, randomBag, false, true, [products[roll(products.length)], ...j.bonus])
    }
    for (const items of samples)
      for (const market of [false, true])
        for (const canTrade of [false, true]) verify(j, items, market, canTrade)
  }
})

function reload(game: CraftStreet) {
  const before = game.snapshot()
  const text = encode({ nursery: {}, stream: {}, mail: {}, craft: before })
  assert.ok(Buffer.byteLength(text) < fileLimit)
  const copy = decode(text, (data) =>
    CraftStreet.restore((data as { craft: unknown }).craft, game.ports),
  ).value
  assert.deepEqual(copy.snapshot(), before)
  assert.deepEqual(copy.bag, game.bag)
  return copy
}
function finish(game: CraftStreet) {
  for (const id of game.hint()) assert.ok(game.act(id))
  assert.ok(game.market && game.deliver())
  assert.ok(!game.deliver())
}

test('unfinished baskets on both sides survive leaving the first fork and opening it from the journal', () => {
  let game = new CraftStreet()
  finish(game)
  for (const side of [0, 1]) {
    assert.ok(game.select(1, side))
    assert.ok(game.act(side))
    assert.ok(game.select(0) && game.select(1))
    game = reload(game)
    if (game.deciding) assert.ok(game.choose(side))
    assert.deepEqual(game.log, [side])
  }
  assert.ok(game.select(1, 1))
  finish(game)
  game = reload(game)
  assert.ok(game.select(1, 0))
  assert.deepEqual(game.log, [0])
  finish(game)
  assert.equal(game.choices[0], 1)
  assert.equal(game.solved, 2)
})

test('random legal steps, every offered exchange, undo and imports preserve the remaining plan', () => {
  const roll = random(13571)
  let game = new CraftStreet()
  for (const j of variants) {
    const side = j.choice < 0 ? undefined : j.choice
    assert.ok(game.select(j.index, side))
    for (const offer of [null, ...j.trades]) {
      assert.ok(game.restart())
      let items = shipments.slice(0, game.ports).flat()
      function run(ids: number[]) {
        const result = processOrder(j, items, ids, !game.swapped)
        for (const id of ids) assert.ok(game.act(id))
        items = result.items
        assert.deepEqual(game.bag, counts(items))
        assert.equal(game.ready, !!remove(items, j.order))
        assert.equal(game.market, !!remove(items, j.full))
      }
      if (offer) {
        run(verify(j, items, false, false, offer.needs))
        run([offer.id])
        assert.ok(game.swapped)
        game = reload(game)
        for (const other of j.trades) assert.ok(!game.act(other.id))
        assert.ok(game.undo())
        assert.ok(!game.swapped)
        assert.ok(game.act(offer.id))
      }
      for (let k = 0; k < 12; k++) {
        const moves = j.list.filter((r) => remove(items, r.needs))
        const old = items
        run([moves[roll(moves.length)].id])
        if (roll(4) === 0) {
          assert.ok(game.undo())
          items = old
          assert.deepEqual(game.bag, counts(items))
        }
      }
      game = reload(game)
      for (const market of [false, true])
        assert.deepEqual(game.hint(market), verify(j, items, market, !offer))
      run(game.hint())
      assert.ok(game.market && game.deliver())
      assert.ok(game.won && !game.undo())
    }
    game = reload(game)
  }
  assert.equal(game.solved, orderCount)
  for (let n = game.ports; n <= shipments.length; n++) {
    game.ports = n
    game = reload(game)
    assert.equal(game.solved, orderCount)
  }
})

test('full histories for both routes fit in one journal and preserve undo and records', () => {
  let game = new CraftStreet()
  for (const j of variants) {
    assert.ok(game.select(j.index, j.choice < 0 ? undefined : j.choice))
    for (const id of game.hint()) assert.ok(game.act(id))
    for (let i = game.log.length; i < history; i++) assert.ok(game.act(0))
    assert.ok(game.full && !game.act(1))
    assert.ok(game.undo() && !game.full && game.act(1))
    assert.ok(game.market && game.deliver())
  }
  game.active = false
  const total = game.total
  game = reload(game)
  assert.ok(!game.active)
  assert.equal(game.total, total)
  assert.equal(game.solved, orderCount)
  game.active = true
  assert.ok(game.restart())
  finish(game)
  assert.equal(game.best(game.index), 3)
})

test('crafted saves replay every card, reject false records and discard extraneous card fields', () => {
  const game = new CraftStreet()
  for (let i = 0; i < 3; i++) {
    assert.ok(game.select(i))
    if (game.deciding) assert.ok(game.choose(0))
    finish(game)
  }
  const clean = game.snapshot()
  function invalid(change: (data: typeof clean) => void) {
    const data = structuredClone(clean)
    change(data)
    assert.throws(() => CraftStreet.restore(data, game.ports))
  }
  function invalidLog(card: number, log: number[]) {
    invalid((s) => Object.assign(s.cards[card]!, { given: false, log }))
  }
  invalidLog(0, [2])
  invalidLog(0, [0, 1, 5])
  invalid((s) => (s.cards[0]!.best = [0]))
  invalid((s) => (s.cards[0]!.best = null))
  invalid((s) => (s.cards[0]!.best = [1.5]))
  invalidLog(0, Array(history + 1).fill(0))
  invalidLog(4, [0, 1, recipes.length, recipes.length + 1])
  invalid((s) => (s.cards[2] = null))
  invalid((s) => (s.cards[1] = s.cards[0]))
  invalid((s) => (s.cards[10] = s.cards[0]))
  invalid((s) => (s.choices[0] = 1))
  invalid((s) => (s.choices[1] = 0))
  invalid((s) => (s.choice = 1))
  invalid((s) => (s.index = orderCount))
  assert.deepEqual(game.snapshot(), clean)
  const data = structuredClone(clean)
  Object.assign(data.cards[0]!, { money: 1000, items: [19], extra: 'x'.repeat(fileLimit / 2) })
  const copy = CraftStreet.restore(data, game.ports)
  assert.deepEqual(copy.snapshot(), clean)
})
