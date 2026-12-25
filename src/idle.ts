import { balance } from './shop'
import type { Journal } from './journal'
import { Profile } from './profile'
import { arrange } from './layout'

const rules = balance.idle
const hour = 3600000

// Validate unclaimed coins from earlier saves. New trips grow flowers only.
export function legacyRate(profile: Profile) {
  const { forest, completed } = profile
  if (!forest.sales && !forest.bouquetStems && !completed) return 0
  const batch = forest.beds.reduce((sum, _, i) => sum + forest.price(i), 0)
  const bonus =
    (forest.hired ? rules.hirePercent : 0) +
    (forest.auto ? rules.autoPercent : 0) +
    Math.min(completed, rules.boostedShifts) * rules.shiftPercent
  return Math.round((batch * rules.salesPerBedPerHour * (100 + bonus)) / 100)
}

export function claimIdle(profile: Profile, journal: Journal) {
  if (journal.status !== 'ok' || !journal.savedAt) return 0
  const elapsed = Date.now() - journal.savedAt
  if (elapsed < rules.minimumSeconds * 1000) return 0
  const seconds = Math.min(elapsed, hour * rules.maxHours) / 1000
  const staged = Profile.restore(profile.snapshot(), arrange(false))
  const total = staged.tendGardens(seconds, true)
  if (!total) return 0
  staged.shift.refill(staged.game)
  if (!journal.save(staged.snapshot())) return 0
  profile.acceptHarvest(staged)
  return total
}
