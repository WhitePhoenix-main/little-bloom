// Imported exclusively by a Vite development-only branch, never from a saved game.
import { campaign, catalog, rules } from './catalog'
import { syncFriends } from './friends'
import { bouquet, fillStock, harmonyRate, ownBase, summerMorning, type Bouquet } from './bouquet'
import { addVariety, unlockBase } from './garden'
import { fresh, type Bloom } from './profile'
import { equipUnlocked, gearFor } from './equipment'
import type { Plan } from './order'
import { planFor } from './plan'
import type { UI } from './ui'

export function through(level: number) {
  const p = fresh()
  p.cleared = level
  p.giftDeferred = level >= rules.gardenAfter
  p.coins = 840
  p.sun = 16
  for (const l of campaign.slice(0, level))
    for (const s of l.shifts) {
      p.marks[s.id] = { a: true, b: true, paid: s.firstWinTargetCoins, seconds: s.targetSeconds }
      p.wins++
    }
  p.attempts = p.wins
  equipUnlocked(p)
  unlockBase(p)
  syncFriends(p)
  return p
}
export function studioFixture() {
  const p = through(campaign.length)
  for (const color of ['red', 'yellow', 'violet', 'pink', 'orange', 'lilac', 'blue', 'sky', 'peach'])
    addVariety(p, 'daisy.' + color)
  p.display.draft = { value: summerMorning(), from: 'display', selected: 0 }
  return p
}
export function completeAlbum() {
  const p = through(campaign.length)
  for (const id of catalog.keys()) addVariety(p, id)
  return p
}

// Scripted recipes exercise the same queue, click targets and accounting as an
// actual shift. Fixtures have an isolated journal and disappear from Vite builds.
export function counterFixture(p: Bloom, signature?: Bouquet): Plan {
  const [d, t, l] = p.garden.active
  const ids = signature ? fillStock(signature, [d, t, l], p.garden.known) : [d, t, l]
  const recipes = signature
    ? [[signature]]
    : [
        [bouquet([d, t, l]), bouquet([t, t, d], { shape: 'cloud', ribbon: 'pink', paper: 'pink' })],
        [bouquet([l, d, l], { paper: 'sky', ribbon: 'gold', shape: 'crown' })],
        [
          bouquet([d, t, l], { ribbon: 'pink', shape: 'waterfall' }),
          bouquet([t], { paper: 'lilac', ribbon: 'blue' }),
          bouquet([l, t, d, t, d], { paper: 'pink', ribbon: 'red', shape: 'cloud', charm: 'heart' }),
        ],
      ]
  const guests = recipes.map((items, i) => ({
    at: 0,
    friend: ['lea', 'rik', 'marta'][i],
    patience: 100,
    orders: items.map((b) => ({
      bouquet: b,
      price: ownBase(b),
      ...(signature ? { signature: signature.id } : {}),
      bonus: harmonyRate(b),
    })),
  }))
  const count = recipes.flat().length
  return {
    id: signature ? 'studio-sale' : 'orders',
    level: campaign.length,
    part: 0,
    shop: 'own',
    seats: 3,
    required: count,
    maxLost: 0,
    guests,
    goals: [{ kind: 'served', value: count }],
    firstWinTargetCoins: 0,
    free: true,
    targetSeconds: 200,
    ...gearFor(p, 'own', ids),
  }
}
export function connectPreview(ui: UI, start: (plan: Plan) => void) {
  ui.actions.rehearse = () => start(planFor(ui.p, 1, 0))
  ui.actions.previewShift = () => {
    const entry = ui.p.display.entries.find((e) => e.bouquet.id === ui.p.display.featured)
    if (entry) start(counterFixture(ui.p, entry.bouquet))
  }
}
