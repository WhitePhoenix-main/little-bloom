import balance from '../BALANCE.json' with { type: 'json' }
import type { Leg, Sailing, Voyage, Lane } from './mail-types'

export const mailRules = balance.mail
export const start = (v: Voyage): Sailing => ({
  at: 0,
  turn: 0,
  damage: 0,
  cost: 0,
  status: v.cargo.map(() => 0),
})
export const weight = (kind: number) => mailRules.weights[kind]
export const fragile = (kind: number) => mailRules.fragile.includes(kind)
export const tide = (v: Voyage, turn: number) => v.tides[turn % v.tides.length]
export const capacity = (v: Voyage, crew: number) => v.capacity + (crew === 0 ? mailRules.bearBonus : 0)
export const finished = (s: Sailing) => s.status.every((x) => x === 4)
export const aboard = (status: number) => status === 1 || status === 3
export const waiting = (v: Voyage, s: Sailing, i: number) =>
  s.status[i] === 0 ? v.cargo[i].from : s.status[i] === 2 ? 6 : -1
export const target = (v: Voyage, s: Sailing, i: number) =>
  v.cargo[i].via && s.status[i] < 2 ? 6 : v.cargo[i].to
export const lane = (v: Voyage, a: number, b: number) =>
  v.lanes.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))
export const closed = (l: Lane, phase: number) => (l.rule === 1 ? phase === 1 : l.rule === 2 && phase === 0)
export const rough = (l: Lane, phase: number) => l.rule === 3 && !phase
export function load(v: Voyage, s: Sailing, take: number) {
  if (!Number.isInteger(take) || take < 0 || take >= 1 << v.cargo.length) return -1
  let sum = 0
  for (let i = 0; i < v.cargo.length; i++) {
    const picking = take & (1 << i)
    if (picking && waiting(v, s, i) !== s.at) return -1
    if (picking || aboard(s.status[i])) sum += weight(v.cargo[i].kind)
  }
  return sum
}
export function next(v: Voyage, s: Sailing, crew: number, leg: Leg): Sailing | null {
  if (!leg || !v.crews.includes(crew) || finished(s)) return null
  const { to, take } = leg
  if (to === s.at) return take === 0 ? { ...s, turn: s.turn + 1, cost: s.cost + mailRules.waitCost } : null
  const l = lane(v, s.at, to)
  if (!l) return null
  const phase = tide(v, s.turn),
    pilot = closed(l, phase)
  if (pilot && crew !== 2) return null
  const w = load(v, s, take)
  if (w < 0 || w > capacity(v, crew)) return null
  const cost =
    s.cost + l.cost + (pilot ? mailRules.pilotFee : 0) + (w > mailRules.heavyAbove ? mailRules.heavyFee : 0)
  const status = s.status.slice()
  let damage = s.damage
  const waves = crew !== 1 && rough(l, phase)
  for (let i = 0; i < status.length; i++) {
    const p = v.cargo[i]
    if (take & (1 << i)) status[i] = status[i] === 0 && p.via ? 1 : 3
    if (!aboard(status[i])) continue
    if (waves && fragile(p.kind)) damage++
    if (status[i] === 1 && to === 6) status[i] = 2
    else if (status[i] === 3 && to === p.to) status[i] = 4
  }
  return { at: to, turn: s.turn + 1, status, cost, damage }
}
export function moves(v: Voyage, s: Sailing, crew: number) {
  const result: Leg[] = []
  if (!v.crews.includes(crew) || finished(s)) return result
  let choices = 0
  for (let i = 0; i < s.status.length; i++) if (waiting(v, s, i) === s.at) choices |= 1 << i
  for (const l of v.lanes) {
    const to = l.a === s.at ? l.b : l.b === s.at ? l.a : -1
    if (to < 0 || (crew !== 2 && closed(l, tide(v, s.turn)))) continue
    for (let take = choices; ; take = (take - 1) & choices) {
      if (load(v, s, take) <= capacity(v, crew)) result.push({ to, take })
      if (!take) break
    }
  }
  result.push({ to: s.at, take: 0 })
  return result
}
