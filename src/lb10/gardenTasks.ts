import type { UI } from './ui'
import { mailEvent, updateMail } from './daily'
import type { BedEvent, GardenAction } from './tasks'
import { postalNotice } from './mailView'

type GreenhouseAction = 'plant' | 'harvest'

// These actions can remove their own objective from the eligible list.
// Choose today's tasks from the garden before the action, as opening mail would.
// Commit a fresh day and its reward only after the operation succeeds.
export function beginGardenTask(ui: UI, type: GreenhouseAction) {
  const now = Date.now()
  const sun = ui.p.sun
  const mail = structuredClone(ui.p.mail)
  const changed = updateMail({ ...ui.p, mail }, now)
  return () => {
    if (changed) ui.p.mail = mail
    return postalNotice(mailEvent(ui.p, now, type === 'plant' ? { type, cost: sun - ui.p.sun } : { type }))
  }
}

// Caller commits the gardener's action together with any reward.
export const gardenTask = (ui: UI, action: Exclude<GardenAction, GreenhouseAction> | BedEvent) =>
  postalNotice(mailEvent(ui.p, Date.now(), typeof action === 'string' ? { type: action } : action))
