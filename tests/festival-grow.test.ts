import { test } from 'node:test'
import assert from 'node:assert/strict'
import { grow, growAction, growMarkup, growPlan } from '../src/festival-grow'
import {
  type Garden,
  forecast,
  focus,
  help,
  hint,
  pollen,
  settings,
  thirst,
  water,
  wait,
} from '../src/festival-grow-logic'
import type { FestivalTask } from '../src/festival-types'
import { genes, hybrid, problem, traits, varieties } from '../src/nursery'
import { matchesWeather } from '../src/stream'

function task(program: number, round: number, grower: number, flower: number): FestivalTask {
  return {
    program,
    round,
    grower,
    targets: [flower, (flower + 9) % 24],
    courier: 0,
    known: [],
    terraces: 1,
    blooms: 1,
    islands: 1,
    shops: 1,
  }
}
const beds = (g: Garden, left: number) => g.donors.map((_, i) => thirst(left, i))
const ready = (g: Garden, plant: number, dry: number[]) =>
  plant === g.flower && dry.every((n, i) => !(g.required & (1 << i)) || !n)
type Plot = { dry: number[]; plant: number; day: number }

// Deliberately use plain drops and clock steps here rather than the solver's
// bit planes, legal move table and stream graph.
function advance(g: Garden, s: Plot, m: number): Plot | null {
  const { plant: a, day } = s
  const dry = s.dry.slice()
  const lit = (i: number) => matchesWeather(g.donors[i], g.weather[day % 6])
  let plant = a
  if (m >= water && m < pollen) {
    const step = [1, day % 2 ? -1 : 3, genes(a)[0] + 1][g.program]
    let hit = false
    for (let n = 0; n < g.length; n++) {
      const k = (m - water + n * step + 8) % 8
      if (dry[k] > 0 && lit(k)) {
        hit = true
        dry[k]--
      }
    }
    if (!hit) return null
  } else if (m >= pollen && m < wait) {
    const i = Math.floor((m - pollen) / 3),
      k = (m - pollen) % 3,
      b = g.donors[i]
    if (genes(g.flower)[k] !== genes(b)[k] || problem(null, [a, b], [a, b, k])) return null
    if (dry[i]) {
      if (!g.bee || dry[i] !== 1 || !lit(i)) return null
      dry[i]--
    }
    plant = hybrid([a, b, k])
  } else if (m !== wait) return null
  return { plant, dry, day: day + 1 }
}
function verify(t: FestivalTask, flower: number) {
  const solution = growPlan(t, flower)
  assert.equal(solution[0], flower)
  const { g } = forecast(t, [flower])
  assert.equal(g.length, settings.streams[t.grower])
  assert.equal(new Set(g.donors).size, 8)
  assert.ok(!g.donors.includes(flower))
  assert.equal(traits.filter((k) => genes(g.base)[k] !== genes(flower)[k]).length, settings.traits[t.round])
  assert.equal(g.donors.filter((_, i) => g.required & (1 << i)).length, settings.supports[t.round])
  assert.equal(beds(g, g.needs).filter((n) => n === 2).length, settings.deep[t.round])
  let state: Plot = { plant: g.base, dry: beds(g, g.left), day: 0 }
  for (const code of solution.slice(1)) {
    assert.ok(!ready(g, state.plant, state.dry))
    const next = advance(g, state, code)
    assert.ok(next)
    state = next
  }
  const result = grow(t, solution)
  assert.ok(ready(g, state.plant, state.dry))
  assert.deepEqual(beds(g, result.left), state.dry)
  assert.equal(result.cost, state.day)
  assert.equal(result.flower, flower)
  assert.ok(result.done && result.gold)
  return result
}
test('Every exhibition target can earn gold with either grower, before and after restoring the town', () => {
  let improved = 0
  for (const p of [0, 1, 2])
    for (let n = 0; n < 9; n++)
      for (const crew of [0, 1])
        for (const id of varieties) {
          const t = task(p, n, crew, id)
          const plain = verify(t, id)
          assert.equal(plain.par, plain.cost + settings.allowance[n])
          const restored = verify({ ...t, blooms: 6, terraces: 6, known: [id] }, id)
          assert.equal(restored.par, plain.par + settings.knownBonus)
          assert.ok(restored.cost <= plain.cost)
          if (restored.cost < plain.cost) improved++
        }
  assert.ok(improved > 0)
})

function minimum(g: Garden) {
  const queue: Plot[] = [{ plant: g.base, dry: beds(g, g.left), day: 0 }]
  const seen = new Set<string>()
  for (const s of queue) {
    if (ready(g, s.plant, s.dry)) return s.day
    for (let m = water; m <= wait; m++) {
      const v = advance(g, s, m)
      if (!v) continue
      const key = `${v.day % 6}:${v.plant}:${v.dry.join('')}`
      if (!seen.has(key)) {
        seen.add(key)
        queue.push(v)
      }
    }
  }
  throw Error('unreachable')
}
test('Gold targets agree with an independent breadth-first search in all three shows', () => {
  for (const program of [0, 1, 2])
    for (const crew of [0, 1])
      for (const n of [0, 3, 5]) {
        const t = task(program, n, crew, 13)
        assert.equal(minimum(forecast(t, [13]).g), growPlan(t, 13).length - 1)
      }
})
const click = (t: FestivalTask, m: number[], dataset: DOMStringMap) =>
  growAction(t, m, { dataset } as HTMLElement)
test('Hints recover from detours and long waits, even after missing the medal', () => {
  let late = 0
  for (const p of [0, 1, 2])
    for (let n = 0; n < 9; n++)
      for (const crew of [0, 1]) {
        const t = task(p, n, crew, (n * 11 + p) % 24)
        const path = [t.targets[0]]
        for (let d = 0; d < settings.history; d++) {
          const state = grow(t, path)
          if (state.done) break
          assert.equal(state.flower, -1)
          const prev = [...path]
          const panel = click(t, path, { fgHint: '' })!
          assert.deepEqual(path, prev)
          const s = forecast(t, panel)
          assert.ok(s.legal.includes(s.tip))
          assert.equal(s.cost, d)
          if (d < 5 && s.legal.includes(wait)) path.push(wait)
          else if (d < 8) path.push(s.legal[(d * p + crew + n) % s.legal.length])
          else {
            const next = click(t, panel, { fgDo: String(s.tip) })
            assert.deepEqual(next, [...path, s.tip])
            path.push(s.tip)
          }
        }
        assert.ok(grow(t, path).done)
        if (!grow(t, path).gold) late++
      }
  assert.ok(late > 0)
})
test('Selection and help persist as one optional cursor and preserve the day', () => {
  const t = task(1, 8, 1, 17)
  assert.equal(grow(t, []).cost, 0)
  const target = click(t, [], { fgDo: '17' })!
  assert.deepEqual(target, [17])
  const choice = click(t, target, { fgPot: '7' })!
  assert.deepEqual(choice, [17, focus + 7])
  assert.equal(grow(t, choice).cost, 0)
  const panel = click(t, choice, { fgHelp: '' })!
  assert.deepEqual(panel, [17, help])
  assert.equal(grow(t, JSON.parse(JSON.stringify(panel))).cost, 0)
  assert.deepEqual(click(t, panel, { fgBack: '' }), target)
  assert.match(growMarkup(t, []), /fg-pair/)
  assert.match(growMarkup(t, choice), /aria-pressed="true"/)
  assert.match(growMarkup(t, panel), /data-fg-back/)
  assert.equal(click(t, panel, { fgPot: '8' }), null)
  assert.equal(click(t, choice, { fgDo: '17' }), null)
  assert.equal(click(t, choice, {}), null)
  assert.equal(click(t, growPlan(t, 17), { fgHint: '' }), null)
})
test('Invalid and non-replayable saved commands never grant a harvest', () => {
  const t = task(0, 7, 1, 2)
  const win = growPlan(t, 2)
  assert.throws(() => growPlan(t, 5))
  for (const m of [
    [-1],
    [0.2],
    [24],
    [1],
    [2, NaN],
    [2, pollen],
    [2, help, wait],
    [2, hint + 1],
    [2, focus, focus],
    [2, ...Array(6).fill(wait)],
    [...win, help],
    [...win, wait],
    new Array(3),
    new Array(settings.history + 1).fill(wait),
  ]) {
    assert.throws(() => grow(t, m))
  }
})
