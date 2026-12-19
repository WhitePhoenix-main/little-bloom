import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decode, encode, fileLimit } from '../src/journal'
import { IslandPost, passage, preview, voyages } from '../src/mail'
import { finished, mailRules, moves, next, start } from '../src/mail-rules'
import { ports } from '../src/mail-types'

test('both route suggestions reach the chosen port, including on the last delivery', () => {
  for (const [i, v] of voyages.entries()) {
    let s = start(v)
    for (const leg of v.solution) {
      for (const to of ports.keys()) {
        if (to === s.at) continue
        const [fast, gentle] = [false, true].map((careful) => {
          const route = passage(v, s, v.crew, leg.take, to, careful)
          assert.ok(route, 'Missing route in voyage ' + (i + 1))
          const states = preview(v, s, v.crew, route)
          assert.equal(states.length, route.length + 1)
          assert.equal(states.at(-1)!.at, to)
          // A wait keeps the selection. Only the first departure may collect it.
          let selected = leg.take
          for (const [j, step] of route.entries()) {
            const stay = states[j].at === step.to
            assert.equal(step.take, stay ? 0 : selected)
            if (!stay) selected = 0
          }
          return states.at(-1)!
        })
        assert.ok(fast.turn <= gentle.turn)
        assert.ok(gentle.damage < fast.damage || (gentle.damage === fast.damage && gentle.cost <= fast.cost))
      }
      s = next(v, s, v.crew, leg)!
    }
  }
})

test('no passage beyond the final delivery when it is the apiary’s only entrance', () => {
  // Leave the second parcel for last. Its destination is a cut vertex:
  // the lighthouse in voyage 13 and the garden in voyage 16.
  const examples = [
    {
      index: 12,
      steps: [
        [5, 1],
        [6, 4],
        [3, 4],
        [2, 16],
        [3, 8],
        [6, 0],
        [4, 8],
        [6, 0],
        [1, 0],
        [0, 0],
      ],
    },
    {
      index: 15,
      steps: [
        [1, 1],
        [6, 16],
        [3, 16],
        [6, 8],
        [4, 0],
        [5, 4],
        [6, 0],
        [1, 1],
        [2, 0],
        [1, 0],
        [6, 0],
        [0, 4],
        [5, 0],
      ],
    },
  ]
  for (const { index, steps } of examples) {
    const v = voyages[index]
    const run = preview(
      v,
      start(v),
      0,
      steps.map(([to, take]) => ({ to, take })),
    )
    assert.equal(run.length, steps.length + 1)
    const s = run.at(-1)!
    assert.deepEqual(s.status, [4, 0, 4, 4, 4])
    for (const gentle of [false, true]) {
      assert.equal(passage(v, s, 0, 2, 2, gentle), null)
      assert.ok(passage(v, s, 0, 0, 2, gentle))
      const last = passage(v, s, 0, 2, v.cargo[1].to, gentle)
      assert.ok(last)
      assert.ok(finished(preview(v, s, 0, last).at(-1)!))
    }
  }
})

test('compaction, reloads and undo preserve the last crossings, tides, cargo and damage for every crew', () => {
  let game = new IslandPost()
  let seed = 34127
  let foldedDamage = 0
  for (const [index, v] of voyages.entries()) {
    assert.ok(game.select(index))
    for (const crew of v.crews) {
      game.restart()
      assert.ok(game.hire(crew))
      let state = start(v)
      const trail: { state: typeof state; take: number }[] = []
      for (let j = 0; j < mailRules.history * 4; j++) {
        const possible = moves(v, state, crew).filter((l) => !finished(next(v, state, crew, l)!))
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        const leg = possible[seed % possible.length]
        trail.push({ state, take: leg.take })
        state = next(v, state, crew, leg)!
        assert.ok(game.append([leg]) && game.sail())
        if ((j + 1) % mailRules.history === 0)
          game = IslandPost.restore(JSON.parse(JSON.stringify(game.snapshot())))
        assert.deepEqual(game.state, state)
      }
      assert.ok(game.run.extra.turn > 0)
      foldedDamage += game.run.extra.damage
      for (let j = 0; j < mailRules.history; j++) {
        const expected = trail.pop()!
        assert.ok(game.undo())
        assert.deepEqual(game.state, expected.state)
        assert.equal(game.take, expected.take)
        if (game.take) assert.ok(game.undo())
      }
      game = IslandPost.restore(game.snapshot())
      while (game.canUndo) assert.ok(game.undo())
      assert.deepEqual(game.state, start(v))
    }
    assert.ok(game.hire(v.crew) && game.append(v.solution))
    while (game.plan.length) assert.ok(game.sail())
    assert.equal(game.stars, 3)
  }
  assert.ok(foldedDamage > 0)
  assert.equal(IslandPost.restore(game.snapshot()).total, 3 * voyages.length)
})

test('a packed delay cannot override the starting port or delivery status or inflate a new record', () => {
  const game = new IslandPost()
  assert.ok(game.append(game.level.solution))
  const data = game.snapshot()
  const route = data.routes[0]!
  Object.assign(route.run.extra, { status: [], at: 999, note: 'x'.repeat(fileLimit / 2) })
  Object.assign(route.plan[0], { junk: 1 })
  const text = encode({ nursery: {}, stream: {}, mail: data })
  assert.ok(Buffer.byteLength(text) < fileLimit)
  const imported = decode(text, (raw) => IslandPost.restore((raw as { mail: typeof data }).mail)).value
  assert.deepEqual(imported.snapshot(), game.snapshot())
  while (imported.plan.length) assert.ok(imported.sail())
  assert.equal(imported.stars, 3)
  const saved = imported.snapshot()
  assert.ok(Buffer.byteLength(encode({ nursery: {}, stream: {}, mail: saved })) < fileLimit)
  Object.assign(saved.routes[0]!.best!, { path: '', extra: { turn: 0, cost: 0, damage: 0, status: [] } })
  assert.throws(() => IslandPost.restore(saved))
})

test('changing crews on the last voyage keeps the valid prefix and the record through edits and imports', () => {
  let game = new IslandPost()
  for (const [i, v] of voyages.entries()) {
    assert.ok(game.select(i) && game.hire(v.crew) && game.append(v.solution))
    while (game.plan.length) assert.ok(game.sail())
  }
  const record = game.record(game.index)
  const route = game.level.solution
  game.restart()
  assert.ok(game.append(route))
  const change = game.compare(1)!
  assert.ok(change.keep > 0 && change.keep < route.length)
  assert.deepEqual(game.plan, route)
  assert.ok(game.edit(change.keep))
  assert.equal(game.take, route[change.keep].take)
  game = IslandPost.restore(game.snapshot())
  assert.ok(game.hire(1))
  assert.equal(game.take, 0)
  assert.deepEqual(game.plan, route.slice(0, change.keep))
  assert.deepEqual(game.forecast, change.state)
  assert.ok(game.hire(game.level.crew) && game.append(route.slice(change.keep)))
  assert.ok(game.sail())
  assert.equal(game.hire(1), false)
  game = IslandPost.restore(game.snapshot())
  assert.ok(game.undo())
  assert.deepEqual(game.plan, route.slice(1, -1))
  assert.equal(game.take, route.at(-1)!.take)
  assert.ok(game.plot(route.at(-1)!.to))
  while (game.plan.length) assert.ok(game.sail())
  assert.equal(game.stars, 3)
  assert.deepEqual(game.record(game.index), record)
})

test('import rejects invalid clocks, malformed packed legs and an impossible cargo selection', () => {
  const game = new IslandPost()
  assert.ok(game.append(game.level.solution) && game.sail())
  const data = game.snapshot()
  const { run } = data.routes[0]!
  for (const extra of [
    { turn: 1, cost: 1, damage: 0 },
    { turn: 2, cost: 0, damage: 0 },
    { turn: 2, cost: 99, damage: 0 },
    { turn: 2, cost: 2, damage: -1 },
    { turn: 2, cost: 2, damage: 0.5 },
    { turn: 2, cost: 2, damage: 1 },
    { turn: 2, cost: 8, damage: 0 },
    { turn: 2251799813685246, cost: 2251799813685246, damage: 0 },
  ]) {
    run.extra = extra
    assert.throws(() => IslandPost.restore(data))
  }
  run.extra = { turn: 0, cost: 0, damage: 0 }
  for (const bad of ['x', '\ud800', String.fromCharCode(263), String.fromCharCode(256 + 8 * 128 + 1)]) {
    run.path = bad
    assert.throws(() => IslandPost.restore(data))
  }
  const invalid = game.snapshot()
  invalid.routes[0]!.take = 1
  assert.throws(() => IslandPost.restore(invalid))
  assert.deepEqual(IslandPost.restore(game.snapshot()).snapshot(), game.snapshot())
})
