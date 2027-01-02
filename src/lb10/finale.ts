import { campaign, cap, supplies } from './catalog'
import { saveBouquet, validBouquet, type Bouquet } from './bouquet'
import { setStock, stockProposal } from './pavilion'
import type { Bloom } from './profile'
import type { Plan } from './order'

const finalShifts = campaign[campaign.length - 1].shifts
export const lastShift = finalShifts[finalShifts.length - 1]
export const lastPartId = campaign.length + '.' + (finalShifts.length - 1)
export function validFinale(p: Bloom, b: Bouquet) {
  const n = campaign.length
  return (
    cap(p.cleared) === n &&
    validBouquet(b, p.garden.known) &&
    b.id === '' &&
    b.name.trim().length > 0 &&
    supplies('paper', n).includes(b.paper) &&
    supplies('ribbon', n).includes(b.ribbon) &&
    (!b.charm || supplies('charm', n).includes(b.charm))
  )
}
// The design and its future sales are separate. A failed finale can be
// retried with the same design, without creating an entry before the win.
export function keepFinale(p: Bloom) {
  const draft = p.display.draft
  if (!draft || draft.from !== 'finale' || !validFinale(p, draft.value)) return false
  p.finale = structuredClone(draft.value)
  p.finale.name = p.finale.name.trim()
  delete p.display.draft
  return true
}
export function openShowcase(p: Bloom, plan: Plan) {
  if (plan.id !== lastShift.id || p.cleared !== campaign.length || p.display.entries.length) return false
  const design = plan.guests.at(-1)?.orders.at(-1)?.bouquet
  if (!design || !validFinale(p, design)) return false
  const unconfirmed = p.display.draft
  p.finale = structuredClone(design)
  const d = p.display
  d.draft = { value: p.finale, from: 'finale', selected: 0 }
  if (saveBouquet(d, p.garden.known) !== 'saved') throw Error('Could not display final bouquet')
  const first = d.entries[0].bouquet
  if (!setStock(p, stockProposal(p, first).ids)) throw Error('Could not synchronize the opening stock')
  // If the player set a different draft aside, keep it attached to the new
  // entry. The player can finish editing without needing a second paid slot.
  if (unconfirmed)
    d.draft = { ...unconfirmed, from: 'display', value: { ...unconfirmed.value, id: first.id } }
  return true
}
