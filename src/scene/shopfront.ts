import type { CounterFrame, CounterQueue, Visit } from '../counter'
import type { Profile } from '../profile'
import { previewTicket, type Tray } from '../free-trays'
import daisies from '../art/stock-daisy.webp?inline'
import tulips from '../art/stock-tulip.webp?inline'
import lavender from '../art/stock-lavender.webp?inline'
import { customer } from './guest'
import { guestHeight, guestUnit } from './guest-motion'
import { arrivalTurn } from './guest-turn'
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
  const cast = new Map<Visit['ticket'], ReturnType<typeof customer>>()
  const bouquets = new Map<Visit['ticket'], ReturnType<typeof trayBouquet>>()
  function bouquet(ticket: Visit['ticket'], pad: number, lane = pad) {
    let art = bouquets.get(ticket)
    if (!art) {
      art = trayBouquet(scene, ticket, pad, lane)
      bouquets.set(ticket, art)
    }
    return art
  }
  const pots = [daisies, tulips, lavender].map((src, i) => planter(scene, src, i))
  function arrange(f: CounterFrame, location: number, accent: string) {
    scene.style.setProperty('--shop-tint', accent)
    scene.classList.toggle('tinted', location !== 0)
    scene.style.setProperty('--guest-size', (innerHeight / f.h) * guestUnit(f) * guestHeight + 'px')
  }
  function pose(
    p: Profile,
    f: CounterFrame,
    queue: CounterQueue,
    instant: boolean,
    preview?: 'face' | 'profile',
  ) {
    const time = p.game.time
    for (const [ticket, actor] of cast) {
      if (!queue.visits.some((v) => v.ticket === ticket) && !queue.leaving.some((v) => v.ticket === ticket)) {
        actor.remove()
        cast.delete(ticket)
      }
    }
    const pads = p.shift.state.trays
    for (const [ticket, art] of bouquets) {
      if (!pads.includes(ticket) && !queue.leaving.some((v) => v.ticket === ticket)) {
        art.remove()
        bouquets.delete(ticket)
      }
    }
    // Let one guest follow each bouquet with their eyes. A common first
    // stem should not make all four guests nod in unison.
    const watching = new Map<Visit['ticket'], Tray>()
    for (const tray of pads) {
      if (!tray.arrangement) continue
      const candidates = queue.visits
        .filter((v) => time >= v.stop && !watching.has(v.ticket))
        .map((v) => v.ticket)
      const watcher = previewTicket(tray, candidates)
      if (watcher) watching.set(watcher, tray)
    }
    for (const visit of [...queue.leaving, ...queue.visits]) {
      const { ticket, lane, start, stop } = visit
      let actor = cast.get(ticket)
      if (!actor && !preview && time < start) continue
      if (!actor) {
        actor = customer(guests, visit)
        cast.set(ticket, actor)
      }
      // Sample only the artwork. Never move a ticket's arrival deadline
      // or trigger an order, greeting sound or bouquet during warmup.
      if (preview) {
        actor.pose(f, preview === 'face' ? stop : (start + stop - arrivalTurn) / 2, -1, false)
        continue
      }
      const age = 'paid' in visit ? time - Number(visit.paid) : -1
      // Prepainted guests wait just outside the viewport until their turn.
      const grip = actor.pose(f, Math.max(time, start), age, instant, watching.get(ticket))
      if (age >= 0) {
        const pad = p.shift.soldFrom(ticket) ?? lane % 2
        bouquet(ticket, pad, lane).pose(p, f, grip, age, instant)
      }
    }
    trays.forEach((tray, pad) => {
      const current = pads[pad]
      tray.classList.toggle('busy', !!current?.packed.some(Boolean))
      if (current && !preview)
        bouquet(current, pad).pose(p, f, { x: f.padX(pad), y: 0, angle: 0 }, -1, instant)
    })
    pots.forEach((update) => update(p))
  }
  return { arrange, pose }
}
