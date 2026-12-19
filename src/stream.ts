import { balance } from './shop'
import pack from './terraces.json' with { type: 'json' }
import type { CascadeFrame, Plan, Terrace, Weather } from './stream-types'

export const fields: readonly Terrace[] = pack as Terrace[]
export const streamRules = balance.stream
const { chapterSize: group, gateLimit } = streamRules
export const regions = fields.length / group
export const regionOf = (i: number) => Math.floor(i / group)
export type FlowState = { day: number; grown: number[]; left: number; spent: number }
export const emptyPlan = (): Plan => ({ pour: [0, 0, 0], turns: [0, 0, 0, 0, 0, 0] })
export const initial = (t: Terrace): FlowState => ({
  day: 0,
  grown: t.needs.map(() => 0),
  left: t.start,
  spent: 0,
})
export const total = (a: number[]) => a.reduce((x, y) => x + y, 0)
export const spent = (p: Plan) => total(p.pour)
export const planks = (p: Plan) => p.turns.filter(Boolean).length
export const goal = (t: Terrace) => t.solution.reduce((sum, p) => sum + spent(p), 0)
export const solved = (t: Terrace, s: FlowState) => t.needs.every((v, i) => v === s.grown[i])
export const matchesWeather = (id: number, w: Weather) =>
  id >= 0 && (w === 'rain' || id % 2 === Number(w === 'cloud' || w === 'fog'))
export const refill = (t: Terrace, d: number) =>
  Math.max(
    0,
    t.base + (t.weather[d] === 'rain' ? streamRules.rain : t.weather[d] === 'heat' ? streamRules.heat : 0),
  )
export const supply = (t: Terrace, s: FlowState) => Math.min(t.capacity, s.left + refill(t, s.day))
export const shut = (t: Terrace, day: number, col: number) =>
  t.flowers[col] === -2 || !!(t.blocked[day] & (1 << col))
export function channel(t: Terrace, i: number, dx: number) {
  return (
    dx === 0 ||
    ((dx === 1 || dx === -1) &&
      (i % 3) + dx >= 0 &&
      (i % 3) + dx < 3 &&
      t.flowers[i] !== -2 &&
      t.flowers[i + 3 + dx] !== -2)
  )
}
export function valid(t: Terrace, s: FlowState, p: Plan) {
  return (
    !!p &&
    s.day < t.weather.length &&
    !solved(t, s) &&
    Array.isArray(p.pour) &&
    p.pour.length === 3 &&
    p.pour.every((v, i) => Number.isInteger(v) && v >= 0 && v <= gateLimit && (!v || !shut(t, s.day, i))) &&
    p.pour.filter(Boolean).length <= t.gates &&
    spent(p) <= supply(t, s) &&
    Array.isArray(p.turns) &&
    p.turns.length === 6 &&
    p.turns.every((dx, i) => channel(t, i, dx)) &&
    planks(p) <= t.boards &&
    p.turns.slice(0, 3).filter(Boolean).length <= 1 &&
    p.turns.slice(3).filter(Boolean).length <= 1
  )
}
function verify(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid terrace plan')
}

// A row receives all of its incoming streams before any plant drinks.
// Morning fog settles on shade flowers even when every gate stays shut.
function resolve(t: Terrace, s: FlowState, p: Plan) {
  const w = t.weather[s.day]
  const water = [...p.pour, 0, 0, 0, 0, 0, 0],
    hits = Array<number>(9).fill(0),
    grown = s.grown.slice()
  const exits: number[] = []
  let mist = 0
  for (let i = 0; i < 9; i++) {
    const dew = i >= 6 && w === 'fog'
    if ((water[i] > 0 || dew) && grown[i] < t.needs[i] && matchesWeather(t.flowers[i], w)) {
      hits[i] = 1
      grown[i]++
      if (dew) mist++
    }
    if (i < 6) {
      const dest = i + 3 + p.turns[i]
      exits[i] = t.flowers[i] === -2 || t.flowers[dest] === -2 ? -1 : dest
      if (exits[i] >= 0) water[dest] += water[i] - hits[i]
    }
  }
  const cost = spent(p)
  const state = { day: s.day + 1, left: supply(t, s) - cost, spent: s.spent + cost, grown }
  return { state, water, hits, exits, won: solved(t, state), lost: cost + mist - total(hits), mist }
}
export function release(t: Terrace, s: FlowState, p: Plan) {
  verify(valid(t, s, p))
  return resolve(t, s, p)
}

// A necessary condition only. Never mark a playable position as lost just
// because several future beds compete for the same flow.
export function risk(t: Terrace, s: FlowState) {
  let remaining = 0,
    free = 0,
    water = 0,
    tank = s.left
  // Emptying the most possible each morning leaves the most room for
  // tomorrow's inflow. This upper bound accounts for closed springs too.
  for (let day = s.day; day < t.weather.length; day++) {
    tank = Math.min(t.capacity, tank + refill(t, day))
    let active = 0
    for (let c = 0; c < 3; c++) if (!shut(t, day, c)) active++
    const out = Math.min(tank, Math.min(active, t.gates) * gateLimit)
    water += out
    tank -= out
  }
  for (let i = 0; i < 9; i++) {
    const need = t.needs[i] - s.grown[i]
    if (!need) continue
    let chances = 0,
      dew = 0
    for (let d = s.day; d < t.weather.length; d++) {
      const w = t.weather[d]
      if (!matchesWeather(t.flowers[i], w)) continue
      if (i >= 6 && w === 'fog') {
        chances++
        dew++
        continue
      }
      for (let c = 0; c < 3; c++) {
        if (!shut(t, d, c) && Math.abs((i % 3) - c) <= Math.min(t.boards, Math.floor(i / 3))) {
          chances++
          break
        }
      }
    }
    if (need > chances) return i
    remaining += need
    free += Math.min(need, dew)
  }
  return remaining > water + free ? 9 : -1
}

// Reuse the level's small set of channel shapes. For each distinct set of
// recipients the cheapest pour dominates any costlier one on the same day.
const shapes = new WeakMap<Terrace, number[][]>()
function routes(t: Terrace) {
  const cached = shapes.get(t)
  if (cached) return cached
  const list: number[][] = []
  function add(row: number, p: number[], left: number) {
    if (row === 2) {
      list.push(p)
      return
    }
    add(row + 1, [...p, 0, 0, 0], left)
    if (!left) return
    for (let c = 0; c < 3; c++)
      for (const dx of [-1, 1])
        if (channel(t, row * 3 + c, dx)) {
          const q = [...p, 0, 0, 0]
          q[row * 3 + c] = dx
          add(row + 1, q, left - 1)
        }
  }
  add(0, [], t.boards)
  list.sort((a, b) => a.filter(Boolean).length - b.filter(Boolean).length)
  shapes.set(t, list)
  return list
}
type Budget = { left: number }
function choices(t: Terrace, s: FlowState, budget: Budget) {
  const water = supply(t, s)
  const cap = [0, 1, 2].map((c) => (shut(t, s.day, c) ? 0 : Math.min(gateLimit, water)))
  const all = new Map<number, { plan: Plan; state: FlowState }>()
  for (let a = 0; a <= cap[0]; a++)
    for (let b = 0; b <= Math.min(cap[1], water - a); b++)
      for (let c = 0; c <= Math.min(cap[2], water - a - b); c++) {
        const pour = [a, b, c]
        if (pour.filter(Boolean).length > t.gates) continue
        for (const turns of routes(t)) {
          if (budget.left-- <= 0) return []
          const plan = { pour, turns }
          const r = resolve(t, s, plan)
          if (turns.some((dx, i) => dx && r.water[i] <= r.hits[i])) continue
          const key = r.hits.reduce((mask, hit, i) => mask | (hit << i), 0)
          const old = all.get(key)
          if (
            !old ||
            old.state.spent > r.state.spent ||
            (old.state.spent === r.state.spent && planks(old.plan) > planks(plan))
          )
            all.set(key, { plan, state: r.state })
        }
      }
  return [...all.values()]
}
export function options(t: Terrace, s: FlowState): Plan[] {
  if (s.day >= t.weather.length || solved(t, s)) return []
  return choices(t, s, { left: Infinity }).map(({ plan }) => structuredClone(plan))
}

function replay(t: Terrace, moves: Plan[]) {
  verify(Array.isArray(moves) && moves.length <= t.weather.length)
  let state = initial(t)
  for (const p of moves) state = release(t, state, p).state
  return state
}
function hint(t: Terrace, moves: Plan[]) {
  const budget = { left: streamRules.hintCandidates }
  const dead = new Set<string>()
  const reference = [initial(t)]
  for (const p of t.solution) reference.push(resolve(t, reference.at(-1)!, p).state)
  function search(s: FlowState): Plan | null {
    const ref = reference[s.day]
    if (ref && t.solution[s.day] && s.left >= ref.left && s.grown.every((v, i) => v === ref.grown[i]))
      return t.solution[s.day]
    if (risk(t, s) >= 0 || s.day >= t.weather.length || budget.left <= 0) return null
    const key = [s.day, s.left, ...s.grown].join()
    if (dead.has(key)) return null
    const next = choices(t, s, budget).filter((x) => risk(t, x.state) < 0)
    next.sort((a, b) => total(b.state.grown) - total(a.state.grown) || a.state.spent - b.state.spent)
    for (const x of next) {
      if (solved(t, x.state) || search(x.state)) return x.plan
      if (budget.left <= 0) break
    }
    dead.add(key)
    return null
  }
  for (let keep = moves.length; keep >= 0; keep--) {
    const plan = search(replay(t, moves.slice(0, keep)))
    if (plan) return { keep, plan: structuredClone(plan) }
  }
  throw Error('Missing stream solution')
}
type Attempt = { moves: Plan[]; helped: boolean }
type Board = { run: Attempt; best: Attempt | null; queue: Plan[]; offset: number }
type Save = { index: number; active: boolean; boards: (Board | null)[] }
const fresh = (t: Terrace): Board => ({
  run: { moves: [], helped: false },
  best: null,
  queue: t.weather.map(emptyPlan),
  offset: 0,
})
const used = (a: Attempt) => a.moves.reduce((sum, p) => sum + spent(p), 0)
const score = (t: Terrace, a: Attempt) => 1 + Number(!a.helped) + Number(used(a) <= goal(t))
function better(t: Terrace, run: Attempt, best: Attempt) {
  const stars = score(t, run) - score(t, best)
  return stars > 0 || (stars === 0 && used(run) < used(best))
}
// Copy just the replayable data. An imported plan can also be retained
// in the winning attempt, so never carry arbitrary file data into it.
const copyPlan = (p: Plan): Plan => ({ pour: [...p.pour], turns: [...p.turns] })
const copyAttempt = (a: Attempt): Attempt => ({ helped: a.helped, moves: a.moves.map(copyPlan) })
const isBlank = (p: Plan) => spent(p) === 0 && planks(p) === 0

export class Terraces {
  active = true
  index = 0
  private boards: (Board | null)[] = fields.map(() => null)
  constructor() {
    this.select(0)
  }
  private get board() {
    return this.boards[this.index]!
  }
  get level() {
    return fields[this.index]
  }
  get run() {
    return this.board.run
  }
  get state() {
    return replay(this.level, this.run.moves)
  }
  get day() {
    return this.run.moves.length
  }
  get won() {
    return solved(this.level, this.state)
  }
  get ended() {
    return this.day === this.level.weather.length || this.won
  }
  get stars() {
    return this.won ? score(this.level, this.run) : 0
  }
  get solved() {
    return this.boards.filter((b) => b?.best).length
  }
  get completed() {
    return Array.from({ length: regions }, (_, i) => this.wins(i)).filter((n) => n === group).length
  }
  get offset() {
    return this.board.offset
  }
  get cursor() {
    return this.day + this.offset
  }
  get queue() {
    return this.board.queue
  }
  get plan() {
    return this.queue[this.offset] ?? emptyPlan()
  }
  get forecast() {
    let s = this.state
    for (let i = 0; i < this.offset; i++) s = release(this.level, s, this.queue[i]).state
    return s
  }
  get preview() {
    return release(this.level, this.forecast, this.plan)
  }
  frame(): CascadeFrame {
    const { flowers, needs } = this.level
    const grown = this.forecast.grown
    if (this.ended)
      return {
        flowers,
        needs,
        grown,
        hits: Array(9).fill(0),
        water: Array(9).fill(0),
        exits: Array(6).fill(-1),
        won: this.won,
      }
    const { hits, water, exits, won } = this.preview
    return { flowers, needs, grown, hits, water, exits, won }
  }
  best(i: number) {
    const a = this.boards[i]?.best
    return a ? score(fields[i], a) : 0
  }
  wins(region: number) {
    return this.boards.slice(region * group, (region + 1) * group).filter((b) => b?.best).length
  }
  tried(i: number) {
    return !!this.boards[i]?.run.moves.length
  }
  unlocked(i: number) {
    const region = regionOf(i)
    return (
      Number.isInteger(i) &&
      !!fields[i] &&
      (!region || this.wins(region - 1) === group) &&
      i % group < this.wins(region) + streamRules.choices
    )
  }
  next() {
    for (let d = 1; d <= fields.length; d++) {
      const i = (this.index + d) % fields.length
      if (this.unlocked(i) && !this.best(i)) return i
    }
    return -1
  }
  select(i: number) {
    if (!this.unlocked(i)) return false
    this.index = i
    this.boards[i] ??= fresh(this.level)
    return true
  }
  visit(day: number) {
    if (!Number.isInteger(day) || day < this.day || day >= this.level.weather.length || this.ended)
      return false
    let s = this.state
    for (let i = 0; i < day - this.day; i++) {
      const r = release(this.level, s, this.queue[i])
      if (r.won) return false
      s = r.state
    }
    this.board.offset = day - this.day
    return true
  }
  // Keep valid future plans. If today's change leaves a future day short,
  // refund its gates and boards instead of quietly overdrawing the tank.
  choose(p: Plan) {
    if (this.ended || !valid(this.level, this.forecast, p)) return false
    this.queue[this.offset] = copyPlan(p)
    let s = this.forecast
    for (let i = this.offset; i < this.queue.length; i++) {
      if (!valid(this.level, s, this.queue[i])) this.queue[i] = emptyPlan()
      if (!solved(this.level, s)) s = resolve(this.level, s, this.queue[i]).state
    }
    return true
  }
  pour() {
    if (this.offset !== 0 || this.ended) return false
    const plan = this.queue.shift()!
    this.run.moves.push(plan)
    if (this.won) {
      const prev = this.board.best
      if (!prev || better(this.level, this.run, prev)) this.board.best = copyAttempt(this.run)
      this.board.queue = []
    }
    return true
  }
  undo() {
    if (!this.day || this.won) return false
    this.board.offset = 0
    this.queue.unshift(this.run.moves.pop()!)
    return true
  }
  restart() {
    const b = fresh(this.level)
    b.best = this.board.best
    this.boards[this.index] = b
    return true
  }
  suggest() {
    return this.won ? null : hint(this.level, this.run.moves)
  }
  acceptHint() {
    const tip = this.suggest()
    if (!tip) return false
    this.board.offset = 0
    while (this.day > tip.keep) this.undo()
    this.run.helped = true
    return this.choose(tip.plan)
  }
  snapshot(): Save {
    return structuredClone({ index: this.index, active: this.active, boards: this.boards })
  }
  static restore(raw: Save) {
    verify(
      raw &&
        typeof raw.active === 'boolean' &&
        Array.isArray(raw.boards) &&
        raw.boards.length === fields.length &&
        Number.isInteger(raw.index),
    )
    const n = new Terraces()
    n.boards.fill(null)
    for (const [i, b] of raw.boards.entries()) {
      if (b === null) continue
      verify(b && n.unlocked(i) && b.run && typeof b.run.helped === 'boolean')
      const t = fields[i],
        s = replay(t, b.run.moves),
        won = solved(t, s)
      if (b.best !== null)
        verify(b.best && typeof b.best.helped === 'boolean' && solved(t, replay(t, b.best.moves)))
      if (won) verify(b.best && !better(t, b.run, b.best))
      verify(Array.isArray(b.queue) && b.queue.length === (won ? 0 : t.weather.length - s.day))
      verify(Number.isInteger(b.offset) && b.offset >= 0 && b.offset < Math.max(1, b.queue.length))
      let forecast = s
      for (const [j, p] of b.queue.entries()) {
        if (solved(t, forecast)) {
          verify(j > b.offset && valid(t, initial(t), p) && isBlank(p))
        } else forecast = release(t, forecast, p).state
      }
      n.boards[i] = {
        run: copyAttempt(b.run),
        best: b.best ? copyAttempt(b.best) : null,
        queue: b.queue.map(copyPlan),
        offset: b.offset,
      }
    }
    verify(n.boards[0] && n.boards[raw.index])
    n.index = raw.index
    n.active = raw.active
    return n
  }
}
