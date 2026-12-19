import { balance } from './shop'
import pack from './crosses.json' with { type: 'json' }

export const greenhouse = balance.nursery
const { tasksPerStory: length, recipesPerVariety: limit } = greenhouse
export const traits = [0, 1, 2] as const
export const varieties = Array.from({ length: 3 * 4 * 2 }, (_, i) => i)
export type Cross = [number, number, number]
export type Request = {
  sources: number[]
  goals: number[]
  mode: string
  offset: number
  solution: number[][]
}
export const requests: readonly Request[] = pack
export const stories = requests.length / length
export const storyOf = (i: number) => Math.floor(i / length)
export const sample = (id: number) => Number.isInteger(id) && id >= 0 && id < varieties.length
export function genes(id: number): [number, number, number] {
  return [id >> 3, (id >> 1) & 3, id & 1]
}
const codes = varieties.map(genes)
const weights = [8, 2, 1]
export function hybrid([a, b, k]: readonly number[]) {
  return a + (codes[b][k] - codes[a][k]) * weights[k]
}
function matches(a: number, b: number) {
  return (
    Number(codes[a][0] === codes[b][0]) +
    Number(codes[a][1] === codes[b][1]) +
    Number(codes[a][2] === codes[b][2])
  )
}
function tuple(x: unknown): x is Cross {
  return (
    Array.isArray(x) &&
    x.length === 3 &&
    sample(x[0]) &&
    sample(x[1]) &&
    Number.isInteger(x[2]) &&
    x[2] >= 0 &&
    x[2] < 3
  )
}
export function lock(task: Request, step: number) {
  return task.mode.includes('cycle') ? (task.offset + step) % 3 : -1
}
export function problem(task: Request | null, pool: number[], pair: Cross) {
  const [a, b, k] = pair
  if (!tuple(pair) || a === b || !pool.includes(a) || !pool.includes(b)) return 'parents'
  if (task) {
    const steps = pool.length - task.sources.length
    if (task.mode.includes('relay') && steps && a !== pool.at(-1) && b !== pool.at(-1)) return 'relay'
    if (task.mode.includes('kin') && matches(a, b) !== 1) return 'kin'
    const axis = lock(task, steps)
    if (axis !== -1 && axis !== k) return 'cycle'
  }
  const id = hybrid(pair)
  if (id === a || id === b) return 'clone'
  if (task && pool.includes(id)) return 'duplicate'
  return null
}
export function optionsFor(task: Request | null, pool: number[]) {
  const result: Cross[] = []
  for (const a of pool)
    for (const b of pool)
      for (const k of traits) {
        const triple: Cross = [a, b, k]
        if (!problem(task, pool, triple)) result.push(triple)
      }
  return result
}
function done(task: Request, pool: number[]) {
  return task.goals.every((id) => pool.includes(id))
}
function newAttempt() {
  return { moves: [] as Cross[], helped: false }
}
type Attempt = ReturnType<typeof newAttempt>
type Contract = { run: Attempt; best: Attempt | null }
type Formula = { task: number; path: Cross[] }
type RecordBook = {
  active: boolean
  index: number
  free: boolean
  target: number
  pair: Cross
  result: number
  contracts: (Contract | null)[]
  formulas: Formula[]
}
const points = (task: Request, run: Attempt) =>
  1 + Number(!run.helped) + Number(run.moves.length === task.solution.length)
const last = (path: Cross[]) => path[path.length - 1]
const family = ([a, b]: Cross) => Math.min(a, b) * varieties.length + Math.max(a, b)
function verify(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid nursery save')
}

// A result revealed in a borrowed collection needs provenance even when the
// player later undoes that move. Rebuild the pool, including relay order.
function replay(task: Request, path: Cross[]) {
  verify(Array.isArray(path) && path.length <= varieties.length - task.sources.length)
  const pool = task.sources.slice()
  for (const pair of path) {
    verify(tuple(pair) && !done(task, pool) && !problem(task, pool, pair))
    pool.push(hybrid(pair))
  }
  return pool
}

// Search a limited number of distinct states, keeping the player's own crosses.
// A canonical solution also exists for every contract, including dead ends.
function continuation(task: Request, pool: number[], depth: number, budget: { left: number }) {
  const seen = new Set<number>()
  function visit(left: number): Cross | null {
    if (budget.left <= 0 || left <= 0) return null
    const todo = task.goals.filter((n) => !pool.includes(n))
    if (todo.length > left) return null
    const key =
      pool.reduce((mask, v) => mask | (1 << v), 0) * 32 + (task.mode.includes('relay') ? pool.at(-1)! : 0)
    if (seen.has(key)) return null
    seen.add(key)
    budget.left--
    const used = new Set<number>()
    const candidates = optionsFor(task, pool).filter((pair) => {
      const id = hybrid(pair)
      if (used.has(id)) return false
      used.add(id)
      return true
    })
    const gain = (c: Cross) => Math.max(...todo.map((goal) => matches(goal, hybrid(c))))
    candidates.sort((a, b) => gain(b) - gain(a))
    for (const pair of candidates) {
      const id = hybrid(pair)
      if (todo.length === left && !todo.includes(id)) continue
      pool.push(id)
      const solved = done(task, pool) || visit(left - 1)
      pool.pop()
      if (solved) return pair
      if (budget.left <= 0) break
    }
    return null
  }
  return visit(depth)
}

export class Nursery {
  active = true
  index = 0
  free = false
  target = -1
  pair: Cross = [0, 10, 1]
  result = -1
  private contracts: (Contract | null)[] = requests.map(() => null)
  private formulas: Formula[] = []
  constructor(private blooms: number) {
    this.select(0)
  }
  sync(blooms: number) {
    this.blooms = blooms
  }
  get seeds() {
    return [...greenhouse.gardenSamples.slice(0, this.blooms), ...greenhouse.starterSamples]
  }
  get known() {
    return [...new Set([...this.seeds, ...this.formulas.map((f) => hybrid(last(f.path)))])]
  }
  recipes(id: number) {
    return this.formulas.filter((f) => hybrid(last(f.path)) === id).map((f) => [...last(f.path)] as Cross)
  }
  get mastered() {
    return varieties.filter((i) => this.recipes(i).length === limit).length
  }
  get task() {
    return this.free ? null : requests[this.index]
  }
  get run() {
    return this.contracts[this.index]!.run
  }
  get pool() {
    return this.free ? this.known : [...this.task!.sources, ...this.run.moves.map(hybrid)]
  }
  get goals() {
    return this.free ? (this.target >= 0 ? [this.target] : []) : this.task!.goals
  }
  get won() {
    return !this.free && done(this.task!, this.pool)
  }
  get stars() {
    return this.won ? points(this.task!, this.run) : 0
  }
  get axis() {
    return this.free ? -1 : lock(this.task!, this.run.moves.length)
  }
  get issue() {
    return problem(this.task, this.pool, this.pair)
  }
  // Warn about a visible dead end without revealing which route is optimal.
  get deadEnd() {
    const task = this.task
    if (!task || this.won || this.issue) return false
    const after = [...this.pool, this.preview]
    return !done(task, after) && optionsFor(task, after).length === 0
  }
  get preview() {
    return hybrid(this.pair)
  }
  get newRecipe() {
    const ways = this.recipes(this.preview)
    return ways.length < limit && !ways.some((c) => family(c) === family(this.pair))
  }
  get solved() {
    return this.contracts.filter((c) => c?.best).length
  }
  get completed() {
    let n = 0
    for (let i = 0; i < stories; i++) if (this.wins(i) === length) n++
    return n
  }
  best(i: number) {
    const run = this.contracts[i]?.best
    return run ? points(requests[i], run) : 0
  }
  wins(story: number) {
    return this.contracts.slice(story * length, (story + 1) * length).filter((c) => c?.best).length
  }
  tried(i: number) {
    return !!this.contracts[i]?.run.moves.length && !this.best(i)
  }
  unlocked(i: number) {
    return (
      Number.isInteger(i) &&
      !!requests[i] &&
      storyOf(i) < this.completed + greenhouse.storyChoices &&
      (i % length === 0 || !!this.best(i - 1))
    )
  }
  next() {
    for (let n = 1; n <= requests.length; n++) {
      const i = (this.index + n) % requests.length
      if (this.unlocked(i) && !this.best(i)) return i
    }
    return -1
  }
  private planned() {
    const moves = this.run.moves
    if (moves.length) return last(moves)
    const start = this.task!
    if (this.index === 0) return [...start.solution[0]] as Cross
    return optionsFor(start, start.sources)[0]
  }
  select(i: number) {
    if (!this.unlocked(i)) return false
    this.index = i
    this.free = false
    this.contracts[i] ??= { run: newAttempt(), best: null }
    this.pair = [...this.planned()]
    this.result = this.run.moves.length ? this.preview : -1
    return true
  }
  experiment(target = -1) {
    if (target !== -1 && !sample(target)) return false
    this.free = true
    this.target = target
    this.result = -1
    this.pair = optionsFor(null, this.pool)[0]
    return true
  }
  choose(pair: Cross) {
    if (
      this.won ||
      !tuple(pair) ||
      pair[0] === pair[1] ||
      !pair.slice(0, 2).every((id) => this.pool.includes(id))
    )
      return false
    this.pair = [...pair]
    this.result = -1
    return true
  }
  pollinate() {
    if (this.won || this.issue) return null
    const id = this.preview
    const fresh = !this.known.includes(id)
    const added = this.newRecipe
    if (!this.free) this.run.moves.push([...this.pair])
    if (added)
      this.formulas.push({
        task: this.free ? -1 : this.index,
        path: this.free ? [[...this.pair]] : structuredClone(this.run.moves),
      })
    if (this.won && this.stars > this.best(this.index))
      this.contracts[this.index]!.best = structuredClone(this.run)
    this.result = id
    return { id, fresh, added }
  }
  undo() {
    if (this.free || this.won || !this.run.moves.length) return false
    this.pair = this.run.moves.pop()!
    this.result = -1
    return true
  }
  restart() {
    if (this.free) return false
    this.contracts[this.index]!.run = newAttempt()
    return this.select(this.index)
  }
  // Returns the number of moves to keep and a legal next cross. Calling this
  // alone does not consume an attempt or change the current pot.
  suggest(): { keep: number; pair: Cross } | null {
    if (this.won) return null
    if (this.free) {
      const pool = this.known
      const wishlist = this.target < 0 ? varieties.filter((i) => !pool.includes(i)) : [this.target]
      const moves = optionsFor(null, pool)
      for (const target of wishlist.length ? wishlist : varieties) {
        const ways = this.recipes(target)
        const pair = moves.find(
          (m) => hybrid(m) === target && ways.length < limit && !ways.some((r) => family(m) === family(r)),
        )
        if (pair) return { keep: 0, pair }
      }
      // An existing specimen is not evidence that we can make it. A seed
      // and a first recipe may both need a new parent for the second family.
      if (this.target >= 0) {
        const target = this.target
        const ways = this.recipes(target)
        if (ways.length >= limit) return null
        const fresh = new Map<number, Cross>()
        for (const m of moves) if (!pool.includes(hybrid(m))) fresh.set(hybrid(m), m)
        // Prefer a new parent that makes a second recipe possible immediately.
        // Otherwise expand the collection. Every step adds a unique specimen.
        const choices = [...fresh.keys()].sort((a, b) => matches(b, target) - matches(a, target))
        for (const id of choices) {
          for (const other of pool)
            for (const axis of traits) {
              for (const m of [
                [id, other, axis],
                [other, id, axis],
              ] as Cross[]) {
                if (
                  hybrid(m) === target &&
                  id !== target &&
                  other !== target &&
                  !ways.some((r) => family(m) === family(r))
                ) {
                  return { keep: 0, pair: fresh.get(id)! }
                }
              }
            }
        }
        if (choices.length) return { keep: 0, pair: fresh.get(choices[0])! }
      }
      return null
    }
    const task = this.task!
    const { moves } = this.run
    const pool = this.pool
    let keep = 0
    while (
      keep < moves.length &&
      keep < task.solution.length &&
      hybrid(moves[keep]) === hybrid(task.solution[keep])
    )
      keep++
    const budget = { left: greenhouse.hintSearchStates }
    // Prefer keeping a player's alternative route. If it dead-ends, test
    // progressively shorter prefixes before falling back to the stored route.
    for (let retained = moves.length; retained > keep && budget.left > 0; retained--) {
      const need = task.goals.filter((id) => !pool.includes(id)).length
      const depth = Math.max(need, task.solution.length - retained)
      const pair = continuation(task, pool, depth, budget) ?? continuation(task, pool, depth + 2, budget)
      if (pair) return { keep: retained, pair }
      pool.pop()
    }
    return { keep, pair: [...task.solution[keep]] as Cross }
  }
  acceptHint() {
    const tip = this.suggest()
    if (!tip) return false
    if (!this.free) {
      this.run.helped = true
      this.run.moves.length = tip.keep
    }
    return this.choose(tip.pair)
  }
  snapshot(): RecordBook {
    const { active, index, free, target, pair, result, contracts, formulas } = this
    return structuredClone({ active, index, free, target, pair, result, contracts, formulas })
  }
  static restore(raw: RecordBook, blooms: number) {
    verify(
      raw &&
        typeof raw.active === 'boolean' &&
        typeof raw.free === 'boolean' &&
        (raw.target === -1 || sample(raw.target)) &&
        Array.isArray(raw.contracts) &&
        raw.contracts.length === requests.length &&
        Array.isArray(raw.formulas) &&
        raw.formulas.length <= varieties.length * limit,
    )
    const n = new Nursery(blooms)
    n.contracts.fill(null)
    for (const [i, c] of raw.contracts.entries()) {
      if (c === null) continue
      verify(c && n.unlocked(i))
      const task = requests[i]
      const validRun = (run: Attempt) => {
        verify(run && typeof run.helped === 'boolean')
        return done(task, replay(task, run.moves))
      }
      const won = validRun(c.run)
      if (c.best !== null) verify(validRun(c.best))
      if (won) verify(c.best && points(task, c.best) >= points(task, c.run))
      n.contracts[i] = structuredClone(c)
    }
    verify(n.contracts[0] && Number.isInteger(raw.index) && n.contracts[raw.index])
    // Every successful crossing is recorded until two separate families
    // are known. A seed alone cannot prove that a saved move happened.
    const recorded = (pair: Cross) => {
      const ways = n.recipes(hybrid(pair))
      return ways.length === limit || ways.some((m) => family(m) === family(pair))
    }
    for (const f of raw.formulas) {
      verify(f && Array.isArray(f.path) && f.path.length && tuple(last(f.path)))
      const pair = last(f.path),
        id = hybrid(pair)
      if (f.task === -1) {
        verify(f.path.length === 1 && !problem(null, n.known, pair))
      } else {
        verify(Number.isInteger(f.task) && n.contracts[f.task])
        const request = requests[f.task]
        const pool = replay(request, f.path)
        if (done(request, pool)) verify(n.best(f.task) >= points(request, { moves: f.path, helped: true }))
        verify(f.path.slice(0, -1).every(recorded))
      }
      const ways = n.recipes(id)
      verify(ways.length < limit && !ways.some((m) => family(m) === family(pair)))
      n.formulas.push(structuredClone(f))
    }
    const known = n.known
    for (const c of n.contracts)
      if (c) {
        for (const run of [c.run, c.best]) if (run) verify(run.moves.every(recorded))
      }
    n.index = raw.index
    n.active = raw.active
    n.free = raw.free
    n.target = raw.target
    verify(
      tuple(raw.pair) &&
        raw.pair[0] !== raw.pair[1] &&
        raw.pair.slice(0, 2).every((id) => n.pool.includes(id)),
    )
    n.pair = [...raw.pair]
    n.result = raw.result
    if (n.result !== -1) {
      verify(sample(n.result) && n.result === n.preview && known.includes(n.result))
      if (!n.free) verify(n.run.moves.length && last(n.run.moves).every((v, k) => n.pair[k] === v))
      else verify(!n.issue && recorded(n.pair))
    } else verify(!n.won)
    return n
  }
}
