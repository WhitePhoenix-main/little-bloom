import { balance } from './shop'
import type { Game, GameState } from './sim'
import type { Tray } from './free-trays'
import { isDesign, type Design } from './packaging'
import type { Charm } from './florist-tools'

export type Threshold = { minQuick?: number; minCombo?: number; maxErrors?: number; maxActiveSec?: number }
type Order = Design & { need: number[]; charm?: Charm }
export type Part = {
  name: string
  seats: number
  tipSec: number
  required: Threshold
  host?: 'bunny' | 'raccoon' | 'bear'
  orders: Order[]
}
export type ForestLevel = {
  id: number
  key: string
  type: string
  name: string
  pressure: number
  firstClearBonus: number
  hint: string
  firstClearMessage: string
  phases: Part[]
  special: { probabilityPerSec: number; limit: number; weights: Record<string, number> }
  star2: Threshold
  star3: Threshold
}
export const chapter = balance.campaign.forest
export const forestLevels = chapter.levels as ForestLevel[]
export const gate = (id: string) => chapter.unlocks.find((g) => g.id === id)!.afterClear
export const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)
export const natural = (v: number, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(v) && v >= 0 && v <= max
export function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid forest chapter')
}
const { hybrids, rules, flowers } = chapter
export const plotsOpen = (cleared: number) =>
  ['garden', 'moon', 'thirdPlot', 'pier'].filter((k) => cleared >= gate(k)).length
export const flowerOpen = (day: number, i: number) => day >= flowers[i].availableAfterClear
export function materialOpen(day: number, item: string) {
  if (item === 'peach' || item === 'mint') return true
  if (item === 'sky' || item === 'berry') return day >= gate('pair')
  if (item === 'lilac' || item === 'gold') return day >= gate('violet')
  return day >= gate(item === 'leaf' ? 'leaf' : 'set')
}
export const totals = (parts: Part[]) =>
  flowers.map((_, i) => sum(parts.flatMap((p) => p.orders.map((o) => o.need[i]))))

// Shared settings are authoritative in the original shops. Reject a divergent import.
function validateChapter() {
  const b = balance.shifts,
    c = balance.counter
  check(chapter.campaignVersion === 2 && chapter.schemaVersion === 1 && chapter.index === 0)
  check(forestLevels.length === gate('pier') && forestLevels.length * 3 === rules.bonusAllStars.stars)
  const shared = {
    comboSec: b.comboSeconds,
    quickTip: b.tip,
    comboTipCap: b.maxCombo,
    wrapSec: b.wrapSeconds,
    fastWrapSec: b.fastWrapSeconds,
    walkSec: c.walkIn,
    staggerSec: c.stagger,
    turnaroundSec: c.turnaround,
    tieSec: c.tieSeconds,
    charmCoins: c.charmCoins,
    extraStarCoins: b.extraStarCoins,
    baseCapacity: b.basket,
    baseAutoHarvest: b.stemsAtHarvest,
    baseHandHarvest: b.stemsAtHarvest + b.handCutExtra,
  }
  for (const key of Object.keys(shared) as (keyof typeof shared)[]) check(shared[key] === rules[key])
  const prices = new Map<string, number>([
    ['speed', balance.speedCost],
    ['hire', balance.hireCost],
    ['auto', balance.autoCost],
    ['tray2', c.secondTrayPrice],
  ])
  b.basketUpgrades.forEach((v, i) => prices.set('basket' + (i + 1), v.cost))
  flowers.forEach((f, i) => {
    const bed = balance.beds[i]
    check(f.basePrice === bed.prices[0] && f.growSec === bed.seconds && gate(f.id) === f.availableAfterClear)
    bed.costs.forEach((n, j) => {
      if (j) prices.set('bed' + i + '_' + (j + 1), n)
    })
  })
  for (const u of chapter.upgrades)
    check(prices.get(u.id) === u.cost && prices.delete(u.id) && natural(u.afterClear, forestLevels.length))
  check(!prices.size && rules.specialRollStepSec > 0)
  for (const [i, l] of forestLevels.entries()) {
    check(
      l.id === i + 1 &&
        l.key === 'forest-' + String(l.id).padStart(2, '0') &&
        l.phases.length &&
        l.phases.length <= 3,
    )
    const sp = l.special
    check(natural(sp.limit) && sp.limit && sp.probabilityPerSec > 0 && sp.probabilityPerSec <= 1)
    check(
      sum(Object.values(sp.weights)) === 100 &&
        Object.entries(sp.weights).every(([k, v]) => natural(v) && hybrids.some((h) => h.id === k)),
    )
    const goal = (g: Threshold, n: number, max: number) => {
      check(
        Object.entries(g).every(
          ([k, v]) => ['minQuick', 'minCombo', 'maxActiveSec', 'maxErrors'].includes(k) && natural(v),
        ),
      )
      check((g.minQuick ?? 0) <= n && (g.minCombo ?? 0) <= max)
    }
    const sizes = l.phases.map((p) => p.orders.length)
    for (const g of [l.star2, l.star3]) goal(g, sum(sizes), Math.max(...sizes))
    for (const p of l.phases) {
      check(natural(p.seats, Math.min(p.orders.length, b.tickets)) && p.seats && p.tipSec > 0)
      goal(p.required, p.orders.length, p.orders.length)
      for (const o of p.orders) {
        check(
          o.need.length === flowers.length &&
            sum(o.need) > 0 &&
            o.need.every((n, k) => natural(n, b.basket) && (!n || flowerOpen(i, k))),
        )
        check(isDesign(o) && materialOpen(i, o.paper) && materialOpen(i, o.ribbon))
        if (o.charm) check(c.charmSets.leaf.includes(o.charm) && materialOpen(i, o.charm))
      }
    }
  }
}
validateChapter()

export type Round = {
  quick: number
  combo: number
  errors: number
  ms: number
  base: number
  tips: number
  pins: number
  neighbors: number
}
export function meets(g: Threshold, s: Round) {
  return (
    s.quick >= (g.minQuick ?? 0) &&
    s.combo >= (g.minCombo ?? 0) &&
    s.errors <= (g.maxErrors ?? Infinity) &&
    s.ms <= (g.maxActiveSec ?? Infinity) * 1000
  )
}
export function combine(rows: Round[]): Round {
  const total = (key: keyof Round) => sum(rows.map((r) => r[key]))
  return {
    quick: total('quick'),
    combo: Math.max(0, ...rows.map((r) => r.combo)),
    errors: total('errors'),
    ms: total('ms'),
    base: total('base'),
    tips: total('tips'),
    pins: total('pins'),
    neighbors: total('neighbors'),
  }
}
export function ratingFor(l: ForestLevel, rows: Round[]) {
  if (l.phases.length !== rows.length || rows.some((r, i) => !meets(l.phases[i].required, r))) return 0
  const whole = combine(rows)
  return !meets(l.star2, whole) ? 1 : meets(l.star3, whole) ? 3 : 2
}
export type Visit = {
  id: string
  kind: number
  price: number
  available: boolean
  open: boolean
  step: number
  decision?: 'sold' | 'declined'
}
export type Attempt = {
  id: number
  key: string
  part: number
  rounds: Round[]
  phase: 'playing' | 'waiting' | 'retry' | 'won' | 'decision'
  prices: number[]
  errors: number
  ms: number
  fraction: number
  receipts: { guest: number; tip: number; pin: number }[]
  checkpoint?: {
    id: number
    part: number
    game: GameState
    stock: number[]
    cut: boolean[]
    trays: Tray[]
    pendingTray?: Tray
    rareCoins: number
  }
  elapsed: number
  nextRoll: number
  visits: Visit[]
  result?: { first: boolean; stars: number; bonus: number; improved: number }
}
export function newBook() {
  return {
    version: chapter.campaignVersion,
    best: [] as (number | null)[],
    freeBeds: [] as number[],
    inherited: 0,
    legacyPier: false,
    legacyDecor: false,
    legacyStars: 0,
    attempts: 0,
    wins: 0,
    free: 0,
    bouquets: 0,
    wreath: false,
    seed: Math.floor(Math.random() * 0x100000000),
    rareCoins: 0,
    lastSale: '',
    plots: [] as ({ kind: number; growth: number } | null)[],
    rare: hybrids.map(() => ({ known: false, seen: false, bloomed: false, cut: 0, sold: 0, stock: 0 })),
  }
}
export type Book = ReturnType<typeof newBook>
export function newAttempt(book: Book, level: ForestLevel, game: Game): Attempt {
  return {
    id: ++book.attempts,
    key: level.key,
    part: 0,
    prices: flowers.map((_, i) => game.price(i)),
    rounds: [],
    phase: 'waiting',
    errors: 0,
    ms: 0,
    fraction: 0,
    receipts: [],
    elapsed: 0,
    nextRoll: 0,
    visits: [],
  }
}
export const activeVisit = (r?: Attempt) => (r?.visits.at(-1)?.decision ? undefined : r?.visits.at(-1))
export function rollVisits(book: Book, r: Attempt, l: ForestLevel) {
  const sp = l.special
  if (activeVisit(r) || r.visits.length >= sp.limit) return
  const random = () => (book.seed = (Math.imul(book.seed, 1664525) + 1013904223) >>> 0) / 0x100000000
  while (r.elapsed >= r.nextRoll) {
    r.nextRoll += rules.specialRollStepSec * 1000
    if (random() >= sp.probabilityPerSec) continue
    let u = random() * 100
    const kind = hybrids.findIndex((h) => (u -= sp.weights[h.id] ?? 0) < 0)
    const flower = book.rare[kind]
    flower.seen = true
    r.visits.push({
      id: r.id + '-' + (r.visits.length + 1),
      kind,
      price: hybrids[kind].price,
      available: flower.stock > 0,
      open: false,
      step: 0,
    })
    break
  }
}
export function resolveVisit(game: Game, book: Book, r: Attempt, sell: boolean) {
  const v = activeVisit(r)
  if (!v || !v.open) return false
  if (sell) {
    const flower = book.rare[v.kind]
    if (!v.available || !flower.stock || v.step !== 3 || book.lastSale === v.id) return false
    flower.stock--
    flower.sold++
    book.rareCoins += v.price
    book.lastSale = v.id
    game.coins += v.price
    game.earned += v.price
    if (hybrids[v.kind].id === 'coral') book.rare[1].known = true
  }
  v.decision = sell ? 'sold' : 'declined'
  v.open = false
  r.nextRoll = Math.ceil((r.elapsed + rules.specialCooldownSec * 1000) / 1000) * 1000
  return true
}
export function unlockBeds(game: Game, book: Book) {
  flowers.forEach((f, i) => {
    if (book.best.length >= f.availableAfterClear && !game.beds[i].level) {
      game.beds[i].level = 1
      book.freeBeds.push(i)
      if (game.goal === i) game.goal = null
      game.plant(i)
    }
  })
  while (book.plots.length < plotsOpen(book.best.length)) book.plots.push(null)
  if (book.best.length >= gate('moon')) book.rare[1].known = true
}
export function growPlots(book: Book) {
  book.wins++
  for (const plot of book.plots) {
    if (!plot || plot.growth >= hybrids[plot.kind].growthClears) continue
    if (++plot.growth === hybrids[plot.kind].growthClears) book.rare[plot.kind].bloomed = true
  }
}
export function plantRare(book: Book, stock: number[], slot: number, kind: number, replace = false) {
  const h = hybrids[kind],
    plant = book.plots[slot],
    seed = book.rare[kind]
  if (!h || plant === undefined || (plant && !replace)) return false
  if (!seed.known) {
    if (!h.cross || book.best.length < h.afterClear || plant) return false
    const parents = h.cross.map((name) => ({
      regular: flowers.findIndex((f) => f.id === name),
      rare: book.rare[hybrids.findIndex((f) => f.id === name)],
    }))
    if (!parents.every((p) => (p.rare?.stock ?? stock[p.regular]) > 0)) return false
    for (const p of parents)
      if (p.rare) p.rare.stock--
      else stock[p.regular]--
    seed.known = true
  }
  book.plots[slot] = { kind, growth: 0 }
  return true
}
export function harvestRare(book: Book, slot: number) {
  const p = book.plots[slot]
  if (!p || p.growth !== hybrids[p.kind].growthClears) return false
  book.rare[p.kind].cut++
  book.rare[p.kind].stock++
  p.growth = 0
  return true
}
