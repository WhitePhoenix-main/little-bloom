import {
  base,
  cap,
  catalog,
  flower,
  garden,
  hue,
  kind,
  natural,
  opens,
  rules,
  species,
  varieties,
} from './catalog'
import { albumBoosterGift } from './boosters'

export type Pot = {
  slot: number
  serial: number
  id: string
  left: number
  duration: number
  spent: number
  video: boolean
  discovery: boolean
}
export type Garden = {
  known: string[]
  active: string[]
  pots: Pot[]
  serial: number
  lastGrowth: number
  lastEnergy?: number
  beds: string[][]
  harmonies: string[]
  filled: number[]
  record: number
  energy: number
  wishes: string[]
}
export type Grower = { cleared: number; sun: number; garden: Garden; boosterChoices?: number }
export type Recipe = {
  id: string
  parents: string[]
  cost: number
  duration: number
  type: 'base' | 'gift' | 'transfer' | 'mix' | 'mutation'
  after: number
}
export function newGarden(): Garden {
  return {
    known: [base(0)],
    active: species.map((_, i) => base(i)),
    pots: [],
    serial: 0,
    lastGrowth: 0,
    lastEnergy: 0,
    beds: garden.bedsAfter.map(() => []),
    harmonies: [],
    filled: [],
    record: 0,
    energy: 0,
    wishes: [],
  }
}
export const slotsOpen = (p: Grower) => garden.potsAfter.filter((n) => n <= p.cleared).length
export const addVariety = (p: Grower, id: string) => {
  const g = p.garden
  if (!catalog.has(id) || g.known.includes(id) || opens(id) > cap(p.cleared)) return false
  g.known.push(id)
  if (p.boosterChoices !== undefined) p.boosterChoices += albumBoosterGift(g.known.length)
  g.wishes = g.wishes.filter((v) => v !== id)
  if (g.known.length <= rules.albumCap && g.known.length % rules.albumStep === 0) p.sun += rules.albumSun
  return true
}
export function unlockBase(p: Grower) {
  species.forEach((_, i) => {
    if (garden.unlockAtLevel[i] <= cap(p.cleared)) addVariety(p, base(i))
  })
}
export function setWorking(p: Grower, id: string) {
  if (!catalog.has(id) || !p.garden.known.includes(id)) return false
  p.garden.active[kind(id)] = id
  return true
}
const baseShade = (color: string) =>
  varieties.find((v) => hue(v.id) === color && (v.source === 'base' || v.source === 'gift'))?.id
function donor(p: Grower, color: string) {
  const original = baseShade(color)
  const options = rules.huePriority.map((s) => s + '.' + color)
  if (original) options.unshift(original)
  const known = options.find((id) => p.garden.known.includes(id))
  if (known) return known
  // Pink can be mixed before the first peony. Show the growing discovery
  // or an available parent recipe instead of sending the player to chapter 3.
  // Unmixable shades still lead to their actual story or gift source.
  if (color in garden.mix) {
    const growing = p.garden.pots.find((pot) => hue(pot.id) === color)
    if (growing) return growing.id
    const available = options.find((id) => opens(id) <= cap(p.cleared))
    if (available) return available
  }
  return original ?? options[0]
}
// A story flower may unlock the lesson's pigment before the player starts
// breeding. Reserve the gift as soon as its first non-story variety is planted.
export function pinkLessonAvailable(p: Grower) {
  const usesLesson = (id: string) => hue(id) === rules.firstFreeHue && catalog.get(id)?.source !== 'base'
  return (
    garden.firstMixFree &&
    !p.garden.known.some(usesLesson) &&
    !p.garden.pots.some((pot) => usesLesson(pot.id))
  )
}
// Choose a reproducible valid pair. A different first parent can change the species,
// never the pigment. A known pigment always uses the cheaper transfer.
export function recipeFor(p: Grower, id: string): Recipe {
  const v = catalog.get(id)
  if (!v) throw Error('Unknown variety')
  const target = flower(id),
    color = hue(id)
  const after = opens(id) - 1
  const story = { id, parents: [], after, cost: 0, duration: 0 }
  if (v.source === 'base') return { ...story, type: 'base' }
  if (v.source === 'gift')
    return { ...story, type: 'gift', after: rules.gardenAfter, duration: rules.giftShifts }
  const common = { id, after: Math.max(after, rules.breedingAfter) }
  if (v.source === 'mutation') {
    const [cost, duration] = garden.mutation
    const parents = garden.mutationParentsDraft[Math.floor(kind(id) / rules.maxTypes)].map(
      (x) => target + '.' + x,
    )
    return { ...common, type: 'mutation', parents, cost, duration }
  }
  const mixes: Record<string, string[]> = garden.mix
  const times: Record<string, number> = garden.mixShifts
  const lesson = color === rules.firstFreeHue && pinkLessonAvailable(p)
  if (!mixes[color] || p.garden.known.some((x) => hue(x) === color)) {
    const [cost, duration] = garden.transfer
    return {
      ...common,
      type: 'transfer',
      parents: [base(kind(id)), donor(p, color)],
      cost: lesson ? 0 : cost,
      duration,
    }
  }
  let [left, right] = mixes[color]
  if (!p.garden.known.includes(target + '.' + left) && p.garden.known.includes(target + '.' + right))
    [left, right] = [right, left]
  const parents = [target + '.' + left, donor(p, right)]
  return {
    ...common,
    type: 'mix',
    parents,
    cost: lesson ? 0 : garden.discoverCost,
    duration: times[color],
  }
}
export function crossed(first: string, second: string) {
  if (!catalog.has(first) || !catalog.has(second) || first === second) return
  const pair = [hue(first), hue(second)].sort().join()
  const legend = garden.mutationParentsDraft[Math.floor(kind(first) / rules.maxTypes)]
  if (kind(first) === kind(second) && pair === [...legend].sort().join()) return flower(first) + '.legend'
  const color = Object.entries(garden.mix).find(([, parents]) => [...parents].sort().join() === pair)?.[0]
  if (color) return flower(first) + '.' + color
}
export function plantingBlock(p: Grower, r: Recipe, slot?: number) {
  const { pots, known } = p.garden
  if (known.includes(r.id)) return 'known'
  if (pots.some((x) => x.id === r.id)) return 'growing'
  if (p.cleared < r.after || r.type === 'base') return 'story'
  if (r.parents.some((id) => !known.includes(id))) return 'parent'
  if (r.type === 'mix' && pots.some((x) => x.discovery && hue(x.id) === hue(r.id))) return 'pigment'
  if (pots.length >= slotsOpen(p)) return 'full'
  if (slot !== undefined && (!natural(slot, slotsOpen(p) - 1) || pots.some((x) => x.slot === slot)))
    return 'occupied'
  if (p.sun < r.cost) return 'sun'
}
export function plant(p: Grower, id: string, slot?: number, parents?: string[]) {
  if (!catalog.has(id)) return 'unknown'
  const r = recipeFor(p, id)
  if (parents && (r.type === 'mix' || r.type === 'mutation')) {
    if (parents.length !== 2 || crossed(parents[0], parents[1]) !== id) return 'parent'
    r.parents = parents
  }
  if (parents && r.type === 'transfer') {
    if (
      parents.length !== 2 ||
      parents.some((x) => !catalog.has(x)) ||
      kind(parents[0]) !== kind(id) ||
      hue(parents[1]) !== hue(id)
    )
      return 'parent'
    r.parents = parents
  }
  const reason = plantingBlock(p, r, slot)
  if (reason) return reason
  const g = p.garden
  const index = slot ?? garden.potsAfter.findIndex((_, i) => !g.pots.some((x) => x.slot === i))
  p.sun -= r.cost
  g.pots.push({
    id,
    serial: ++g.serial,
    slot: index,
    left: r.duration,
    duration: r.duration,
    spent: 0,
    video: false,
    discovery: r.type === 'mix',
  })
  return 'planted'
}
// Attempts have increasing IDs, including replays and free days. Only the result
// transaction of a successful attempt can advance this watermark.
export function grow(g: Garden, attempt: number) {
  if (!natural(attempt) || attempt <= g.lastGrowth) return false
  g.lastGrowth = attempt
  for (const pot of g.pots) pot.left = Math.max(0, pot.left - 1)
  return true
}
export function accelerate(p: Grower, serial: number, offer: number) {
  const pot = p.garden.pots.find((x) => x.serial === serial)
  if (!pot || !pot.left || !natural(offer, rules.speedups.length - 1)) return false
  const [cost, progress] = rules.speedups[offer]
  if (p.sun < cost || pot.spent + cost > rules.maxSpeedCost) return false
  p.sun -= cost
  pot.spent += cost
  pot.left = Math.max(0, pot.left - progress)
  return true
}
export function harvest(p: Grower, serial: number) {
  const g = p.garden
  const pot = g.pots.find((x) => x.serial === serial)
  if (!pot || pot.left || !addVariety(p, pot.id)) return
  g.pots = g.pots.filter((x) => x !== pot)
  return pot.id
}
