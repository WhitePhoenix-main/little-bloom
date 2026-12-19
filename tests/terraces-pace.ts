import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import {
  Terraces,
  fields,
  emptyPlan,
  initial,
  refill,
  streamRules,
  options,
  release,
  matchesWeather,
  risk,
  goal,
  planks,
  total,
  valid,
  regionOf,
  type FlowState,
} from '../src/stream'
import type { Terrace, Plan } from '../src/stream-types'
import proofs from '../qa/stage7/difficulty.json' with { type: 'json' }

const trials = 13
const styles = [
  { name: 'guided', undoLimit: 0, avoidRisk: false },
  { name: 'generous', undoLimit: 3, avoidRisk: false },
  { name: 'greedy', undoLimit: 3, avoidRisk: false },
  { name: 'warned', undoLimit: 3, avoidRisk: true },
  { name: 'forecast', undoLimit: 3, avoidRisk: true },
] as const
type Style = (typeof styles)[number]
const key = (s: FlowState) => [s.day, s.left, ...s.grown].join()
const sumBy = <T>(a: T[], f: (v: T) => number) => total(a.map(f))

// Only visible forecasts are scored. A future fog can do some work for
// free and a plant with exactly enough mornings left cannot miss today.
function possible(t: Terrace, s: FlowState) {
  const priority = t.flowers.map((id, i) => {
    const remaining = t.needs[i] - s.grown[i]
    if (!remaining) return 0
    const chances = t.weather.slice(s.day).filter((w) => matchesWeather(id, w))
    if (!chances.length) return 0
    const fog = i < 6 ? 0 : chances.filter((w) => w === 'fog').length
    if (fog >= remaining) return t.weather[s.day] === 'fog' ? 1 : -0.1
    return 1 + remaining / chances.length + (remaining === chances.length ? 2 : 0)
  })
  return options(t, s).map((plan) => {
    const { state, hits } = release(t, s, plan)
    const gain = total(hits)
    const urgency = total(hits.map((hit, i) => hit * priority[i])) - planks(plan) * 0.01
    return { plan, state, gain, urgency, warned: risk(t, state) >= 0 }
  })
}
function cacheFor(t: Terrace) {
  const memo = new Map<string, ReturnType<typeof possible>>()
  return (s: FlowState) => {
    const name = key(s)
    if (!memo.has(name)) memo.set(name, possible(t, s))
    return memo.get(name)!
  }
}
const forecasts = fields.map(cacheFor)

// An inexperienced player sometimes rounds a selected stream up by one
// when there is enough in the tank. The previewed flowers stay the same.
function excess(t: Terrace, s: FlowState, chosen: Plan) {
  const expected = release(t, s, chosen).hits.join()
  for (const [i, drops] of chosen.pour.entries()) {
    if (!drops) continue
    const p = structuredClone(chosen)
    p.pour[i]++
    if (valid(t, s, p) && release(t, s, p).hits.join() === expected) return p
  }
  return chosen
}

function play(n: Terraces, style: Style, trial: number) {
  const i = n.index,
    t = n.level,
    foresee = forecasts[i]
  const row = {
    id: i + 1,
    chapter: regionOf(i) + 1,
    pours: 0,
    undos: 0,
    hints: 0,
    rewound: 0,
    comparisons: 0,
    attemptedRunoff: 0,
    runoff: 0,
    overflow: 0,
    mist: 0,
    water: 0,
    stars: 0,
  }
  let seed = (trial + 1) * 897013 + i * 7919
  function draw(count: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed * count) / 4294967296)
  }
  const tried = new Set<string>()
  while (!n.won) {
    assert.ok(row.pours < 2 * t.weather.length + style.undoLimit + 1, 'Stalled on field ' + row.id)
    const s = n.state
    if (row.undos >= style.undoLimit) {
      assert.ok(n.acceptHint())
      row.rewound += s.day - n.day
      row.hints++
    } else {
      const candidates = n.ended ? [] : foresee(s)
      const stateKey = key(s) + '/'
      let best = -Infinity
      const shortlist: typeof candidates = []
      for (const option of candidates) {
        if (tried.has(stateKey + option.state.grown.join())) continue
        row.comparisons++
        if (style.avoidRisk && option.warned) continue
        let score = option.gain
        if (style.name === 'forecast') {
          score = option.urgency
          if (option.state.day < t.weather.length) {
            const next = foresee(option.state)
            row.comparisons += next.length
            const safe = next.filter((x) => !x.warned)
            if (!safe.length) continue
            score += 0.9 * Math.max(...safe.map((x) => x.urgency))
          }
        }
        if (score > best) {
          best = score
          shortlist.length = 0
        }
        if (score === best) shortlist.push(option)
      }
      if (!shortlist.length) {
        assert.ok(n.undo())
        row.undos++
        continue
      }
      const chosen = shortlist[draw(shortlist.length)]
      tried.add(stateKey + chosen.state.grown.join())
      const p = style.name === 'generous' && draw(4) === 0 ? excess(t, s, chosen.plan) : chosen.plan
      assert.ok(n.choose(p))
    }
    row.attemptedRunoff += n.preview.lost
    assert.ok(n.pour())
    row.pours++
  }
  row.stars = n.stars
  row.water = n.state.spent
  let final = initial(t)
  for (const plan of n.run.moves) {
    row.overflow += Math.max(0, final.left + refill(t, final.day) - t.capacity)
    const r = release(t, final, plan)
    row.runoff += r.lost
    row.mist += r.mist
    final = r.state
  }
  assert.equal(row.water + row.mist - row.runoff, total(t.needs))
  assert.equal(row.water + row.overflow + final.left, t.start + total(t.weather.map((_, d) => refill(t, d))))
  assert.equal(row.pours, t.weather.length + row.undos + row.rewound)
  assert.equal(row.stars, 1 + Number(!row.hints) + Number(row.water <= goal(t)))
  return row
}
type Session = ReturnType<typeof play>[]
function summarize(rows: Session) {
  return {
    pours: sumBy(rows, (r) => r.pours),
    undos: sumBy(rows, (r) => r.undos),
    hints: sumBy(rows, (r) => r.hints),
    rewound: sumBy(rows, (r) => r.rewound),
    assisted: rows.filter((r) => r.hints).length,
    comparisons: sumBy(rows, (r) => r.comparisons),
    attemptedRunoff: sumBy(rows, (r) => r.attemptedRunoff),
    runoff: sumBy(rows, (r) => r.runoff),
    overflow: sumBy(rows, (r) => r.overflow),
    mist: sumBy(rows, (r) => r.mist),
    water: sumBy(rows, (r) => r.water),
    stars: sumBy(rows, (r) => r.stars),
    perfect: rows.filter((r) => r.stars === 3).length,
  }
}
function benchmark(style: Style) {
  const sessions: Session[] = []
  const count = style.name === 'guided' ? 1 : trials
  for (let trial = 0; trial < count; trial++) {
    const n = new Terraces()
    const rows: Session = []
    for (let i = 0; i < fields.length; i++) {
      assert.ok(n.select(i))
      rows.push(play(n, style, trial))
    }
    assert.equal(Terraces.restore(n.snapshot()).solved, fields.length)
    sessions.push(rows)
  }
  const runs = sessions.map(summarize)
  const median = Object.fromEntries(
    (Object.keys(runs[0]) as (keyof (typeof runs)[number])[]).map((k) => [
      k,
      runs.map((run) => run[k]).sort((a, b) => a - b)[Math.floor(count / 2)],
    ]),
  )
  const perField = fields.map((_, i) => ({ id: i + 1, ...summarize(sessions.map((s) => s[i])) }))
  return { ...style, median, runs, perField }
}

// At each prefix of two independently verified paths, try every distinct
// alternative. A successful suggestion must work through the actual hint
// UI model to the finish, without any later revocation of the saved prefix.
// For rejected choices, let every remaining day lapse before asking again.
function audit(alt: boolean) {
  const n = new Terraces()
  const perField = fields.map((t, i) => {
    const row = { id: i + 1, kept: 0, rejected: 0, warned: 0, late: 0, maxRewind: 0, continued: 0 }
    assert.ok(n.select(i))
    const stats = proofs[i]
    const route = alt ? stats.alternate : t.solution
    const safe = alt ? stats.alternateSafe : stats.safe
    for (const [day, p] of route.entries()) {
      const s = n.state
      const recipients = release(t, s, p).hits.join()
      let viable = 1
      for (const q of options(t, s)) {
        const r = release(t, s, q)
        if (r.hits.join() === recipients) continue
        assert.ok(n.choose(q) && n.pour() && !n.won)
        const tip = n.suggest()!
        if (tip.keep === day + 1) {
          assert.equal(risk(t, r.state), -1)
          row.kept++
          viable++
          const rest = Terraces.restore(n.snapshot())
          while (!rest.won) {
            const before = rest.day
            assert.ok(rest.acceptHint())
            assert.equal(rest.day, before, 'Later hint abandoned a viable path')
            assert.ok(rest.pour())
            row.continued++
          }
        } else {
          assert.equal(tip.keep, day)
          row.rejected++
          if (risk(t, r.state) >= 0) row.warned++
          if (!n.ended) {
            while (!n.ended) assert.ok(n.choose(emptyPlan()) && n.pour())
            assert.equal(n.suggest()!.keep, day, 'Lost a recoverable prefix after later mistakes')
            row.late++
          }
          row.maxRewind = Math.max(row.maxRewind, n.day - day)
        }
        while (n.day > day) assert.ok(n.undo())
      }
      assert.equal(viable, safe[day], 'Hint budget exhausted on field ' + (i + 1) + ' day ' + (day + 1))
      assert.ok(n.choose(p) && n.pour())
    }
    assert.ok(n.won)
    return row
  })
  const kept = sumBy(perField, (r) => r.kept),
    rejected = sumBy(perField, (r) => r.rejected)
  return {
    tested: kept + rejected,
    kept,
    rejected,
    warned: sumBy(perField, (r) => r.warned),
    late: sumBy(perField, (r) => r.late),
    maxRewind: Math.max(...perField.map((r) => r.maxRewind)),
    continued: sumBy(perField, (r) => r.continued),
    perField,
  }
}
const policies = styles.map(benchmark)
console.table(policies.map((p) => ({ name: p.name, ...p.median })))
const hints = { budget: streamRules.hintCandidates, reference: audit(false), alternative: audit(true) }
console.table([hints.reference, hints.alternative].map(({ perField: _, ...row }) => row))
const report = {
  fields: fields.length,
  days: sumBy(proofs, (p) => p.days),
  minimumWater: sumBy(proofs, (p) => p.cost),
  trials,
  policies,
  hints,
}
await mkdir('qa/stage7', { recursive: true })
await writeFile('qa/stage7/pace-terraces.json', JSON.stringify(report, null, 2) + '\n')
