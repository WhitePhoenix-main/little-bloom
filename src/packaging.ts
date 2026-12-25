import { balance } from './shop'

// Shared by the paper rack, the swatches and both views of the bouquet.
export const papers = {
  peach: { face: '#ffac74', fold: '#ed7146', edge: '#ffdaab' },
  sky: { face: '#70cbff', fold: '#3585d7', edge: '#c4f4ff' },
  lilac: { face: '#c09aff', fold: '#8855cd', edge: '#ebd6ff' },
}
export const ribbons = {
  mint: { face: '#09c49a', fold: '#008474' },
  berry: { face: '#ff416a', fold: '#bc174a' },
  gold: { face: '#ffbe10', fold: '#c46b02' },
}
export type Paper = keyof typeof papers
export type Ribbon = keyof typeof ribbons
export type Design = { paper: Paper; ribbon: Ribbon }
export type Supply = { phase: 'fold'; color: Paper } | { phase: 'tie'; color: Ribbon }

export const paperColors = Object.keys(papers) as Paper[]
export const ribbonColors = Object.keys(ribbons) as Ribbon[]
export function isRibbon(value: string): value is Ribbon {
  return ribbonColors.some((r) => r === value)
}
export function isDesign(value: { paper: string; ribbon: string }): value is Design {
  return !!value && paperColors.some((p) => p === value.paper) && isRibbon(value.ribbon)
}

const pairs = balance.counter.packaging.map(([paper, ribbon]) => {
  const design = { paper, ribbon }
  if (!isDesign(design)) throw Error('Unknown paper or ribbon in BALANCE.json')
  return design
})
export function orderDesign(shop: number, day: number, guest: number): Design {
  return { ...pairs[(shop + day * balance.counter.packagingDayStep + guest) % pairs.length] }
}

// At thumbnail size keep at least one flower of every requested kind.
export function bouquetKinds(need: number[]) {
  const limit = balance.counter.visibleStems
  const kinds = need.flatMap((n, i) => (n ? [i] : []))
  need.forEach((n, i) => {
    for (let j = 1; j < n && kinds.length < limit; j++) kinds.push(i)
  })
  return kinds
}

// Match each visible flower to a different placement. Keep the order of the
// visible subset even if a large order contains more stems than we can draw.
export function stemOrigins(kinds: number[], order?: number[]) {
  const slots = kinds.map(() => -1)
  let next = 0
  for (const kind of order ?? kinds) {
    const index = kinds.findIndex((k, i) => k === kind && slots[i] === -1)
    if (index >= 0) slots[index] = next++
  }
  return slots
}
