import { Profile } from '../src/profile'
import { levelCount } from '../src/campaign'
import { balance, type Layout } from '../src/sim'

// Exercise pre-v16 tickets, receipts and saves with their own original rules.
// Migration into the live chapter is covered separately in forest.test.ts.
export const legacyLevelCount = (i: number) => (i === 0 ? balance.campaign.introLevels : levelCount(i))
export class LegacyProfile extends Profile {
  constructor(layout: Layout) {
    super(layout, 'legacy')
  }
  static override restore(raw: unknown, layout: Layout) {
    return Profile.readSnapshot(raw, layout)
  }
}
