import config from '../BALANCE.json'
import type { FestivalTask } from './festival-types'
import { genes, hybrid, problem, sample, traits, varieties } from './nursery'
import { matchesWeather } from './stream'
import type { Weather } from './stream-types'

export const settings = config.festivalGrow
// A save records one chosen flower, then one action per day. At most one
// cursor token may appear at the end. Highlighting a pot never uses a day.
export const water = 24,
  pollen = 32,
  wait = 56,
  focus = 57,
  help = 65,
  hint = 66
const bedCount = 8,
  all = 255,
  cycle = 6
const bit = (i: number) => 1 << i
const bits = new Uint8Array(256)
for (let i = 1; i <= all; i++) bits[i] = bits[i >> 1] + (i & 1)
const state = (plant: number, left: number) => (plant << 16) | left
const limits = [3, 4, 2]
const allele = (a: number[]) => 8 * a[0] + 2 * a[1] + a[2]
const check = (ok: unknown) => {
  if (!ok) throw Error('Invalid festival garden')
}
const ring = Array.from({ length: bedCount }, (_, i) => i)
const codes = varieties.map(genes)
function shuffled(seed: number) {
  return function <T>(a: T[]) {
    for (let i = a.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const j = Math.floor((seed / 4294967296) * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
}

// A different palette, arrangement, exposure and stream pattern for each show.
// For each unfilled trait there is a donor with an additional, neutral allele:
// even if all other traits already match, its cross cannot clone a parent.
function row(task: FestivalTask, flower: number) {
  const { program, round, grower } = task
  const scene = round * 3 + program
  const shuffle = shuffled((scene + 13) * 45031 + (flower + 1) * 3163)
  const target = codes[flower]
  const order = shuffle([...traits])
  const missing = order.slice(0, settings.traits[round])
  const pool = limits.map((n, k) =>
    shuffle(Array.from({ length: n }, (_, i) => i).filter((v) => v !== target[k])),
  )
  const initial = target.map((v, k) => (missing.some((i) => i === k) ? pool[k][0] : v))
  const base = allele(initial)
  const donors: number[] = []
  for (const k of order) {
    const pure = pool.map((a) => a.at(-1)!)
    pure[k] = target[k]
    donors.push(allele(pure))
  }
  // Mixed donors can be used in more than one way, depending on order.
  for (const k of order) {
    const pair = [...target]
    pair[k] = pool[k][0]
    donors.push(allele(pair))
  }
  for (const id of shuffle([...varieties])) {
    if (donors.length >= bedCount) break
    if (
      id !== base &&
      id !== flower &&
      !donors.includes(id) &&
      missing.some((k) => codes[id][k] === target[k])
    )
      donors.push(id)
  }
  shuffle(donors)
  const required = shuffle([...ring])
    .slice(0, settings.supports[round])
    .reduce((m, i) => m | bit(i), 0)
  const deep = shuffle([...ring])
    .slice(0, settings.deep[round])
    .reduce((m, i) => m | bit(i), 0)
  const needs = all | (deep << 8)
  const weather = shuffle<Weather>([
    'sun',
    'cloud',
    'rain',
    'sun',
    'cloud',
    program === 1 ? 'rain' : scene % 2 ? 'cloud' : 'sun',
  ])
  const length = settings.streams[grower]
  const steps = program === 0 ? [1] : program === 1 ? [3, -1] : [1, 2, 3]
  const streams = steps.map((delta) =>
    ring.map((i) => {
      return Array.from({ length }, (_, n) => (i + delta * n + bedCount * 2) % bedCount)
    }),
  )
  const sprays = streams.map((day) => day.map((a) => a.reduce((m, i) => m | bit(i), 0)))
  const moves = varieties.map((id) => {
    const grafts: { code: number; plant: number; plot: number }[] = []
    for (const k of traits) {
      if (codes[id][k] === target[k]) continue
      donors.forEach((v, i) => {
        if (codes[v][k] !== target[k] || problem(null, [id, v], [id, v, k])) return
        grafts.push({ code: pollen + i * 3 + k, plant: hybrid([id, v, k]), plot: i })
      })
    }
    return grafts
  })
  const axes = codes.map((x) => traits.filter((k) => x[k] !== target[k]).length)
  return {
    program,
    flower,
    base,
    donors,
    required,
    needs,
    weather,
    streams,
    sprays,
    moves,
    axes,
    bee: grower === 0,
    length,
  }
}
// The parade winds around the beds; tides change the river links. At the
// ball the current hybrid's petal shape conducts the rays, not the clock.
function flow(program: number, plant: number, day: number) {
  return program === 0 ? 0 : program === 1 ? day % 2 : codes[plant][0]
}
function bed(task: FestivalTask, flower: number) {
  const data = row(task, flower)
  const dew = Math.floor(task.blooms / settings.dewEvery)
  const rains = Math.floor(task.terraces / settings.rainEvery)
  let left = data.needs
  // Leave the opening lessons playable even with every gift unlocked.
  const marked = ring.filter((i) => data.required & bit(i)),
    spare = ring.filter((i) => !(data.required & bit(i)))
  const gifts = [...marked.slice(2), ...spare, ...marked.slice(0, 2)].slice(0, dew)
  for (const i of gifts) left = drink(left, bit(i))
  const weather = [...data.weather]
  for (let i = 0; i < rains; i++) {
    const d = weather.findIndex((w) => w !== 'rain')
    if (d !== -1) weather[d] = 'rain'
  }
  const drinks = (w: Weather) => data.donors.reduce((m, id, i) => (matchesWeather(id, w) ? m | bit(i) : m), 0)
  return {
    ...data,
    baseDrink: data.weather.map(drinks),
    weather,
    drink: weather.map(drinks),
    left,
    dew,
    rains,
  }
}
export type Garden = ReturnType<typeof bed>
// Two bit planes represent thirst. The lower is set for a dry bed; the
// upper is set only when a second drop is needed. A hit removes one layer.
export const thirst = (left: number, i: number) => ((left >> i) & 1) + ((left >> (i + 8)) & 1)
const drink = (left: number, hits: number) => left & ~((hits << 8) | (hits & ~(left >> 8)))
function won(g: Garden, plant: number, left: number) {
  return g.flower === plant && !(g.required & left)
}
function choices(
  g: Garden,
  plant: number,
  left: number,
  day: number,
  weather: number[],
  add: (move: number, next: number, dry: number) => void,
) {
  const d = day % cycle,
    lit = weather[d],
    spray = g.sprays[flow(g.program, plant, d)]
  for (const f of g.moves[plant]) {
    const mask = bit(f.plot)
    if (!(left & mask)) add(f.code, f.plant, left)
    else if (g.bee && lit & mask && !(left & (mask << 8))) add(f.code, f.plant, left & ~mask)
  }
  for (let i = 0; i < bedCount; i++) {
    const hits = spray[i] & lit & left
    if (hits) add(water + i, plant, drink(left, hits))
  }
  add(wait, plant, left)
}
// A forecast repeats after six days. Only allow waiting if at least one
// new opportunity remains before reaching the same state and weather.
function canWait(g: Garden, plant: number, left: number, day: number, streak: number) {
  for (let i = 1; i < cycle - streak; i++) {
    let active = false
    choices(g, plant, left, day + i, g.drink, (m) => {
      if (m !== wait) active = true
    })
    if (active) return true
  }
  return false
}

// A shortest continuation from the current genes, thirsty beds and forecast
// phase. Every transfer fixes one missing trait; only Busya can also spend
// one drop on such a day. Lower-bound buckets avoid expanding long detours.
type Node = { plant: number; left: number; day: number; move: number; prev?: Node }
function solve(g: Garden, plant: number, left: number, day: number, forecast = g.drink, streak = 0) {
  const seen = new Map<number, number>()
  const queue: Node[][] = []
  const start = { plant, left, day, move: -1 }
  function push(v: number, n: number, t: number, move: number, prev?: Node) {
    const key = state(v, n) * cycle + (t % cycle)
    if ((seen.get(key) ?? Infinity) <= t) return
    seen.set(key, t)
    const traits = g.axes[v]
    const drops = bits[g.required & n] + bits[g.required & (n >> 8)]
    const score = t + traits + Math.ceil(Math.max(0, drops - (g.bee ? traits : 0)) / g.length)
    ;(queue[score] ??= []).push({ plant: v, left: n, day: t, move, prev })
  }
  push(start.plant, start.left, start.day, -1)
  for (let score = day; score < queue.length; score++) {
    let node: Node | undefined
    while ((node = queue[score]?.pop())) {
      const current = node
      if (seen.get(state(node.plant, node.left) * cycle + (node.day % cycle)) !== node.day) continue
      if (won(g, node.plant, node.left)) {
        const path: number[] = []
        for (let v: Node | undefined = node; v?.prev; v = v.prev) path.push(v.move)
        return path.reverse()
      }
      choices(g, node.plant, node.left, node.day, forecast, (m, v, n) => {
        if (m === wait && v === plant && n === left && streak + current.day - day >= cycle - 1) return
        push(v, n, current.day + 1, m, current)
      })
    }
  }
  throw Error('No garden continuation')
}
type Puzzle = { g: Garden; path: number[]; par: number }
const cache = new Map<number, Puzzle>()
function puzzle(t: FestivalTask, id: number) {
  check(sample(id) && t.targets.includes(id))
  const key =
    (((((t.program * 9 + t.round) * 2 + t.grower) * 24 + id) * 7 + t.blooms) * 7 + t.terraces) * 2 +
    Number(t.known.includes(id))
  const old = cache.get(key)
  if (old) return old
  const g = bed(t, id)
  const path = solve(g, g.base, g.left, 0)
  const raw = g.rains || g.dew ? solve(g, g.base, g.needs, 0, g.baseDrink).length : path.length
  const par = raw + settings.allowance[t.round] + Number(t.known.includes(id)) * settings.knownBonus
  const result = { g, path, par }
  if (cache.size >= 128) cache.delete(cache.keys().next().value!)
  cache.set(key, result)
  return result
}
export function growPlan(task: FestivalTask, flower: number) {
  return [flower, ...puzzle(task, flower).path]
}

export function grow(task: FestivalTask, moves: number[]) {
  check(Array.isArray(moves) && moves.length <= settings.history)
  const blank = {
    done: false,
    gold: false,
    flower: -1,
    cost: 0,
    par: 0,
    plant: -1,
    left: 0,
    cursor: -1,
    streak: 0,
  }
  if (!moves.length) return blank
  const { g, par } = puzzle(task, moves[0])
  let plant = g.base,
    left = g.left,
    cursor = -1,
    streak = 0,
    cost = 0
  for (let i = 1; i < moves.length; i++) {
    const cmd = moves[i]
    check(Number.isInteger(cmd) && !won(g, plant, left))
    if (cmd >= focus) {
      check(cmd <= hint && i === moves.length - 1)
      cursor = cmd
      continue
    }
    if (cmd === wait) check(canWait(g, plant, left, cost, streak))
    let valid = false
    choices(g, plant, left, cost, g.drink, (code, next, dry) => {
      if (cmd === code) {
        plant = next
        left = dry
        valid = true
      }
    })
    check(valid)
    streak = cmd === wait ? streak + 1 : 0
    check(streak < cycle)
    cost++
  }
  const done = won(g, plant, left)
  return {
    done,
    gold: done && cost <= par,
    flower: done ? g.flower : -1,
    cost,
    par,
    plant,
    left,
    cursor,
    streak,
  }
}
export function forecast(t: FestivalTask, moves: number[]) {
  const s = grow(t, moves)
  const { g, path } = puzzle(t, moves[0])
  const legal: number[] = []
  if (!s.done)
    choices(g, s.plant, s.left, s.cost, g.drink, (m) => {
      if (m !== wait || canWait(g, s.plant, s.left, s.cost, s.streak)) legal.push(m)
    })
  const last = moves[s.cost]
  const next = () =>
    moves.slice(1, s.cost + 1).every((m, i) => m === path[i])
      ? path[s.cost]
      : solve(g, s.plant, s.left, s.cost, g.drink, s.streak)[0]
  const tip = s.cursor === hint ? next() : -1
  const selected = s.cursor >= focus && s.cursor < help ? s.cursor - focus : pot(tip >= 0 ? tip : last)
  const fresh = s.cost > 0 && s.cursor === -1 ? grow(t, moves.slice(0, -1)).left & ~s.left & all : 0
  return {
    ...s,
    g,
    legal,
    tip,
    selected,
    fresh,
    day: s.cost % cycle,
    streams: g.streams[flow(g.program, s.plant, s.cost)],
  }
}
export function pot(move: number) {
  if (move >= water && move < pollen) return move - water
  if (move >= pollen && move < wait) return Math.floor((move - pollen) / 3)
  return -1
}
