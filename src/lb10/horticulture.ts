import {
  base,
  catalog,
  colors,
  flower,
  garden,
  harmony,
  harmonyKeys,
  hue,
  kind,
  rules,
  species,
  unique,
  varieties,
} from './catalog'
import { crossed, pinkLessonAvailable, recipeFor, type Grower, type Recipe } from './garden'

export type PairMode = 'mix' | 'copy'
export type Pair = [string, string]

// Choose a tab on first entry only. Returning from a picker keeps both parents.
export function initialPairMode(p: Grower): PairMode {
  return pinkLessonAvailable(p) && p.garden.known.some((id) => hue(id) === rules.firstFreeHue)
    ? 'copy'
    : 'mix'
}

// A discovered shade can always be transferred. Keep the actual two chosen
// flowers on screen even when another donor is suggested by the catalogue.
export function pairRecipe(p: Grower, [first, second]: Pair, mode: PairMode): Recipe | undefined {
  if (![first, second].every((id) => p.garden.known.includes(id))) return
  const id =
    mode === 'copy'
      ? hue(second) === 'legend' || kind(first) === kind(second)
        ? undefined
        : flower(first) + '.' + hue(second)
      : crossed(first, second)
  if (!id || !catalog.has(id)) return
  const r = recipeFor(p, id)
  if (r.type === 'transfer' && mode === 'mix') return r
  if (r.type !== 'gift' && r.type !== 'base') r.parents = [first, second]
  return r
}

export function pairIdeas(p: Grower, mode: PairMode): { pair: Pair; recipe: Recipe }[] {
  const known = new Set(p.garden.known)
  const used = new Set([...known, ...p.garden.pots.map((s) => s.id)])
  const list: { pair: Pair; recipe: Recipe }[] = []
  for (const { id } of varieties) {
    if (used.has(id)) continue
    const r = recipeFor(p, id)
    if (
      r.after > p.cleared ||
      (mode === 'copy' ? r.type !== 'transfer' : r.type !== 'mix' && r.type !== 'mutation')
    )
      continue
    if (r.parents.some((id) => !known.has(id))) continue
    if (r.type === 'mix' && p.garden.pots.some((x) => x.discovery && hue(x.id) === hue(id))) continue
    const pair = r.parents as Pair
    if (pairRecipe(p, pair, mode)?.id !== id) continue
    list.push({ pair, recipe: r })
  }
  return list.sort((a, b) => a.recipe.cost - b.recipe.cost || a.recipe.duration - b.recipe.duration)
}

// Helpers for the collection book. Its examples are valid compositions, so the
// player can copy them to a bed without discovering an unexpected higher tier.
export function harmonyExample(p: Grower, key: string, bed = -1): string[] {
  if (!harmonyKeys.includes(key)) return []
  const g = p.garden
  const used = new Set(g.beds.flat())
  const known = new Set(g.known)
  const order = (id: string) =>
    g.beds[bed]?.includes(id) ? 0 : known.has(id) ? (used.has(id) ? 2 : 1) : 3 + catalog.get(id)!.chapter
  const all = varieties.map((v) => v.id).sort((a, b) => order(a) - order(b))
  const from = (color: string) => all.filter((id) => hue(id) === color)
  if (colors.includes(key)) return from(key).slice(0, rules.maxTypes)
  if (garden.specialHarmony.includes(key)) {
    const ids: string[] = []
    for (const color of key.split(' ')) ids.push(from(color).find((id) => !ids.includes(id))!)
    return ids
  }
  // Search the earliest useful trio, with the fewest discoveries missing.
  const pool = key === 'family' ? species.map((s) => all.filter((id) => flower(id) === s)) : [all]
  let best: string[] = [],
    least = Infinity
  for (const options of pool) {
    for (let a = 0; a < options.length - 2; a++) {
      const first = options[a]
      if (order(first) * 3 >= least) break
      for (let b = a + 1; b < options.length - 1; b++) {
        const second = options[b]
        if (order(first) + 2 * order(second) >= least) break
        if (key === 'rainbow' && (hue(first) === hue(second) || kind(first) === kind(second))) continue
        for (let c = b + 1; c < options.length; c++) {
          const ids = [first, second, options[c]]
          const value = order(first) + order(second) + order(ids[2])
          if (value >= least) break
          if (harmony(ids).key === key) {
            least = value
            best = ids
            break
          }
        }
      }
    }
  }
  return best
}
export function parentDefaults(p: Grower, mode: PairMode): Pair {
  return pairIdeas(p, mode)[0]?.pair ?? [p.garden.known[0] ?? base(0), p.garden.known[1] ?? base(1)]
}

export function isTrio(p: Grower, ids: string[]) {
  return (
    ids.length === rules.maxTypes &&
    unique(ids) &&
    ids.every((id) => catalog.has(id) && p.garden.known.includes(id))
  )
}
