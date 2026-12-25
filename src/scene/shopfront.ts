import type { CounterFrame, CounterQueue, Visit } from '../counter'
import type { Profile } from '../profile'
import daisies from '../art/stock-daisy.webp?inline'
import tulips from '../art/stock-tulip.webp?inline'
import lavender from '../art/stock-lavender.webp?inline'
import { customer } from './guest'
import { guestHeight, guestUnit } from './guest-motion'
import { trayBouquet } from './tray-bouquet'

// A labelled bin always identifies the variety. The flowers rise as it fills.
function planter(parent: HTMLElement, src: string, i: number) {
  const pot = document.createElement('div')
  pot.className = 'counter-pot'
  pot.style.left = `calc(50% + ${i - 1} * var(--interval))`
  const flowers = new Image()
  flowers.src = src
  pot.append(flowers)
  parent.append(pot)
  return (p: Profile) => {
    if (p.shift.outlet) return
    const bed = p.game.beds[i]
    const stock = p.shift.available(p.game, i)
    const growth =
      bed.phase === 'growing' ? bed.progress : bed.phase === 'ready' && !p.shift.state.cut[i] ? 1 : 0
    pot.classList.toggle('sealed', !bed.level)
    const fill = stock ? 1 : growth
    flowers.style.transform = 'scaleY(' + (0.87 + fill * 0.13) + ')'
  }
}

export function shopfront() {
  const scene = document.createElement('div')
  scene.className = 'shop-front'
  scene.setAttribute('aria-hidden', 'true')
  scene.innerHTML = `<div class="customer-room"></div>
    <div class="flower-desk"></div>
    <div class="counter-guests"></div>
    <div class="display-tray"></div><div class="display-tray right"></div>`
  document.querySelector('main')!.prepend(scene)
  const guests = scene.querySelector<HTMLElement>('.counter-guests')!
  const trays = scene.querySelectorAll('.display-tray')
  const cast = new Map<
    Visit['ticket'],
    ReturnType<typeof customer> & { bouquet: ReturnType<typeof trayBouquet> }
  >()
  const pots = [daisies, tulips, lavender].map((src, i) => planter(scene, src, i))
  function arrange(f: CounterFrame, location: number, accent: string) {
    scene.style.setProperty('--shop-tint', accent)
    scene.classList.toggle('tinted', location !== 0)
    scene.style.setProperty('--guest-size', (innerHeight / f.h) * guestUnit(f) * guestHeight + 'px')
  }
  function pose(p: Profile, f: CounterFrame, queue: CounterQueue, instant: boolean) {
    const time = p.game.time
    for (const [ticket, actor] of cast) {
      if (!queue.visits.some((v) => v.ticket === ticket) && !queue.leaving.some((v) => v.ticket === ticket)) {
        actor.remove()
        actor.bouquet.remove()
        cast.delete(ticket)
      }
    }
    for (const visit of [...queue.leaving, ...queue.visits]) {
      const { ticket, lane, start, stop } = visit
      if (time < start) continue
      let actor = cast.get(ticket)
      if (!actor) {
        actor = { ...customer(guests, visit), bouquet: trayBouquet(scene, ticket, lane) }
        cast.set(ticket, actor)
      }
      const age = 'paid' in visit ? time - Number(visit.paid) : -1
      const grip = actor.pose(f, time, age, instant)
      if (time >= stop) actor.bouquet.pose(p, f, grip, age, instant)
    }
    trays.forEach((tray, lane) => {
      const occupied = queue.visits.some(
        (v) => v.lane === lane && time >= v.stop && v.ticket.packed.some(Boolean),
      )
      tray.classList.toggle('busy', occupied)
    })
    pots.forEach((update) => update(p))
  }
  return { arrange, pose }
}
