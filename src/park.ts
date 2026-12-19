import { parks, parkRules, seasonOf } from './park-levels'
import { empty, evaluate, fits, maps, isRoad, connects } from './park-rules'
import type { Feature, ParkFrame } from './park-types'

const { history, archiveLimit, seasonSize, choices } = parkRules
const valid = (i: number) => Number.isInteger(i) && i >= 0 && i < parks.length
const side = (b: number) => b === 0 || b === 1
function check(value: unknown): asserts value {
  if (!value) throw Error('Invalid park album')
}
const pack = (cells: Feature[]) =>
  cells.map((f) => String.fromCharCode(256 + f.kind * 12 + f.turn * 3 + f.style)).join('')
export function unpack(s: string): Feature[] {
  return Array.from(s, (ch) => {
    const n = ch.charCodeAt(0) - 256
    return { kind: Math.floor(n / 12), turn: Math.floor(n / 3) % 4, style: n % 3 }
  })
}
type Page = { design: string; best: string | null; earlier: string[]; later: string[] }
function createPage(i: number): Page {
  return { design: pack(parks[i].terrain.map(empty)), best: null, earlier: [], later: [] }
}
const rank = (k: number, board: string) => evaluate(Math.floor(k / 2), k % 2, unpack(board))
const key = (index: number, brief: number) => 2 * index + brief
export class SeasonPark {
  active = true
  index = 0
  brief = 0
  private pages: (Page | null)[] = Array(parks.length * 2).fill(null)
  private grades: number[] = this.pages.map(() => 0)
  private order: number[] = []
  private board: Feature[] = parks[0].terrain.map(empty)
  private analysis = evaluate(0, 0, this.board)
  changed = -1
  constructor() {
    this.select(0, 0)
  }
  get level() {
    return parks[this.index]
  }
  get request() {
    return this.level.briefs[this.brief]
  }
  get score() {
    return this.analysis
  }
  get frame(): ParkFrame {
    const { w, h, terrain } = this.level
    return {
      w,
      h,
      terrain,
      cells: this.board,
      index: this.index,
      season: seasonOf(this.index),
      connected: this.score.connected,
      changed: this.changed,
      showcase: false,
    }
  }
  cell(i: number) {
    return this.board[i]
  }
  get total() {
    return this.grades.reduce((a, b) => a + b, 0)
  }
  best(i: number, b?: number) {
    if (!valid(i)) return 0
    return b === undefined ? Math.max(this.grades[i * 2], this.grades[i * 2 + 1]) : this.grades[key(i, b)]
  }
  get solved() {
    return parks.filter((_, i) => this.best(i)).length
  }
  get designs() {
    return this.grades.filter(Boolean).length
  }
  wins(s: number) {
    return parks.filter((_, i) => seasonOf(i) === s && this.best(i)).length
  }
  get completed() {
    return Math.floor(this.solved / seasonSize)
  }
  available(i: number) {
    if (!valid(i)) return false
    const s = seasonOf(i)
    for (let n = 0; n < s; n++) if (this.wins(n) < seasonSize) return false
    return i % seasonSize < choices + this.wins(s)
  }
  next() {
    for (let j = 1; j <= parks.length; j++) {
      const i = (this.index + j) % parks.length
      if (!this.best(i) && this.available(i)) return i
    }
    return -1
  }
  get id() {
    return key(this.index, this.brief)
  }
  private get page() {
    return this.pages[this.id]!
  }
  get canUndo() {
    return this.page.earlier.length > 0
  }
  get canRedo() {
    return this.page.later.length > 0
  }
  get canRecall() {
    return !!this.page.best && this.page.design !== this.page.best
  }
  get canCopy() {
    return this.pages[this.id ^ 1]?.design != null && this.pages[this.id ^ 1]?.design !== this.page.design
  }
  get hasWork() {
    return this.board.some((f) => f.kind)
  }
  get saved() {
    return this.page.design === this.page.best
  }
  private show(board: string, changed = -1) {
    this.page.design = board
    this.board = unpack(board)
    this.analysis = evaluate(this.index, this.brief, this.board)
    this.changed = changed
  }
  select(index: number, brief = 0) {
    if (!this.available(index) || !side(brief)) return false
    this.index = index
    this.brief = brief
    this.pages[this.id] ??= createPage(index)
    this.show(this.page.design)
    return true
  }
  private change(board: string, changed = -1) {
    if (board === this.page.design) return false
    const { earlier, later } = this.page
    earlier.push(this.page.design)
    if (earlier.length > history) earlier.shift()
    later.length = 0
    this.order = this.order.filter((k) => k !== this.id)
    this.order.push(this.id)
    // Limit the full journal as well as each project. Keep the saved park
    // and its best design even when evicting old undo entries.
    let count = this.pages.reduce((n, p) => (p ? n + p.earlier.length + p.later.length : n), 0)
    while (count > archiveLimit) {
      const old = this.pages[this.order[0]]!
      if (old.earlier.length) old.earlier.shift()
      else old.later.shift()
      if (!old.earlier.length && !old.later.length) this.order.shift()
      count--
    }
    this.show(board, changed)
    return true
  }
  edit(i: number, kind: number, turn = 0, style = 0) {
    const f = { kind, turn, style }
    if (!fits(this.index, i, f)) return false
    const board = this.board.slice()
    board[i] = f
    return this.change(pack(board), i)
  }
  stroke(indices: number[], kind: number, turn = 0, style = 0) {
    const board = this.board.slice()
    let changed = -1
    for (const [step, i] of indices.entries()) {
      let f = { kind, turn, style }
      if (kind === 1 && this.level.terrain[i] === '~') {
        // A road gesture may cross a river. Prefer two solid banks,
        // using the incoming direction for wider stretches.
        const n = indices[step - 1] ?? indices[step + 1]
        const heading = maps[this.index].side[i].indexOf(n)
        const axis = heading < 0 ? turn : heading % 2
        f = { kind: 8, turn: this.orient(i, 8, axis), style }
      }
      if (!fits(this.index, i, f)) return false
      board[i] = f
      changed = i
    }
    return this.change(pack(board), changed)
  }
  move(from: number, to: number) {
    const a = this.board[from],
      b = this.board[to]
    if (!a?.kind || !fits(this.index, to, a) || !fits(this.index, from, b)) return false
    const board = this.board.slice()
    board[from] = b
    board[to] = a
    return this.change(pack(board), to)
  }
  rotate(i: number) {
    const f = this.cell(i)
    return !!f?.kind && this.edit(i, f.kind, (f.turn + 1) % 4, f.style)
  }
  orient(i: number, kind: number, turn: number) {
    const sides = maps[this.index].side[i]
    if (!sides || (kind !== 8 && kind !== 4 && kind !== 7)) return turn
    const { terrain } = this.level
    const { connected } = this.score
    const usable = (d: number) => {
      const n = sides[d]
      return (
        n >= 0 &&
        (connected[n] || isRoad(this.board[n].kind) || terrain[n] === 'G') &&
        connects({ kind, turn: d, style: 0 }, this.board[n], d)
      )
    }
    if (kind === 8) {
      // Another bridge may run beside this crossing. Prefer actual banks.
      const bank = (d: number) => [sides[d], sides[d + 2]].every((n) => ['.', 'S', 'G'].includes(terrain[n]))
      if (bank(0) !== bank(1)) return bank(0) ? 0 : 1
      const reach = (d: number) => Number(usable(d)) + Number(usable(d + 2))
      const delta = reach(1) - reach(0)
      return delta === 0 ? turn : delta > 0 ? 1 : 0
    }
    let fallback: number | undefined
    for (let k = 0; k < 4; k++) {
      const d = (turn + k) % 4
      if (!usable(d)) continue
      if (connected[sides[d]]) return d
      fallback ??= d
    }
    return fallback ?? turn
  }
  undo() {
    if (!this.canUndo) return false
    this.page.later.push(this.page.design)
    this.show(this.page.earlier.pop()!)
    return true
  }
  redo() {
    if (!this.canRedo) return false
    this.page.earlier.push(this.page.design)
    this.show(this.page.later.pop()!)
    return true
  }
  restart() {
    return this.change(createPage(this.index).design)
  }
  copy() {
    return this.canCopy && this.change(this.pages[this.id ^ 1]!.design)
  }
  recall() {
    return this.canRecall && this.change(this.page.best!)
  }
  open() {
    if (!this.score.ready) return false
    const old = this.page.best ? rank(this.id, this.page.best) : null
    if (
      !old ||
      this.score.stars > old.stars ||
      (this.score.stars === old.stars && this.score.cost <= old.cost)
    ) {
      this.page.best = this.page.design
      this.grades[this.id] = this.score.stars
    }
    return true
  }
  // A shortest walking route to each exit, avoiding illegal turns on bridges.
  walkPaths() {
    const { prev, connected } = this.score
    const destinations = this.level.exits.filter((i) => connected[i])
    if (!destinations.length) {
      const open = this.board.flatMap((f, i) => (isRoad(f.kind) && connected[i] ? [i] : []))
      if (open.length) destinations.push(open[open.length - 1])
    }
    return destinations.map((i) => {
      const route = [i]
      while (prev[i] !== -1) {
        route.push(prev[i])
        i = prev[i]
      }
      return route.reverse()
    })
  }
  snapshot() {
    return structuredClone({
      active: this.active,
      index: this.index,
      brief: this.brief,
      pages: this.pages,
      order: this.order,
    })
  }
  static restore(raw: unknown) {
    const data = raw as ReturnType<SeasonPark['snapshot']>
    check(data && typeof data.active === 'boolean' && valid(data.index) && side(data.brief))
    const game = new SeasonPark()
    game.active = data.active
    check(Array.isArray(data.pages) && data.pages.length === game.pages.length)
    check(
      Array.isArray(data.order) &&
        data.order.length <= game.pages.length &&
        new Set(data.order).size === data.order.length,
    )
    game.order = Array.from(data.order)
    check(game.order.every((k) => Number.isInteger(k) && k >= 0 && k < game.pages.length))
    let count = 0
    for (const [k, p] of data.pages.entries()) {
      if (p === null) {
        check(!game.order.includes(k))
        game.pages[k] = null
        continue
      }
      const index = Math.floor(k / 2)
      const validDesign = (s: string) =>
        typeof s === 'string' &&
        s.length === parks[index].terrain.length &&
        unpack(s).every((f, i) => fits(index, i, f))
      check(p && validDesign(p.design) && Array.isArray(p.earlier) && Array.isArray(p.later))
      const n = p.earlier.length + p.later.length
      count += n
      check(n <= history && count <= archiveLimit && game.order.includes(k) === n > 0)
      check(Array.from(p.earlier).every(validDesign) && Array.from(p.later).every(validDesign))
      if (p.best !== null) {
        check(validDesign(p.best))
        game.grades[k] = rank(k, p.best).stars
        check(game.grades[k] > 0)
      }
      game.pages[k] = { design: p.design, best: p.best, earlier: p.earlier.slice(), later: p.later.slice() }
    }
    // An unlocked level may be completed out of order. Its own win cannot
    // pay for unlocking itself or a later chapter.
    for (let i = 0, won = 0; i < parks.length; i++) {
      if (i % seasonSize === 0) won = 0
      if (game.pages[i * 2] || game.pages[i * 2 + 1])
        check(i % seasonSize < choices + won && game.available(i))
      if (game.best(i)) won++
    }
    check(game.pages[key(data.index, data.brief)] && game.select(data.index, data.brief))
    return game
  }
}
