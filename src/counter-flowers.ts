import daisy from './art/desk-daisy.webp?inline'
import tulip from './art/desk-tulip.webp?inline'
import lavender from './art/desk-lavender.webp?inline'
import daisies from './art/bunch-daisy.webp?inline'
import tulips from './art/bunch-tulip.webp?inline'
import lavenders from './art/bunch-lavender.webp?inline'
import type { Outlet } from './campaign'
import { artFor } from './ui'

// Individual stems identify recipe quantities. Finished samples, trays and
// handoffs use the same fuller illustrations, one group per ingredient.
const flowers = (images: string[]) =>
  images.map(
    (src) =>
      `<svg viewBox="0 0 48 48" aria-hidden="true"><image href="${src}" width="48" height="48"/></svg>`,
  )
const singles = flowers([daisy, tulip, lavender])
const bunches = flowers([daisies, tulips, lavenders])
export const orderArt = (outlet?: Outlet) => (outlet ? artFor(outlet) : singles)
export const bouquetFlowers = (outlet?: Outlet) => (outlet ? artFor(outlet) : bunches)
