import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chapters, levels, rules, Trails } from '../src/trails'
import { Profile } from '../src/profile'
import { plans } from './park-plans'
import { arrange } from '../src/layout'
import { decode, encode, fileLimit } from '../src/journal'
import { greenhouse, requests, type Cross } from '../src/nursery'
import { fields, streamRules } from '../src/stream'
import { voyages } from '../src/mail'
import { mailRules } from '../src/mail-rules'

function solve(t: Trails, i: number, help = false) {
  assert.ok(t.select(i), 'locked ' + i)
  while (!t.won) {
    const from = t.steps
    const to = help ? t.hint() : t.level.solution[t.path.length]
    t.move(to)
    assert.equal(t.steps, from + 1)
  }
  assert.equal(t.steps, t.par)
  assert.equal(t.stars, help ? 2 : 3)
}

function unlocked() {
  const profile = new Profile(arrange(true)),
    g = profile.game
  assert.ok(!profile.garden())
  while (!g.auto && g.time < 1800) {
    g.beds.forEach((_, i) => g.plant(i))
    if (g.order === null && g.availableOrders.length) g.accept(g.availableOrders[0])
    for (const k of [1, 'hire', 2, 'auto'] as const) {
      if (typeof k === 'number') {
        if (!g.beds[k].level) g.upgrade(k)
      } else g.buy(k)
    }
    g.tick(1)
  }
  assert.ok(profile.travel(arrange(true)))
  assert.ok(!profile.garden())
  const lake = profile.lake!
  while (lake.stars < rules.pierStars && lake.time < 1800) {
    lake.improve('basket')
    lake.improve('wrap')
    const offer = lake.offers.find((o) => o.ready)
    if (offer) lake.send(offer.id)
    lake.tick(7)
  }
  assert.equal(lake.stars, rules.pierStars)
  return profile
}

test('garden unlocks, v2 to v3 transfer, nested pauses and one-time nursery rewards', () => {
  const p = unlocked()
  assert.ok(!p.glasshouse() && p.reward() && p.garden())
  const t = p.trail!
  for (let i = 0; i < rules.toBloom; i++) {
    assert.ok(!p.glasshouse())
    solve(t, i)
  }
  const legacy: Partial<ReturnType<Profile['snapshot']>> = p.snapshot()
  delete legacy.nursery
  const old = encode(legacy)
  assert.equal(JSON.parse(old).version, 2)
  const profile = decode(old, (s) => Profile.restore(s, arrange(false))).value
  const charges = profile.sunshine
  assert.ok(profile.glasshouse())
  assert.ok(!profile.garden() && !profile.reward(true) && !profile.travel(arrange(false)))
  const before = profile.snapshot()
  profile.tick(1200)
  assert.deepEqual(profile.snapshot(), before)
  const n = profile.nursery!
  for (const [i, t] of requests.entries()) {
    assert.ok(n.select(i))
    for (const pair of t.solution) assert.ok(n.choose(pair as Cross) && n.pollinate())
    assert.equal(profile.sunshine, charges + Math.floor(n.completed / greenhouse.storiesPerSunshine))
  }
  const complete = profile.sunshine
  assert.equal(complete, charges + 6)
  assert.ok(n.restart())
  while (!n.won) assert.ok(n.acceptHint() && n.pollinate())
  assert.equal(profile.sunshine, complete)
  const save = encode(profile.snapshot())
  assert.equal(JSON.parse(save).version, 3)
  assert.ok(save.length < fileLimit)
  const loaded = decode(save, (s) => Profile.restore(s, arrange(true))).value
  assert.deepEqual(loaded.snapshot(), profile.snapshot())
  const forged = loaded.snapshot()
  forged.trail!.active = false
  assert.throws(() => Profile.restore(forged, arrange(true)))
  assert.ok(loaded.glasshouse())
  for (let j = 0; j < rules.toBloom; j++) solve(loaded.trail!, rules.chapterSize + j)
  assert.ok(loaded.glasshouse() && loaded.nursery?.seeds.includes(greenhouse.gardenSamples[1]))
  assert.ok(loaded.glasshouse() && loaded.garden())
  loaded.tick(120)
  while (loaded.sunshine) {
    assert.ok(loaded.reward())
    loaded.tick(120)
  }
  assert.equal(Profile.restore(loaded.snapshot(), arrange(false)).sunshine, 0)
})

test('one greenhouse story opens the stream, v3 migration freezes older areas and v4 keeps one reward per chapter', () => {
  const old = unlocked()
  assert.ok(!old.terraces() && old.reward() && old.garden())
  for (let i = 0; i < rules.toBloom; i++) solve(old.trail!, i)
  assert.ok(old.glasshouse())
  const n = old.nursery!
  for (let i = 0; i < 5; i++) {
    assert.ok(!old.terraces() && n.select(i))
    for (const pair of requests[i].solution) assert.ok(n.choose(pair as Cross) && n.pollinate())
  }
  const legacy: Partial<ReturnType<Profile['snapshot']>> = old.snapshot()
  delete legacy.stream
  const v3 = encode(legacy)
  assert.equal(JSON.parse(v3).version, 3)
  const read = (text: string) => decode(text, (s) => Profile.restore(s, arrange(false))).value
  const p = read(v3)
  const bonus = p.sunshine
  assert.ok(p.terraces() && !p.glasshouse() && !p.garden() && !p.reward(true) && !p.travel(arrange(true)))
  const before = p.snapshot()
  p.tick(1800)
  assert.deepEqual(p.snapshot(), before)
  const s = p.stream!
  for (const [i, t] of fields.entries()) {
    assert.ok(s.select(i))
    for (const plan of t.solution) assert.ok(s.choose(plan) && s.pour())
    assert.equal(p.sunshine, bonus + Math.floor((i + 1) / streamRules.chapterSize))
  }
  assert.equal(p.sunshine, bonus + 6)
  s.restart()
  while (!s.won) assert.ok(s.acceptHint() && s.pour())
  assert.equal(p.sunshine, bonus + 6)
  const saved = encode(p.snapshot())
  assert.equal(JSON.parse(saved).version, 4)
  assert.ok(Buffer.byteLength(saved) < fileLimit)
  const restored = read(saved)
  assert.deepEqual(restored.snapshot(), p.snapshot())
  const invalid = p.snapshot()
  invalid.nursery!.active = false
  assert.throws(() => Profile.restore(invalid, arrange(false)))
  invalid.nursery = null
  assert.throws(() => Profile.restore(invalid, arrange(false)))
  assert.ok(restored.terraces() && restored.glasshouse() && restored.garden())
  restored.tick(1800)
  while (restored.sunshine) {
    assert.ok(restored.reward())
    restored.tick(120)
  }
  assert.equal(read(encode(restored.snapshot())).sunshine, 0)
})

test('a v4 journal unlocks island post and migrates through the park to all three festival shows in v8', async (ctx) => {
  const prev = unlocked()
  assert.ok(!prev.islands() && prev.reward() && prev.garden())
  for (let i = 0; i < rules.toBloom; i++) solve(prev.trail!, i)
  assert.ok(prev.glasshouse())
  const n = prev.nursery!
  for (let i = 0; i < greenhouse.tasksPerStory; i++) {
    assert.ok(n.select(i))
    for (const pair of requests[i].solution) assert.ok(n.choose(pair as Cross) && n.pollinate())
  }
  assert.ok(prev.terraces())
  const stream = prev.stream!
  const locked = prev.snapshot()
  for (let i = 0; i < streamRules.chapterSize; i++) {
    assert.ok(!prev.islands() && stream.select(i))
    for (const p of stream.level.solution) assert.ok(stream.choose(p) && stream.pour())
  }
  const legacy: Partial<ReturnType<Profile['snapshot']>> = prev.snapshot()
  delete legacy.mail
  const v4 = encode(legacy)
  const read = (raw: string) => decode(raw, (s) => Profile.restore(s, arrange(false))).value
  assert.equal(JSON.parse(v4).version, 4)
  const p = read(v4)
  assert.ok(
    p.islands() &&
      !p.terraces() &&
      !p.glasshouse() &&
      !p.garden() &&
      !p.travel(arrange(false)) &&
      !p.reward(true),
  )
  const m = p.mail!
  const charges = p.sunshine
  for (const [i, v] of voyages.entries()) {
    assert.ok(m.select(i) && m.hire(v.crew) && m.append(v.solution))
    const before = p.snapshot()
    p.tick(225)
    assert.deepEqual(p.snapshot(), before)
    while (m.plan.length) assert.ok(m.sail())
    assert.equal(p.sunshine, charges + Math.floor((i + 1) / mailRules.chapterSize))
  }
  m.restart()
  assert.equal(p.sunshine, charges + 4)
  assert.ok(m.append(m.level.solution) && m.sail())
  const saved = encode(p.snapshot())
  assert.equal(JSON.parse(saved).version, 5)
  assert.ok(Buffer.byteLength(saved) < fileLimit)
  const restored = read(saved)
  assert.deepEqual(restored.snapshot(), p.snapshot())
  const legacy5: Partial<ReturnType<Profile['snapshot']>> = p.snapshot()
  delete legacy5.craft
  const street = read(encode(legacy5))
  assert.ok(street.street() && !street.islands() && !street.terraces() && !street.reward(true))
  const original = street.snapshot()
  street.tick(500)
  assert.deepEqual(street.snapshot(), original)
  const beforeStreet = street.sunshine
  for (let i = 0; i < 42; i++) {
    const c = street.craft!
    assert.ok(c.select(i))
    if (c.deciding) assert.ok(c.choose(i % 3 ? 1 : 0))
    for (const id of c.hint()) assert.ok(c.act(id))
    assert.ok(c.deliver())
    assert.equal(street.sunshine, beforeStreet + Math.min(6, Math.floor((i + 1) / 6)))
    assert.equal(c.best(i), 3)
  }
  const v6 = encode(street.snapshot())
  assert.equal(JSON.parse(v6).version, 6)
  assert.ok(Buffer.byteLength(v6) < fileLimit)
  const legacy6: Partial<ReturnType<Profile['snapshot']>> = street.snapshot()
  delete legacy6.park
  const visitor = read(encode(legacy6))
  const sun = visitor.sunshine
  assert.ok(!visitor.celebrate())
  assert.ok(visitor.seasons() && !visitor.street() && !visitor.reward(true))
  const initialPark = visitor.snapshot()
  visitor.tick(7200)
  assert.deepEqual(visitor.snapshot(), initialPark)
  const park = visitor.park!
  for (const [i, pair] of plans.entries()) {
    assert.ok(!visitor.celebrate())
    for (const [b, board] of pair.entries()) {
      assert.ok(park.select(i, b))
      board.forEach(({ kind, turn, style }, j) => {
        if (kind) assert.ok(park.edit(j, kind, turn, style))
      })
      assert.ok(park.open() && park.open())
      assert.equal(visitor.sunshine, sun + Math.floor((i + 1) / 4))
    }
  }
  assert.equal(park.total, 96)
  const legacy7: Partial<ReturnType<Profile['snapshot']>> = visitor.snapshot()
  delete legacy7.festival
  const v7 = encode(legacy7)
  assert.equal(JSON.parse(v7).version, 7)
  assert.ok(!('festival' in JSON.parse(v7).snapshot))
  assert.ok(Buffer.byteLength(v7) < fileLimit)
  const full = read(v7)
  assert.deepEqual(full.snapshot(), visitor.snapshot())
  assert.equal(full.festival, null)
  assert.ok(full.seasons() && full.street() && full.islands())
  assert.ok(!full.celebrate())
  assert.deepEqual(read(encode(full.snapshot())).snapshot(), full.snapshot())
  assert.equal(full.sunshine, sun + 4)

  const { festivalRules, nine } = await import('../src/festival-acts')
  const { growPlan, hint } = await import('../src/festival-grow-logic')
  const { voyagePlan } = await import('../src/festival-voyage-rules')
  let guest = read(v7)
  guest.game.paused = true
  assert.ok(!guest.celebrate())
  guest.game.paused = false
  assert.ok(guest.celebrate() && guest.festival?.active)
  assert.ok(!guest.seasons() && !guest.street() && !guest.garden() && !guest.travel(arrange(true)))
  assert.ok(!guest.reward() && !guest.reward(true))
  const paused = guest.snapshot()
  guest.tick(7200)
  assert.deepEqual(guest.snapshot(), paused)
  for (const grounds of [null, initialPark.park, { ...paused.park!, active: false }]) {
    const invalid = { ...paused, park: grounds }
    assert.throws(() => Profile.restore(invalid, arrange(false)))
    assert.throws(() => read(encode(invalid)))
  }
  const checkpoint = () => {
    const state = guest.snapshot()
    const save = encode(state)
    const active = state.shifts.forest.tickets.length || state.shifts.lake.tickets.length
    assert.equal(JSON.parse(save).version, active ? 14 : 8)
    assert.ok(Buffer.byteLength(save) < fileLimit)
    guest = read(save)
    assert.deepEqual(guest.snapshot(), state)
    return guest.festival!
  }
  const rewards = (shows: number) => sun + 4 + shows * festivalRules.sunshinePerShow
  let f = checkpoint()
  for (const program of [0, 1, 2]) {
    assert.ok(f.choose(program) && f.crew(program % 2, 1 - (program % 2)))
    for (const slot of nine) {
      assert.ok(f.begin())
      const { task } = f.work!
      const sow = growPlan(task, task.targets[0])
      if (slot === 0) {
        assert.ok(f.cultivate([sow[0], hint]))
        f = checkpoint()
        assert.equal(f.garden!.cursor, hint)
      }
      assert.ok(f.cultivate(sow) && f.transport(voyagePlan(f.shipment!, -1, -1)) && f.install(slot))
      if (!f.making) continue
      assert.ok(f.blueprint(f.act % 2))
      for (const step of f.studio.next()) assert.ok(f.produce(step))
      assert.ok(f.build() && f.step(f.rehearsal!.hint))
      if (f.act === 0) f = checkpoint()
      while (f.rehearsing) assert.ok(f.step(f.rehearsal!.hint))
    }
    assert.equal(guest.sunshine, rewards(program))
    assert.ok(f.premiere())
    assert.equal(guest.sunshine, rewards(program + 1))
    f = checkpoint()
    assert.ok(f.credits() && f.replay() && f.credits())
    f.free()
    assert.ok(f.premiere())
    f.free()
    assert.equal(guest.sunshine, rewards(program + 1))
  }
  assert.equal(f.performed, 3)
  const v8 = encode(guest.snapshot(), 1, 1712345678901)
  ctx.diagnostic(`v8 with three completed programmes uses ${Buffer.byteLength(v8)} of ${fileLimit} bytes`)
  assert.ok(Buffer.byteLength(v8) < fileLimit)
  assert.throws(() => read(v8.padEnd(fileLimit + 1)))
  assert.throws(() => read(encode({ ...guest.snapshot(), claimed: guest.claimed + guest.sunshine + 1 })))
  guest = read(v8)
  assert.ok(guest.celebrate() && !guest.festival!.active && guest.seasons() && guest.street())
  assert.ok(guest.islands() && guest.terraces() && guest.glasshouse() && guest.garden())
  assert.ok(!guest.celebrate())
  assert.equal(checkpoint().performed, 3)
  guest.tick(120)
  assert.ok(guest.reward())
  guest.tick(120)
  assert.ok(guest.garden() && guest.glasshouse() && guest.terraces() && guest.islands())
  assert.ok(guest.street() && guest.seasons() && guest.celebrate())
  assert.ok(checkpoint().replay())
  assert.equal(guest.sunshine, rewards(3) - 1)

  const missingParent = visitor.snapshot()
  missingParent.craft!.active = false
  assert.throws(() => read(encode(missingParent)))
  const unfinished = visitor.snapshot()
  unfinished.craft = original.craft
  assert.throws(() => read(encode(unfinished)))
  const returned = read(v6)
  assert.deepEqual(returned.snapshot(), street.snapshot())
  assert.ok(returned.craft!.select(1, 1 - returned.craft!.choices[0]))
  for (const id of returned.craft!.hint()) assert.ok(returned.craft!.act(id))
  assert.ok(returned.craft!.deliver())
  assert.equal(returned.sunshine, beforeStreet + 6)
  const fake = street.snapshot()
  fake.mail!.active = false
  assert.throws(() => read(encode(fake)))
  assert.ok(returned.street() && returned.islands())
  assert.deepEqual(read(encode(returned.snapshot())).snapshot(), returned.snapshot())
  while (restored.mail!.plan.length) assert.ok(restored.mail!.sail())
  assert.equal(restored.sunshine, charges + 4)
  locked.mail = restored.mail!.snapshot()
  assert.throws(() => Profile.restore(locked, arrange(false)))
  const broken = restored.snapshot()
  broken.stream!.active = false
  assert.throws(() => Profile.restore(broken, arrange(true)))
  assert.ok(restored.islands() && restored.terraces() && restored.glasshouse() && restored.garden())
  restored.tick(120)
  while (restored.sunshine) {
    assert.ok(restored.reward())
    restored.tick(120)
  }
  assert.equal(read(encode(restored.snapshot())).sunshine, 0)
})

test('every one of the 997 optimal moves can be saved and restored, including both ends of a jump', () => {
  let t = new Trails(),
    steps = 0
  levels.forEach((level, i) => {
    assert.ok(t.select(i))
    assert.ok(!t.won)
    while (!t.won) {
      const target = level.solution[t.path.length]
      const before = t.path.length
      t.move(target)
      assert.ok(t.path.length > before)
      const save = t.snapshot()
      t = Trails.restore(save)
      assert.deepEqual(t.path, level.solution.slice(0, t.path.length))
      steps++
    }
    assert.equal(t.best(i), 3)
    assert.ok(!t.undo())
    assert.equal(t.hint(), -1)
  })
  assert.equal(steps, 997)
  assert.equal(t.next(), -1)
  assert.equal(t.cleared, levels.length)
  assert.equal(t.blooms, chapters)
  assert.equal(t.pin, chapters - 1)
  for (let i = 0; i < chapters; i++) {
    assert.ok(t.gold(i))
    assert.equal(t.points(i), rules.chapterSize * 3)
    assert.ok(t.equip(i))
  }
  assert.ok(t.equip(-1))
  assert.ok(!t.equip(chapters))
  assert.ok(encode(t.snapshot()).length < fileLimit / 2)
})

test('four choices let players skip three problems per chapter, hints never gate the campaign', () => {
  let t = new Trails()
  assert.ok(!t.select(-1) && !t.select(NaN) && !t.select(0.1))
  for (let c = 0; c < chapters; c++) {
    const start = c * rules.chapterSize
    assert.ok(!t.equip(c))
    for (let i = 0; i < rules.toBloom; i++) {
      const n = start + i + rules.choices - 1
      if (n + 1 < levels.length) assert.ok(!t.select(n + 1))
      solve(t, n, true)
      t = Trails.restore(t.snapshot())
    }
    assert.equal(t.blooms, c + 1)
    assert.equal(t.pin, c)
    assert.ok(!t.gold(c))
    if (c + 1 < chapters) assert.equal(t.next(), start + rules.chapterSize)
  }
  assert.equal(t.cleared, 54)
  for (let i = 0; i < levels.length; i++) {
    if (!t.best(i)) solve(t, i, true)
    t.select(i)
    t.restart()
    solve(t, i)
  }
  assert.equal(t.next(), -1)
  assert.equal(t.cleared, 72)
})

test('hints respect detours, recover from dead ends and never worsen a record', () => {
  const t = new Trails()
  assert.equal(t.move(0), 'step')
  assert.equal(t.hint(), 1)
  assert.equal(t.tile, 0)
  t.move(1)
  t.move(4)
  t.move(5)
  assert.equal(t.stars, 1)
  t.restart()
  assert.equal(t.best(0), 1)
  solve(t, 0)
  t.restart()
  solve(t, 0, true)
  assert.equal(t.best(0), 3)
  t.select(1)
  assert.equal(t.move(4), 'far')
  assert.equal(t.move(1), 'step')
  assert.equal(t.move(4), 'stone')
  assert.equal(t.undo(), true)
  t.move(3)
  assert.equal(t.move(6), 'early')
  assert.ok(t.stuck)
  assert.equal(t.hint(), 0)
  assert.equal(t.move(0), 'back')
  assert.ok(t.run.helped)
  assert.ok(!t.undo())
  t.select(2)
  t.move(t.hint())
  t.select(1)
  solve(t, 1, true)
  assert.ok(t.unfinished(2))
  assert.ok(Trails.restore(t.snapshot()).unfinished(2))
})

test('wind controls only departures, order blocks early visits, portals undo atomically', () => {
  const t = new Trails()
  for (let c = 0; c < 3; c++) {
    if (c === 1) assert.equal(t.move(3), 'order')
    if (c === 2) {
      assert.equal(t.move(3), 'step')
      assert.equal(t.move(6), 'wind')
      assert.equal(t.move(4), 'flower')
      t.restart()
    }
    for (let i = 0; i < rules.toBloom; i++) solve(t, c * rules.chapterSize + i)
    t.select((c + 1) * rules.chapterSize)
  }
  t.move(1)
  assert.equal(t.move(2), 'portal')
  assert.deepEqual(t.path, [0, 1, 2, 6])
  assert.equal(t.steps, 2)
  assert.equal(t.move(2), 'stay')
  t.move(7)
  assert.equal(t.move(2), 'back')
  assert.equal(t.tile, 6)
  assert.ok(t.undo())
  assert.deepEqual(t.path, [0, 1])
  t.move(2)
  for (const path of [
    [0, 1, 2],
    [0, 1, 2, 7],
    [0, 1, 2, 6, 6],
    [0, 1, 2, 6, 7, 8, 7],
  ]) {
    const bad = t.snapshot()
    bad.boards[t.index]!.run.path = path
    assert.throws(() => Trails.restore(bad))
  }
})

test('v1 journals upgrade without losing pier inventory, reward or the two shop clocks', () => {
  const p = unlocked()
  const legacy: Partial<ReturnType<Profile['snapshot']>> = p.snapshot()
  delete legacy.trail
  const body = { version: 1, revision: 33, savedAt: 1712345678901, snapshot: legacy }
  let hash = 2166136261
  for (const ch of JSON.stringify(body)) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619)
  const old = JSON.stringify({ ...body, checksum: (hash >>> 0).toString(16) })
  const copy = decode(old, (s) => Profile.restore(s, arrange(false))).value
  assert.deepEqual(copy.snapshot(), p.snapshot())
  assert.ok(copy.reward())
  copy.tick(4)
  const before = copy.snapshot(),
    sun = copy.sunshine
  assert.ok(copy.garden())
  assert.ok(!copy.travel(arrange(true)))
  assert.ok(!copy.reward(true))
  for (let i = 0; i < rules.toBloom; i++) solve(copy.trail!, i, true)
  assert.equal(copy.sunshine, sun + rules.sunshinePerBloom)
  copy.tick(3600)
  assert.deepEqual({ ...copy.snapshot(), trail: null }, before)
  const saved = encode(copy.snapshot())
  assert.equal(JSON.parse(saved).version, 14)
  const restored = decode(saved, (s) => Profile.restore(s, arrange(true))).value
  assert.ok(restored.trail!.active)
  restored.trail!.restart()
  solve(restored.trail!, restored.trail!.index)
  assert.equal(restored.sunshine, copy.sunshine)
  assert.ok(restored.garden() && restored.travel(arrange(true)))
  assert.ok(!restored.garden())
  assert.ok(restored.travel(arrange(false)))
  restored.tick(before.sunLeft)
  while (restored.sunshine > 0) {
    assert.ok(restored.reward())
    restored.tick(restored.sunLeft)
  }
  assert.ok(!restored.reward())
  assert.equal(Profile.restore(restored.snapshot(), arrange(false)).sunshine, 0)
})

test('a malformed board cannot unlock a chapter, mint a charge, or damage a live game', () => {
  const p = unlocked()
  p.garden()
  solve(p.trail!, 0)
  const before = p.snapshot()
  function invalid(change: (s: typeof before) => void) {
    const state = structuredClone(before)
    change(state)
    assert.throws(() => Profile.restore(state, arrange(true)))
    assert.deepEqual(p.snapshot(), before)
  }
  invalid((s) => (s.active = 'forest'))
  invalid((s) => (s.trail!.active = 1 as unknown as boolean))
  invalid((s) => (s.trail!.index = 1))
  invalid((s) => (s.trail!.pin = 0))
  invalid((s) => s.trail!.boards.reverse())
  invalid((s) => (s.trail!.boards[0]!.best = null))
  invalid((s) => (s.trail!.boards[0]!.best!.path = [3, 5]))
  invalid((s) => (s.trail!.boards[0]!.run.path = [3, 0, 1, 0]))
  invalid((s) => (s.trail!.boards[0]!.run.path = [3, NaN]))
  invalid(
    (s) =>
      (s.trail!.boards[5] = { run: { path: [levels[5].cells.indexOf('S')], helped: false }, best: null }),
  )
  invalid((s) => (s.claimed = p.sunshine + 1))
  invalid((s) => s.trail!.boards.pop())
})
