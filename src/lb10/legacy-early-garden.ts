import data from './legacy-early-data.json'
import {
  bool,
  chapters,
  check,
  digit,
  integer,
  numbers,
  size,
  unique,
  type Section,
} from './legacy-early-checks'

type Route = { helped: boolean; path: number[] }
type Board<T> = { run: T; best: T | null }
export type Trail = Section & { pin: number; boards: (Board<Route> | null)[] }
const { trail, nursery } = data

export function paths(p: Trail) {
  const blooms = chapters(p, p.boards, trail.levels.length, trail, (row, i) => {
    // The first digit stores the par path length with a portal pair
    // counted as one decision. Remaining cells run from left to right.
    const level = trail.levels[i],
      grid = level.slice(1),
      width = Math.sqrt(grid.length)
    function score({ path, helped }: Route) {
      check(
        bool(helped) &&
          Array.isArray(path) &&
          integer(path.length, grid.length + 1, 1) &&
          path[0] === grid.indexOf('S') &&
          unique(path),
      )
      for (let j = 1; j < path.length; j++) {
        const a = path[j - 1],
          b = path[j],
          cell = grid[b]
        check(integer(b, grid.length) && cell !== '#' && grid[a] !== 'H')
        check(
          Math.abs((b % width) - (a % width)) + Math.abs(Math.floor(b / width) - Math.floor(a / width)) === 1,
        )
        const wind = '^>v<'.indexOf(grid[a])
        check(wind < 0 || b - a === [-width, 1, width, -1][wind])
        if (cell === '2' || cell === '3')
          check(path.slice(0, j).includes(grid.indexOf(String(Number(cell) - 1))))
        if (cell === 'P') {
          const other = grid.indexOf('P') === b ? grid.lastIndexOf('P') : grid.indexOf('P')
          check(path[++j] === other)
        }
      }
      if (grid[path.at(-1)!] !== 'H') return 0
      check([...grid].every((c, j) => !'dtl123'.includes(c) || path.includes(j)))
      return (
        1 +
        Number(!helped) +
        Number(path.length - Number(path.includes(grid.indexOf('P'))) === digit(level[0]))
      )
    }
    const now = score(row.run),
      best = row.best === null ? 0 : score(row.best)
    check((row.best === null || best > 0) && now <= best)
  })
  check(integer(p.pin, blooms, -1))
  return blooms
}

type Attempt = { helped: boolean; moves: number[][] }
export type Nursery = Section & {
  free: boolean
  target: number
  result: number
  pair: number[]
  contracts: (Board<Attempt> | null)[]
  formulas: { task: number; path: number[][] }[]
}
const sample = (n: number) => integer(n, 24)
const gene = [24, 6, 1]
function cross(pair: number[], pool?: number[]) {
  check(size(pair, 3))
  const [a, b, k] = pair
  check(sample(a) && sample(b) && a !== b && integer(k, 3))
  if (pool) check(pool.includes(a) && pool.includes(b))
  return (a & ~gene[k]) | (b & gene[k])
}
const family = ([a, b]: number[]) => Math.min(a, b) * 24 + Math.max(a, b)

// Each task encodes rule flags, axis offset, par length, seeds and goals.
// The nursery stores move lists rather than claiming rewards with counters.
function breeding(i: number, moves: number[][]) {
  const [code, target] = nursery.tasks[i].split('.')
  const [flags, offset, par, ...pool] = numbers(code),
    goals = numbers(target)
  const done = () => goals.every((x) => pool.includes(x))
  check(Array.isArray(moves) && moves.length <= 24 - pool.length)
  for (const [j, pair] of moves.entries()) {
    const id = cross(pair, pool),
      [a, b, k] = pair
    check(!done() && !pool.includes(id))
    if (flags & 1) check(gene.filter((mask) => (mask & a) === (mask & b)).length === 1)
    if (flags & 2 && j) check(a === pool.at(-1) || b === pool.at(-1))
    if (flags & 4) check(k === (offset + j) % 3)
    pool.push(id)
  }
  return { pool, score: done() ? 1 + Number(moves.length === par) : 0 }
}

export function greenhouse(p: Nursery, blooms: number) {
  check(
    bool(p.free) &&
      (p.target === -1 || sample(p.target)) &&
      Array.isArray(p.formulas) &&
      p.formulas.length <= 48,
  )
  const scores: number[] = []
  const complete = chapters(
    p,
    p.contracts,
    nursery.tasks.length,
    nursery,
    (row, i) => {
      const score = (r: Attempt) => {
        check(bool(r.helped))
        const won = breeding(i, r.moves).score
        return won ? won + Number(!r.helped) : 0
      }
      const best = row.best === null ? 0 : score(row.best)
      check((row.best === null || best > 0) && score(row.run) <= best)
      scores[i] = best
    },
    true,
  )
  const recipes = Array.from({ length: 24 }, () => new Set<number>())
  const known = [...nursery.seeds, ...nursery.garden.slice(0, blooms)]
  const recorded = (pair: number[]) => {
    const ways = recipes[cross(pair)]
    return ways.size === 2 || ways.has(family(pair))
  }
  for (const { task, path } of p.formulas) {
    check(Array.isArray(path) && path.length)
    const pair = path.at(-1)!,
      id = cross(pair, task === -1 ? known : undefined)
    if (task === -1) check(path.length === 1 && !pair.slice(0, 2).includes(id))
    else {
      check(integer(task, p.contracts.length) && p.contracts[task])
      check(scores[task] >= breeding(task, path).score && path.slice(0, -1).every(recorded))
    }
    check(recipes[id].size < 2 && !recipes[id].has(family(pair)))
    recipes[id].add(family(pair))
    if (!known.includes(id)) known.push(id)
  }
  for (const row of p.contracts)
    if (row) check(row.run.moves.every(recorded) && (!row.best || row.best.moves.every(recorded)))
  const now = p.contracts[p.index]!.run,
    state = breeding(p.index, now.moves)
  const result = cross(p.pair, p.free ? known : state.pool)
  if (p.result === -1) check(p.free || !state.score)
  else {
    check(p.result === result && known.includes(result))
    if (p.free) check(!p.pair.slice(0, 2).includes(result) && recorded(p.pair))
    else check(now.moves.at(-1)?.every((v, k) => p.pair[k] === v))
  }
  return { complete, known }
}
