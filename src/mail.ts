import type { Leg, Sailing, Voyage, BoatFrame } from './mail-types'
import { ports } from './mail-types'
import pack from './voyages.json' with { type: 'json' }
import { start, next, finished, mailRules, load, capacity, aboard, fragile } from './mail-rules'

export const voyages: readonly Voyage[] = pack as Voyage[]
const { chapterSize, choices, draftSize, history } = mailRules
export const archipelagoOf = (index: number) => Math.floor(index / chapterSize)
export const archipelagos = voyages.length / chapterSize
export const score = (v: Voyage, s: Sailing) =>
  finished(s) ? 1 + Number(s.turn <= v.limit) + Number(s.cost <= v.budget && !s.damage) : 0
const check = (condition: unknown) => {
  if (!condition) throw Error('Invalid mail route')
}

type Delay = { turn: number; cost: number; damage: number }
type Log = { crew: number; sailed: Leg[]; extra: Delay }
type Route = { run: Log; best: Log | null; plan: Leg[]; take: number }
const blank = (crew: number): Log => ({ crew, sailed: [], extra: { turn: 0, cost: 0, damage: 0 } })
const fresh = (v: Voyage): Route => ({ run: blank(v.crews[0]), best: null, plan: [], take: 0 })
const copy = (leg: Leg): Leg => ({ to: leg.to, take: leg.take })
const equal = (a: Leg, b: Leg) => a.to === b.to && a.take === b.take
function replay(v: Voyage, log: Log) {
  let s = { ...start(v), ...log.extra }
  for (const leg of log.sailed) {
    const after = next(v, s, log.crew, leg)
    if (!after) throw Error('Invalid crossing')
    s = after
  }
  return s
}
function better(v: Voyage, a: Sailing, b: Sailing) {
  return (
    score(v, a) > score(v, b) ||
    (score(v, a) === score(v, b) && (a.damage - b.damage || a.cost - b.cost || a.turn - b.turn) < 0)
  )
}
// Leave arithmetic headroom for replay and for all counters of an imported log.
const clockBound = 2 ** 40
// A delay cannot end a trip. If a player loops for a long time, fold old
// loops that return to the same port, tide phase and cargo. Keep their entire
// cost and damage and always retain the last 48 crossings for undo.
function compact(v: Voyage, log: Log) {
  const limit = log.sailed.length - history
  if (limit < 2) return
  const seen = new Map<string, Sailing>()
  let s = start(v)
  for (let i = 0; i <= limit; i++) {
    const k = [s.at, i % v.tides.length, ...s.status].join()
    const prior = seen.get(k)
    if (prior) {
      log.sailed.splice(prior.turn, i - prior.turn)
      if (log.extra.turn + i - prior.turn > clockBound) return
      log.extra.turn += i - prior.turn
      log.extra.cost += s.cost - prior.cost
      log.extra.damage += s.damage - prior.damage
      return
    }
    seen.set(k, s)
    if (i < limit) s = next(v, s, log.crew, log.sailed[i])!
  }
}
// One UTF-16 code unit per crossing. Relays produce at most four status
// changes per parcel. Between changes the compact prefix cannot repeat a key.
const packLog = (log: Log) => ({
  crew: log.crew,
  extra: { ...log.extra },
  path: log.sailed.map(({ to, take }) => String.fromCharCode(256 + 8 * take + to)).join(''),
})
function unpack(v: Voyage, data: ReturnType<typeof packLog>): Log {
  const { path, extra, crew } = data
  const max = history + ports.length * v.tides.length * (1 + 4 * v.cargo.length)
  check(v.crews.includes(crew) && typeof path === 'string' && path.length <= max)
  const { turn, cost, damage } = extra
  check(
    [turn, cost, damage].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER / 4),
  )
  const maxCost = Math.max(
    mailRules.waitCost,
    ...v.lanes.map(
      (l) =>
        l.cost + mailRules.heavyFee + (crew === 2 && (l.rule === 1 || l.rule === 2) ? mailRules.pilotFee : 0),
    ),
  )
  const exposed =
    crew !== 1 && v.lanes.some((l) => l.rule === 3) ? v.cargo.filter((p) => fragile(p.kind)).length : 0
  const lowTurns = (turn / v.tides.length) * v.tides.filter((t) => !t).length
  check(
    turn <= clockBound &&
      turn % v.tides.length === 0 &&
      cost >= turn &&
      cost <= turn * maxCost &&
      damage <= lowTurns * Math.min(exposed, capacity(v, crew)),
  )
  check(!turn || path.length > 0)
  const sailed = Array.from(path, (c) => {
    const n = c.charCodeAt(0) - 256
    check(n >= 0 && n % 8 < ports.length)
    return { to: n % 8, take: Math.floor(n / 8) }
  })
  return { sailed, crew, extra: { turn, cost, damage } }
}

export function preview(v: Voyage, s: Sailing, crew: number, path: Leg[]) {
  const steps: Sailing[] = [s]
  for (const leg of path) {
    const after = next(v, steps[steps.length - 1], crew, leg)
    if (!after) break
    steps.push(after)
  }
  return steps
}

// Compare fast and gentle passages to a single port. Only the chosen freight
// boards. No pickups are silently added at intermediate stops.
export function passage(
  v: Voyage,
  s: Sailing,
  crew: number,
  take: number,
  to: number,
  gentle: boolean,
): Leg[] | null {
  if (to === s.at || finished(s) || !ports[to]) return null
  const rank = (a: Sailing, b: Sailing) =>
    gentle
      ? a.damage - b.damage || a.cost - b.cost || a.turn - b.turn
      : a.turn - b.turn || a.damage - b.damage || a.cost - b.cost
  const seen = new Set<string>()
  const open = [{ state: s, path: [] as Leg[], load: take }]
  while (open.length) {
    open.sort((a, b) => rank(b.state, a.state))
    const here = open.pop()!
    if (here.state.at === to) return here.path
    if (finished(here.state)) continue
    const key = [here.state.at, here.state.turn % v.tides.length, here.load, ...here.state.status].join()
    if (seen.has(key)) continue
    seen.add(key)
    for (let i = 0; i < ports.length; i++) {
      const stay = i === here.state.at
      const leg = { to: i, take: stay ? 0 : here.load }
      const step = next(v, here.state, crew, leg)
      if (step) open.push({ state: step, path: [...here.path, leg], load: stay ? here.load : 0 })
    }
  }
  return null
}

export class IslandPost {
  active = true
  index = 0
  private routes: (Route | null)[] = voyages.map(() => null)
  constructor() {
    this.select(0)
  }
  private get route() {
    return this.routes[this.index]!
  }
  get level() {
    return voyages[this.index]
  }
  get run() {
    return this.route.run
  }
  get crew() {
    return this.run.crew
  }
  get plan() {
    return this.route.plan
  }
  get take() {
    return this.route.take
  }
  get state() {
    return replay(this.level, this.run)
  }
  get steps() {
    return preview(this.level, this.state, this.crew, this.plan)
  }
  get forecast() {
    return this.steps.at(-1)!
  }
  get won() {
    return finished(this.state)
  }
  get stars() {
    return score(this.level, this.state)
  }
  get solved() {
    return this.routes.filter((x) => x?.best).length
  }
  get completed() {
    return Array.from({ length: archipelagos }, (_, i) => this.wins(i)).filter((n) => n === chapterSize)
      .length
  }
  get total() {
    return voyages.reduce((n, _, i) => n + this.best(i), 0)
  }
  get canUndo() {
    return !this.won && !!(this.plan.length || this.take || this.run.sailed.length)
  }
  get canAdd() {
    return this.plan.length < draftSize && !finished(this.forecast)
  }
  best(i: number) {
    const best = this.routes[i]?.best
    return best ? score(voyages[i], replay(voyages[i], best)) : 0
  }
  record(i: number) {
    const best = this.routes[i]?.best
    return best ? replay(voyages[i], best) : null
  }
  wins(r: number) {
    return this.routes.slice(r * chapterSize, (r + 1) * chapterSize).filter((x) => x?.best).length
  }
  unlocked(i: number) {
    const r = archipelagoOf(i)
    return (
      Number.isInteger(i) &&
      !!voyages[i] &&
      (!r || this.wins(r - 1) === chapterSize) &&
      i % chapterSize < this.wins(r) + choices
    )
  }
  next() {
    for (let n = 1; n <= voyages.length; n++) {
      const i = (this.index + n) % voyages.length
      if (this.unlocked(i) && !this.best(i)) return i
    }
    return -1
  }
  select(i: number) {
    if (!this.unlocked(i)) return false
    this.index = i
    this.routes[i] ??= fresh(this.level)
    return true
  }
  restart() {
    this.route.run = blank(this.crew)
    this.clear()
  }
  clear() {
    this.route.plan = []
    this.route.take = 0
  }
  compare(crew: number) {
    if (this.state.turn || !this.level.crews.includes(crew)) return null
    const steps = preview(this.level, this.state, crew, this.plan)
    const keep = steps.length - 1
    const take =
      keep === this.plan.length && load(this.level, steps[keep], this.take) <= capacity(this.level, crew)
        ? this.take
        : 0
    return { state: steps[keep], keep, take }
  }
  hire(crew: number) {
    const test = this.compare(crew)
    if (!test) return false
    this.route.plan.length = test.keep
    this.route.take = test.take
    this.run.crew = crew
    return true
  }
  choose(i: number) {
    if (!Number.isInteger(i) || !this.level.cargo[i] || !this.canAdd) return false
    const take = this.take ^ (1 << i)
    const w = load(this.level, this.forecast, take)
    if (w < 0 || w > capacity(this.level, this.crew)) return false
    this.route.take = take
    return true
  }
  append(legs: Leg[]) {
    const s = this.forecast
    if (
      !legs.length ||
      this.plan.length + legs.length > draftSize ||
      preview(this.level, s, this.crew, legs).length !== legs.length + 1
    )
      return false
    this.plan.push(...legs.map(copy))
    if (legs.some((l) => l.to !== s.at) || !this.canAdd) this.route.take = 0
    return true
  }
  plot(to: number) {
    return this.append([{ to, take: to === this.forecast.at ? 0 : this.take }])
  }
  edit(i: number) {
    if (!Number.isInteger(i) || !this.plan[i]) return false
    this.route.take = this.plan[i].take
    this.plan.length = i
    return true
  }
  undo() {
    if (!this.canUndo) return false
    if (this.take) {
      this.route.take = 0
      return true
    }
    if (this.plan.length) return this.edit(this.plan.length - 1)
    const leg = this.run.sailed.pop()!
    if (!this.run.sailed.length) this.run.extra = blank(this.crew).extra
    this.route.take = leg.take
    return true
  }
  sail() {
    if (this.won || !this.plan.length) return false
    this.run.sailed.push(this.plan.shift()!)
    compact(this.level, this.run)
    if (this.won) {
      const old = this.record(this.index)
      if (!old || better(this.level, this.state, old)) this.route.best = structuredClone(this.run)
      this.clear()
    }
    return true
  }
  frame(before?: Sailing): BoatFrame {
    const s = this.state
    const kinds = (fn: (i: number) => boolean) => this.level.cargo.flatMap((p, i) => (fn(i) ? [p.kind] : []))
    return {
      at: s.at,
      crew: this.crew,
      load: kinds((i) => aboard(s.status[i])),
      delivered: kinds(
        (i) => !!before && before.status[i] !== s.status[i] && (s.status[i] === 2 || s.status[i] === 4),
      ),
      won: finished(s),
    }
  }
  example() {
    const prefix = [...this.run.sailed, ...this.plan],
      v = this.level
    if (
      this.crew !== v.crew ||
      this.run.extra.turn ||
      !prefix.every((p, i) => v.solution[i] && equal(p, v.solution[i]))
    )
      return null
    return v.solution[prefix.length] ?? null
  }
  snapshot() {
    return {
      index: this.index,
      active: this.active,
      routes: this.routes.map(
        (r) =>
          r && { run: packLog(r.run), best: r.best && packLog(r.best), plan: r.plan.map(copy), take: r.take },
      ),
    }
  }
  static restore(raw: ReturnType<IslandPost['snapshot']>) {
    check(
      typeof raw.active === 'boolean' &&
        Number.isInteger(raw.index) &&
        Array.isArray(raw.routes) &&
        raw.routes.length === voyages.length,
    )
    const game = new IslandPost()
    game.routes.fill(null)
    for (const [i, r] of raw.routes.entries()) {
      if (r === null) continue
      const v = voyages[i]
      check(game.unlocked(i) && Array.isArray(r.plan) && r.plan.length <= draftSize)
      const run = unpack(v, r.run)
      const state = replay(v, run)
      const steps = preview(v, state, run.crew, r.plan)
      check(steps.length === r.plan.length + 1)
      const end = steps.at(-1)!
      const w = load(v, end, r.take)
      check(
        w >= 0 && w <= capacity(v, run.crew) && (!r.take || (!finished(end) && r.plan.length < draftSize)),
      )
      const best = r.best === null ? null : unpack(v, r.best)
      if (best) {
        const record = replay(v, best)
        check(finished(record) && !better(v, state, record))
      } else check(!finished(state))
      game.routes[i] = { run, best, plan: r.plan.map(copy), take: r.take }
    }
    check(game.routes[0] && game.routes[raw.index])
    game.active = raw.active
    game.index = raw.index
    return game
  }
}
