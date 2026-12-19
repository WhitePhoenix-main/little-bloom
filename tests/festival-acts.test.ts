import assert from 'node:assert/strict'
import test from 'node:test'
import { festivalRules as rules, rehearse } from '../src/festival-acts'
import { commission, workshop, type Commission } from '../src/festival-studio'
import { craftRules } from '../src/craft-rules'

const cells = Array.from({ length: 9 }, (_, i) => i)
const acts = [0, 1, 2]
const seeds = Array.from({ length: 256 }, (_, i) => i)
const adjacent = [
  [1, 3],
  [0, 2, 4],
  [1, 5],
  [0, 4, 6],
  [1, 3, 5, 7],
  [2, 4, 8],
  [3, 7],
  [4, 6, 8],
  [5, 7],
]
const lanes = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
]
const lights = [
  ['013', '0124', '125', '0346', '13457', '2458', '367', '4678', '578'],
  ['04', '135', '24', '137', '02468', '157', '46', '357', '48'],
  ['0134', '012345', '1245', '013467', '012345678', '124578', '3467', '345678', '4578'],
]
const endings = ['000111222', '012012012', '012120201']

// Independent board transitions. No calls to the game’s path, rotation,
// ripple or hint logic are used to compute distances or simulate a press.
function change(program: number, act: number, board: string, id: number, reverse = false) {
  if (program === 2)
    return board
      .split('')
      .map((v, i) => (lights[act][id].includes(String(i)) ? String(1 - Number(v)) : v))
      .join('')
  const result = board.split('')
  const [a, b, c] = lanes[id]
  const rotated = reverse ? [board[b], board[c], board[a]] : [board[c], board[a], board[b]]
  ;[result[a], result[b], result[c]] = rotated
  return result.join('')
}
function distances(program: number, act: number) {
  const goal = program === 1 ? endings[act] : '111111111'
  const price = new Map([[goal, 0]])
  const queue = [goal]
  for (const board of queue) {
    for (let n = 0; n < (program === 1 ? 6 : 9); n++) {
      const prev = change(program, act, board, n, true)
      if (price.has(prev)) continue
      price.set(prev, price.get(board)! + 1)
      queue.push(prev)
    }
  }
  return price
}

for (const program of [1, 2])
  test(
    program === 1
      ? 'Regatta rotations solve every seed at the configured minimum'
      : 'Ball ripples solve every seed at the configured minimum',
    () => {
      for (const act of acts) {
        const price = distances(program, act)
        const expected = (program === 1 ? rules.regattaSteps : rules.ballSteps)[act]
        const openings = new Set<string>()
        for (const seed of seeds) {
          const steps: number[] = []
          const query = () => rehearse(program, act, { seed, steps })
          let q = query()
          const initial = q.board.join('')
          openings.add(initial)
          assert.equal(q.moves, expected)
          assert.equal(q.goal.join(''), program === 1 ? endings[act] : '111111111')
          // Any first move, including a wasted turn, leaves a valid hint.
          for (const n of q.available) {
            const detour = rehearse(program, act, { seed, steps: [n] })
            const after = change(program, act, initial, n)
            assert.equal(detour.board.join(''), after)
            assert.equal(detour.moves, price.get(after))
            assert.equal(detour.back, 0)
            if (!detour.done)
              assert.equal(price.get(change(program, act, after, detour.hint)), detour.moves - 1)
          }
          for (let left = expected; left; left--) {
            const board = q.board.join('')
            assert.equal(q.moves, left)
            assert.equal(price.get(board), left)
            assert.equal(q.back, 0)
            assert.ok(q.available.includes(q.hint))
            const after = change(program, act, board, q.hint)
            steps.push(q.hint)
            q = query()
            assert.equal(q.board.join(''), after)
          }
          assert.ok(q.done)
          assert.deepEqual(q.board, q.goal)
          assert.equal(q.moves, 0)
          assert.equal(q.hint, -1)
          assert.deepEqual(q.available, [])
          const touched = program === 1 ? steps.flatMap((n) => lanes[n]) : steps
          assert.deepEqual(q.order, [...new Set([...touched, ...cells])])
          steps.push(0)
          assert.throws(query)
        }
        assert.ok(openings.size > 1)
      }
    },
  )

// Enumerate the legal parade tree, including dead ends, once per distinct
// checkpoint pattern. Return whether there is a continuation without undo.
test('Parade visits every square once. Every legal detour has an exact undo count', () => {
  for (const act of acts) {
    const seen = new Set<string>()
    let dead = 0,
      alternative = 0
    for (const seed of seeds) {
      const steps: number[] = []
      const query = () => rehearse(0, act, { seed, steps })
      const initial = query()
      const targets = initial.goal.filter((n) => n >= 0).sort()
      assert.deepEqual(targets, cells.slice(0, act + 2))
      for (let j = 0; j < 9; j++) {
        const q = query()
        assert.equal(q.back, 0)
        assert.equal(q.moves, 9 - j)
        assert.ok(q.available.includes(q.hint))
        steps.push(q.hint)
      }
      const end = query()
      assert.ok(end.done)
      assert.equal(end.hint, -1)
      assert.deepEqual(end.available, [])
      assert.deepEqual(end.order, steps)
      assert.deepEqual(
        steps.map((i) => initial.goal[i]).filter((n) => n >= 0),
        targets,
      )
      assert.deepEqual([...steps].sort(), cells)
      assert.ok(steps.every((v, i) => !i || adjacent[v].includes(steps[i - 1])))
      steps.push(0)
      assert.throws(query)
      if (seen.has(initial.goal.join(','))) continue
      seen.add(initial.goal.join(','))
      steps.length = 0
      function explore(): boolean {
        const q = query()
        const taken = steps.filter((i) => q.goal[i] >= 0).length
        const legal = (steps.length ? adjacent[steps.at(-1)!] : [q.goal.indexOf(0)]).filter(
          (i) =>
            !steps.includes(i) &&
            (q.goal[i] < 0 || q.goal[i] === taken) &&
            (q.goal[i] !== act + 1 || steps.length === 8),
        )
        assert.deepEqual([...q.available].sort(), legal.sort())
        assert.deepEqual(
          q.board,
          cells.map((i) => steps.indexOf(i)),
        )
        assert.equal(q.done, steps.length === 9)
        const wins = []
        for (const n of legal) {
          steps.push(n)
          if (explore()) wins.push(n)
          steps.pop()
        }
        const viable = q.done || wins.length > 0
        if (viable) {
          assert.equal(q.back, 0)
          if (!q.done) assert.ok(wins.includes(q.hint))
          if (wins.length > 1) alternative++
        } else {
          dead++
          assert.ok(q.back > 0 && q.back <= steps.length)
          const fixed = rehearse(0, act, { seed, steps: steps.slice(0, -q.back) })
          assert.equal(fixed.back, 0)
          assert.equal(q.hint, fixed.hint)
          assert.equal(q.moves, fixed.moves)
          const prev = rehearse(0, act, { seed, steps: steps.slice(0, -1) })
          assert.equal(prev.back + 1, q.back)
        }
        return viable
      }
      assert.ok(explore())
    }
    assert.ok(seen.size > 1 && dead > 0)
    if (act === 0) assert.ok(alternative > 0)
  }
})

test('At the history limit the suggested rollback is sufficient and minimal', () => {
  for (const program of [1, 2])
    for (const act of acts) {
      const price = distances(program, act)
      for (const seed of seeds) {
        const steps = Array(rules.history).fill(0)
        const start = rehearse(program, act, { seed, steps: [] })
        let board = start.board.join(''),
          last = 0
        for (let n = 1; n <= steps.length; n++) {
          board = change(program, act, board, 0)
          if (n + price.get(board)! <= rules.history) last = n
        }
        const blocked = rehearse(program, act, { seed, steps })
        assert.deepEqual(blocked.available, [])
        assert.equal(blocked.back, steps.length - last, JSON.stringify({ program, act, seed }))
        steps.length -= blocked.back
        const repaired = rehearse(program, act, { seed, steps })
        assert.equal(repaired.back, 0)
        assert.ok(repaired.available.includes(repaired.hint))
        assert.ok(steps.length + repaired.moves <= rules.history)
      }
    }
})

test('Invalid rehearsals cannot inject illegal cells, skipped checkpoints or moves', () => {
  for (const bad of [NaN, -1, 1.5, 256, Infinity]) {
    assert.throws(() => rehearse(0, 0, { seed: bad, steps: [] }))
    assert.throws(() => rehearse(bad, 0, { seed: 0, steps: [] }))
    assert.throws(() => rehearse(0, bad, { seed: 0, steps: [] }))
  }
  for (const p of acts) {
    for (const steps of [[-1], [0.2], [p === 1 ? 6 : 9], new Array(1), Array(rules.history + 1).fill(0)]) {
      assert.throws(() => rehearse(p, 1, { seed: 0, steps }))
    }
  }
  const { hint, goal } = rehearse(0, 2, { seed: 0, steps: [] })
  for (const steps of [[hint, hint], [goal.indexOf(1)], [hint, goal.indexOf(3)]]) {
    assert.throws(() => rehearse(0, 2, { seed: 0, steps }))
  }
})

const order = (supplies: number[]): Commission =>
  commission(
    supplies.map((decor) => ({
      decor,
      flower: 1,
      port: 0,
      grower: 0,
      courier: 1,
      gardenGold: false,
      voyageGold: false,
    })),
  )
test('Each of the 486 set orders is manufacturable from any arrival trio', () => {
  let checked = 0
  for (const program of acts)
    for (const act of acts) {
      const counts = new Set<number>()
      for (const choice of [0, 1])
        for (const a of acts)
          for (const b of acts)
            for (const c of acts) {
              const supplies = [a, b, c]
              const ticket = order(supplies)
              const shop = () => workshop(program, act, ticket)
              assert.deepEqual(ticket.supplies, supplies)
              assert.ok(!shop().done)
              assert.notDeepEqual(shop().offers[0], shop().offers[1])
              ticket.choice = choice
              const plan = shop().next()
              assert.ok(plan.length > 0 && plan.length < rules.history)
              counts.add(plan.length)
              // Replay against an independent inventory, paying duplicate ingredients
              // individually and checking the hint after every production step.
              const stock = craftRules.goods.map(() => 0)
              for (const decor of supplies) stock[rules.supplies[decor]]++
              for (const [i, id] of plan.entries()) {
                const step = shop()
                assert.ok(!step.done && step.recipes.some((r) => r.id === id))
                assert.deepEqual(step.bag, stock)
                const next = step.next()
                assert.equal(next.length, plan.length - i)
                assert.equal(
                  workshop(program, act, { ...ticket, log: [...ticket.log, next[0]] }).next().length,
                  next.length - 1,
                )
                const [item, qty, ...needs] = craftRules.recipes[id]
                for (const part of needs) assert.ok(--stock[part] >= 0)
                stock[item] += qty
                ticket.log.push(id)
              }
              ticket.built = true
              assert.ok(shop().done)
              assert.deepEqual(shop().next(), [])
              assert.deepEqual(shop().bag, stock)
              for (const part of rules.props[program][act][choice]) assert.ok(--stock[part] >= 0)
              checked++
            }
      assert.ok(counts.size > 1)
    }
  assert.equal(checked, 486)
})

test('Reject fabricated supplies, non-recipe actions, missing ingredients and early assembly', () => {
  const t = order([0, 1, 2])
  const check = (patch: Partial<Commission>) => workshop(0, 0, { ...t, ...patch })
  for (const supplies of [[0], [1, 0, 0, 0], [0, 1, 3], new Array(3)])
    assert.throws(() => check({ supplies }))
  for (const choice of [-2, 1.5, 2]) assert.throws(() => check({ choice }))
  for (const log of [[0], [-1], [craftRules.recipes.length], Array(rules.history + 1).fill(0)])
    assert.throws(() => check({ log }))
  assert.throws(() => check({ built: true }))
  assert.throws(() => check({ choice: 0, built: true }))
  const blocked = check({ choice: 0 }).recipes.find(
    (r) => r.needs.length && !r.needs.every((i) => check({ choice: 0 }).bag[i] > 0),
  )
  assert.ok(blocked)
  assert.throws(() => check({ choice: 0, log: [blocked.id] }))
})
