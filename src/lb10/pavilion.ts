import { fillStock, fits, validBouquet, type Bouquet } from './bouquet'
import {
  campaign,
  check,
  economy,
  keys,
  kind,
  natural,
  rules,
  species,
  studio,
  tier,
  unique,
} from './catalog'
import { shops } from './equipment'
import type { Shop } from './order'
import type { Bloom } from './profile'

export const pieces = ['view', 'cloth', 'trim'] as const
export type Piece = (typeof pieces)[number]
export const styles: Shop[] = ['own', ...shops]
export const pavilionUpgrades = keys(economy.ownShopCosts)
export type PavilionUpgrade = (typeof pavilionUpgrades)[number]
export type Pavilion = {
  name: string
  kinds: number[]
  sets: string[][]
  setsRank: number
  decor: number
  look: Record<Piece, Shop>
}
const basicKinds = () => Array.from({ length: rules.maxTypes }, (_, i) => i)
export function newPavilion(): Pavilion {
  return {
    name: 'Little Bloom',
    kinds: basicKinds(),
    sets: [],
    setsRank: 0,
    decor: 0,
    look: { view: 'own', cloth: 'own', trim: 'own' },
  }
}

type Owner = Pick<
  Bloom,
  'cleared' | 'coins' | 'garden' | 'display' | 'reputation' | 'run' | 'friends' | 'pavilion'
>
export const pavilionOpen = (p: Pick<Bloom, 'cleared'>) => p.cleared >= campaign.length
export function freeShops(p: Pick<Bloom, 'cleared'>): Shop[] {
  const open = shops.filter((_, i) => p.cleared >= (i + 1) * rules.chapterSize)
  if (pavilionOpen(p)) open.push('own')
  return open
}
const editable = (p: Owner) => pavilionOpen(p) && !p.run
const nameFor = (text: string) => text.trim().replace(/\s+/g, ' ')
const validName = (text: string) =>
  typeof text === 'string' &&
  !!text &&
  text.length <= rules.maxName &&
  text === nameFor(text) &&
  !/\p{Cc}/u.test(text)
const validKinds = (ids: number[]) =>
  Array.isArray(ids) &&
  ids.length === rules.maxTypes &&
  unique(ids) &&
  ids.every((i) => natural(i, species.length - 1))
const validSet = (p: Owner, ids: string[]) =>
  Array.isArray(ids) && ids.every((id) => p.garden.known.includes(id)) && validKinds(ids.map(kind))
const keyOfSet = (ids: string[]) => ids.join('|')
export function validatePavilion(p: Owner) {
  const b = p.pavilion
  check(b && validName(b.name) && validKinds(b.kinds), 'Invalid pavilion')
  check(
    natural(b.setsRank, economy.ownShopCosts.sets.length) &&
      natural(b.decor, economy.ownShopCosts.decor.length) &&
      Array.isArray(b.sets) &&
      b.sets.length <= studio.sets[b.setsRank] &&
      b.sets.every((ids) => validSet(p, ids)) &&
      unique(b.sets.map(keyOfSet)),
    'Invalid pavilion sets',
  )
  const look = pieces.map((k) => b.look[k])
  check(
    look.every((s) => styles.includes(s)) &&
      (b.decor > 0 || look.every((s) => s === 'own')) &&
      (b.decor > 1 || look.every((s) => s === look[0])),
    'Invalid pavilion style',
  )
  if (!pavilionOpen(p)) {
    check(
      !p.reputation &&
        !p.display.rank &&
        !b.setsRank &&
        !b.decor &&
        !b.sets.length &&
        b.kinds.every((k, i) => k === i),
      'Pavilion is locked',
    )
  } else check(validSet(p, pavilionStock(p)), 'Unavailable pavilion stock')
  const plan = p.run?.plan
  if (plan?.day)
    check(
      freeShops(p).includes(plan.shop) && plan.day.index === p.friends.freeDays + 1 && !p.run?.continued,
      'Unavailable free day',
    )
}

// Store species positions only. A garden color change is immediately visible
// here, while each saved set keeps the actual varieties selected when saved.
export function pavilionStock(p: Owner) {
  return pavilionOpen(p) ? p.pavilion.kinds.map((i) => p.garden.active[i]) : []
}
export function setStock(p: Owner, ids: string[]) {
  if (!editable(p) || !validSet(p, ids)) return false
  p.pavilion.kinds = ids.map(kind)
  for (const id of ids) p.garden.active[kind(id)] = id
  return true
}
export function stockProposal(p: Owner, b: Bouquet) {
  const current = pavilionStock(p),
    wanted = b.stems.map((s) => s.id)
  const missing = wanted.filter((id) => !current.includes(id))
  const ids = pavilionOpen(p) && validBouquet(b, p.garden.known) ? fillStock(b, current, p.garden.known) : []
  const suggested = ids.filter((id) => !wanted.includes(id))
  return { ids, missing, suggested, fits: ids.length === rules.maxTypes && fits(b, current) }
}
export function saveSet(p: Owner, slot = p.pavilion.sets.length) {
  const { sets, setsRank } = p.pavilion
  const ids = pavilionStock(p)
  if (
    !editable(p) ||
    !validSet(p, ids) ||
    !natural(slot, sets.length) ||
    slot >= studio.sets[setsRank] ||
    sets.some((v, i) => i !== slot && keyOfSet(v) === keyOfSet(ids))
  )
    return false
  sets[slot] = ids
  return true
}
export function useSet(p: Owner, slot: number) {
  const { sets } = p.pavilion
  return natural(slot, sets.length - 1) && setStock(p, sets[slot])
}
export function removeSet(p: Owner, slot: number) {
  const { sets } = p.pavilion
  if (!editable(p) || !natural(slot, sets.length - 1)) return false
  sets.splice(slot, 1)
  return true
}
export function renamePavilion(p: Owner, name: string) {
  const text = nameFor(name)
  if (!editable(p) || !validName(text)) return false
  p.pavilion.name = text
  return true
}

export function stylePavilion(p: Owner, style: Shop, piece?: Piece) {
  const b = p.pavilion
  if (!editable(p) || !styles.includes(style)) return false
  if (piece !== undefined) {
    if (!pieces.includes(piece) || b.decor < 2) return false
    b.look[piece] = style
  } else {
    if (!b.decor && style !== 'own') return false
    for (const k of pieces) b.look[k] = style
  }
  return true
}
export function pavilionLook(p: Owner) {
  return { ...p.pavilion.look, sign: p.pavilion.name }
}

export function pavilionOffer(p: Owner, key: PavilionUpgrade) {
  check(pavilionUpgrades.includes(key), 'Unknown pavilion upgrade')
  const rank = key === 'display' ? p.display.rank : key === 'sets' ? p.pavilion.setsRank : p.pavilion.decor
  const costs = economy.ownShopCosts[key]
  const cost = costs[rank] ?? 0
  return { key, rank, max: costs.length, cost, available: editable(p) && cost > 0 && p.coins >= cost }
}
export function buyPavilion(p: Owner, key: PavilionUpgrade) {
  const { available, cost } = pavilionOffer(p, key)
  if (!available) return false
  p.coins -= cost
  if (key === 'display') p.display.rank++
  else if (key === 'sets') p.pavilion.setsRank++
  else p.pavilion.decor++
  return true
}
export const reputationRewards = [
  'sign',
  'boxes',
  'lanterns',
  'signature',
  'gold',
  'arch',
  'canopy',
  'counter',
  'emblem',
] as const
export const rankRewards = (p: Pick<Bloom, 'reputation'>) =>
  reputationRewards.slice(0, tier(p.reputation) - 1)
