import { Group } from 'three'
import { CounterQueue, counterFrame, guestKind, type CounterFrame } from '../counter'
import { shelfSize } from '../florist-tools'
import { balance } from '../shop'
import type { Profile } from '../profile'
import { group } from './primitives'
import { shopfront } from './shopfront'
import { worktop } from './worktop'
import { portraits } from './guest-paint'
import { turnSheets } from './guest-profile'

export function shopCounter(parent: Group) {
  const root = group(parent)
  const queue = new CounterQueue()
  const front = shopfront()
  const desk = worktop(root)
  let view = counterFrame(innerWidth, innerHeight)
  const main = document.querySelector('main')!
  const tickets = document.getElementById('tickets')!
  const frames = balance.counter.guests.walk.warmupFramesPerPose
  // SVG images inside a hidden group can start loading too late for a walk.
  // Reuse each request and only hold the entrance for its own artwork.
  const images = new Map<string, HTMLImageElement>()
  function request(src: string) {
    if (src.startsWith('data:')) return
    let image = images.get(src)
    if (!image) {
      image = new Image()
      image.src = src
      images.set(src, image)
    }
    return image
  }
  function prepareGuest(kind: number, walking: boolean) {
    const face = request(portraits[kind].src)
    const turns = walking && request(turnSheets[kind])
    return (!face || face.complete) && (!turns || turns.complete)
  }
  async function prepareWelcome() {
    await Promise.allSettled(portraits.map(({ src }) => request(src)?.decode()))
  }
  let painted = 0
  let cold = true
  // The GPU needs a real paint of the SVG masks and order cards, then
  // of the profile sheets. The opaque room hides these first draws.
  function warmup(p: Profile, walking: boolean) {
    if (!cold) return false
    const time = p.game.time
    if (
      walking &&
      queue.visits.length &&
      !queue.leaving.length &&
      queue.visits.every((v) => time <= v.start && v.start < v.stop) &&
      painted < frames * 2
    ) {
      if (queue.visits.some((visit) => !prepareGuest(visit.kind, true))) return true
      if (!painted) {
        main.classList.add('warming-guests')
        tickets.inert = true
      }
      front.pose(p, view, queue, false, painted < frames ? 'face' : 'profile')
      painted++
      return true
    }
    if (painted) {
      main.classList.remove('warming-guests')
      tickets.inert = false
      cold = false
      // Commit the starting positions before measuring the first step.
      // Restoring normal stacking can itself take a compositor frame.
      if (walking) {
        front.pose(p, view, queue, false)
        return true
      }
    }
    return false
  }
  function arrange(p: Profile) {
    const slots = shelfSize(p.game)
    view = counterFrame(innerWidth, innerHeight, slots > 0, slots)
    const f = view
    const accent = p.shift.outlet?.spec.color ?? (p.location === 1 ? '#23b8b0' : '#ff7450')
    front.arrange(f, p.location, accent)
    desk.arrange(f)
    const style = main.style
    main.classList.toggle('side-orders', f.sideOrders)
    const unit = innerHeight / f.h
    for (const [name, value] of Object.entries({
      seat: f.lane,
      'guest-width': f.customer * 1.89,
      interval: f.spacing,
      'desk-height': f.desk,
      'box-w': f.boxW,
      'box-h': f.boxH,
      'plate-w': f.plateW,
      'plate-h': f.plateH,
      gear: f.gear,
      'gear-height': f.gearHeight,
      'gear-y': f.gearY * f.h,
      'pad-size': f.tray,
      'desk-line': f.h * f.edge,
      'pad-y': f.trayY * f.h,
      'bucket-y': f.base * f.h,
    }))
      style.setProperty('--' + name, value * unit + 'px')
    const place = (el: HTMLElement, rect: CounterFrame['register']) => {
      el.style.left = rect.x * unit + 'px'
      el.style.top = rect.y * unit + 'px'
      el.style.width = rect.width * unit + 'px'
      el.style.height = rect.height * unit + 'px'
    }
    place(document.getElementById('register')!, f.register)
    place(document.getElementById('scissors')!, f.scissors)
    main.querySelectorAll<HTMLElement>('#supply .supply-item').forEach((el, i) => place(el, f.supplies[i]))
    document.getElementById('fittings')!.hidden = !f.gear
    main.classList.toggle('equipped', !!f.gear)
    return f
  }

  function pose(p: Profile, instant: boolean) {
    const clock = instant ? 0 : p.game.time
    // Load the next visitor while the current order is being served.
    if (!instant && queue.visits.length) {
      for (const visit of queue.visits) {
        if (clock < visit.start) prepareGuest(visit.kind, true)
      }
      const next = p.shift.state.served + queue.visits.length
      if (next < p.shift.goal) prepareGuest(guestKind(p.shift, next), true)
    }
    front.pose(p, view, queue, instant)
    desk.pose(p, clock, instant, queue.held, typeof queue.tool === 'number' ? queue.tool : undefined)
  }
  return {
    root,
    queue,
    warmup,
    prepareOpening(p: Profile, walking: boolean) {
      prepareGuest(guestKind(p.shift, 0), walking)
    },
    prepareWelcome,
    arrange,
    pose,
    get view() {
      return view
    },
  }
}
