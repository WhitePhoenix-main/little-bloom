import { Profile } from '../profile'
import { arrange } from '../layout'
import { lakeBalance } from '../lake'
import data from './legacy-early-data.json'
import { bool, check, integer } from './legacy-early-checks'
import { paths, greenhouse, type Trail, type Nursery } from './legacy-early-garden'
import { terraces, islands, type Stream, type Mail } from './legacy-early-water'
import { street, type Street } from './legacy-early-craft'
import { seasons, type Park } from './legacy-early-park'
import { shows, type Festival } from './legacy-early-festival'

type Archive = {
  trail?: Trail | null
  nursery?: Nursery | null
  stream?: Stream | null
  mail?: Mail | null
  craft?: Street | null
  park?: Park | null
  festival?: Festival | null
  active: string
  claimed: number
  goals: unknown
  dewMode: string
  sunLeft: number
  lake: {
    extra: { levels: { basket: number }; stock: number[]; reserve?: number | null; bouquets: number[][] }
  }
}

// Forest and pier receipts use the common reader. Later releases expanded
// the last three basket sizes, so also enforce the original stock ceilings.
function checkCapacity(snapshot: Archive) {
  const x = snapshot.lake.extra,
    cap = data.lake[x.levels.basket]
  check(x.stock.every((v) => v <= cap))
  const menu = lakeBalance.voyages.flatMap((v) => v.recipes)
  for (const [i, sent] of x.bouquets.entries())
    if (sent.some(Boolean) || x.reserve === i) check(Math.max(...menu[i].need) <= cap)
}

// Attach the original record unchanged in storage.ts. Do not mix retired
// puzzle purchases or counters into the new campaign. Reconstruct only the
// unspent sunshine, which was shared with the two surviving shops.
export function readClassic(raw: unknown) {
  const s = structuredClone(raw) as Archive
  const layout = arrange(false)
  const sections = s && [s.trail, s.nursery, s.stream, s.mail, s.craft, s.park, s.festival]
  if (!sections || sections.every((section) => section == null)) {
    const profile = Profile.readSnapshot(s, layout)
    return { profile, sun: profile.sunshine }
  }
  check(s.trail && Array.isArray(s.goals) && typeof s.dewMode === 'string' && Number.isFinite(s.sunLeft))
  // In ce338c9 a rewrite preserved the retired sections beside a complete
  // new shift ledger. The two writers used different basket capacities.
  const rewritten = 'shifts' in s
  if (rewritten) {
    check(s.shifts && 'campaign' in s && 'forestIncome' in s && Number.isFinite(s.forestIncome))
    check(!s.trail.active || s.campaign === null)
  } else check(['campaign', 'forestIncome', 'welcomeSun', 'awards'].every((k) => !(k in s)))
  let active = s.active === 'lake',
    present = true
  for (const branch of sections) {
    if (branch == null) {
      present = false
      continue
    }
    check(present && bool(branch.active) && (!branch.active || active))
    active = branch.active
  }
  const gifts = earnedSun(s, s.trail)
  const visits = sections.filter((section) => section != null).length
  const profile = Profile.readSnapshot({ ...s, claimed: 0 }, layout, visits)
  check(profile.lake && profile.lake.stars >= data.trail.pierStars)
  if (!rewritten) checkCapacity(s)
  const earned = profile.sunshine + gifts
  check(integer(s.claimed, earned + 1))
  return { profile, sun: earned - s.claimed }
}

function earnedSun(s: Archive, trail: Trail) {
  const blooms = paths(trail)
  let earned = blooms
  if (!s.nursery) return earned
  check(blooms)
  const { complete, known } = greenhouse(s.nursery, blooms)
  earned += Math.floor(complete / data.nursery.perSun)
  if (!s.stream) return earned
  check(complete)
  const streams = terraces(s.stream)
  earned += streams
  if (!s.mail) return earned
  check(streams)
  const ports = islands(s.mail)
  earned += ports
  if (!s.craft) return earned
  check(ports)
  const shops = street(s.craft, ports)
  earned += shops
  if (!s.park) return earned
  check(shops)
  const parks = seasons(s.park)
  earned += parks
  if (s.festival) {
    check(parks >= data.festival.seasons)
    earned += shows(s.festival, {
      known,
      blooms,
      islands: ports,
      terraces: streams,
      shops,
      invitation: s.craft.choices[0],
    })
  }
  return earned
}
