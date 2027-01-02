import {
  catalog,
  config,
  flower,
  harmony,
  kind,
  materialIds,
  natural,
  rules,
  shapes,
  studio,
  sum,
  unique,
  type Paper,
  type Ribbon,
  type Charm,
  type Shape,
} from './catalog'
import { tr } from '../i18n'

export type Stem = { id: string; count: number }
export type Bouquet = {
  version: 1
  id: string
  name: string
  stems: Stem[]
  main: string
  shape: Shape
  bySlot: string[]
  paper: Paper
  ribbon: Ribbon
  charm: Charm | null
}
export type Entry = { bouquet: Bouquet; sales: number; revenue: number }
// A profile can include extra metadata. Its original stays in the save, but
// a new order must not embed another copy for every matching customer.
// Copy the actual slots and order rather than normalizing an invalid design.
export function copyDesign(b: Bouquet): Bouquet {
  return {
    version: b.version,
    id: b.id,
    name: b.name,
    stems: b.stems.map(({ id, count }) => ({ id, count })),
    main: b.main,
    shape: b.shape,
    paper: b.paper,
    ribbon: b.ribbon,
    charm: b.charm,
    bySlot: [...b.bySlot],
  }
}
export type Draft = {
  value: Bouquet
  from: 'display' | 'finale'
  target?: string
  pending?: string
  waiting?: string[]
  selected: number
}
// v17 originally stored a single pending colour. Keep reading it as the most
// recent request, with any earlier requests following in harvest-independent order.
export const draftRequests = (draft?: Draft): string[] =>
  draft?.pending ? [draft.pending, ...(draft.waiting ?? [])] : []
function setRequests(draft: Draft, requests: string[]) {
  const [first, ...rest] = requests
  if (first) draft.pending = first
  else delete draft.pending
  const stem = first && draft.value.stems.find((s) => kind(s.id) === kind(first))
  if (stem) draft.target = stem.id
  else delete draft.target
  if (rest.length) draft.waiting = rest
  else delete draft.waiting
}
export function requestVariety(draft: Draft, id: string) {
  draft.selected = kind(id)
  setRequests(draft, [id, ...draftRequests(draft).filter((x) => x !== id)])
}
export function confirmVariety(draft: Draft, id: string) {
  draft.selected = kind(id)
  setRequests(
    draft,
    draftRequests(draft).filter((x) => x !== id),
  )
}
export type Showcase = { entries: Entry[]; featured: string; rank: number; serial: number; draft?: Draft }
export const newDisplay = (): Showcase => ({ entries: [], featured: '', rank: 0, serial: 0 })
export const templates = config.bouquet.templatesDraft
export const templateFor = (shape: Shape, n: number) => templates.find((t) => t.shape === shape && t.n === n)
export const total = (b: Bouquet) => sum(b.stems.map((x) => x.count))
export const contents = (b: Bouquet) => b.stems.flatMap((s) => Array<string>(s.count).fill(s.id))
const compare = (a: Stem, b: Stem) => kind(a.id) - kind(b.id)
export function arrangeSlots(stems: Stem[], main: string) {
  // Put the accent first. For symmetrical pairs, tall flowers sit behind the short ones.
  const rest = stems.map((s) => ({ ...s, count: s.count - Number(s.id === main) })).filter((s) => s.count > 0)
  rest.sort((a, b) => Number(b.count >= 2) - Number(a.count >= 2) || kind(b.id) - kind(a.id))
  const slots = main ? [main] : []
  for (const s of rest) {
    if (s.count >= 2) {
      slots.push(s.id, s.id)
      s.count -= 2
    }
  }
  for (const s of rest) for (let i = 0; i < s.count; i++) slots.push(s.id)
  return slots
}
function layout(b: Bouquet) {
  b.stems.sort(compare)
  if (!b.stems.some((s) => s.id === b.main)) b.main = b.stems[0]?.id ?? ''
  if (!templateFor(b.shape, total(b))) b.shape = 'classic'
  b.bySlot = arrangeSlots(b.stems, b.main)
  return b
}
export function bouquet(
  ids: string[],
  fields: Partial<Pick<Bouquet, 'id' | 'name' | 'main' | 'shape' | 'paper' | 'ribbon' | 'charm'>> = {},
) {
  const stems = Array.from(new Set(ids), (id) => ({ id, count: ids.filter((x) => x === id).length }))
  if (
    ids.length > rules.maxStems ||
    stems.length > rules.maxTypes ||
    !unique(stems.map((s) => flower(s.id))) ||
    ids.some((id) => !catalog.has(id))
  )
    throw Error('Invalid flowers')
  return layout({
    version: 1,
    id: '',
    name: '',
    stems,
    main: ids[0] ?? '',
    shape: 'classic',
    paper: 'cream',
    ribbon: 'red',
    charm: null,
    bySlot: [],
    ...fields,
  })
}
export function summerMorning() {
  const { bySlot, shape, name, main, paper, ribbon } = config.bouquet.canonical
  return bouquet(bySlot, {
    shape: shape as Shape,
    name: tr(name, 'Summer Morning'),
    main,
    paper: paper as Paper,
    ribbon: ribbon as Ribbon,
  })
}
export function validBouquet(b: Bouquet, known?: string[], draft = false) {
  return (
    !!b &&
    b.version === 1 &&
    typeof b.id === 'string' &&
    typeof b.name === 'string' &&
    b.name.length <= rules.maxName &&
    Array.isArray(b.stems) &&
    b.stems.length <= rules.maxTypes &&
    b.stems.every(
      (s) =>
        catalog.has(s.id) &&
        (!known || known.includes(s.id)) &&
        natural(s.count, rules.maxStems) &&
        s.count > 0,
    ) &&
    unique(b.stems.map((s) => kind(s.id))) &&
    b.stems.every((s, i) => !i || compare(b.stems[i - 1], s) < 0) &&
    shapes.includes(b.shape) &&
    (!!templateFor(b.shape, total(b)) || (draft && !total(b) && b.shape === 'classic' && !b.main)) &&
    b.stems.some((s) => s.id === b.main) === !!total(b) &&
    Array.isArray(b.bySlot) &&
    JSON.stringify(b.bySlot) === JSON.stringify(arrangeSlots(b.stems, b.main)) &&
    materialIds('paper').includes(b.paper) &&
    materialIds('ribbon').includes(b.ribbon) &&
    (b.charm === null || materialIds('charm').includes(b.charm))
  )
}
export type EditResult = 'changed' | 'fallback' | 'locked' | 'replace' | 'full' | 'invalid'
export function pickColor(b: Bouquet, id: string, known: string[], replace?: string): EditResult {
  if (!catalog.has(id) || !known.includes(id)) return 'locked'
  const same = b.stems.find((s) => flower(s.id) === flower(id))
  const needsChoice = b.stems.length === rules.maxTypes || total(b) === rules.maxStems
  const target = same ?? (needsChoice ? b.stems.find((s) => s.id === replace) : undefined)
  if (!target && needsChoice) return 'replace'
  if (target) {
    if (target.id === b.main) b.main = id
    target.id = id
  } else b.stems.push({ id, count: 1 })
  layout(b)
  return 'changed'
}
export function stepCount(b: Bouquet, id: string, delta: 1 | -1): EditResult {
  const stem = b.stems.find((x) => x.id === id)
  if (!stem || ![1, -1].includes(delta)) return 'invalid'
  if (delta > 0 && total(b) >= rules.maxStems) return 'full'
  const shape = b.shape
  stem.count += delta
  b.stems = b.stems.filter((x) => x.count)
  layout(b)
  return shape !== b.shape ? 'fallback' : 'changed'
}
export function accent(b: Bouquet, id: string) {
  if (!b.stems.some((s) => s.id === id)) return false
  b.main = id
  layout(b)
  return true
}
export function reshape(b: Bouquet, shape: Shape) {
  if (!templateFor(shape, total(b))) return false
  b.shape = shape
  return true
}
export const actionKey = (b: Bouquet) => [contents(b).join(','), b.paper, b.ribbon, b.charm].join('|')
export const fits = (b: Bouquet, stock: string[]) => b.stems.every((s) => stock.includes(s.id))
export const fillStock = (b: Bouquet, stock: string[], known: string[]) => {
  const ids = b.stems.map((s) => s.id)
  for (const id of [...stock, ...known]) {
    if (ids.length === rules.maxTypes) break
    if (known.includes(id) && !ids.some((a) => kind(a) === kind(id))) ids.push(id)
  }
  return ids
}
export const amount = (base: number, ...percent: number[]) => Math.round((base * (100 + sum(percent))) / 100)
export const ownBase = (b: Bouquet) =>
  studio.price.flat + studio.price.stem * total(b) + (b.charm ? studio.price.charm : 0)
export const harmonyRate = (b: Bouquet) => studio.price.harmony[harmony(b.stems.map((s) => s.id)).points]
export const signaturePrice = (b: Bouquet, shiftBonus = 0) =>
  amount(ownBase(b), studio.price.signature, harmonyRate(b), shiftBonus)
export function saveBouquet(store: Showcase, known: string[]) {
  if (!store.draft) return 'empty'
  const b = structuredClone(store.draft.value)
  b.name = b.name.trim()
  if (!b.name || !validBouquet(b, known)) return 'empty'
  const old = store.entries.find((x) => x.bouquet.id === b.id)
  if (store.entries.some((x) => x !== old && actionKey(x.bouquet) === actionKey(b))) return 'duplicate'
  if (old) old.bouquet = b
  else {
    if (store.entries.length >= studio.display[store.rank]) return 'full'
    b.id = 'bouquet-' + ++store.serial
    store.entries.push({ bouquet: b, sales: 0, revenue: 0 })
    if (!store.featured) store.featured = b.id
  }
  delete store.draft
  return 'saved'
}
