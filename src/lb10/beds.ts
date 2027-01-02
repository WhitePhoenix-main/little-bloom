import { tr } from '../i18n'
import {
  campaign,
  catalog,
  check,
  colorName,
  colors,
  garden,
  harmony,
  harmonyKeys,
  natural,
  rules,
  sum,
  unique,
} from './catalog'
import { friendBonuses, type FriendOwner } from './friends'
import type { Garden, Grower } from './garden'
import { isTrio } from './horticulture'

type Ledger = Grower & { lastSettlement: number; garden: Garden & { lastEnergy?: number } }
type Trigger = { attempt: number; firstLevel: boolean; free: boolean; success: boolean }
export type BedChange = {
  bed: number
  first: boolean
  sun: number
  key: string
  newHarmony: boolean
  record: number
}
export const openBeds = (p: Pick<Grower, 'cleared'>) =>
  garden.bedsAfter.filter((at) => p.cleared >= at).length
const validBed = (p: Grower, i: number) => natural(i, openBeds(p) - 1)
const rarity = (id: string) => catalog.get(id)?.rarityDraft ?? 0
const percent = 100
const scale = percent * percent

export function bedValue(ids: string[]) {
  const base = sum(ids.map(rarity))
  const { key, points: bonus } = harmony(ids)
  return { base, bonus, total: base + bonus, key }
}

export function production(p: Grower) {
  return sum(p.garden.beds.slice(0, openBeds(p)).map((ids) => bedValue(ids).total))
}

// Both sides of a swap are complete before scoring. A flower must never
// contribute to two simultaneous beds, even for one intermediate frame.
function recordChange(p: Grower, bed: number): BedChange {
  const g = p.garden
  const first = g.beds[bed].length === rules.maxTypes && !g.filled.includes(bed)
  const sun = first ? rules.sunPerBed : 0
  if (first) g.filled.push(bed)
  p.sun += sun
  const key = harmony(g.beds[bed]).key
  const newHarmony = !!key && !g.harmonies.includes(key)
  for (const ids of g.beds) {
    const { key } = harmony(ids)
    if (key && !g.harmonies.includes(key)) g.harmonies.push(key)
  }
  g.record = Math.max(g.record, production(p))
  return { bed, first, sun, key, newHarmony, record: g.record }
}

export function placeFlower(p: Grower, bed: number, id: string, slot?: number): BedChange | null {
  const { known, beds } = p.garden
  if (!validBed(p, bed) || !catalog.has(id) || !known.includes(id)) return null
  const target = beds[bed]
  const source = beds.findIndex((row) => row.includes(id))
  if (source === bed && slot === undefined) return null
  const requested = slot ?? target.length
  if (!natural(requested, rules.maxTypes - 1)) return null
  // Empty slots are stored compactly. Selecting an occupied slot replaces
  // the old flower or exchanges places when both varieties are already planted.
  const index = Math.min(requested, target.length)
  const previous = target[index]
  if (previous === id) return null
  if (source >= 0) {
    const row = beds[source],
      from = row.indexOf(id)
    if (previous) row[from] = previous
    else {
      if (source === bed && from === row.length - 1) return null
      row.splice(from, 1)
    }
  }
  if (previous) target[index] = id
  else target.push(id)
  return recordChange(p, bed)
}

export function removeFlower(p: Grower, bed: number, slot: number): BedChange | null {
  if (!validBed(p, bed) || !natural(slot, p.garden.beds[bed].length - 1)) return null
  p.garden.beds[bed].splice(slot, 1)
  return recordChange(p, bed)
}

// Move a whole composition in one transaction. Other beds keep their
// unaffected flowers. Never score a temporarily duplicated plant.
export function arrangeBed(p: Grower, bed: number, ids: string[]): BedChange | null {
  if (!validBed(p, bed) || !isTrio(p, ids)) return null
  const rows = p.garden.beds
  const before = rows[bed]
  if (before.join() === ids.join()) return null
  const displaced = before.filter((id) => !ids.includes(id))
  const next = rows.map((row, i) =>
    i === bed
      ? [...ids]
      : row.flatMap((id) => {
          if (!ids.includes(id)) return [id]
          const spare = displaced.shift()
          return spare ? [spare] : []
        }),
  )
  p.garden.beds = next
  return recordChange(p, bed)
}

export function tradeBeds(p: Grower, from: number, dest: number): BedChange | null {
  if (!validBed(p, from) || !validBed(p, dest) || from === dest) return null
  const rows = p.garden.beds
  if (!rows[from].length && !rows[dest].length) return null
  const temp = rows[dest]
  rows[dest] = rows[from]
  rows[from] = temp
  return recordChange(p, rows[dest].length === rules.maxTypes ? dest : from)
}

// The record belongs to the whole garden. Preserve the fraction using units
// of one hundredth of a percent, including Flora's bonus on quarter-rate days.
export function fountain(p: Ledger & FriendOwner, event: Trigger) {
  const { garden: g } = p
  const { attempt, firstLevel, free, success } = event
  const none = { energy: 0, sun: 0 }
  if (attempt !== p.lastSettlement || attempt !== p.attempts || attempt <= (g.lastEnergy ?? 0)) return none
  g.lastEnergy = attempt
  if (!success || (free ? p.cleared < campaign.length : !firstLevel)) return none
  const factor = free ? rules.freeEnergy : 1
  const rate = percent + friendBonuses(p).energyBonus
  const earned = Math.round(g.record * rate * percent * factor)
  const pool = Math.round(g.energy * scale) + earned
  const target = rules.energyPerSun * scale
  const sun = Math.floor(pool / target)
  g.energy = (pool % target) / scale
  p.sun += sun
  return { energy: earned / scale, sun }
}

export function validateBeds(p: Ledger) {
  const g = p.garden
  const unlocked = openBeds(p)
  check(Array.isArray(g.beds) && g.beds.length === garden.bedsAfter.length, 'Invalid bed count')
  check(
    Array.isArray(g.filled) && unique(g.filled) && g.filled.every((i) => validBed(p, i)),
    'Invalid bed prizes',
  )
  check(
    Array.isArray(g.harmonies) &&
      unique(g.harmonies) &&
      g.harmonies.every((key) => harmonyKeys.includes(key)),
    'Invalid harmony album',
  )
  check(!g.harmonies.length || g.filled.length, 'Missing harmony bed')
  check(!g.filled.length || g.known.length >= rules.maxTypes, 'Insufficient varieties for a bed')
  for (const [i, row] of g.beds.entries()) {
    check(
      Array.isArray(row) && row.length <= rules.maxTypes && (i < unlocked || !row.length),
      'Locked or crowded bed',
    )
    check(
      row.every((id) => catalog.has(id) && g.known.includes(id)),
      'Missing garden flower',
    )
    if (row.length === rules.maxTypes) check(g.filled.includes(i), 'Unrecorded full bed')
    const { key } = harmony(row)
    if (key) check(g.harmonies.includes(key), 'Unrecorded harmony')
  }
  check(unique(g.beds.flat()), 'Duplicate decorative variety')
  const possible = g.known
    .map(rarity)
    .sort((a, b) => b - a)
    .slice(0, unlocked * rules.maxTypes)
  const max = sum(possible) + Math.floor(possible.length / rules.maxTypes) * Math.max(...rules.harmonyPoints)
  check(natural(g.record, max) && g.record >= production(p), 'Invalid garden record')
  check(
    Number.isFinite(g.energy) &&
      g.energy >= 0 &&
      g.energy < rules.energyPerSun &&
      Math.round(g.energy * scale) / scale === g.energy,
    'Invalid fountain balance',
  )
  check(natural(g.lastEnergy ?? 0, p.lastSettlement), 'Invalid fountain transaction')
}

const specialNames: Record<string, [string, string]> = {
  'red orange yellow': ['Золотой час', 'Golden Hour'],
  'red pink violet': ['Дикая роза', 'Wild Rose'],
  'white pink lilac': ['Весенний свет', 'Spring Light'],
  'white blue sky': ['Белый парус', 'White Sail'],
  'blue violet lilac': ['Сумерки', 'Twilight'],
  'peach pink yellow': ['Рассвет', 'Daybreak'],
  'white pink coral': ['Морская пена', 'Sea Foam'],
  'raspberry violet coral': ['Ягодный сад', 'Berry Garden'],
  'legend legend legend': ['Три легенды', 'Three Legends'],
}
const shade = (color: string) => colorName('tulip.' + color)

export function harmonyName(key: string) {
  if (key === 'rainbow') return tr('Радуга', 'Rainbow')
  if (key === 'family') return tr('Семейство', 'Family')
  if (colors.includes(key)) return shade(key) + tr(' сад', ' Garden')
  if (Object.hasOwn(specialNames, key)) return tr(...specialNames[key])
  return tr('Без гармонии', 'No harmony')
}

export function harmonyHint(key: string) {
  if (key === 'rainbow') return tr('Три разных вида и цвета', 'Three different species and colours')
  if (key === 'family') return tr('Три оттенка одного вида', 'Three shades of one species')
  if (colors.includes(key)) return tr('Три вида · ', 'Three species · ') + shade(key)
  if (key === 'legend legend legend') return tr('Три легендарных сорта', 'Three legendary varieties')
  if (garden.specialHarmony.includes(key)) return key.split(' ').map(shade).join(' · ')
  return tr('Собери три разных сорта', 'Choose three different varieties')
}
