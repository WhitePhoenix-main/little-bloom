import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { IslandPost, voyages, passage, preview, score } from '../src/mail'
import {
  aboard,
  capacity,
  finished,
  load,
  start,
  target,
  waiting,
  weight,
  mailRules,
} from '../src/mail-rules'
import type { Leg, Sailing, Voyage } from '../src/mail-types'
import proofs from '../qa/stage8/difficulty.json' with { type: 'json' }

type Trip = { crew: number; legs: Leg[]; state: Sailing }
const sum = <T>(a: readonly T[], f: (item: T) => number) => a.reduce((n, x) => n + f(x), 0)
const begin = (v: Voyage, crew: number): Trip => ({ crew, legs: [], state: start(v) })
const preferred = (v: Voyage) => (a: Trip, b: Trip) =>
  score(v, b.state) - score(v, a.state) ||
  a.state.damage - b.state.damage ||
  a.state.cost - b.state.cost ||
  a.state.turn - b.state.turn
function extend(v: Voyage, p: Trip, legs: Leg[]) {
  const steps = preview(v, p.state, p.crew, legs)
  assert.equal(steps.length, legs.length + 1)
  return { crew: p.crew, legs: [...p.legs, ...legs], state: steps.at(-1)! }
}
function sailTo(v: Voyage, p: Trip, take: number, to: number, gentle: boolean) {
  const legs = passage(v, p.state, p.crew, take, to, gentle)
  assert.ok(legs?.length)
  return extend(v, p, legs)
}

// Use the same single-destination previews available at the port. No
// route policy can read a reference solution or the offline search results.
function dispatch(v: Voyage) {
  let trip = begin(v, 0)
  for (let i = 0; i < v.cargo.length; i++) {
    while (trip.state.status[i] !== 4) {
      const source = waiting(v, trip.state, i)
      if (source !== trip.state.at) trip = sailTo(v, trip, 0, source, false)
      trip = sailTo(v, trip, 1 << i, target(v, trip.state, i), false)
    }
  }
  return trip
}
function local(v: Voyage, crew: number, gentle: boolean) {
  let trip = begin(v, v.crews.includes(crew) ? crew : 0)
  while (!finished(trip.state)) {
    const s = trip.state
    let take = 0
    const drop = new Set<number>(),
      pick = new Set<number>()
    for (let i = 0; i < v.cargo.length; i++) {
      const source = waiting(v, s, i)
      if (source === s.at && load(v, s, take | (1 << i)) <= capacity(v, trip.crew)) take |= 1 << i
      if (aboard(s.status[i]) || take & (1 << i)) drop.add(target(v, s, i))
      else if (source >= 0 && source !== s.at) pick.add(source)
    }
    const choices = [...(drop.size ? drop : pick)].map((to) => sailTo(v, trip, take, to, gentle))
    trip = choices.sort((a, b) =>
      gentle
        ? a.state.damage - b.state.damage || a.state.cost - b.state.cost || a.state.turn - b.state.turn
        : a.state.turn - b.state.turn || a.state.damage - b.state.damage || a.state.cost - b.state.cost,
    )[0]
  }
  return trip
}

// Compare a small number of drafts at a time. At each stop, allow
// splitting a load, visiting another sender before unloading or waiting
// for the cheaper crossing. Rank partial drafts by work still to do.
function planned(v: Voyage, crew: number) {
  const width = 4
  const ports = Array.from({ length: 7 }, (_, i) => i)
  const hops = ports.map((i) => ports.map((j) => (i === j ? 0 : Infinity)))
  for (const { a, b } of v.lanes) hops[a][b] = hops[b][a] = 1
  for (const k of ports)
    for (const i of ports) for (const j of ports) hops[i][j] = Math.min(hops[i][j], hops[i][k] + hops[k][j])
  function rank({ state: s }: Trip) {
    const outstanding = new Set<number>()
    let work = 0
    for (const [i, p] of v.cargo.entries()) {
      if (s.status[i] === 4) continue
      const origin = waiting(v, s, i)
      const via = target(v, s, i)
      outstanding.add(via)
      outstanding.add(p.to)
      if (origin >= 0) outstanding.add(origin)
      work += (origin >= 0 ? hops[s.at][origin] : 0) + hops[origin < 0 ? s.at : origin][via] + hops[via][p.to]
    }
    outstanding.delete(s.at)
    return s.turn + s.cost + s.damage * 4 + work + outstanding.size
  }
  let active = [begin(v, crew)]
  const wins: Trip[] = []
  while (active.length) {
    const drafts = new Map<string, Trip>()
    for (const p of active) {
      const s = p.state
      const here = s.status.reduce((mask, _, i) => (waiting(v, s, i) === s.at ? mask | (1 << i) : mask), 0)
      for (let take = here; ; take = (take - 1) & here) {
        const weightNow = load(v, s, take)
        if (weightNow <= capacity(v, crew)) {
          const destinations = new Set<number>()
          for (const [i, item] of v.cargo.entries()) {
            const source = waiting(v, s, i)
            if (aboard(s.status[i]) || take & (1 << i)) destinations.add(target(v, s, i))
            else if (
              (take || (!weightNow && !here)) &&
              source >= 0 &&
              source !== s.at &&
              weightNow + weight(item.kind) <= capacity(v, crew)
            )
              destinations.add(source)
          }
          for (const to of destinations)
            for (const gentle of [true, false]) {
              const candidate = sailTo(v, p, take, to, gentle)
              const a = candidate.state
              if (finished(a)) {
                wins.push(candidate)
                continue
              }
              const key = [a.at, a.turn % v.tides.length, ...a.status].join()
              const old = drafts.get(key)
              if (!old || rank(candidate) < rank(old)) drafts.set(key, candidate)
            }
        }
        if (!take) break
      }
    }
    active = [...drafts.values()].sort((a, b) => rank(a) - rank(b)).slice(0, width)
  }
  assert.ok(wins.length)
  return wins.sort(preferred(v))[0]
}

// Independent ledger. Keep an itinerary and a physical location for each
// item, rather than copying the game's status transitions. Check the bill,
// tidal rules and transshipment after each leg, including delayed trips.
function ledger(v: Voyage, crew: number) {
  const cargo = v.cargo.map((p) => ({ port: p.from, stops: p.via ? [6, p.to] : [p.to], kind: p.kind }))
  let at = 0,
    turn = 0,
    cost = 0,
    damage = 0
  const events = { empty: 0, heavy: 0, waits: 0 }
  function record({ to, take }: Leg) {
    if (to === at) {
      assert.equal(take, 0)
      events.waits++
      cost += mailRules.waitCost
    } else {
      const path = v.lanes.find((l) => (l.a === at && l.b === to) || (l.b === at && l.a === to))
      assert.ok(path)
      const phase = v.tides[turn % v.tides.length]
      const against = path.rule === 1 + Number(!phase)
      if (against) assert.equal(crew, 2)
      assert.ok(take >= 0 && take < 1 << cargo.length)
      for (const [i, p] of cargo.entries())
        if (take & (1 << i)) {
          assert.ok(p.stops.length && p.port === at)
          p.port = -1
        }
      const sailing = cargo.filter((p) => p.port === -1)
      const tons = sum(sailing, (p) => mailRules.weights[p.kind])
      assert.ok(tons <= v.capacity + (!crew ? mailRules.bearBonus : 0))
      if (!tons) events.empty++
      if (tons > mailRules.heavyAbove) {
        events.heavy++
        cost += mailRules.heavyFee
      }
      cost += path.cost + (against ? mailRules.pilotFee : 0)
      for (const p of sailing) {
        if (path.rule === 3 && phase === 0 && crew !== 1 && mailRules.fragile.includes(p.kind)) damage++
        if (p.stops[0] === to) p.port = p.stops.shift()!
      }
      at = to
    }
    turn++
    const status = cargo.map((p) =>
      !p.stops.length ? 4 : p.port === -1 ? (p.stops.length === 1 ? 3 : 1) : p.port === 6 ? 2 : 0,
    )
    return { at, turn, cost, damage, status }
  }
  return { record, events }
}

// Play through the campaign's actual cargo controls. Split overlong plans
// into drafts and verify that the next leg survives a save / restore.
function replay(game: IslandPost, trip: Trip) {
  const v = game.level
  assert.ok(game.hire(trip.crew))
  let state = start(v)
  const book = ledger(v, trip.crew)
  for (const [j, leg] of trip.legs.entries()) {
    for (let i = 0; i < v.cargo.length; i++) if (leg.take & (1 << i)) assert.ok(game.choose(i))
    assert.ok(game.plot(leg.to))
    state = book.record(leg)
    assert.deepEqual(game.forecast, state)
    if (j === Math.floor(trip.legs.length / 2))
      assert.deepEqual(IslandPost.restore(game.snapshot()).forecast, state)
    if (!game.canAdd || j === trip.legs.length - 1) while (game.plan.length) assert.ok(game.sail())
  }
  assert.deepEqual(game.state, trip.state)
  assert.deepEqual(IslandPost.restore(game.snapshot()).state, trip.state)
  assert.ok(game.won)
  const { turn, cost, damage } = state
  return {
    id: game.index + 1,
    crew: trip.crew,
    turn,
    cost,
    damage,
    stars: game.stars,
    ...book.events,
    late: Math.max(0, turn - v.limit),
    over: Math.max(0, cost - v.budget),
  }
}
type Result = ReturnType<typeof replay>
function summarize(rows: Result[]) {
  return {
    voyages: rows.length,
    turns: sum(rows, (r) => r.turn),
    cost: sum(rows, (r) => r.cost),
    damage: sum(rows, (r) => r.damage),
    damaged: rows.filter((r) => r.damage).length,
    waits: sum(rows, (r) => r.waits),
    heavy: sum(rows, (r) => r.heavy),
    empty: sum(rows, (r) => r.empty),
    punctual: rows.filter((r) => !r.late).length,
    inBudget: rows.filter((r) => !r.over).length,
    economical: rows.filter((r) => !r.over && !r.damage).length,
    stars: sum(rows, (r) => r.stars),
    gold: rows.filter((r) => r.stars === 3).length,
  }
}
function benchmark(name: string, choose: (v: Voyage, i: number) => Trip) {
  const game = new IslandPost()
  const rows = voyages.map((v, i) => {
    assert.ok(game.select(i))
    return replay(game, choose(v, i))
  })
  const totals = summarize(rows)
  assert.equal(game.total, totals.stars)
  assert.equal(IslandPost.restore(game.snapshot()).solved, voyages.length)
  return { name, totals, rows }
}

function proof(i: number, by: 'time' | 'cost' | 'clean' | 'gold') {
  const v = voyages[i]
  const choices = proofs[i].teams.flatMap((c) => c.front.map((route) => ({ ...route, crew: c.crew })))
  const fastest = (a: (typeof choices)[number], b: (typeof choices)[number]) =>
    a.turn - b.turn || a.damage - b.damage || a.cost - b.cost
  const cheapest = (a: (typeof choices)[number], b: (typeof choices)[number]) =>
    a.cost - b.cost || a.damage - b.damage || a.turn - b.turn
  const best =
    by === 'time'
      ? choices.sort(fastest)[0]
      : choices
          .filter((x) => by === 'cost' || (!x.damage && (by !== 'gold' || x.turn <= v.limit)))
          .sort(cheapest)[0]
  return extend(v, begin(v, best.crew), best.legs)
}

function audit() {
  const game = new IslandPost()
  const all = voyages.flatMap((v, i) => {
    assert.ok(game.select(i))
    const teams = proofs[i].teams
    assert.deepEqual(
      teams.map((t) => t.crew),
      v.crews,
    )
    const result = teams.map((t) => {
      let stars = 0
      for (const path of t.front) {
        game.restart()
        const row = replay(game, extend(v, begin(v, t.crew), path.legs))
        assert.deepEqual([row.turn, row.cost, row.damage], [path.turn, path.cost, path.damage])
        stars = Math.max(stars, row.stars)
      }
      assert.equal(stars === 3, proofs[i].gold.includes(t.crew))
      assert.equal(t.clean.damage, 0)
      // Wait entire tidal cycles until both thresholds and the undo
      // history window have passed. Then deliver every parcel intact.
      const length = v.tides.length
      const days = length * (1 + Math.ceil(Math.max(mailRules.history, v.budget, v.limit) / length))
      const delayed = [...Array.from({ length: days }, () => ({ to: 0, take: 0 })), ...t.clean.legs]
      game.restart()
      const r = replay(game, extend(v, begin(v, t.crew), delayed))
      assert.ok(r.late && r.over && r.stars === 1 && !r.damage)
      return { id: i + 1, crew: t.crew, stars, paths: t.front.length, delay: days }
    })
    assert.equal(game.best(i), 3)
    return result
  })
  assert.equal(IslandPost.restore(game.snapshot()).total, 3 * voyages.length)
  return { crewTests: all.length, paths: sum(all, (r) => r.paths), results: all }
}

const policies = [
  benchmark('manifest', dispatch),
  benchmark('bear', (v) => local(v, 0, false)),
  benchmark('bunny', (v) => local(v, 2, false)),
  benchmark('raccoon', (v) => local(v, 1, false)),
  benchmark('gentleBear', (v) => local(v, 0, true)),
  benchmark(
    'compare',
    (v) => v.crews.flatMap((c) => [local(v, c, false), local(v, c, true)]).sort(preferred(v))[0],
  ),
  benchmark('planner', (v) => v.crews.map((c) => planned(v, c)).sort(preferred(v))[0]),
]
const controls = [
  benchmark('earliest', (_, i) => proof(i, 'time')),
  benchmark('cheapest', (_, i) => proof(i, 'cost')),
  benchmark('intact', (_, i) => proof(i, 'clean')),
  benchmark('economicalGold', (_, i) => proof(i, 'gold')),
  benchmark('reference', (v) => extend(v, begin(v, v.crew), v.solution)),
]
const checks = audit()
console.table([...policies, ...controls].map((p) => ({ name: p.name, ...p.totals })))
console.log(checks.crewTests, 'late finishes,', checks.paths, 'efficient schedules')
await mkdir('qa/stage8', { recursive: true })
await writeFile('qa/stage8/pace-mail.json', JSON.stringify({ policies, controls, checks }, null, 2) + '\n')
