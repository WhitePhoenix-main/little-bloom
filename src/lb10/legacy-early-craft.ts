import data from './legacy-early-data.json'
import { bool, check, digit, integer, numbers, size, type Section } from './legacy-early-checks'
const { craft, festival } = data
const recipes = craft.recipes.map(numbers)
const enough = (bag: number[], need: number[]) => {
  const left = bag.slice()
  return need.every((id) => --left[id] >= 0)
}
function basket(items: number[]) {
  const bag = Array<number>(20).fill(0)
  for (const item of items) bag[item]++
  return bag
}
function make(bag: number[], recipe: number[], boost = '') {
  const [product, count, ...needs] = recipe
  for (const item of needs) check(--bag[item] >= 0)
  bag[product] += count + Number(boost.includes(product.toString(36)))
}

type Card = { given: boolean; log: number[]; best: number[] | null; givenPorts?: number; bestPorts?: number }
export type Street = Section & { choice: number; choices: number[]; cards: (Card | null)[] }

// A job encodes the event, efficient action count, demand including the
// optional extra, and up to two three-digit barters. Branches share a slot.
function grade(index: number, code: string, log: number[], origin: number) {
  const [requirements, deals] = code.split('.')
  const [event, budget, ...full] = numbers(requirements)
  const bag = basket(numbers(craft.supplies.slice(0, origin).join('')))
  check(Array.isArray(log) && log.length <= craft.history)
  let traded = false
  for (const id of log) {
    check(integer(id, recipes.length + 2))
    if (id < recipes.length) {
      check(index >= digit(craft.at[id]))
      make(bag, recipes[id], craft.boosts[event])
    } else {
      const k = (id - recipes.length) * 3
      check(!traded && k < deals.length)
      traded = true
      make(bag, numbers(deals.slice(k, k + 3)))
    }
  }
  return enough(bag, full.slice(0, -1))
    ? 1 + Number(enough(bag, full)) + Number(log.length - Number(traded) <= budget)
    : 0
}

export function street(p: Street, ports: number) {
  check(
    integer(p.index, craft.jobs.length) && integer(p.choice, 2, -1) && size(p.cards, craft.jobs.length * 2),
  )
  check(size(p.choices, craft.count) && p.choices.every((n) => integer(n, 2, -1)))
  const fair = craft.size * craft.count
  let done = 0
  for (const [i, record] of craft.jobs.entries()) {
    const jobs = record.split('/'),
      episode = i < fair ? i % craft.size : craft.size
    const chapter = i < fair ? Math.floor(i / craft.size) : i - fair
    const hero = episode === 3 && chapter ? chapter - 1 : chapter
    const branch = jobs.length === 2,
      side = branch ? p.choices[hero] : -1
    const proof = p.cards[2 * i + Math.max(0, side)]?.best != null
    if (episode === 1) check(proof === side >= 0)
    if (i === p.index) {
      const waiting = episode === 1 && i === done && p.choice === -1
      check(i <= done && (waiting || p.cards[2 * i + Math.max(0, p.choice)]))
      check(p.choice === side || (branch && p.choice >= 0 && (i < done || episode === 1)))
    }
    for (let k = 0; k < 2; k++) {
      const c = p.cards[i * 2 + k]
      if (c === null) continue
      check(c && bool(c.given) && jobs[k] && i <= done && (proof || !branch || side === k || episode === 1))
      const given = c.givenPorts ?? (c.given ? ports : 0),
        best = c.bestPorts ?? (c.best ? ports : 0)
      check(c.given ? integer(given, ports + 1, 1) : given === 0)
      check(c.best === null ? best === 0 : integer(best, ports + 1, 1))
      const score = c.best === null ? 0 : grade(i, jobs[k], c.best, best)
      const now = grade(i, jobs[k], c.log, given || ports)
      check((c.best === null || (proof && score)) && (!c.given || (now && now <= score)))
    }
    if (proof) done++
  }
  return Math.floor(Math.min(fair, done) / craft.size)
}

export type Prop = { choice: number; built: boolean; supplies: number[]; log: number[] }
export function workshop({ supplies, choice, built, log }: Prop, program: number, act: number) {
  check(integer(choice, 2, -1) && bool(built) && size(supplies, 3) && supplies.every((n) => integer(n, 3)))
  check(Array.isArray(log) && log.length <= festival.history)
  const needed = choice < 0 ? [] : numbers(festival.props[program * 6 + act * 2 + choice])
  const allowed = new Set(needed)
  for (const item of allowed)
    for (const [id, , ...ingredients] of recipes) if (item === id) for (const x of ingredients) allowed.add(x)
  const bag = basket(supplies.map((x) => festival.supplies[x]))
  for (const i of log) {
    check(integer(i, recipes.length) && allowed.has(recipes[i][0]))
    make(bag, recipes[i])
  }
  check(!built || (choice >= 0 && enough(bag, needed)))
}
