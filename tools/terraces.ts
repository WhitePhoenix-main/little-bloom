import { mkdir, readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import balance from '../BALANCE.json' with { type: 'json' }
import type { Plan, Terrace, Weather } from '../src/stream-types'

const { gateLimit, rain, heat, chapterSize } = balance.stream
type Site = Omit<Terrace, 'needs' | 'solution'>
type Sketch = [
  flowers: number[],
  forecast: string,
  base: number,
  capacity: number,
  start: number,
  gates: number,
  boards: number,
  blocked?: string,
]
const sky: Record<string, Weather> = { S: 'sun', C: 'cloud', R: 'rain', F: 'fog', H: 'heat' }
// The three rows, weather calendar and equipment are drawn individually.
// The generator searches for a set of watering requirements on each layout.
// prettier-ignore
const sketches:Sketch[]=[
  [[0,5,16, 10,3,12, 22,13,2], 'SCS',3,3,0,1,0],
  [[0,13,18, 9,5,6, 16,3,8], 'SCSC',3,3,0,1,0],
  [[0,11,18, 16,10,21, 9,3,4], 'SRCR',2,3,0,1,0],
  [[13,1,3, 10,-1,22, 8,5,15], 'SCCRS',2,4,1,1,0],
  [[0,3,-1, 12,-1,17, 16,5,13], 'SCSRC',1,3,0,1,0],

  [[16,-1,11, 3,10,-1, 2,21,4], 'SCCS',2,4,0,1,1],
  [[1,-2,3, 2,10,0, 17,8,19], 'CRSSC',2,4,0,1,1],
  [[16,13,18, -1,3,-2, 1,0,10], 'RCSCS',2,4,1,1,1],
  [[3,11,2, 10,-2,19, 0,17,21], 'CSRSCS',2,4,0,1,1],
  [[-2,10,1, 20,3,2, 13,18,5], 'SCCRSS',2,4,0,1,1],

  [[1,20,13, 16,11,10, 5,4,3], 'SSCRC',2,5,2,2,1],
  [[-2,-2,12, -1,3,15, 17,20,23], 'SSRCCS',2,4,1,1,2],
  [[0,9,20, 1,16,-2, 4,21,13], 'SHSCRC',2,5,1,2,2],
  [[12,5,21, 20,-1,13, 0,3,16], 'CHRCSHC',1,4,2,2,1],
  [[4,-2,16, 21,5,-2, 13,0,9], 'SHCRHSC',2,5,0,2,2],

  [[14,5,8, 20,15,11, 1,4,23], 'SFCSSR',2,4,0,2,1],
  [[9,14,4, 17,-2,13, 21,0,5], 'CRHSFCF',2,5,0,2,2],
  [[0,20,8, 22,13,-1, 11,15,16], 'CHFRHCF',2,6,1,3,1],
  [[14,-2,23, 0,11,-2, 15,21,6], 'FHCSRSHF',2,5,1,2,2],
  [[1,9,21, 14,16,12, 23,10,5], 'CFHSCRFH',2,6,0,3,2],

  [[0,3,18, 5,8,1, 2,19,16], 'SCSRHSC',2,5,0,2,1,'1120440'],
  [[17,2,10, -1,11,1, 5,16,3], 'HSFCRHS',2,5,0,2,2,'0241042'],
  [[9,0,18, 19,5,-2, 16,7,2], 'SCHFHRSC',2,5,0,2,1,'40120301'],
  [[22,3,8, 17,18,10, 15,0,11], 'FCSRHSHC',2,6,0,3,2,'20100421'],
  [[11,18,21, 2,-2,3, 0,17,10], 'CHFSRSCHS',2,5,1,2,2,'041260103'],

  [[14,-2,22, -2,4,7, 6,13,23], 'SFHCSRFC',2,5,0,2,2,'11400140'],
  [[6,13,21, 14,23,0, 19,4,15], 'HCSRFSCH',2,6,0,3,2,'30400102'],
  [[-2,15,20, 12,7,23, 22,21,6], 'SSFCHRCSH',2,5,1,2,2,'040020402'],
  [[11,6,22, 23,14,21, 7,16,15], 'CHRSFFHSC',2,6,1,3,2,'150023064'],
  [[22,15,6, -2,20,5, 14,23,7], 'HCSRFHSCFR',2,5,1,3,2,'2365423640'],
]

// Exact teaching targets for the first four fields, the three-gate
// introduction, and the finale (all three springs are needed on day ten).
const authored = new Map([
  [1, '111111111'],
  [2, '111111111'],
  [3, '111111111'],
  [4, '111201211'],
  [18, '333120221'],
  [30, '444014432'],
])

const bit = (i: number) => 1 << i
const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const pop = Array.from({ length: 512 }, (_, mask) => mask.toString(2).replaceAll('0', '').length)
const bits = (ids: number[]) => ids.reduce((mask, x, i) => (x ? mask | bit(i) : mask), 0)
const pack = (needs: number[]) => needs.reduce((key, n) => key * 8 + n, 0)
const reduce = (needs: number[], hits: number) => needs.map((n, i) => n - ((hits >> i) & 1))
function makeSite([flowers, forecast, base, capacity, start, gates, boards, blocked]: Sketch): Site {
  return {
    flowers,
    weather: [...forecast].map((c) => sky[c]),
    base,
    capacity,
    start,
    gates,
    boards,
    blocked: [...(blocked ?? '0'.repeat(forecast.length))].map(Number),
  }
}

function layouts(t: Site) {
  function bends(row: number) {
    const options = [[0, 0, 0]]
    for (let i = 0; i < 3; i++)
      for (const d of [-1, 1]) {
        if (i + d < 0 || i + d > 2 || t.flowers[row + i] === -2 || t.flowers[row + i + 3 + d] === -2) continue
        const step = [0, 0, 0]
        step[i] = d
        options.push(step)
      }
    return options
  }
  return bends(0)
    .flatMap((a) => bends(3).map((b) => [...a, ...b]))
    .filter((turns) => turns.filter(Boolean).length <= t.boards)
    .sort((a, b) => a.filter(Boolean).length - b.filter(Boolean).length)
}

type Move = { plan: Plan; cost: number; hit: number; layouts: number; gates: number; boards: number }
function terrain(t: Site) {
  const pipes = layouts(t)
  const plans: { plan: Plan; cost: number; open: number; index: number }[] = []
  for (const [index, turns] of pipes.entries()) {
    for (let a = gateLimit; a >= 0; a--)
      for (let b = gateLimit; b >= 0; b--)
        for (let c = gateLimit; c >= 0; c--) {
          const pour = [a, b, c],
            open = bits(pour),
            cost = a + b + c
          if (cost <= t.capacity && pop[open] <= t.gates && !pour.some((x, i) => x && t.flowers[i] === -2))
            plans.push({ plan: { pour, turns }, cost, open, index })
        }
  }
  const days = t.weather.map((weather, d) => {
    const admitted = bits(
      t.flowers.map((f) =>
        Number(f >= 0 && (weather === 'rain' || (f % 2 === 0) === (weather === 'sun' || weather === 'heat'))),
      ),
    )
    const free = weather === 'fog' ? admitted & 448 : 0
    const income =
      Math.max(0, t.base + (weather === 'rain' ? rain : weather === 'heat' ? heat : 0)) +
      (d === 0 ? t.start : 0)
    return { admitted, free, income, blocked: t.blocked[d] }
  })
  const cache = new Map<number, Move[]>()
  function actions(d: number, active: number) {
    const { admitted, free, blocked } = days[d]
    const ready = admitted & active & ~free
    const key = ready + 512 * blocked
    const memo = cache.get(key)
    if (memo) return memo
    const outcomes = new Map<number, Move>()
    for (const { plan, cost, open, index } of plans) {
      if (open & blocked) continue
      const q = [...plan.pour, 0, 0, 0, 0, 0, 0]
      let hit = 0
      for (let i = 0; i < 9; i++) {
        if (!q[i] || t.flowers[i] === -2) continue
        if (ready & bit(i)) {
          q[i]--
          hit |= bit(i)
        }
        if (i < 6) q[i + 3 + plan.turns[i]] += q[i]
      }
      // Excess at a drain or a rock can always be removed at the source.
      // It can never make a future day easier, even with a finite tank.
      if (pop[hit] !== cost) continue
      const existing = outcomes.get(hit)
      if (existing) {
        existing.layouts |= bit(index)
        existing.gates = Math.min(existing.gates, pop[open])
      } else
        outcomes.set(hit, {
          plan,
          cost,
          hit,
          layouts: bit(index),
          gates: pop[open],
          boards: plan.turns.filter(Boolean).length,
        })
    }
    const moves = [...outcomes.values()].sort((a, b) => b.cost - a.cost)
    cache.set(key, moves)
    return moves
  }
  return { days, actions }
}

type Result = {
  cost: number
  days: number
  ways: number
  optimal: number
  staticLayouts: number
  boards: number
  gates: number
  carry: number
  idle: number
  moves: Plan[]
  effort: number
  decisions: number[]
  safe: number[]
}
const finish: Result = {
  cost: 0,
  days: 0,
  ways: 1,
  optimal: 1,
  staticLayouts: -1,
  boards: 0,
  gates: 0,
  carry: 0,
  idle: 0,
  moves: [],
  effort: 0,
  decisions: [],
  safe: [],
}
function solve(t: Site, model: ReturnType<typeof terrain>, needs: number[]) {
  // Pack 9 three-bit demands. Day and tank form the high part of the key.
  assert.ok(t.capacity < 10 && needs.every((n) => n < 8))
  const { days, actions } = model
  const seen = new Map<number, Result | null>()
  const chances = days.map((_, d) =>
    needs.map((_, i) => days.slice(d).filter((day) => day.admitted & bit(i)).length),
  )
  const budget = days.map((_, d) => total(days.slice(d).map((day) => day.income + pop[day.free])))
  let edges = 0
  function search(d: number, left: number, rem: number[]): Result | null {
    const active = bits(rem)
    if (!active) return finish
    if (d === days.length || total(rem) > left + budget[d] || rem.some((v, i) => v > chances[d][i]))
      return null
    const key = (d * 10 + left) * 2 ** 27 + pack(rem)
    if (seen.has(key)) return seen.get(key)!
    const { free, income } = days[d]
    const tank = Math.min(t.capacity, left + income)
    let best: Result | null = null
    let earliest = Infinity,
      ways = 0,
      optimal = 0,
      boards = Infinity,
      gates = Infinity,
      carry = Infinity,
      idle = Infinity
    let fixed = 0,
      branches = 0,
      safe = 0
    for (const m of actions(d, active)) {
      if (m.cost > tank) continue
      if (++edges > 50000) return null
      branches++
      const next = search(d + 1, tank - m.cost, reduce(rem, m.hit | (free & active)))
      if (!next) continue
      safe++
      earliest = Math.min(earliest, 1 + next.days)
      ways += next.ways
      fixed |= m.layouts & next.staticLayouts
      boards = Math.min(boards, Math.max(m.boards, next.boards))
      gates = Math.min(gates, Math.max(m.gates, next.gates))
      carry = Math.min(carry, Number(m.cost > income) + next.carry)
      idle = Math.min(idle, Number(!m.cost) + next.idle)
      const cost = m.cost + next.cost
      const effort = m.boards * 3 + m.gates + Number(!m.cost && !(active & free)) * 4 + next.effort
      if (!best || cost < best.cost) optimal = 0
      if (!best || cost <= best.cost) optimal += next.optimal
      if (!best || cost < best.cost || (cost === best.cost && effort < best.effort)) {
        best = { ...next, cost, effort, moves: [m.plan, ...next.moves] }
      }
    }
    if (best)
      best = {
        ...best,
        days: earliest,
        ways,
        optimal,
        boards,
        gates,
        carry,
        idle,
        staticLayouts: fixed,
        decisions: [branches, ...best.decisions],
        safe: [safe, ...best.safe],
      }
    seen.set(key, best)
    return best
  }
  const result = search(0, 0, needs)
  if (result && edges <= 50000) {
    // Diversify as early as possible and prefer a second economical solution.
    // Two pours with the same recipients on the same day are not distinct.
    function alternate() {
      let rem = needs,
        left = 0
      for (const [d, first] of result!.moves.entries()) {
        const tank = Math.min(t.capacity, left + days[d].income)
        const effects = actions(d, bits(rem))
        const after = (m: Move) => reduce(rem, m.hit | (days[d].free & bits(rem)))
        const choices = effects
          .filter((m) => m.cost <= tank && m.plan !== first)
          .map((m) => {
            const next = search(d + 1, tank - m.cost, after(m))
            return { m, next, cost: (next?.cost ?? Infinity) + m.cost }
          })
          .sort((a, b) => a.cost - b.cost)
        const choice = choices[0]
        if (choice?.next)
          return {
            alternate: [...result!.moves.slice(0, d), choice.m.plan, ...choice.next.moves],
            alternateSafe: [...result!.safe.slice(0, d + 1), ...choice.next.safe],
          }
        const original = effects.find((m) => m.plan === first)!
        rem = after(original)
        left = tank - original.cost
      }
      throw Error('Expected a different watering schedule')
    }
    return { ...result, states: seen.size, edges, alternate }
  }
}

function generate(t: Site, index: number) {
  const model = terrain(t)
  const manual = authored.get(index + 1)
  let seed = 2654435761 + index * 40091
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function propose() {
    if (manual) return [...manual].map(Number)
    const demand = t.flowers.map((f) => (f < 0 ? 0 : 1 + Math.floor(random() * (index < 10 ? 3 : 4))))
    const rem = demand.slice()
    let left = 0
    for (const [d, day] of model.days.entries()) {
      const active = bits(rem)
      if (!active) return
      const tank = Math.min(t.capacity, left + day.income)
      const retain = random() < 0.22 ? Math.floor(random() * (tank + 1)) : 0
      let choice: Move | undefined,
        score = -Infinity
      for (const move of model.actions(d, active)) {
        if (move.cost > tank - retain) continue
        const fresh = rem.filter((n, i) => n === demand[i] && move.hit & bit(i)).length
        const value = move.cost + fresh * 0.6 + random() * 1.75
        if (value > score) {
          choice = move
          score = value
        }
      }
      const hit = choice!.hit | (active & day.free)
      for (let i = 0; i < 9; i++) if (hit & bit(i)) rem[i]--
      left = tank - choice!.cost
    }
    const needs = demand.map((n, i) => n - rem[i])
    if (needs.some((n, i) => !n && t.flowers[i] >= 0)) return
    return needs
  }
  type Entry = { needs: number[]; proof: NonNullable<ReturnType<typeof solve>> }
  let best: Entry | undefined,
    rating = -Infinity,
    accepted = 0
  for (let n = 0; n < (manual ? 1 : 1500); n++) {
    const needs = propose()
    if (!needs) continue
    const proof = solve(t, model, needs)
    if (!proof || proof.days !== t.weather.length) continue
    if (proof.ways < 2) continue
    if (manual) {
      best = { needs, proof }
      break
    }
    const changes = Number(!proof.staticLayouts)
    const challenge = [4, 8, 9, 14, 18, 19, 21, 22, 24, 27, 28, 29].includes(index)
    const ratio = total(proof.safe) / total(proof.decisions)
    const score =
      Number(proof.gates === t.gates) * 7 +
      Number(proof.boards === t.boards) * 7 +
      changes * 5 +
      Number(proof.carry > 0) * 4 +
      Number(proof.idle > 0) * 3 +
      Math.log2(proof.states) * 0.4 -
      Math.log2(proof.ways) * 0.2 +
      Number(proof.ways > proof.optimal) * 2 +
      (challenge ? -ratio * 20 : ratio * 4)
    if (score > rating) {
      best = { needs, proof }
      rating = score
    }
    if (++accepted === 30) break
  }
  assert.ok(best, 'No puzzle ' + (index + 1))
  const { needs, proof } = best
  const {
    moves,
    cost,
    ways,
    optimal,
    states,
    edges,
    boards,
    gates,
    carry,
    idle,
    staticLayouts,
    decisions,
    safe,
  } = proof
  const stats = {
    id: index + 1,
    chapter: Math.floor(index / chapterSize) + 1,
    days: t.weather.length,
    demand: total(needs),
    cost,
    ways,
    optimal,
    states,
    edges,
    boards,
    gates,
    carry,
    idle,
    change: !staticLayouts,
    decisions,
    safe,
    ...proof.alternate(),
  }
  console.log(
    stats.id,
    needs.join(''),
    cost,
    ways,
    optimal,
    states,
    edges,
    'B/G',
    boards,
    gates,
    'move',
    stats.change,
    'carry',
    carry,
    idle,
  )
  return {
    terrace: {
      flowers: t.flowers,
      needs,
      weather: t.weather,
      base: t.base,
      capacity: t.capacity,
      start: t.start,
      boards: t.boards,
      gates: t.gates,
      blocked: t.blocked,
      solution: moves,
    },
    stats,
  }
}
const packData = sketches.map((sketch, i) => generate(makeSite(sketch), i))
async function update(path: string, data: string) {
  const prev = await readFile(path, 'utf8').catch((e: NodeJS.ErrnoException) => {
    if (e.code !== 'ENOENT') throw e
    return ''
  })
  if (prev !== data) await writeFile(path, data)
}
await mkdir('qa/stage7', { recursive: true })
await update(
  'src/terraces.json',
  '[\n' + packData.map((p) => '  ' + JSON.stringify(p.terrace)).join(',\n') + '\n]\n',
)
await update(
  'qa/stage7/difficulty.json',
  JSON.stringify(
    packData.map((p) => p.stats),
    null,
    2,
  ) + '\n',
)
