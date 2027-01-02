import { tr } from '../i18n'
import { check, config, economy, garden, kind, natural, species, speciesName } from './catalog'
import type { Plan, Shop } from './order'

export type Equipment = {
  bucket: number[]
  bed: number[]
  paper: number[]
  bow: number[]
  estate: number[]
}
export type Upgrade = keyof Equipment
export type Offer = {
  kind: Upgrade
  index: number
  title: string
  rank: number
  max: number
  after: number
  value: string
  next: string
  cost: number
  locked: boolean
  available: boolean
}
type Owner = { gear: Equipment; coins: number; cleared: number }

export const shops: Shop[] = ['forest', 'lake', 'east']
export const home = (i: number) => Math.floor(i / config.rules.maxTypes)
const kinds: Upgrade[] = ['bucket', 'bed', 'paper', 'bow', 'estate']
const local = (kind: Upgrade) => kind === 'bucket' || kind === 'bed'

export function newEquipment(): Equipment {
  return {
    bucket: species.map((_, i) => (economy.upgradeCosts[home(i)].bucket[0] === 0 ? 2 : 1)),
    bed: species.map(() => 1),
    paper: shops.map(() => 1),
    bow: shops.map(() => 1),
    estate: shops.map(() => 0),
  }
}

// The first rank is unlocked by the story. Never downgrade a purchased helper.
export function equipUnlocked(p: Owner) {
  economy.estateAfter.forEach(([at], i) => {
    if (p.cleared >= at && !p.gear.estate[i]) p.gear.estate[i] = 1
  })
}

function requiredLevel(k: Upgrade, i: number, rank: number) {
  if (k === 'estate') return economy.estateAfter[i][rank]
  const at = {
    bucket: economy.bucketAfterLocal,
    bed: economy.bedAfterLocalDraft,
    paper: economy.paperAfterLocalDraft,
    bow: economy.bowAfterLocalDraft,
  }
  const index = local(k) ? home(i) : i
  return Math.max(
    index * config.rules.chapterSize + at[k][rank - 1],
    local(k) ? garden.unlockAtLevel[i] - 1 : 0,
  )
}

export function validateEquipment(p: Owner) {
  const initial = newEquipment()
  for (const k of kinds) {
    const ranks = p.gear?.[k]
    check(Array.isArray(ranks) && ranks.length === initial[k].length, 'Invalid equipment')
    for (let i = 0; i < ranks.length; i++) {
      const first = initial[k][i],
        max = economy.upgradeCosts[local(k) ? home(i) : i][k].length + (k === 'estate' ? 0 : 1)
      const n = ranks[i]
      check(natural(n, max) && n >= first, 'Invalid equipment rank')
      if (n > first) check(requiredLevel(k, i, n - 1) <= p.cleared, 'Locked upgrade')
      if (k === 'estate' && !n) check(p.cleared < economy.estateAfter[i][0], 'Missing helper')
    }
  }
}

export function gearFor(
  p: Pick<Owner, 'gear'>,
  shop: Shop,
  ids: string[],
): Pick<Plan, 'buckets' | 'helpers' | 'paperSeconds' | 'bowSeconds'> {
  const { gear } = p
  const rank = (k: 'paper' | 'bow') => (shop === 'own' ? Math.max(...gear[k]) : gear[k][shops.indexOf(shop)])
  return {
    buckets: ids.map((id) => {
      const i = kind(id)
      return { id, capacity: gear.bucket[i], seconds: economy.bedSeconds[home(i)][gear.bed[i] - 1] }
    }),
    paperSeconds: economy.paperSeconds[rank('paper') - 1],
    bowSeconds: economy.bowSeconds[rank('bow') - 1],
    helpers: [...gear.estate],
  }
}

function title(k: Upgrade, i: number) {
  switch (k) {
    case 'bucket':
      return tr('Ведро', 'Bucket') + ' · ' + speciesName(i)
    case 'bed':
      return tr('Клумба', 'Flower bed') + ' · ' + speciesName(i)
    case 'paper':
      return tr('Упаковка', 'Wrapping station')
    case 'bow':
      return tr('Банты', 'Ribbon station')
    case 'estate':
      return tr(['Буся', 'Мельница', 'Мастерская'][i], ['Busya', 'Watermill', 'Workshop'][i])
  }
}

function effect(k: Upgrade, i: number, rank: number): string {
  const { counter } = config
  const seconds = (n: number) => tr(String(n).replace('.', ',') + ' с', n + ' s')
  switch (k) {
    case 'bucket':
      return tr('Запас ' + rank, 'Stock ' + rank)
    case 'bed':
      return '+1 / ' + seconds(economy.bedSeconds[home(i)][rank - 1])
    case 'paper':
      return seconds(economy.paperSeconds[rank - 1])
    case 'bow':
      return seconds(economy.bowSeconds[rank - 1])
    case 'estate': {
      if (!rank) return tr('Ещё не открыт', 'Locked')
      const n = [counter.beeEvery, counter.millEvery, counter.atelierEvery][i][rank - 1]
      return [
        tr(
          `Каждая ${n}-я упаковка за ${seconds(counter.beeSeconds)}`,
          `Every ${n} wraps in ${seconds(counter.beeSeconds)}`,
        ),
        tr(`+1 во все вёдра за ${n} выдач`, `+1 in each bucket every ${n} sales`),
        tr(`Автобант и брошь раз в ${n} букетов`, `Auto bow and charm every ${n} bouquets`),
      ][i]
    }
  }
}

export function offer(p: Owner, kind: Upgrade, index: number): Offer {
  check(kinds.includes(kind) && natural(index, p.gear[kind].length - 1), 'Unknown upgrade')
  const rank = p.gear[kind][index]
  const costs = economy.upgradeCosts[local(kind) ? home(index) : index][kind]
  const max = costs.length + (kind === 'estate' ? 0 : 1)
  const cost = rank === max ? 0 : costs[kind === 'estate' ? rank : rank - 1]
  const after = rank === max ? 0 : requiredLevel(kind, index, rank)
  const locked = p.cleared < after
  return {
    kind,
    index,
    title: title(kind, index),
    rank,
    max,
    cost,
    after,
    locked,
    value: effect(kind, index, rank),
    next: rank === max ? '' : effect(kind, index, rank + 1),
    available: rank < max && !locked && cost > 0 && p.coins >= cost,
  }
}

export function offers(p: Owner, index: number) {
  check(natural(index, shops.length - 1), 'Unknown equipment chapter')
  const list: Offer[] = []
  species.forEach((_, i) => {
    if (home(i) === index) list.push(offer(p, 'bucket', i), offer(p, 'bed', i))
  })
  return [...list, offer(p, 'paper', index), offer(p, 'bow', index), offer(p, 'estate', index)]
}

export function buy(p: Owner, k: Upgrade, index: number) {
  const next = offer(p, k, index)
  if (!next.available) return false
  p.coins -= next.cost
  p.gear[k][index]++
  return true
}
