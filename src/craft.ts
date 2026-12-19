import {
  apply,
  budget,
  craftRules,
  enough,
  episodeOf,
  fairStart,
  orderCount,
  orderFor,
  plan,
  rate,
  replay,
  traded,
  type Job,
} from './craft-rules'

const { storySize, history, signature, requiredChapters, shipments } = craftRules
type Card = { best: number[] | null; bestPorts: number; log: number[]; given: boolean; givenPorts: number }
function check(value: unknown): asserts value {
  if (!value) throw Error('Invalid street journal')
}
const validIndex = (i: number) => Number.isInteger(i) && i >= 0 && i < orderCount
const fresh = (): Card => ({ best: null, bestPorts: 0, log: [], given: false, givenPorts: 0 })
const validChoice = (n: number) => n === 0 || n === 1
function costs(log: number[]) {
  return log.length - Number(traded(log))
}
function cardKey(index: number, choice: number) {
  return index * 2 + Math.max(0, choice)
}

export class CraftStreet {
  active = true
  index = 0
  choice = -1
  readonly choices = signature.map(() => -1)
  private readonly cards: (Card | null)[] = Array(orderCount * 2).fill(null)
  private current: Job = orderFor(0, -1)
  constructor(public ports = requiredChapters) {
    this.cards[0] = fresh()
  }
  get job() {
    return this.current
  }
  get deciding() {
    return this.job.pending
  }
  private get card() {
    return this.cards[cardKey(this.index, this.choice)]!
  }
  get log() {
    return this.deciding ? [] : this.card.log.slice()
  }
  get bag() {
    // Future island shipments can help an open order but never change a receipt.
    return replay(this.job, this.log, this.won ? this.card.givenPorts : this.ports)!
  }
  get used() {
    return costs(this.log)
  }
  get swapped() {
    return traded(this.log)
  }
  get won() {
    return !this.deciding && this.card.given
  }
  get ready() {
    return !this.deciding && enough(this.bag, this.job.order)
  }
  get market() {
    return this.ready && enough(this.bag, this.job.full)
  }
  get stars() {
    return rate(this.job, this.log, this.bag)
  }
  get limit() {
    return budget(this.job)
  }
  get full() {
    return this.log.length >= history
  }
  get solved() {
    return this.cards.reduce(
      (n, c, i) => n + Number(i % 2 === 0 && (c?.best || this.cards[i + 1]?.best) != null),
      0,
    )
  }
  get completed() {
    return Math.floor(Math.min(this.solved, fairStart) / storySize)
  }
  get total() {
    let n = 0
    for (let i = 0; i < orderCount; i++) n += this.best(i)
    return n
  }
  available(i: number) {
    return validIndex(i) && i <= this.solved
  }
  best(i: number, side?: number): number {
    const branch = episodeOf(i).branch
    if (branch && side === undefined) return Math.max(this.best(i, 0), this.best(i, 1))
    const choice = branch ? side! : -1
    const card = this.cards[cardKey(i, choice)]
    if (!card?.best) return 0
    const job = orderFor(i, choice)
    return rate(job, card.best, replay(job, card.best, card.bestPorts)!)
  }
  get decor() {
    const choices = this.choices.slice()
    if (this.choice >= 0) choices[this.job.hero] = this.choice
    return choices
  }
  hint(market = true) {
    if (this.deciding || this.won) return []
    return plan(this.job, this.bag, market, !this.swapped).actions
  }
  select(i: number, side?: number) {
    if (!this.available(i)) return false
    const { branch, hero, episode } = episodeOf(i)
    const canonical = branch ? this.choices[hero] : -1
    // Revisit a completed request on the other branch. It cannot change
    // the first story choice or consume the unfinished canonical basket.
    if (
      side !== undefined &&
      (!branch || !validChoice(side) || (i === this.solved && episode !== 1 && side !== canonical))
    )
      return false
    this.index = i
    this.choice = side ?? canonical
    this.current = orderFor(i, this.choice)
    if (!this.deciding) this.cards[cardKey(i, this.choice)] ??= fresh()
    return true
  }
  choose(side: number) {
    if (this.job.episode !== 1 || this.won || this.log.length || !validChoice(side)) return false
    return this.select(this.index, side)
  }
  act(id: number, count = 1) {
    if (
      this.deciding ||
      this.won ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > craftRules.batchLimit ||
      this.card.log.length + count > history ||
      (count > 1 && (this.index < craftRules.batchUnlock || id >= craftRules.recipes.length))
    )
      return false
    const recipe =
      this.job.list.find((x) => x.id === id) ?? (!this.swapped && this.job.trades.find((x) => x.id === id))
    if (!recipe) return false
    const bag = this.bag
    for (let i = 0; i < count; i++) if (!apply(bag, recipe)) return false
    for (let i = 0; i < count; i++) this.card.log.push(id)
    return true
  }
  undo() {
    if (this.won || this.deciding || !this.card.log.length) return false
    this.card.log.pop()
    return true
  }
  restart() {
    if (this.deciding) return false
    this.card.given = false
    this.card.givenPorts = 0
    this.card.log = []
    return true
  }
  deliver() {
    if (this.won || !this.ready) return false
    if (this.job.episode === 1 && this.choices[this.job.hero] === -1)
      this.choices[this.job.hero] = this.choice
    const old = this.card.best
    const stars = this.best(this.index, this.choice)
    if (!old || stars < this.stars || (stars === this.stars && costs(old) > this.used)) {
      this.card.best = this.log
      this.card.bestPorts = this.ports
    }
    this.card.given = true
    this.card.givenPorts = this.ports
    return true
  }
  snapshot() {
    return structuredClone({
      active: this.active,
      index: this.index,
      choice: this.choice,
      choices: this.choices,
      cards: this.cards,
    })
  }
  static restore(raw: unknown, ports: number) {
    const r = raw as ReturnType<CraftStreet['snapshot']>
    check(
      r &&
        typeof r.active === 'boolean' &&
        validIndex(r.index) &&
        Number.isInteger(ports) &&
        ports >= requiredChapters &&
        ports <= shipments.length,
    )
    check(
      Array.isArray(r.choices) &&
        r.choices.length === signature.length &&
        Array.isArray(r.cards) &&
        r.cards.length === orderCount * 2,
    )
    const s = new CraftStreet(ports)
    s.active = r.active
    for (let hero = 0; hero < signature.length; hero++) {
      const n = r.choices[hero]
      check(n === -1 || validChoice(n))
      s.choices[hero] = n
    }
    let frontier = 0
    for (let i = 0; i < orderCount; i++) {
      const { branch, episode, hero } = episodeOf(i)
      const side = branch ? s.choices[hero] : -1
      const proof = r.cards[cardKey(i, side)]?.best != null
      if (episode === 1) check(proof === validChoice(side))
      for (let k = 0; k < 2; k++) {
        const key = i * 2 + k,
          card = r.cards[key]
        s.cards[key] = null
        if (card === null) continue
        const c = branch ? k : -1
        check(i <= frontier && (branch || k === 0) && typeof card?.given === 'boolean')
        check(proof || c === side || episode === 1)
        const job = orderFor(i, c)
        const givenPorts = card.givenPorts ?? (card.given ? ports : 0)
        const bestPorts = card.bestPorts ?? (card.best ? ports : 0)
        const earned = (n: number) => Number.isInteger(n) && n >= requiredChapters && n <= ports
        check(card.given ? earned(givenPorts) : givenPorts === 0)
        check(card.best === null ? bestPorts === 0 : earned(bestPorts))
        const valid = (log: number[], origin: number) => {
          check(Array.isArray(log) && log.length <= history)
          const bag = replay(job, log, origin)
          check(bag)
          return rate(job, log, bag)
        }
        const now = valid(card.log, givenPorts || ports)
        const best = card.best === null ? 0 : valid(card.best, bestPorts)
        check((card.best === null || (proof && best > 0)) && (!card.given || (now > 0 && best >= now)))
        s.cards[key] = {
          log: card.log.slice(),
          best: card.best?.slice() ?? null,
          given: card.given,
          bestPorts,
          givenPorts,
        }
      }
      if (proof) frontier++
    }
    check(r.choice === -1 || validChoice(r.choice))
    const waiting = episodeOf(r.index).episode === 1 && r.index === frontier && r.choice === -1
    check(waiting || s.cards[cardKey(r.index, r.choice)])
    check(s.select(r.index, r.choice < 0 ? undefined : r.choice) && s.choice === r.choice)
    return s
  }
}
