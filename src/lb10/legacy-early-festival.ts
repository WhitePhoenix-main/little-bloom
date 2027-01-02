import data from './legacy-early-data.json'
import { check, integer, size, unique } from './legacy-early-checks'
import { workshop, type Prop } from './legacy-early-craft'
import { exhibit, type Entry, type Support } from './legacy-early-journey'

const { festival } = data
type Act = { seed: number; steps: number[] }
type Stage = {
  accent: number
  signature: number
  grower: number
  courier: number
  entries: Entry[]
  acts: Act[]
  props: Prop[]
  layout: number[]
}
type Book = {
  play: Stage
  best: Stage | null
  work: Entry | null
  undo: number[][]
  revision?: { act: number; prop: Prop; puzzle: Act }
}
export type Festival = { active: boolean; program: number; mode: string; books: Book[] }

const nine = [0, 1, 2, 3, 4, 5, 6, 7, 8]
const x = (n: number) => n % 3,
  y = (n: number) => Math.floor(n / 3)
const dx = (a: number, b: number) => Math.abs(x(a) - x(b)),
  dy = (a: number, b: number) => Math.abs(y(a) - y(b))
const beside = (a: number, b: number) => dx(a, b) + dy(a, b) === 1
function transform(board: number[], kind: number, act: number, k: number, back = false) {
  if (kind === 1) {
    const row = nine.filter((i) => (k < 3 ? y(i) === k : x(i) === k - 3)),
      out = board.slice()
    row.forEach((v, j) => (out[row[(j + (back ? 2 : 1)) % 3]] = board[v]))
    return out
  }
  return board.map((v, i) => {
    const a = dx(i, k),
      b = dy(i, k)
    return (act === 0 ? a + b <= 1 : act === 1 ? a === b && a <= 1 : a <= 1 && b <= 1) ? 1 - v : v
  })
}
// Derive the same seeded start position as the old rehearsal without
// shipping the old hint search, stage renderer or timing loop.
const puzzles = new Map<number, { goal: string; starts: number[][] }>()
function positions(kind: number, act: number) {
  const key = kind * 3 + act
  if (!puzzles.has(key)) {
    const initial = nine.map((i) =>
      kind === 2 ? 1 : act === 0 ? y(i) : act === 1 ? x(i) : (x(i) + y(i)) % 3,
    )
    const goal = initial.join(''),
      seen = new Set([goal])
    let starts = [initial]
    for (let d = 0; d < 2 + act * 2; d++) {
      const rows: number[][] = []
      for (const row of starts)
        for (let k = 0; k < (kind === 1 ? 6 : 9); k++) {
          const next = transform(row, kind, act, k, true),
            id = next.join('')
          if (!seen.has(id)) {
            seen.add(id)
            rows.push(next)
          }
        }
      if (!rows.length) break
      starts = rows
    }
    puzzles.set(key, { goal, starts })
  }
  return puzzles.get(key)!
}
const parades: number[][] = []
function extend(path: number[]) {
  if (path.length === 9) parades.push(path)
  else
    for (const i of nine)
      if (!path.includes(i) && (!path.length || beside(path.at(-1)!, i))) extend([...path, i])
}
function finished(p: number, act: number, { steps, seed }: Act) {
  check(integer(seed, 256) && Array.isArray(steps) && steps.length <= festival.history)
  if (!p) {
    if (!parades.length) extend([])
    const pattern = parades[(seed + act * 13) % parades.length]
    const targets = [
      [0, 8],
      [0, 4, 8],
      [0, 2, 5, 8],
    ][act].map((k) => pattern[k])
    check(unique(steps))
    let next = 0
    for (const [j, i] of steps.entries()) {
      check(integer(i, 9) && (j ? beside(steps[j - 1], i) : i === targets[0]))
      if (targets.includes(i)) check(i === targets[next++] && (next < targets.length || j === 8))
    }
    return steps.length === 9
  }
  const { goal, starts } = positions(p, act)
  let board = starts[seed % starts.length]
  for (const k of steps) {
    check(integer(k, p === 1 ? 6 : 9) && board.join('') !== goal)
    board = transform(board, p, act, k)
  }
  return board.join('') === goal
}
function layout(cells: number[], count: number) {
  check(size(cells, 9) && cells.every((i) => integer(i, count, -1)))
  const filled = cells.filter((i) => i >= 0)
  check(unique(filled) && filled.length === count)
}
function performance(s: Stage, p: number, support: Support) {
  check(integer(s.accent, 3) && [s.signature, s.grower, s.courier].every((n) => integer(n, 2)))
  check(Array.isArray(s.entries) && s.entries.length <= 9)
  const entries = s.entries.map((e, j) => exhibit(e, p, j, support)),
    n = entries.length
  check(
    unique(entries.map((e) => e.flower)) && size(s.acts, Math.floor(n / 3)) && size(s.props, s.acts.length),
  )
  layout(s.layout, n)
  let ready = false
  for (const [j, prop] of s.props.entries()) {
    workshop(prop, p, j)
    const end = n === (j + 1) * 3
    check(prop.built || (end && !s.acts[j].steps.length))
    ready = finished(p, j, s.acts[j])
    check(ready || end)
  }
  return { entries, ready, complete: n === 9 && ready }
}
export function shows(s: Festival, support: Support) {
  check(integer(s.program, 3) && ['plan', 'show', 'credits', 'album'].includes(s.mode) && size(s.books, 3))
  let count = 0
  for (const [p, page] of s.books.entries()) {
    const current = performance(page.play, p, support)
    if (page.best !== null) {
      check(current.complete && performance(page.best, p, support).complete)
      count++
    }
    if (page.work !== null) {
      const n = page.work.task.round
      check(integer(n, 9) && n <= current.entries.length && (!page.play.acts.length || current.ready))
      exhibit(page.work, p, n, support, true)
      check(current.entries.every((e, j) => j === n || !page.work!.task.targets.includes(e.flower)))
    }
    check(Array.isArray(page.undo) && page.undo.length <= festival.history)
    page.undo.forEach((row) => layout(row, current.entries.length))
    if (page.revision !== undefined) {
      const { act, prop, puzzle } = page.revision
      check(page.best && !page.work && integer(act, 3))
      workshop(prop, p, act)
      const batch = current.entries.slice(3 * act, 3 * act + 3)
      check(batch.every((e, i) => e.cargo === prop.supplies[i]))
      const base = batch.reduce(
        (n, e) => (n * 31 + e.flower * 7 + e.cargo * 2 + e.port) % 256,
        support.invitation,
      )
      check(
        puzzle.seed === (base + (prop.built ? 71 * prop.choice : 0)) % 256 &&
          (prop.built || !puzzle.steps.length) &&
          !finished(p, act, puzzle),
      )
    }
  }
  check(s.mode === 'plan' || s.books[s.program].best)
  return count
}
