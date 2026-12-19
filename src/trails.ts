import { balance } from './shop'
import pack from './trails.json' with { type: 'json' }
import type { TrailLevel } from './trail-types'

export const levels: readonly TrailLevel[] = pack
export const rules = balance.trails
const { chapterSize, choices, toBloom, goldStars } = rules
export const chapters = levels.length / chapterSize
export const chapterOf = (index: number) => Math.floor(index / chapterSize)
export const flower = (cell: string) => 'dtl123'.includes(cell)
const count = (level: TrailLevel) => [...level.cells].filter(flower).length
const start = (level: TrailLevel) => level.cells.indexOf('S')
const empty = (level: TrailLevel) => ({ path: [start(level)], helped: false })
type Route = ReturnType<typeof empty>
type Board = { run: Route; best: Route | null }
type SavedTrails = { active: boolean; index: number; pin: number; boards: (Board | null)[] }
export type Move =
  'back' | 'step' | 'flower' | 'portal' | 'finish' | 'far' | 'stone' | 'wind' | 'order' | 'early' | 'stay'
const copy = (run: Route) => ({ path: run.path.slice(), helped: run.helped })
const last = (path: number[]) => path[path.length - 1]
const complete = (level: TrailLevel, path: number[]) => level.cells[last(path)] === 'H'
export function distance(level: TrailLevel, path: number[]) {
  // A pair of portal indices is one decision.
  return path.length - 1 - Number(path.includes(level.cells.indexOf('P')))
}
const score = (level: TrailLevel, run: Route) =>
  1 + Number(!run.helped) + Number(distance(level, run.path) === distance(level, level.solution))

function check(valid: unknown): asserts valid {
  if (!valid) throw Error('Invalid garden route')
}
function neighbour(level: TrailLevel, at: number, direction: number) {
  const n = level.size
  if ((direction === 1 && at % n === n - 1) || (direction === 3 && at % n === 0)) return -1
  const to = at + [-n, 1, n, -1][direction]
  return to >= 0 && to < level.cells.length ? to : -1
}

// This is the single forward transition used by input, hints and save replay.
// On success it appends exactly one move, including a forced portal exit.
function extend(level: TrailLevel, path: number[], to: number): Move {
  const { cells } = level
  if (!Number.isInteger(to) || !cells[to] || complete(level, path)) return 'far'
  const here = last(path)
  if (path.includes(to)) return 'stay'
  if (
    Math.abs((to % level.size) - (here % level.size)) +
      Math.abs(Math.floor(to / level.size) - Math.floor(here / level.size)) !==
    1
  )
    return 'far'
  const wind = '^>v<'.indexOf(cells[here])
  if (wind >= 0 && neighbour(level, here, wind) !== to) return 'wind'
  const tile = cells[to]
  if (tile === '#') return 'stone'
  if ((tile === '2' || tile === '3') && !path.includes(cells.indexOf(String(Number(tile) - 1))))
    return 'order'
  if (tile === 'H' && path.filter((i) => flower(cells[i])).length !== count(level)) return 'early'
  path.push(to)
  if (tile === 'P') {
    const a = cells.indexOf('P')
    path.push(to === a ? cells.lastIndexOf('P') : a)
    return 'portal'
  }
  return tile === 'H' ? 'finish' : flower(tile) ? 'flower' : 'step'
}

function previous(level: TrailLevel, path: number[]) {
  return path.length - (level.cells[last(path)] === 'P' ? 2 : 1)
}

// Try to keep the player's actual detour, even if it can't earn the shortest-path star.
// If no continuation works, highlight the latest viable undo point.
function advice(level: TrailLevel, original: number[]) {
  const path = original.slice()
  let target = -1,
    shortest = Infinity
  function visit(moves: number, first: number) {
    if (moves >= shortest) return
    if (complete(level, path)) {
      shortest = moves
      target = first
      return
    }
    const length = path.length
    for (let d = 0; d < 4; d++) {
      const to = neighbour(level, last(path), d)
      if (to < 0) continue
      extend(level, path, to)
      if (path.length > length) visit(moves + 1, first < 0 ? to : first)
      path.length = length
    }
  }
  while (path.length > 1) {
    if (path.every((n, i) => level.solution[i] === n)) target = level.solution[path.length]
    else visit(0, -1)
    if (target >= 0) return path.length === original.length ? target : last(path)
    path.length = previous(level, path)
  }
  return original.length === 1 ? level.solution[1] : start(level)
}

function validate(level: TrailLevel, run: Route) {
  check(
    run &&
      typeof run.helped === 'boolean' &&
      Array.isArray(run.path) &&
      run.path.length > 0 &&
      run.path.length <= level.cells.length,
  )
  const path = [start(level)]
  check(run.path[0] === path[0])
  while (path.length < run.path.length) {
    const from = path.length
    extend(level, path, run.path[from])
    check(path.length > from && path.length <= run.path.length && last(path) === run.path[path.length - 1])
  }
  return copy(run)
}

export class Trails {
  active = true
  index = 0
  pin = -1
  private boards: (Board | null)[] = levels.map(() => null)
  constructor() {
    this.select(0)
  }
  get level() {
    return levels[this.index]
  }
  get chapter() {
    return chapterOf(this.index)
  }
  get run() {
    return this.boards[this.index]!.run
  }
  get path() {
    return this.run.path
  }
  get tile() {
    return last(this.path)
  }
  get won() {
    return complete(this.level, this.path)
  }
  get stars() {
    return this.won ? score(this.level, this.run) : 0
  }
  get steps() {
    return distance(this.level, this.path)
  }
  get par() {
    return distance(this.level, this.level.solution)
  }
  get total() {
    return count(this.level)
  }
  get collected() {
    return this.path.filter((i) => flower(this.level.cells[i])).length
  }
  get stuck() {
    if (this.won) return false
    for (let d = 0; d < 4; d++) {
      const probe = this.path.slice()
      extend(this.level, probe, this.adjacent(d))
      if (probe.length > this.path.length) return false
    }
    return true
  }
  get cleared() {
    return this.boards.filter((b) => b?.best).length
  }
  get blooms() {
    let n = 0
    while (n < chapters && this.wins(n) >= toBloom) n++
    return n
  }
  best(i: number) {
    const record = this.boards[i]?.best
    return record ? score(levels[i], record) : 0
  }
  unfinished(i: number) {
    const run = this.boards[i]?.run
    return !!run && run.path.length > 1 && !complete(levels[i], run.path)
  }
  wins(c: number) {
    return this.boards.slice(c * chapterSize, (c + 1) * chapterSize).filter((b) => b?.best).length
  }
  points(c: number) {
    let n = 0
    for (let i = c * chapterSize; i < (c + 1) * chapterSize; i++) n += this.best(i)
    return n
  }
  gold(c: number) {
    return c >= 0 && c < chapters && this.points(c) >= goldStars
  }
  equip(c: number) {
    if (!Number.isInteger(c) || c < -1 || c >= this.blooms) return false
    this.pin = c
    return true
  }
  unlocked(i: number) {
    if (!Number.isInteger(i) || !levels[i]) return false
    const c = chapterOf(i)
    if (c > this.blooms) return false
    const first = c * chapterSize
    return i - first < this.wins(c) + choices
  }
  select(i: number) {
    if (!this.unlocked(i)) return false
    this.index = i
    this.boards[i] ??= { run: empty(this.level), best: null }
    return true
  }
  restart() {
    this.boards[this.index]!.run = empty(this.level)
  }
  next() {
    const c = this.chapter
    if (this.wins(c) >= toBloom && c + 1 < chapters && !this.best((c + 1) * chapterSize))
      return (c + 1) * chapterSize
    for (let j = 1; j <= chapterSize; j++) {
      const i = c * chapterSize + ((this.index + j) % chapterSize)
      if (this.unlocked(i) && !this.best(i)) return i
    }
    return levels.findIndex((_, i) => this.unlocked(i) && !this.best(i))
  }
  adjacent(direction: number) {
    return neighbour(this.level, this.tile, direction)
  }
  undo() {
    if (this.path.length <= 1 || this.won) return false
    this.path.length = previous(this.level, this.path)
    return true
  }
  hint() {
    if (this.won) return -1
    this.run.helped = true
    return advice(this.level, this.path)
  }
  move(to: number): Move {
    if (this.won || this.tile === to) return 'stay'
    const at = this.path.indexOf(to)
    if (at >= 0) {
      // Either end refers to the same committed jump. Never leave a half-portal.
      const end = at + 1 + Number(this.level.cells[to] === 'P' && this.level.cells[this.path[at + 1]] === 'P')
      if (end === this.path.length) return 'stay'
      this.path.length = end
      return 'back'
    }
    const result = extend(this.level, this.path, to)
    if (result === 'finish' && this.stars > this.best(this.index)) {
      const before = this.blooms
      this.boards[this.index]!.best = copy(this.run)
      if (this.blooms > before) this.equip(this.chapter)
    }
    return result
  }
  snapshot(): SavedTrails {
    return {
      active: this.active,
      index: this.index,
      pin: this.pin,
      boards: this.boards.map((b) => b && { run: copy(b.run), best: b.best && copy(b.best) }),
    }
  }
  static restore(raw: SavedTrails) {
    check(
      raw &&
        typeof raw.active === 'boolean' &&
        Array.isArray(raw.boards) &&
        raw.boards.length === levels.length,
    )
    const result = new Trails()
    result.active = raw.active
    result.boards.fill(null)
    for (const [i, b] of raw.boards.entries()) {
      if (b === null) continue
      // An earlier set of skipped boards can be filled later. Validate the
      // number of wins required for each slot in ascending order.
      check(b && result.unlocked(i))
      const run = validate(levels[i], b.run)
      const best = b.best === null ? null : validate(levels[i], b.best)
      if (best) check(complete(levels[i], best.path))
      if (complete(levels[i], run.path)) check(best && score(levels[i], best) >= score(levels[i], run))
      result.boards[i] = { run, best }
    }
    check(
      result.boards[0] &&
        Number.isInteger(raw.index) &&
        result.boards[raw.index] &&
        result.select(raw.index) &&
        result.equip(raw.pin),
    )
    return result
  }
}
