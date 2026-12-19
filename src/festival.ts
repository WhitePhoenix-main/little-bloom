import config from '../BALANCE.json'
import type { Exhibit, FestivalFrame, FestivalTask, Shipment } from './festival-types'
import { genes, sample } from './nursery'
import { grow } from './festival-grow-logic'
import { voyage } from './festival-voyage-rules'
import { commission, workshop, type Commission } from './festival-studio'
import { nine, indexIn, rehearse, festivalRules as rules, type Rehearsal } from './festival-acts'

export type Legacy = Pick<FestivalTask, 'known' | 'blooms' | 'terraces' | 'islands' | 'shops'> & {
  invitation: number
  parkB: number
}
type Entry = { task: FestivalTask; sow: number[]; sail: number[] }
type Production = {
  entries: Entry[]
  acts: Rehearsal[]
  props: Commission[]
  layout: number[]
  accent: number
  signature: number
  grower: number
  courier: number
}
type Book = {
  play: Production
  best: Production | null
  work: Entry | null
  undo: number[][]
  revision?: { act: number; prop: Commission; puzzle: Rehearsal }
}
type Mode = 'plan' | 'show' | 'credits' | 'album'
const fresh = (legacy: Legacy): Book => ({
  play: {
    entries: [],
    acts: [],
    props: [],
    layout: nine.map(() => -1),
    accent: legacy.parkB % 3,
    signature: legacy.invitation,
    grower: legacy.invitation,
    courier: 0,
  },
  best: null,
  work: null,
  undo: [],
})
const assert = (x: unknown) => {
  if (!x) throw Error('Invalid festival')
}
const pair = (n: number) => indexIn(n, 2)
const motions = (a: number[], max: number) =>
  Array.isArray(a) && a.length <= max && Array.from(a).every((n) => Number.isSafeInteger(n) && n >= 0)
const different = (a: number[]) => new Set(a).size === a.length
function stageSeed(entries: Entry[], invitation: number, choice = 0) {
  const start = entries.reduce((s, e) => {
    const a = outcome(e)
    return (s * 31 + a.flower * 7 + a.decor * 2 + a.port) % 256
  }, invitation)
  return (start + 71 * choice) % 256
}
const cultivar = (program: number, index: number) => ([5, 7, 11][program] * index + [2, 13, 16][program]) % 24
// Two exclusive varieties per invitation, plus a shared reserve. Reworking
// an old exhibit can never make a later one impossible to finish.
function selection(program: number, round: number) {
  const pool = nine.slice(0, 6).map((i) => cultivar(program, 18 + ((i + round * 5) % 6)))
  return [cultivar(program, round), cultivar(program, round + 9), ...pool]
}
const delivered = new WeakMap<Entry, Exhibit>()
export function outcome(row: Entry): Exhibit {
  const cached = delivered.get(row)
  if (cached) return cached
  const crop = grow(row.task, row.sow)
  assert(crop.done && row.task.targets.includes(crop.flower))
  const result = voyage({ ...row.task, flower: crop.flower, gardenGold: crop.gold }, row.sail)
  assert(result.done && pair(result.port) && indexIn(result.decor, 3))
  const art = {
    flower: crop.flower,
    decor: result.decor,
    port: result.port,
    grower: row.task.grower,
    courier: row.task.courier,
    gardenGold: crop.gold,
    voyageGold: result.gold,
  }
  delivered.set(row, art)
  return art
}
export function arrangement(program: number, cells: (Exhibit | null)[], order: number[]) {
  const matches: number[][] = []
  if (program === 0) {
    for (let j = 1; j < order.length; j++) {
      const i = order[j - 1],
        k = order[j],
        a = cells[i],
        b = cells[k]
      if (a && b && genes(a.flower)[0] !== genes(b.flower)[0] && genes(a.flower)[1] !== genes(b.flower)[1])
        matches.push([i, k])
    }
  } else if (program === 1) {
    for (const base of [0, 3, 6]) {
      const row = cells.slice(base, base + 3)
      if (
        row.every(Boolean) &&
        different(row.map((f) => f!.decor)) &&
        new Set(row.map((f) => f!.port)).size === 2
      )
        matches.push([base, base + 1, base + 2])
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const a = cells[i],
        b = cells[8 - i]
      if (a && b && genes(a.flower)[1] === genes(b.flower)[1] && genes(a.flower)[2] !== genes(b.flower)[2])
        matches.push([i, 8 - i])
    }
  }
  return matches
}
const snake = [0, 1, 2, 5, 4, 3, 6, 7, 8]
function rating(p: number, show: Production) {
  const { layout, entries, acts } = show
  const cells = layout.map((n) => (n < 0 ? null : outcome(entries[n])))
  const last = acts.length === 3 ? rehearse(p, 2, acts[2]) : null
  const order = last?.done ? last.order : snake.slice()
  const medals = cells.reduce((n, f) => n + Number(!!f?.gardenGold) + Number(!!f?.voyageGold), 0)
  const matches = arrangement(p, cells, order)
  const stars =
    Number(last?.done ?? false) +
    Number(medals >= rules.medals) +
    Number(matches.length >= rules.arrangement[p])
  return { cells, order, medals, matches, stars, ready: !!last?.done }
}

function validEntry(raw: Entry, p: number, n: number, support: Legacy): Entry {
  const { task: t, sow, sail } = raw
  assert(t.program === p && t.round === n && pair(t.grower) && pair(t.courier))
  const pool = selection(p, n)
  assert(Array.isArray(t.targets) && t.targets.length >= 2 && t.targets.length <= 4 && different(t.targets))
  assert(
    t.targets[0] === pool[0] &&
      t.targets[1] === pool[1] &&
      Array.from(t.targets).every((v) => pool.includes(v)),
  )
  assert(
    Array.isArray(t.known) &&
      different(t.known) &&
      Array.from(t.known).every((v) => sample(v) && support.known.includes(v)),
  )
  for (const k of ['blooms', 'islands', 'terraces', 'shops'] as const)
    assert(Number.isInteger(t[k]) && indexIn(t[k] - 1, support[k]))
  assert(motions(sow, config.festivalGrow.history) && motions(sail, config.festivalVoyage.history))
  // Only retain recognised scalar fields and validated move lists.
  const task = {
    program: p,
    round: n,
    grower: t.grower,
    courier: t.courier,
    known: t.known.slice(),
    targets: t.targets.slice(),
    blooms: t.blooms,
    islands: t.islands,
    terraces: t.terraces,
    shops: t.shops,
  }
  const crop = grow(task, sow)
  if (crop.done) voyage({ ...task, flower: crop.flower, gardenGold: crop.gold }, sail)
  else assert(!sail.length)
  return { task, sow: sow.slice(), sail: sail.slice() }
}
function validLayout(layout: number[], count: number) {
  assert(
    Array.isArray(layout) &&
      layout.length === 9 &&
      Array.from(layout).every((i) => i === -1 || indexIn(i, count)),
  )
  const filled = layout.filter((i) => i >= 0)
  assert(different(filled) && filled.length === count)
  return layout.slice()
}
function restoreProduction(raw: Production, p: number, support: Legacy) {
  const { accent, signature, grower, courier } = raw
  assert(pair(grower) && pair(courier) && pair(signature) && indexIn(accent, 3))
  assert(Array.isArray(raw.entries) && raw.entries.length <= 9)
  const entries = Array.from(raw.entries, (e, n) => validEntry(e, p, n, support))
  assert(different(entries.map((e) => outcome(e).flower)))
  const len = entries.length
  assert(Array.isArray(raw.acts) && raw.acts.length === Math.floor(len / 3))
  assert(Array.isArray(raw.props) && raw.props.length === raw.acts.length)
  const props = Array.from(raw.props, (prop, act) => {
    workshop(p, act, prop)
    assert(prop.built || (len === (act + 1) * 3 && raw.acts[act].steps.length === 0))
    return { supplies: prop.supplies.slice(), choice: prop.choice, log: prop.log.slice(), built: prop.built }
  })
  const acts = Array.from(raw.acts, ({ seed, steps }, act) => {
    const q = rehearse(p, act, { seed, steps })
    assert(q.done || len === (act + 1) * 3)
    return { seed, steps: steps.slice() }
  })
  return { accent, signature, grower, courier, entries, acts, props, layout: validLayout(raw.layout, len) }
}
export class Festival {
  active = true
  program = 0
  mode: Mode = 'plan'
  private books: Book[]
  constructor(public support: Legacy) {
    this.books = [0, 1, 2].map(() => fresh(support))
  }
  private get page() {
    return this.books[this.program]
  }
  get play() {
    return this.page.play
  }
  get work() {
    return this.page.work
  }
  get count() {
    return this.play.entries.length
  }
  get performed() {
    return this.books.filter((b) => b.best).length
  }
  get total() {
    return this.books.reduce((n, _, i) => n + this.best(i), 0)
  }
  best(i: number) {
    const b = this.books[i]?.best
    return b ? rating(i, b).stars : 0
  }
  progress(i: number) {
    return this.books[i].play.entries.length
  }
  get presentation() {
    return this.mode === 'album' ? this.page.best! : this.play
  }
  get rating() {
    return rating(this.program, this.presentation)
  }
  frame(selected = -1): FestivalFrame {
    const { cells, stars, order } = this.rating
    const { grower, courier, accent, signature } = this.presentation
    return {
      cells,
      stars,
      order,
      program: this.program,
      grower,
      courier,
      accent,
      signature,
      selected,
      finale: this.mode !== 'plan',
      props: this.presentation.props.map((w) => (w.built ? w.choice : -1)),
    }
  }
  get act() {
    return this.page.revision?.act ?? this.play.acts.length - 1
  }
  get revising() {
    return !!this.page.revision
  }
  private get puzzle() {
    return this.page.revision?.puzzle ?? this.play.acts[this.act]
  }
  // Keep the entire old show playable until the replacement act is finished.
  revise(act: number) {
    if (this.mode !== 'plan' || !this.page.best || !this.ready || !indexIn(act, 3)) return false
    const batch = this.play.entries.slice(act * 3, act * 3 + 3)
    this.page.revision = {
      act,
      prop: commission(batch.map(outcome)),
      puzzle: {
        seed: stageSeed(batch, this.support.invitation),
        steps: [],
      },
    }
    return true
  }
  cancelRevision() {
    if (!this.revising || this.mode !== 'plan') return false
    delete this.page.revision
    return true
  }
  get rehearsal() {
    const a = this.puzzle
    return a ? rehearse(this.program, this.act, a) : null
  }
  get making() {
    return this.commission?.built === false
  }
  get commission() {
    return this.page.revision?.prop ?? this.play.props[this.act]
  }
  get studio() {
    return workshop(this.program, this.act, this.commission)
  }
  blueprint(choice: number) {
    if (!this.making || !indexIn(choice, 2)) return false
    this.commission.choice = choice
    this.commission.log = []
    return true
  }
  produce(n: number) {
    if (!this.making || this.commission.log.length >= rules.history) return false
    const log = [...this.commission.log, n]
    try {
      workshop(this.program, this.act, { ...this.commission, log })
    } catch {
      return false
    }
    this.commission.log = log
    return true
  }
  build() {
    if (!this.making || !this.studio.done) return false
    this.commission.built = true
    if (this.act === 2 && !this.revising) this.play.signature = this.commission.choice
    this.puzzle.seed = (this.puzzle.seed + 71 * this.commission.choice) % 256
    return true
  }
  get rehearsing() {
    return !this.making && this.rehearsal?.done === false
  }
  get ready() {
    return this.count === 9 && !this.making && !this.rehearsing && !this.work
  }
  get garden() {
    return this.work ? grow(this.work.task, this.work.sow) : null
  }
  get shipment(): Shipment | null {
    const b = this.garden
    return b?.done ? { ...this.work!.task, flower: b.flower, gardenGold: b.gold } : null
  }
  get delivery() {
    const t = this.shipment
    return t ? voyage(t, this.work!.sail) : null
  }
  choose(p: number) {
    if (!indexIn(p, 3)) return false
    this.program = p
    this.mode = 'plan'
    return true
  }
  crew(grower: number, courier: number) {
    if (!pair(grower) || !pair(courier) || this.mode !== 'plan' || this.work) return false
    Object.assign(this.play, { grower, courier })
    return true
  }
  dress(accent: number, signature: number) {
    if (!pair(signature) || !indexIn(accent, 3) || this.mode !== 'plan') return false
    Object.assign(this.play, { accent, signature })
    return true
  }
  targets(round = this.count) {
    const used = this.play.entries.flatMap((e, i) => (i === round ? [] : [outcome(e).flower]))
    return selection(this.program, round)
      .filter((id) => !used.includes(id))
      .slice(0, 4)
  }
  begin(round = this.count, shipAgain = false) {
    if (
      this.work ||
      this.making ||
      this.rehearsing ||
      this.mode !== 'plan' ||
      !indexIn(round, 9) ||
      round > this.count
    )
      return false
    const { grower, courier } = this.play
    if (shipAgain) {
      const old = this.play.entries[round]
      if (!old) return false
      const targets = this.targets(round)
      if (!targets.includes(old.sow[0])) targets[targets.length - 1] = old.sow[0]
      this.page.work = {
        task: { ...old.task, targets, courier, islands: this.support.islands, shops: this.support.shops },
        sow: old.sow.slice(),
        sail: [],
      }
      return true
    }
    const { known, blooms, terraces, islands, shops } = this.support
    const task = {
      program: this.program,
      round,
      grower,
      courier,
      targets: this.targets(round),
      known: known.slice(),
      blooms,
      terraces,
      islands,
      shops,
    }
    this.page.work = { task, sow: [], sail: [] }
    return true
  }
  abandon() {
    if (!this.work) return false
    this.page.work = null
    return true
  }
  cultivate(sow: number[]) {
    if (
      this.mode !== 'plan' ||
      !this.work ||
      this.work.sail.length ||
      !motions(sow, config.festivalGrow.history)
    )
      return false
    try {
      grow(this.work.task, sow)
    } catch {
      return false
    }
    this.work.sow = sow.slice()
    return true
  }
  transport(sail: number[]) {
    const task = this.shipment
    if (this.mode !== 'plan' || !task || !motions(sail, config.festivalVoyage.history)) return false
    try {
      voyage(task, sail)
    } catch {
      return false
    }
    this.work!.sail = sail.slice()
    return true
  }
  install(slot: number) {
    if (this.mode !== 'plan' || !this.work || !this.delivery?.done || !indexIn(slot, 9)) return false
    const { round } = this.work.task
    const { entries, layout, acts } = this.play
    const old = layout.indexOf(round)
    if (old === -1 && layout[slot] !== -1) return false
    const flower = this.garden!.flower
    if (entries.some((e, i) => i !== round && outcome(e).flower === flower)) return false
    if (old >= 0) layout[old] = layout[slot]
    layout[slot] = round
    entries[round] = this.work
    this.page.work = null
    this.page.undo = []
    if (old === -1 && entries.length % 3 === 0) {
      this.play.props.push(commission(entries.slice(-3).map(outcome)))
      const seed = stageSeed(entries.slice(-3), this.support.invitation)
      acts.push({ seed, steps: [] })
    }
    return true
  }
  swap(i: number, j: number) {
    const a = this.play.layout
    if (this.mode !== 'plan' || this.rehearsing || !indexIn(i, 9) || !indexIn(j, 9) || a[i] === a[j])
      return false
    this.page.undo.push(a.slice())
    if (this.page.undo.length > rules.history) this.page.undo.shift()
    ;[a[i], a[j]] = [a[j], a[i]]
    return true
  }
  get canUndo() {
    return this.making
      ? !!this.commission.log.length
      : this.rehearsing
        ? !!this.puzzle.steps.length
        : !!this.page.undo.length
  }
  undo() {
    if (!this.canUndo || this.mode !== 'plan') return false
    if (this.making) this.commission.log.pop()
    else if (this.rehearsing) this.puzzle.steps.pop()
    else this.play.layout = this.page.undo.pop()!
    return true
  }
  restart() {
    if (!this.rehearsing) return false
    this.puzzle.steps = []
    return true
  }
  step(n: number) {
    const puzzle = this.rehearsal
    if (this.making || !puzzle || puzzle.done || !puzzle.available.includes(n)) return false
    this.puzzle.steps.push(n)
    if (this.revising && this.rehearsal!.done) {
      this.play.acts[this.act] = this.puzzle
      this.play.props[this.act] = this.commission
      if (this.act === 2) this.play.signature = this.commission.choice
      delete this.page.revision
    }
    return true
  }
  premiere() {
    if (this.mode !== 'plan' || !this.ready) return false
    const old = this.page.best
    const now = this.rating
    const prior = old && rating(this.program, old)
    if (!prior || prior.stars < now.stars || (prior.stars === now.stars && prior.medals <= now.medals))
      this.page.best = structuredClone(this.play)
    this.mode = 'show'
    return true
  }
  replay() {
    if (!this.page.best) return false
    this.mode = 'album'
    return true
  }
  credits() {
    if (this.mode !== 'show' && this.mode !== 'album') return false
    this.mode = 'credits'
    return true
  }
  free() {
    this.mode = 'plan'
  }
  snapshot() {
    return structuredClone({ active: this.active, program: this.program, mode: this.mode, books: this.books })
  }
  static restore(raw: unknown, support: Legacy) {
    const s = raw as ReturnType<Festival['snapshot']>
    assert(
      typeof s.active === 'boolean' &&
        indexIn(s.program, 3) &&
        ['plan', 'show', 'credits', 'album'].includes(s.mode),
    )
    assert(Array.isArray(s.books) && s.books.length === 3)
    const f = new Festival(support)
    f.active = s.active
    f.program = s.program
    f.books = Array.from(s.books, (page, p) => {
      const play = restoreProduction(page.play, p, support)
      const best = page.best === null ? null : restoreProduction(page.best, p, support)
      if (best) assert(rating(p, best).ready && rating(p, play).ready)
      const work = page.work === null ? null : validEntry(page.work, p, page.work.task.round, support)
      if (work) {
        const n = work.task.round
        assert(indexIn(n, 9) && n <= play.entries.length)
        assert(!play.acts.length || rehearse(p, play.acts.length - 1, play.acts.at(-1)!).done)
        assert(!play.entries.some((e, j) => n !== j && work.task.targets.includes(outcome(e).flower)))
      }
      assert(Array.isArray(page.undo) && page.undo.length <= rules.history)
      const undo = Array.from(page.undo, (a) => validLayout(a, play.entries.length))
      const book: Book = { play, best, work, undo }
      if (page.revision !== undefined) {
        const { act, prop, puzzle } = page.revision
        assert(best && !work && indexIn(act, 3))
        workshop(p, act, prop)
        const batch = play.entries.slice(3 * act, 3 * act + 3)
        assert(batch.every((e, i) => outcome(e).decor === prop.supplies[i]))
        const seed = stageSeed(batch, support.invitation, prop.built ? prop.choice : 0)
        assert(puzzle.seed === seed && (prop.built || !puzzle.steps.length) && !rehearse(p, act, puzzle).done)
        book.revision = {
          act,
          prop: {
            supplies: prop.supplies.slice(),
            choice: prop.choice,
            log: prop.log.slice(),
            built: prop.built,
          },
          puzzle: { seed, steps: puzzle.steps.slice() },
        }
      }
      return book
    })
    if (s.mode !== 'plan') assert(f.best(f.program) > 0 && (s.mode !== 'show' || f.ready))
    f.mode = s.mode
    return f
  }
}
