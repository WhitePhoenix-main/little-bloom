import { keyFor } from './art/arrangement'
import { paint } from './art/draw'
import { tier } from './catalog'
import { createRun } from './counter'
import type { Plan } from './order'
import { pavilionLook } from './pavilion'
import type { Bloom } from './profile'
import { paintGoods } from './shopDecor'
import { paintFriends } from './shopFriends'
import { scenery } from './shopScenery'
import { makeShelves, workshop } from './shopView'

let pending: { key: string; frame: number } | undefined
let finished: string | undefined

// Ask the very same renderers for the opening artwork while the player
// reads the briefing. Their bounded caches own the originals. The detached
// preview has no listeners, live timers, journal writes or visible controls.
export function warmShop(plan: Plan, p: Bloom) {
  if (typeof requestAnimationFrame === 'undefined' || p.run || document.hidden) return
  const rank = tier(p.reputation)
  const look = plan.shop === 'own' ? pavilionLook(p) : undefined
  const key = JSON.stringify([
    plan.shop,
    plan.level,
    rank,
    look,
    plan.buckets.map((b) => b.id),
    plan.guests.slice(0, plan.seats).map((g) => [g.friend, g.orders.map((o) => keyFor(o.bouquet))]),
  ])
  if (pending?.key === key) return
  if (pending) cancelAnimationFrame(pending.frame)
  pending = undefined
  if (finished === key) return

  const stages = [prepare]
  function prepare() {
    const sample = createRun(plan, p.attempts + 1)
    const board = document.createElement('div')
    board.innerHTML = workshop(sample, makeShelves(sample, p))
    if (plan.shop !== 'forest') stages.push(() => scenery(board, plan.shop, rank, look))
    for (const row of board.querySelectorAll('.sb-well,.sb-shelf')) stages.push(() => paintGoods(row))
    stages.push(
      () => paint(board),
      () => paintFriends(board),
    )
  }
  function next() {
    pending = undefined
    if (
      p.run ||
      document.hidden ||
      !document.querySelector('#bloom:not([inert])>.screen:last-child:is(.prepare,.free)')
    )
      return
    const draw = stages.shift()!
    draw()
    if (stages.length) pending = { key, frame: requestAnimationFrame(next) }
    else finished = key
  }
  // Give the real preparation panel a frame of its own.
  pending = {
    key,
    frame: requestAnimationFrame(() => {
      pending = { key, frame: requestAnimationFrame(next) }
    }),
  }
}
