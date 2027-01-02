import data from './legacy-early-data.json'
import { bool, chapters, check, digit, integer, numbers, size, type Section } from './legacy-early-checks'
const { stream, mail } = data

type Day = { pour: number[]; turns: number[] }
type Flow = { helped: boolean; moves: Day[] }
type Field = { run: Flow; best: Flow | null; queue: Day[]; offset: number }
export type Stream = Section & { boards: (Field | null)[] }

// Each field carries six limits, nine water targets (twice the need plus
// flower parity), then a day sequence of blocked-column masks and weather.
export function terraces(p: Stream) {
  return chapters(p, p.boards, stream.fields.length, stream, (row, i) => {
    const code = stream.fields[i],
      cells = code.slice(6, 15),
      days = numbers(code.slice(15))
    const [base, capacity, start, boards, gates, par] = numbers(code.slice(0, 6))
    function replay(r: Flow, plan = false) {
      check(bool(r.helped) && Array.isArray(r.moves) && r.moves.length <= days.length)
      const needs = [...cells].map((c) => digit(c) >> 1)
      const done = () => !needs.some(Boolean)
      let left = start,
        cost = 0
      function pour(day: number, move: Day) {
        const { turns, pour } = move,
          w = days[day] % 5
        check(!done() && day < days.length && size(pour, 3) && size(turns, 6))
        const blocked = Math.floor(days[day] / 5)
        check(
          pour.every(
            (v, k) => integer(v, stream.limit + 1) && (!v || (!(blocked & (1 << k)) && cells[k] !== '#')),
          ),
        )
        check(pour.filter(Boolean).length <= gates && turns.filter(Boolean).length <= boards)
        check(turns.slice(0, 3).filter(Boolean).length <= 1 && turns.slice(3).filter(Boolean).length <= 1)
        const spent = pour[0] + pour[1] + pour[2]
        left = Math.min(capacity, left + Math.max(0, base + (w === 2 ? 2 : w === 3 ? -1 : 0))) - spent
        check(left >= 0)
        cost += spent
        const water = [...pour, 0, 0, 0, 0, 0, 0]
        for (let k = 0; k < 9; k++) {
          const hit =
            needs[k] > 0 &&
            (water[k] > 0 || (k >= 6 && w === 4)) &&
            (w === 2 || digit(cells[k]) % 2 === Number(w === 1 || w === 4))
          if (hit) needs[k]--
          if (k >= 6) continue
          const dx = turns[k],
            dest = k + 3 + dx
          const open = cells[k] !== '#' && cells[dest] !== '#'
          check(dx === 0 || (integer(dx, 2, -1) && integer((k % 3) + dx, 3) && open))
          if (open) water[dest] += water[k] - Number(hit)
        }
      }
      r.moves.forEach((move, d) => pour(d, move))
      const score = done() ? (1 + Number(!r.helped) + Number(cost <= par)) * 1000 - cost : 0
      if (plan) {
        check(
          size(row.queue, done() ? 0 : days.length - r.moves.length) &&
            integer(row.offset, Math.max(1, row.queue.length)),
        )
        for (const [j, m] of row.queue.entries()) {
          if (!done()) pour(j + r.moves.length, m)
          else
            check(
              j > row.offset &&
                size(m.pour, 3) &&
                size(m.turns, 6) &&
                [...m.turns, ...m.pour].every((n) => n === 0),
            )
        }
      }
      return score
    }
    const best = row.best === null ? 0 : replay(row.best)
    check((row.best === null || best > 0) && best >= replay(row.run, true))
  })
}

type Ship = { crew: number; path: string; extra: { turn: number; damage: number; cost: number } }
type Crossing = { to: number; take: number }
type Route = { run: Ship; best: Ship | null; plan: Crossing[]; take: number }
export type Mail = Section & { routes: (Route | null)[] }

// Per voyage, twelve lanes are indexed around the coast and then towards
// the central port. Each parcel records origin, destination, kind and relay.
export function islands(p: Mail) {
  return chapters(p, p.routes, mail.visits.length, mail, (row, i) => {
    const code = mail.visits[i]
    const [limit, turnLimit, budget, crews, n] = numbers(code.slice(0, 5))
    const tides = numbers(code.slice(5, 5 + n)),
      lanes = code.slice(5 + n, 17 + n)
    const packages = code
      .slice(17 + n)
      .match(/.../g)!
      .map(numbers)
    const fragile = (item: number[]) => mail.fragile.includes(item[2] % 4)
    function replay({ crew, path, extra }: Ship, forecast = false) {
      check(
        integer(crew, 3) &&
          (1 << crew) & crews &&
          typeof path === 'string' &&
          path.length <= mail.history + 7 * n * (1 + 4 * packages.length),
      )
      let { turn, cost, damage } = extra
      const capacity = limit + Number(crew === 0)
      function price(l: number) {
        return 1 + (l >> 2) + Number(crew === 2 && (l % 4 === 1 || l % 4 === 2))
      }
      const high = Math.max(...[...lanes].filter((x) => x !== '-').map((x) => price(digit(x)) + 1))
      const exposed = crew !== 1 && /[37]/.test(lanes) ? packages.filter(fragile).length : 0
      check(
        integer(turn, 2 ** 40 + 1) &&
          turn % n === 0 &&
          (!turn || path.length) &&
          integer(cost, turn * high + 1, turn),
      )
      check(integer(damage, 1 + (turn / n) * tides.filter((x) => !x).length * Math.min(capacity, exposed)))
      let at = 0
      const status = packages.map(() => 0 as number)
      const finished = () => status.every((x) => x === 4)
      function load(take: number) {
        check(integer(take, 1 << packages.length))
        let weight = 0
        for (const [j, s] of status.entries()) {
          const picking = take & (1 << j)
          check(!picking || at === (s === 0 ? packages[j][0] : s === 2 ? 6 : -1))
          if (picking || s % 2) weight += mail.weights[packages[j][2] % 4]
        }
        check(weight <= capacity)
        return weight
      }
      function sail({ to, take }: Crossing) {
        check(!finished() && integer(to, 7))
        const tide = tides[turn++ % n]
        if (to === at) {
          check(take === 0)
          cost++
          return
        }
        const a = Math.min(to, at),
          b = Math.max(to, at)
        const k = b === 6 ? 6 + a : !a && b === 5 ? 5 : b === a + 1 ? a : -1
        check(k >= 0 && lanes[k] !== '-')
        const l = digit(lanes[k]),
          rule = l % 4,
          pilot = rule === 1 ? tide === 1 : rule === 2 && !tide
        check(!pilot || crew === 2)
        cost += 1 + (l >> 2) + Number(pilot) + Number(load(take) > 2)
        for (const [j, item] of packages.entries()) {
          if (take & (1 << j)) status[j] = !status[j] && item[2] >= 4 ? 1 : 3
          if (status[j] % 2) {
            if (crew !== 1 && rule === 3 && !tide && fragile(item)) damage++
            if (status[j] === 1 && to === 6) status[j] = 2
            else if (status[j] === 3 && to === item[1]) status[j] = 4
          }
        }
        at = to
      }
      for (const c of path) {
        const id = c.charCodeAt(0) - 256
        sail({ to: id % 8, take: Math.floor(id / 8) })
      }
      const score = finished() ? 1 + Number(turn <= turnLimit) + Number(cost <= budget && !damage) : 0
      const result = { score, turn, cost, damage }
      if (forecast) {
        check(Array.isArray(row.plan) && row.plan.length <= mail.draft)
        row.plan.forEach(sail)
        load(row.take)
        check(!row.take || (!finished() && row.plan.length < mail.draft))
      }
      return result
    }
    const r = replay(row.run, true)
    if (row.best === null) check(!r.score)
    else {
      const best = replay(row.best)
      check(
        best.score &&
          (best.score > r.score ||
            (best.score === r.score &&
              (r.damage - best.damage || r.cost - best.cost || r.turn - best.turn) >= 0)),
      )
    }
  })
}
