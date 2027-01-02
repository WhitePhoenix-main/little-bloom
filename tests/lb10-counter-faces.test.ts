import assert from 'node:assert/strict'
import { test } from 'node:test'
import { campaign, config, people } from '../src/lb10/catalog'
import {
  act,
  advance,
  allOrders,
  createRun,
  validateRun,
  type Action,
  type Guest,
  type Run,
} from '../src/lb10/counter'
import { completeAlbum, through } from '../src/lb10/fixtures'
import { freePlan } from '../src/lb10/free'
import { planFor } from '../src/lb10/plan'
import { restoreBloom } from '../src/lb10/profile'
import { visitFor } from '../src/lb10/requests'
import { startShift } from '../src/lb10/session'
import { purchase, serve } from './lb10-pace'

function owner() {
  const p = completeAlbum()
  p.coins = 37800
  for (let i = 0; i < 3; i++) purchase(p, i, 'all')
  return p
}
const roundTrip = <T>(value: T): T => JSON.parse(JSON.stringify(value))
function handoff(r: Run, g: Guest, observe: () => void = () => {}) {
  const b = g.orders[0].bouquet
  function move(action: Action) {
    const result = act(r, action)
    assert.ok(result.ok, [r.plan.id, r.elapsed, g.id, action.type, result.reason].join(' '))
    advance(r, r.tray.left)
    observe()
  }
  for (const id of b.bySlot) {
    const source = r.buckets.find((v) => v.id === id)!
    if (!source.stock) advance(r, source.left)
    move({ type: 'stem', id })
  }
  move({ type: 'paper', id: b.paper })
  if (!r.tray.ribbon) move({ type: 'ribbon', id: b.ribbon })
  if (r.tray.charm !== b.charm) move({ type: 'charm', id: b.charm })
  move({ type: 'give', guest: g.id, order: g.orders[0].id })
}

function inspect(r: Run) {
  const identity = new Map<number, string>()
  const assigned = new Set<number>()
  const meet: Record<string, number> = config.service.meet
  const titles: Record<string, string[]> = config.service.reunions
  const { plan } = r
  const observe = () => {
    assert.equal(
      new Set(r.guests.map((g) => g.friend)).size,
      r.guests.length,
      plan.id + ' duplicate character',
    )
    assert.ok(r.guests.length <= 3 && allOrders(r).length <= 6)
    if (r.status === 'playing')
      assert.ok(
        r.guests.some((g) => !g.special),
        plan.id + ' has no regular order',
      )
    for (const g of r.guests) {
      const expected = identity.get(g.id)
      const location = g.lane + ' ' + g.friend
      if (expected) {
        assert.equal(location, expected, 'a seated customer moved or changed')
        continue
      }
      identity.set(g.id, location)
      if (!g.id) {
        assert.equal(g.friend, plan.special?.friend)
        assert.ok(g.special)
        continue
      }
      assert.ok(meet[g.friend] <= plan.level)
      const i = g.id - 1
      const source = plan.guests[i]
      if (!plan.free && titles[plan.id]?.[i]) assert.equal(g.friend, titles[plan.id][i])
      if (g.id === 1 || (!plan.free && campaign[plan.level - 1].event && g.id === plan.guests.length))
        assert.equal(g.friend, source.friend)
      if (g.friend !== source.friend) assigned.add(g.id)
      assert.deepEqual(
        g.orders.map(({ id, ...card }) => card),
        source.orders,
      )
    }
  }
  return { observe, identity, assigned }
}

test('B/F · all 144 queues, no duplicate cast or blocked sale while all twelve personal visits wait', (t) => {
  const p = owner()
  let shifts = 0,
    replacements = 0,
    held = 0,
    visits = 0,
    restored = 0
  for (const chapter of campaign)
    for (const [part, s] of chapter.shifts.entries()) {
      const profile = structuredClone(p)
      const special = visitFor(profile, chapter.level, part)
      const plan = planFor(profile, chapter.level, part, { specialVisit: special })
      const original = structuredClone(plan)
      assert.ok(startShift(profile, plan))
      const r = profile.run!
      const { observe, assigned, identity } = inspect(r)
      observe()
      const firstDelay = special?.at ?? plan.guests[1]?.at
      advance(r, firstDelay ?? 0)
      observe()
      if (special) {
        visits++
        if ([8, 14, 28, 33, 68].includes(plan.level)) assert.equal(r.special, 'pending')
      }
      let stored = false
      while (r.status === 'playing') {
        const regular = r.guests.filter((g) => !g.special)
        assert.ok(regular.length, plan.id)
        if (!stored && (assigned.size || r.special === 'waiting')) {
          const loaded = restoreBloom(roundTrip(profile)).run!
          assert.deepEqual(loaded, roundTrip(r))
          stored = true
          restored++
        }
        // Leave the oldest guest in place and serve the newest as often as
        // patience permits. Do not select or dismiss the private request.
        const oldest = regular[0]
        const last = regular.at(-1)!
        const target = !special && oldest.left > 12 ? last : oldest
        if (r.special === 'waiting') held++
        handoff(r, target, observe)
      }
      validateRun(r)
      assert.equal(r.status, 'won', s.id)
      assert.equal(r.score.lost, 0, s.id)
      assert.equal(r.score.served, plan.guests.flatMap((g) => g.orders).length)
      assert.equal(identity.size, plan.guests.length + Number(!!special), s.id)
      if (special) assert.equal(r.special, 'waiting', s.id)
      assert.deepEqual(plan, original)
      assert.deepEqual(r.plan.guests, original.guests)
      replacements += assigned.size
      shifts++
    }
  assert.equal(shifts, 144)
  assert.equal(visits, people.visits.length)
  assert.ok(replacements > 0 && held >= visits && restored >= visits)
  t.diagnostic(JSON.stringify({ shifts, visits, held, replacements, restored }))
})

test('F · a deferred personal visit never masks the next scheduled arrival in a long frame', () => {
  const p = owner()
  const plan = planFor(p, 68, 0, { specialVisit: visitFor(p, 68) })
  const r = createRun(plan)
  advance(r, plan.special!.at)
  while (r.guests[0].id < 6) handoff(r, r.guests[0])
  const scheduled = plan.guests[6]
  assert.equal(scheduled.friend, plan.special!.friend)
  assert.equal(r.special, 'pending')
  assert.equal(r.next, 6)
  assert.ok(r.elapsed < scheduled.at)
  const steps = validateRun(roundTrip(r))
  const dt = scheduled.at + 1 - r.elapsed
  advance(r, dt)
  for (let i = 0; i < 32; i++) advance(steps, dt / 32)
  const person = r.guests.find((g) => g.id === 7)!
  assert.equal(person.friend, scheduled.friend)
  assert.ok(Math.abs(person.left - person.patience + 1) < 1e-8)
  assert.deepEqual(
    r.guests.map((g) => g.id),
    steps.guests.map((g) => g.id),
  )
  assert.ok(r.guests.every((g, i) => Math.abs(g.left - steps.guests[i].left) < 1e-8))
  handoff(r, person)
  assert.equal(r.special, 'pending')
  handoff(r, person)
  assert.equal(r.special, 'waiting')
  assert.equal(r.guests.find((g) => g.id === 0)?.friend, scheduled.friend)
  validateRun(r)
})

test('B · final lead waits only while their first order remains active and never loses time before arrival', () => {
  const plan = planFor(owner(), 5, 0)
  const r = createRun(plan)
  const lead = r.guests[0]
  const last = plan.guests.at(-1)!
  for (let id = 2; id < plan.guests.length; id++) {
    advance(r, plan.guests[id - 1].at - r.elapsed)
    const next = r.guests.find((g) => g.id === id)!
    assert.ok(next)
    assert.notEqual(next.friend, lead.friend)
    handoff(r, next)
  }
  advance(r, last.at - r.elapsed)
  assert.equal(r.next, plan.guests.length - 1)
  assert.deepEqual(r.guests, [lead])
  validateRun(roundTrip(r))
  const before = r.elapsed
  advance(r, 0.1)
  assert.ok(r.elapsed > before)
  handoff(r, lead)
  const finale = r.guests[0]
  assert.equal(finale.friend, lead.friend)
  assert.equal(finale.id, plan.guests.length)
  assert.equal(finale.left, finale.patience)
  handoff(r, finale)
  assert.equal(validateRun(r).status, 'won')
})

test('B · a continued missed order can fill three seats without changing the source or permitting locked characters', () => {
  const p = through(8)
  const plan = planFor(p, 8, 0)
  plan.guests = plan.guests.slice(0, 1)
  plan.required = 1
  plan.seats = 3
  plan.maxLost = 1
  const r = createRun(plan)
  advance(r, r.guests[0].left)
  assert.equal(r.failure, 'served')
  assert.ok(act(r, { type: 'continue' }).ok)
  assert.equal(r.additional.length, 3)
  assert.ok(r.additional.every((g) => g.friend === plan.guests[0].friend))
  assert.equal(new Set(r.guests.map((g) => g.friend)).size, 3)
  const active = validateRun(roundTrip(r))
  const bad = structuredClone(active)
  bad.guests[1].friend = 'mei'
  assert.throws(() => validateRun(bad))
  bad.guests[1].friend = bad.guests[2].friend
  assert.throws(() => validateRun(bad))
  const lead = createRun(plan)
  lead.guests[0].friend = 'duck'
  assert.throws(() => validateRun(lead))
  serve(active, 0)
  assert.equal(validateRun(active).status, 'won')
  assert.equal(active.score.served, 3)
})

test('H · interrupted reverse service on all three difficulties keeps the public plan, price and face of every seated guest', (t) => {
  const p = owner()
  let reassigned = 0,
    queues = 0,
    snapshots = 0
  for (const d of [0, 1, 2] as const)
    for (let seed = 0; seed < 20; seed++) {
      p.attempts = 144 + seed
      const plan = freePlan(p, 'own', d, 'flora')
      const original = structuredClone(plan)
      const r = createRun(plan, p.attempts + 1)
      const { observe, assigned } = inspect(r)
      let paused = false
      observe()
      while (r.status === 'playing') {
        const first = r.guests[0]
        if (r.guests.length === 1 && first.left > 12 && r.next < plan.guests.length) {
          advance(r, Math.min(first.left - 12, plan.guests[r.next].at - r.elapsed))
          observe()
        }
        if (r.status !== 'playing') break
        if (!paused && assigned.size) {
          const copy = validateRun(roundTrip(r))
          assert.deepEqual(copy.guests, roundTrip(r.guests))
          serve(copy, 0)
          assert.equal(validateRun(copy).status, 'won')
          paused = true
          snapshots++
        }
        const target = first.left < 12 ? first : r.guests.at(-1)!
        handoff(r, target, observe)
      }
      assert.equal(validateRun(r).status, 'won')
      assert.deepEqual(plan, original)
      assert.deepEqual(r.plan.guests, original.guests)
      reassigned += assigned.size
      queues++
    }
  assert.ok(snapshots > 0 && reassigned > 0)
  t.diagnostic(JSON.stringify({ queues, snapshots, reassigned }))
})
