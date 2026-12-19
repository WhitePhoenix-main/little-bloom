import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  type Cross,
  Nursery,
  greenhouse,
  genes,
  hybrid,
  optionsFor,
  problem,
  requests,
  stories,
  traits,
  varieties,
} from '../src/nursery'
import { encode, fileLimit } from '../src/journal'
import proofs from '../qa/stage6/difficulty.json' with { type: 'json' }

test('hints keep the alternative route when only its last move was a mistake', () => {
  const n = new Nursery(1)
  let warnings = 0
  for (const [index, task] of requests.entries()) {
    assert.ok(n.select(index))
    if (index === 56 || index === 59) {
      for (const pair of proofs[index].alternate.slice(0, -1)) {
        assert.ok(n.choose(pair as Cross) && n.pollinate())
      }
      const before = n.run.moves.length
      assert.ok(n.choose(index === 56 ? [20, 17, 1] : [5, 11, 0]) && n.pollinate())
      assert.equal(n.suggest()?.keep, before)
      assert.ok(n.acceptHint() && n.pollinate() && n.won)
      assert.ok(n.restart())
    }
    for (const move of task.solution) {
      for (const option of optionsFor(task, n.pool)) {
        assert.ok(n.choose(option))
        if (n.deadEnd) {
          const next = [...n.pool, n.preview]
          assert.ok(!task.goals.every((id) => next.includes(id)))
          assert.equal(optionsFor(task, next).length, 0)
          warnings++
        }
      }
      assert.ok(n.choose(move as Cross) && !n.deadEnd)
      assert.equal(n.newRecipe, n.pollinate()!.added)
    }
  }
  assert.ok(warnings > 0)
})

test('a garden seed cannot stand in for a recipe and a winning formula requires a result', () => {
  const n = new Nursery(4)
  assert.ok(n.pollinate())
  const missingRecipe = n.snapshot()
  missingRecipe.formulas = []
  assert.throws(() => Nursery.restore(missingRecipe, 4))
  assert.ok(n.restart())
  const missingWin = n.snapshot()
  missingWin.contracts[0]!.best = null
  assert.throws(() => Nursery.restore(missingWin, 4))
})

test('all flowers carry exactly the designated trait and retain the other two', () => {
  for (const a of varieties)
    for (const b of varieties)
      for (const k of traits) {
        const pair: Cross = [a, b, k],
          id = hybrid(pair)
        const expected = genes(a)
        expected[k] = genes(b)[k]
        assert.deepEqual(genes(id), expected)
        assert.equal(!problem(null, [a, b], pair), id !== a && id !== b)
      }
})

test('all optimal crosses survive saving the preview, the flower, and the final award', () => {
  let n = new Nursery(1)
  let moves = 0
  const copy = () => {
    const snapshot = n.snapshot()
    n = Nursery.restore(snapshot, 1)
    assert.deepEqual(n.snapshot(), snapshot)
  }
  for (const [i, t] of requests.entries()) {
    assert.ok(n.select(i))
    assert.equal(n.won, false)
    for (const tuple of t.solution) {
      const pair = tuple as Cross
      assert.ok(n.choose(pair))
      copy()
      const before = n.pool
      const result = n.pollinate()
      assert.ok(result)
      assert.equal(result.id, hybrid(pair))
      assert.deepEqual(n.pool, [...before, result.id])
      copy()
      moves++
    }
    assert.equal(n.best(i), 3)
    assert.equal(n.stars, 3)
    assert.ok(!n.undo() && !n.pollinate())
    assert.equal(n.completed, Math.floor((i + 1) / greenhouse.tasksPerStory))
  }
  assert.equal(n.next(), -1)
  assert.equal(n.solved, 60)
  assert.equal(moves, 261)
  assert.equal(n.completed, stories)
  assert.equal(n.mastered, 24)
  assert.ok(encode({ nursery: n.snapshot() }).length < fileLimit)
})

test('progress can branch, resume after a detour, and improve but never erase a best score', () => {
  let n = new Nursery(1)
  assert.ok(!n.select(1) && !n.select(10) && !n.select(-1))
  assert.ok(n.select(5))
  assert.ok(n.acceptHint() && n.pollinate() && !n.won)
  const progress = structuredClone(n.run)
  assert.ok(n.select(0))
  assert.ok(n.acceptHint() && n.pollinate())
  assert.equal(n.best(0), 2)
  assert.ok(n.restart() && n.pollinate())
  assert.equal(n.best(0), 3)
  assert.ok(n.restart() && n.acceptHint() && n.pollinate())
  assert.equal(n.best(0), 3)
  n.experiment(22)
  assert.ok(n.acceptHint() && n.pollinate())
  n = Nursery.restore(n.snapshot(), 1)
  assert.ok(n.free && n.target === 22 && n.select(5))
  assert.deepEqual(n.run, progress)
  assert.ok(n.undo())
  assert.ok(n.run.helped)
  assert.ok(n.restart() && !n.run.helped)
  for (let i = 5; i < 10; i++) {
    assert.ok(n.select(i))
    while (!n.won) assert.ok(n.acceptHint() && n.pollinate())
  }
  n = Nursery.restore(n.snapshot(), 1)
  assert.ok(n.select(10))
  assert.ok(n.select(1))
})

test('undo preserves discoveries and two distinct pairs, including one from a borrowed sample', () => {
  let n = new Nursery(1)
  assert.ok(n.choose([0, 13, 1]))
  assert.deepEqual(n.pollinate(), { id: 4, fresh: true, added: true })
  assert.ok(n.undo())
  assert.ok(!n.pool.includes(4) && n.known.includes(4))
  n = Nursery.restore(n.snapshot(), 1)
  assert.ok(n.choose([0, 13, 1]))
  assert.deepEqual(n.pollinate(), { id: 4, fresh: false, added: false })
  assert.ok(n.restart())
  n.experiment()
  assert.ok(n.choose([0, 13, 1]) && n.pollinate())
  assert.equal(n.recipes(4).length, 1)
  while (n.mastered < varieties.length) {
    const count = n.snapshot().formulas.length
    assert.ok(n.acceptHint())
    assert.equal(n.pollinate()?.added, true)
    assert.equal(n.snapshot().formulas.length, count + 1)
  }
  assert.equal(n.suggest(), null)
  assert.equal(Nursery.restore(n.snapshot(), 1).mastered, 24)
})

test('a deviation in each request always has a path back and undo never resets hint use', () => {
  const n = new Nursery(1)
  for (const [i, t] of requests.entries()) {
    assert.ok(n.select(i))
    const alt = optionsFor(t, n.pool).find((p) => hybrid(p) !== hybrid(t.solution[0]))
    if (alt) assert.ok(n.choose(alt) && n.pollinate())
    let count = 0
    while (!n.won) {
      const state = n.snapshot()
      const tip = n.suggest()
      assert.deepEqual(n.snapshot(), state)
      assert.ok(tip && n.acceptHint())
      assert.equal(n.run.moves.length, tip.keep)
      assert.deepEqual(n.pair, tip.pair)
      assert.ok(n.pollinate())
      assert.ok(++count < 2 * varieties.length)
    }
    if (count) assert.ok(n.best(i) <= 2)
  }
  assert.equal(Nursery.restore(n.snapshot(), 1).solved, requests.length)
})

test('save replay rejects forged parents, rewards, variants, duplicate families, and locked requests', () => {
  const n = new Nursery(1)
  assert.ok(n.pollinate())
  type State = ReturnType<Nursery['snapshot']>
  function bad(edit: (state: State) => void) {
    const s = n.snapshot()
    edit(s)
    assert.throws(() => Nursery.restore(s, 1))
  }
  bad((s) => {
    s.pair = [0, 24, 1]
  })
  bad((s) => {
    s.result = 0
  })
  bad((s) => {
    s.contracts[0]!.best = null
  })
  bad((s) => {
    s.contracts[0]!.run.moves.push([0, 13, 1])
  })
  bad((s) => {
    s.formulas.length = 0
  })
  bad((s) => {
    s.formulas.push(s.formulas[0])
  })
  bad((s) => {
    s.formulas[0].task = 10
  })
  bad((s) => {
    s.contracts[10] = { run: { moves: [], helped: false }, best: null }
  })
  bad((s) => {
    s.formulas[0].path = [[0, 12, 2]]
  })
  bad((s) => {
    s.formulas[0] = { task: -1, path: [[0, 11, 1]] }
  })
  bad((s) => {
    s.target = 24
  })
  assert.equal(n.best(0), 3)
})
