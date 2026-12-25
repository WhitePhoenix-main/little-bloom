import { Group } from 'three'
import { CounterQueue, counterFrame, type CounterFrame } from '../counter'
import { shelfSize } from '../florist-tools'
import { balance } from '../shop'
import type { Profile } from '../profile'
import { group } from './primitives'
import { shopfront } from './shopfront'
import { worktop } from './worktop'

export function shopCounter(parent: Group) {
  const root = group(parent)
  const queue = new CounterQueue()
  const front = shopfront()
  const desk = worktop(root)
  let view = counterFrame(innerWidth, innerHeight)
  const main = document.querySelector('main')!
  const tickets = document.getElementById('tickets')!
  const frames = balance.counter.guests.walk.warmupFramesPerPose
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
    front.pose(p, view, queue, instant)
    desk.pose(p, clock, instant, queue.held, typeof queue.tool === 'number' ? queue.tool : undefined)
  }
  return {
    root,
    queue,
    warmup,
    arrange,
    pose,
    get view() {
      return view
    },
  }
}
