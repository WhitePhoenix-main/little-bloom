import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Festival, type Legacy } from '../src/festival'
import { festivalRules, nine } from '../src/festival-acts'
import { growPlan, hint, settings } from '../src/festival-grow-logic'
import { fares, voyagePlan, WAIT } from '../src/festival-voyage-rules'

const legacy: Legacy = {
  known: [1, 2, 8],
  blooms: 2,
  terraces: 3,
  islands: 2,
  shops: 3,
  invitation: 0,
  parkB: 0,
}
type Save = ReturnType<Festival['snapshot']>
type Page = Save['books'][number]
const reload = (f: Festival) => {
  const s = f.snapshot()
  const copy = Festival.restore(JSON.parse(JSON.stringify(s)), legacy)
  assert.deepEqual(copy.snapshot(), s)
  return copy
}
function reject(f: Festival, edits: ((page: Page, s: Save) => unknown)[]) {
  for (const edit of edits) {
    const s = f.snapshot()
    edit(s.books[s.program], s)
    assert.throws(() => Festival.restore(s, legacy), edit.toString())
  }
}

function deliver(f: Festival, n: number, index = 0) {
  assert.ok(f.begin(n))
  const { task } = f.work!
  const path = growPlan(task, task.targets[index])
  assert.ok(f.cultivate(path))
  assert.ok(f.transport(voyagePlan(f.shipment!, -1, -1)))
  assert.ok(f.install(n))
}
function finishAct(f: Festival) {
  assert.ok(f.blueprint(f.act % 2))
  for (const id of f.studio.next()) assert.ok(f.produce(id))
  assert.ok(f.build())
  for (let i = 0; i < festivalRules.history && !f.rehearsal!.done; i++) assert.ok(f.step(f.rehearsal!.hint))
  assert.ok(f.rehearsal!.done)
}
test('A replacement set has its own save until its rehearsal succeeds, including a changed audience', () => {
  for (const program of [0, 1, 2]) {
    let f = show(program)
    const old = structuredClone(f.play)
    const awards = f.total
    assert.ok(!f.revise(2))
    f.credits()
    f.free()
    assert.ok(!f.revise(3) && f.revise(0) && !f.revise(1) && !f.premiere())
    assert.ok(f.blueprint(1))
    assert.ok(f.produce(f.studio.next()[0]))
    f = reload(f)
    assert.ok(f.canUndo && f.undo() && f.cancelRevision())
    assert.deepEqual(f.play, old)
    for (const act of [0, 1, 2]) {
      assert.ok(f.revise(act))
      assert.ok(f.blueprint(1 - old.props[act].choice))
      for (const id of f.studio.next()) assert.ok(f.produce(id))
      assert.ok(f.build())
      assert.ok(f.step(f.rehearsal!.hint))
      f = reload(f)
      reject(f, [
        (p) => (p.revision!.puzzle.seed = (p.revision!.puzzle.seed + 1) % 256),
        (p) => (p.revision!.prop.supplies[0] = (p.revision!.prop.supplies[0] + 1) % 3),
        (p) => p.revision!.puzzle.steps.push(20),
        (p) => (p.revision!.act = 3),
        (p) => (p.revision!.prop.log = []),
      ])
      assert.ok(f.canUndo && f.undo() && f.restart())
      while (f.rehearsing) assert.ok(f.step(f.rehearsal!.hint))
      assert.equal(f.play.props[act].choice, 1 - old.props[act].choice)
      assert.ok(f.ready && !f.revising)
    }
    assert.equal(f.play.signature, 1 - old.signature)
    assert.equal(f.total, awards)
    assert.ok(f.replay())
    assert.deepEqual(reload(f).presentation, old)
  }
})
function show(program: number) {
  const f = new Festival(legacy)
  assert.ok(f.choose(program))
  for (const n of nine) {
    deliver(f, n, n < 6 ? 2 : 0)
    if (f.making) finishAct(f)
  }
  assert.ok(f.premiere())
  return f
}

test('Festival import rejects broken books, invalid workers, foreign flowers and forged support', () => {
  const f = new Festival(legacy)
  assert.ok(f.begin())
  reload(f)
  reject(f, [
    (_, s) => s.books.pop(),
    (_, s) => (s.program = 3),
    (_, s) => (s.mode = 'credits'),
    (_, s) => (s.mode = 'album'),
    (_, s) => (s.mode = 'show'),
    (_, s) => Object.assign(s, { active: 1 }),
    (p) => (p.play.grower = -1),
    (p) => (p.play.courier = 0.25),
    (p) => (p.play.signature = 2),
    (p) => (p.play.accent = 3),
    (p) => (p.work!.task.round = 8),
    (p) => (p.work!.task.program = 1),
    (p) => p.work!.task.known.push(7),
    (p) => p.work!.task.known.push(1),
    (p) => (p.work!.task.grower = 4),
    (p) => (p.work!.task.courier = -1),
    (p) => p.work!.task.targets.reverse(),
    (p) => (p.work!.task.targets[3] = 24),
    (p) => p.work!.task.targets.splice(2, 1, p.work!.task.targets[0]),
    (p) => (p.work!.task.targets.length = 1),
    (p) => (p.work!.task.blooms = legacy.blooms + 1),
    (p) => (p.work!.task.islands = 0),
    (p) => (p.work!.task.shops = 3.1),
    (p) => (p.work!.task.terraces = legacy.terraces + 1),
    (p) => Object.assign(p.work!.task, { blooms: '1' }),
    (p) => Object.assign(p.work!.task, { terraces: true }),
    (p) => Object.assign(p.work!.task, { islands: [1] }),
  ])
})

test('A saved garden, partial shipment and complete exhibit must replay in order', () => {
  const f = new Festival(legacy)
  assert.ok(f.begin())
  const t = f.work!.task
  const flower = t.targets[0]
  const path = growPlan(t, flower)
  assert.ok(f.cultivate([flower, hint]))
  assert.equal(reload(f).garden!.cursor, hint)
  reject(f, [
    (p) => p.work!.sow.push(1),
    (p) => (p.work!.sow[0] = 24),
    (p) => (p.work!.sow[1] = 0.5),
    (p) => (p.work!.sow = Array(settings.history + 1).fill(0)),
    (p) => (p.work!.sail = [WAIT]),
  ])
  assert.ok(f.cultivate(path))
  const trip = voyagePlan(f.shipment!, -1, -1)
  assert.ok(f.transport(trip.slice(0, 1)))
  reload(f)
  reject(f, [
    (p) => p.work!.sow.pop(),
    (p) => p.work!.sow.push(hint),
    (p) => (p.work!.sail = [10]),
    (p) => (p.work!.sail = [-1]),
    (p) => (p.work!.sail = [...trip, WAIT]),
    (p) => (p.work!.sail = Array(fares.history + 1).fill(WAIT)),
  ])
  assert.ok(f.transport(trip))
  assert.ok(reload(f).delivery!.done)
  assert.ok(f.install(2))
  assert.ok(f.swap(2, 4))
  reload(f)
  reject(f, [
    (p) => p.play.entries[0].sail.pop(),
    (p) => (p.play.entries[0].sow = []),
    (p) => (p.play.layout[0] = 0),
    (p) => (p.play.layout[4] = -1),
    (p) => (p.play.layout[0] = 1),
    (p) => p.play.layout.pop(),
    (p) => (p.undo[0][2] = -1),
    (p) => (p.undo = Array(festivalRules.history + 1).fill(p.play.layout)),
  ])
})

test('The next commission and rehearsal cannot start early or bypass a missing prop', () => {
  const f = new Festival(legacy)
  for (const i of [0, 1, 2]) deliver(f, i)
  assert.ok(f.making)
  reload(f)
  reject(f, [
    (p) => p.play.props.pop(),
    (p) => p.play.acts.pop(),
    (p) => (p.play.props[0].built = true),
    (p) => (p.play.props[0].choice = 2),
    (p) => p.play.props[0].log.push(0),
    (p) => p.play.props[0].supplies.pop(),
    (p) => (p.play.props[0].supplies[0] = 3),
    (p) => (p.play.acts[0].seed = 256),
    (p) => p.play.acts[0].steps.push(f.rehearsal!.hint),
    (p) => (p.work = p.play.entries[0]),
  ])
  assert.ok(f.blueprint(0))
  assert.ok(f.produce(f.studio.next()[0]))
  reload(f)
  reject(f, [
    (p) => p.play.props[0].log.push(300),
    (p) => (p.play.props[0].log = Array(festivalRules.history + 1).fill(0)),
  ])
  finishAct(f)
  deliver(f, 3)
  reload(f)
  reject(f, [
    (p) => p.play.acts[0].steps.pop(),
    (p) => p.play.acts[0].steps.push(9),
    (p) => (p.play.acts[0].steps = Array(festivalRules.history + 1).fill(0)),
    (p) => (p.play.props[0].built = false),
  ])
})

test('The best album is replayed independently and cannot outlive an incomplete production', () => {
  for (const program of [0, 1, 2]) {
    const f = show(program)
    const copy = reload(f)
    assert.ok(copy.credits() && copy.replay())
    assert.deepEqual(reload(copy).frame(), f.frame())
    reject(f, [
      (p) => (p.best = null),
      (p) => p.best!.acts[2].steps.pop(),
      (p) => p.best!.entries[3].sail.pop(),
      (p) => (p.best!.layout[0] = p.best!.layout[8]),
      (p) => (p.best!.props[0].log = []),
      (p) => p.play.acts[2].steps.pop(),
      (p) => p.play.acts[0].steps.push(0),
      (p) => (p.work = p.play.entries[0]),
    ])
  }
})

test('A free choice cannot silently include a flower that another exhibit has already used', () => {
  const f = new Festival(legacy)
  deliver(f, 0, 2)
  const taken = f.play.entries[0].sow[0]
  assert.ok(f.begin())
  assert.ok(!f.work!.task.targets.includes(taken))
  reload(f)
  reject(f, [
    (p) => (p.work!.task.targets[3] = taken),
    (p) => {
      p.work!.task.targets[3] = taken
      p.work!.sow = [taken]
    },
  ])
})

test('Each replacement still offers two unique cultivars after exhausting all six reserve flowers', () => {
  for (const program of [0, 1, 2]) {
    const f = show(program)
    const original = f.frame()
    f.free()
    assert.equal(f.targets(8).length, 2)
    for (const n of nine) {
      const others = f.play.entries.filter((_, k) => k !== n).map((e) => e.sow[0])
      const available = f.targets(n)
      assert.ok(available.length >= 2 && available.length <= 4)
      assert.equal(new Set(available).size, available.length)
      assert.ok(available.every((id) => !others.includes(id)))
      assert.ok(f.begin(n))
      assert.deepEqual(f.work!.task.targets, available)
      for (const id of available) {
        assert.ok(f.cultivate(growPlan(f.work!.task, id)))
        assert.equal(f.garden!.flower, id)
      }
      assert.ok(f.abandon())
      assert.ok(f.begin(n, true))
      assert.deepEqual(f.work!.sow, f.play.entries[n].sow)
      assert.ok(f.abandon())
    }
    deliver(f, 1)
    assert.equal(reload(f).count, 9)
    assert.ok(f.replay())
    assert.deepEqual(f.frame(), original)
  }
})

test('Reshipping preserves a previous reserve flower when another replacement changes the offer', () => {
  for (const program of [0, 1, 2]) {
    const f = new Festival(legacy)
    assert.ok(f.choose(program))
    deliver(f, 0, 2)
    deliver(f, 1, 2)
    deliver(f, 2, 3)
    finishAct(f)
    const prior = f.play.entries[2].sow
    deliver(f, 1, 0)
    assert.ok(!f.targets(2).includes(prior[0]))
    assert.ok(f.crew(1, 1))
    assert.ok(f.begin(2, true))
    assert.ok(f.work!.task.targets.includes(prior[0]))
    const restored = reload(f)
    assert.deepEqual(restored.work!.sow, prior)
    assert.equal(restored.work!.task.grower, 0)
    assert.equal(restored.work!.task.courier, 1)
    assert.ok(restored.transport(voyagePlan(restored.shipment!, 2, 1)))
    assert.ok(restored.install(0))
    assert.equal(reload(restored).count, 3)
    assert.equal(restored.frame().cells[0]!.flower, prior[0])
  }
})
