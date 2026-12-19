import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Journal, decode, encode, fileLimit, slots } from '../src/journal'
import { Terraces } from '../src/stream'

type StreamSave = ReturnType<Terraces['snapshot']>

function memory() {
  const slots = new Map<string, string>()
  return {
    slots,
    getItem: (key: string) => slots.get(key) ?? null,
    setItem: (key: string, value: string) => slots.set(key, value),
  }
}

test('import keeps the entire plan but strips unrelated data before a win duplicates the moves', () => {
  const game = new Terraces()
  for (const [day, plan] of game.level.solution.entries()) {
    assert.ok(game.visit(day))
    assert.ok(game.choose(plan))
  }
  const expected = game.snapshot()
  const raw = game.snapshot()
  const board = raw.boards[0]!
  Object.assign(board, { note: 'not part of this board' })
  Object.assign(board.run, { unverifiedScore: 400 })
  Object.assign(board.queue[0], { note: 'x'.repeat(fileLimit / 2) })
  const backup = encode({ nursery: {}, stream: raw })
  assert.ok(Buffer.byteLength(backup) < fileLimit)
  const restore = (value: unknown) => Terraces.restore((value as { stream: StreamSave }).stream)
  const imported = decode(backup, restore).value
  assert.deepEqual(imported.snapshot(), expected)
  assert.ok(imported.visit(0))
  for (const plan of imported.level.solution) {
    assert.deepEqual(imported.plan, plan)
    assert.ok(imported.pour())
  }
  assert.equal(imported.stars, 3)
  const store = memory()
  const journal = new Journal(store)
  journal.load(restore)
  const saved = imported.snapshot()
  assert.ok(journal.save({ nursery: {}, stream: saved }))
  assert.ok(journal.save({ nursery: {}, stream: saved }))
  assert.deepEqual(new Journal(store).load(restore)?.snapshot(), saved)

  const extra = imported.snapshot()
  Object.assign(extra.boards[0]!.run.moves[0], { note: 42 })
  Object.assign(extra.boards[0]!.best!, { note: 42 })
  Object.assign(extra.boards[0]!.best!.moves[0], { note: 42 })
  assert.deepEqual(Terraces.restore(extra).snapshot(), saved)
  extra.boards[0]!.best!.moves[0].pour[0] = -1
  assert.throws(() => Terraces.restore(extra))
})

test('a tied star record must have the lower water cost, both in play and after importing', () => {
  const game = new Terraces()
  assert.ok(game.select(1))
  // Spending an extra drop on the last day costs one star.
  const costly = structuredClone(game.level.solution)
  costly.at(-1)!.pour[0]++
  for (const plan of costly) assert.ok(game.choose(plan) && game.pour())
  assert.equal(game.stars, 2)
  const previous = game.snapshot().boards[1]!.best!

  // The solution with a hint also earns two stars, using less water.
  game.restart()
  assert.ok(game.acceptHint())
  for (const plan of game.level.solution) assert.ok(game.choose(plan) && game.pour())
  assert.equal(game.stars, 2)
  const correct = game.snapshot()
  assert.deepEqual(correct.boards[1]!.best, correct.boards[1]!.run)
  assert.deepEqual(Terraces.restore(correct).snapshot(), correct)
  const inconsistent = game.snapshot()
  inconsistent.boards[1]!.best = previous
  assert.throws(() => Terraces.restore(inconsistent))
  assert.deepEqual(game.snapshot(), correct)

  game.restart()
  for (const plan of costly) assert.ok(game.choose(plan) && game.pour())
  assert.deepEqual(Terraces.restore(game.snapshot()).snapshot().boards[1]!.best, correct.boards[1]!.best)
})

test('oversized UTF-8 saves leave both slots and the last revision intact across retries', () => {
  const store = memory()
  const journal = new Journal(store)
  const read = (value: unknown) => value
  journal.load(read)
  assert.ok(journal.save(1))
  assert.ok(journal.save(2))
  const before = new Map(store.slots)
  const time = journal.savedAt
  for (const text of ['x'.repeat(fileLimit), 'ж'.repeat(fileLimit / 2)]) {
    assert.ok(Buffer.byteLength(encode(text)) > fileLimit)
    assert.throws(() => decode(encode(text), read))
    assert.equal(journal.save(text), false)
    assert.equal(journal.status, 'unavailable')
    assert.deepEqual(store.slots, before)
    assert.equal(journal.savedAt, time)
    assert.equal(new Journal(store).load(read), 2)
  }
  const smaller = 'a'.repeat(fileLimit - 256)
  assert.ok(journal.save(smaller))
  assert.equal(journal.status, 'ok')
  assert.equal(new Journal(store).load(read), smaller)
  assert.equal(decode(store.slots.get(slots[0])!, read).revision, 3)
  assert.equal(store.slots.get(slots[1]), before.get(slots[1]))
})
