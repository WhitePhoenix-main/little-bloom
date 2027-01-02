import data from './legacy-early-data.json'
import { check, integer, numbers, unique } from './legacy-early-checks'
const { festival } = data
type Task = {
  program: number
  round: number
  grower: number
  courier: number
  known: number[]
  targets: number[]
  blooms: number
  islands: number
  terraces: number
  shops: number
}
export type Entry = { task: Task; sow: number[]; sail: number[] }
export type Support = Pick<Task, 'known' | 'blooms' | 'islands' | 'terraces' | 'shops'> & {
  invitation: number
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const axes = [24, 6, 1]
const change = (v: number, donor: number, k: number) => (v & ~axes[k]) | (donor & axes[k])

// The festival recorded actions, not a crop ID or a win flag. Rebuild the
// eight donor pots from the original seed and replay only the supplied moves.
function grow(t: Task, sow: number[]) {
  const flower = sow[0],
    p = t.program,
    n = t.round,
    scene = 3 * n + p
  check(t.targets.includes(flower))
  let seed = (scene + 13) * 45031 + (flower + 1) * 3163
  const shuffle = (a: number[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const j = Math.floor((seed / 4294967296) * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  const order = shuffle(range(3)),
    missing = order.slice(0, festival.traits[n])
  const pool = [8, 2, 1].map((w, k) =>
    shuffle(
      range([3, 4, 2][k])
        .map((j) => j * w)
        .filter((j) => j !== (flower & axes[k])),
    ),
  )
  let plant = missing.reduce((id, k) => change(id, pool[k][0], k), flower)
  const pure = pool.reduce((a, b) => a + b.at(-1)!, 0)
  const pots = [
    ...order.map((k) => change(pure, flower, k)),
    ...order.map((k) => change(flower, pool[k][0], k)),
  ]
  for (const id of shuffle(range(24)))
    if (
      pots.length < 8 &&
      id !== plant &&
      id !== flower &&
      !pots.includes(id) &&
      missing.some((k) => change(id, flower, k) === id)
    )
      pots.push(id)
  shuffle(pots)
  const required = shuffle(range(8)).slice(0, festival.supports[n])
  const deep = shuffle(range(8)).slice(0, festival.deep[n])
  const water = range(8).map((i) => 1 + Number(deep.includes(i)))
  const targets = range(8).filter((i) => required.includes(i))
  const gifts = [
    ...targets.slice(2),
    ...range(8).filter((i) => !required.includes(i)),
    ...targets.slice(0, 2),
  ]
  for (const j of gifts.slice(0, Math.floor(t.blooms / 2))) water[j]--
  const weather = shuffle([0, 1, 2, 0, 1, p === 1 ? 2 : scene % 2])
  for (let i = 0; i < Math.floor(t.terraces / 2); i++) weather[weather.findIndex((x) => x !== 2)] = 2
  const won = () => flower === plant && required.every((i) => !water[i])
  function move(cmd: number, day: number, play = false) {
    const sky = weather[day % 6],
      lit = (i: number) => sky === 2 || pots[i] % 2 === sky
    if (cmd < 32) {
      const step = p === 0 ? 1 : p === 1 ? (day % 2 ? -1 : 3) : 1 + (plant >> 3)
      const hits = range(2 + t.grower)
        .map((j) => (cmd + j * step) % 8)
        .filter((i) => lit(i) && water[i])
      if (play) for (const i of hits) water[i]--
      return hits.length > 0
    }
    const plot = Math.floor((cmd - 32) / 3),
      axis = (cmd - 32) % 3
    const next = change(plant, pots[plot], axis)
    if (next === plant || next === pots[plot] || next !== change(plant, flower, axis)) return false
    if (water[plot] && (t.grower || water[plot] > 1 || !lit(plot))) return false
    if (play) {
      plant = next
      water[plot] = 0
    }
    return true
  }
  let waits = 0
  for (let j = 1; j < sow.length; j++) {
    const cmd = sow[j]
    check(!won() && integer(cmd, 67, 24))
    if (cmd >= 57) check(j === sow.length - 1)
    else if (cmd === 56) {
      check(++waits < 6 && range(6 - waits).some((k) => range(32).some((i) => move(i + 24, j + k))))
    } else {
      check(move(cmd, j - 1, true))
      waits = 0
    }
  }
  return won()
}

function voyage(t: Task, flower: number, sail: number[]) {
  const p = t.program,
    n = t.round,
    roads = festival.roads[(n + p * 3) % 9].match(/../g)!.map(numbers)
  const stops = numbers(festival.visits[p * 9 + n]),
    tides = numbers(festival.tides[(n + p) % festival.tides.length])
  let at = 0,
    turn = 0,
    cargo = -1,
    stamps = 0
  const tide = () => tides[turn % tides.length] ^ (flower & 1)
  for (const to of sail) {
    check(at < 9 && integer(to, 13))
    if (to === 12) {
      check(integer(at, 4, 1) && cargo !== at - 1)
      cargo = at - 1
      continue
    }
    if (to !== 11) {
      const k = roads.findIndex(([a, b]) => (at === a && to === b) || (at === b && to === a))
      check(k >= 0 && (to < 9 || (cargo >= 0 && stamps === (1 << stops.length) - 1)))
      const gate = (k + n * 3 + p) % roads.length
      if (n && gate % 3 === 0 && gate / 3 < 1 + Math.floor(n / 2)) check(tide() === (n + p + k) % 2)
      if (integer(to, 4, 1) && cargo < 0) cargo = to - 1
      at = to
    }
    turn++
    const j = stops.indexOf(at)
    if (j >= 0 && (p === 0 || (p === 1 ? tide() === (n + at + j) % 2 : stamps === (1 << j) - 1)))
      stamps |= 1 << j
  }
  return { cargo, port: at - 9 }
}

export function exhibit(
  { task: t, sow, sail }: Entry,
  p: number,
  n: number,
  support: Support,
  partial = false,
) {
  check(t.program === p && t.round === n && integer(t.grower, 2) && integer(t.courier, 2))
  for (const k of ['blooms', 'islands', 'terraces', 'shops'] as const) check(integer(t[k], support[k] + 1, 1))
  const cultivate = (i: number) => ([5, 7, 11][p] * i + [2, 13, 16][p]) % 24
  const targets = [cultivate(n), cultivate(n + 9), ...range(6).map((i) => cultivate(18 + i))]
  check(
    Array.isArray(t.targets) &&
      integer(t.targets.length, 5, 2) &&
      unique(t.targets) &&
      t.targets.every((v, i) => (i < 2 ? v === targets[i] : targets.includes(v))),
  )
  check(Array.isArray(t.known) && unique(t.known) && t.known.every((id) => support.known.includes(id)))
  check(
    Array.isArray(sow) && sow.length <= festival.sow && Array.isArray(sail) && sail.length <= festival.sail,
  )
  const flower = sow[0],
    grown = sow.length && grow(t, sow)
  check(grown || !sail.length)
  const result = voyage(t, flower, sail)
  check(partial || (grown && result.port >= 0))
  return { flower, ...result }
}
