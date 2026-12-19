import config from '../BALANCE.json'

export const festivalRules = config.festival
export const nine = Array.from({ length: 9 }, (_, i) => i)
export const indexIn = (n: number, length: number) => Number.isInteger(n) && n >= 0 && n < length
const x = (i: number) => i % 3
const y = (i: number) => Math.floor(i / 3)
export const beside = (a: number, b: number) => Math.abs(x(a) - x(b)) + Math.abs(y(a) - y(b)) === 1
export const line = (n: number) => nine.filter((i) => (n < 3 ? y(i) === n : x(i) === n - 3))
type Puzzle = {
  board: number[]
  goal: number[]
  done: boolean
  hint: number
  back: number
  order: number[]
  moves: number
  available: number[]
}
export type Rehearsal = { seed: number; steps: number[] }

const paths: number[][] = []
function extend(path: number[]) {
  if (path.length === 9) {
    paths.push(path)
    return
  }
  for (const i of nine)
    if (!path.includes(i) && (!path.length || beside(path.at(-1)!, i))) extend([...path, i])
}
extend([])

function parade(act: number, seed: number, steps: number[]): Puzzle {
  const preset = paths[(seed + act * 13) % paths.length]
  const checkpoints = [
    [0, 8],
    [0, 4, 8],
    [0, 2, 5, 8],
  ][act].map((i) => preset[i])
  function options(route: number[]) {
    const left = checkpoints.filter((i) => !route.includes(i))
    return nine.filter(
      (i) =>
        !route.includes(i) &&
        (!route.length ? i === left[0] : beside(i, route.at(-1)!)) &&
        (!left.includes(i) || i === left[0]) &&
        (i !== checkpoints.at(-1) || route.length === 8),
    )
  }
  const taken: number[] = []
  for (const i of steps) {
    if (!options(taken).includes(i)) throw Error('Invalid parade step')
    taken.push(i)
  }
  const plans = paths.filter(
    (a) =>
      a[0] === preset[0] &&
      a.at(-1) === preset.at(-1) &&
      checkpoints.every((i, j) => !j || a.indexOf(i) > a.indexOf(checkpoints[j - 1])),
  )
  let prefix = steps.length
  while (!plans.some((a) => steps.slice(0, prefix).every((v, k) => a[k] === v))) prefix--
  const match = plans.find((a) => steps.slice(0, prefix).every((v, k) => a[k] === v))!
  return {
    board: nine.map((i) => steps.indexOf(i)),
    goal: nine.map((i) => checkpoints.indexOf(i)),
    done: prefix === 9,
    hint: match[prefix] ?? -1,
    back: steps.length - prefix,
    order: match.slice(),
    moves: 9 - prefix,
    available: options(steps),
  }
}
function rotate(a: number[], n: number, step: number) {
  const group = line(n)
  const b = a.slice()
  for (let j = 0; j < 3; j++) b[group[(j + step + 3) % 3]] = a[group[j]]
  return b
}
export function ripple(act: number, k: number) {
  return nine.filter((i) => {
    const dx = Math.abs(x(i) - x(k)),
      dy = Math.abs(y(i) - y(k))
    return act === 0 ? dx + dy <= 1 : act === 1 ? dx === dy && dx <= 1 : dx <= 1 && dy <= 1
  })
}
const invert = (a: number[], act: number, k: number) => {
  const cells = ripple(act, k)
  return a.map((v, i) => (cells.includes(i) ? 1 - v : v))
}
type Search = { goal: number[]; routes: Map<string, number[]>; starts: number[][] }
const cache = new Map<number, Search>()
// Reversing each legal move from the goal gives minimum distances and
// a constructive hint for every reachable arrangement, including detours.
function graph(program: number, act: number) {
  const key = program * 3 + act
  const prev = cache.get(key)
  if (prev) return prev
  const boats = program === 1
  const goal = boats
    ? nine.map((i) => (act === 0 ? y(i) : act === 1 ? x(i) : (x(i) + y(i)) % 3))
    : nine.map(() => 1)
  const routes = new Map<string, number[]>([[goal.join(''), []]])
  const queue = [goal]
  for (const board of queue) {
    const suffix = routes.get(board.join(''))!
    for (let j = 0; j < (boats ? 6 : 9); j++) {
      const next = boats ? rotate(board, j, -1) : invert(board, act, j)
      const id = next.join('')
      if (routes.has(id)) continue
      routes.set(id, [j, ...suffix])
      queue.push(next)
    }
  }
  const target = Math.min(
    (boats ? festivalRules.regattaSteps : festivalRules.ballSteps)[act],
    routes.get(queue.at(-1)!.join(''))!.length,
  )
  const starts = queue.filter((a) => routes.get(a.join(''))!.length === target)
  const entry = { goal, starts, routes }
  cache.set(key, entry)
  return entry
}
export function rehearse(program: number, act: number, { seed, steps }: Rehearsal): Puzzle {
  if (
    !indexIn(program, 3) ||
    !indexIn(act, 3) ||
    !indexIn(seed, 256) ||
    !Array.isArray(steps) ||
    steps.length > festivalRules.history
  )
    throw Error('Invalid rehearsal')
  if (program === 0) return parade(act, seed, steps)
  const { goal, starts, routes } = graph(program, act)
  let board = starts[seed % starts.length]
  const limit = program === 1 ? 6 : 9
  const touched: number[] = []
  let recoverable = 0
  for (const [j, n] of steps.entries()) {
    if (!indexIn(n, limit) || !routes.get(board.join(''))?.length) throw Error('Invalid rehearsal move')
    board = program === 1 ? rotate(board, n, 1) : invert(board, act, n)
    if (j + 1 + routes.get(board.join(''))!.length <= festivalRules.history) recoverable = j + 1
    touched.push(...(program === 1 ? line(n) : [n]))
  }
  const path = routes.get(board.join(''))!
  const order = Array.from(new Set([...touched, ...nine]))
  const back = steps.length - recoverable
  return {
    board: board.slice(),
    goal: goal.slice(),
    done: !path.length,
    hint: path[0] ?? -1,
    back,
    order,
    moves: path.length,
    available: path.length && steps.length < festivalRules.history ? nine.slice(0, limit) : [],
  }
}
