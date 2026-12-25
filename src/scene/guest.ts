import type { CounterFrame, Visit } from '../counter'
import { face } from './guest-face'
import { animateFace } from './guest-features'
import { body, underSleeves } from './guest-clothes'
import { arms } from './guest-arms'
import { guestPaint, portraits, n, move, zoom } from './guest-paint'
import {
  armPose,
  coatPose,
  collarY,
  guestMotion,
  guestReaction,
  guestPosition,
  guestHeight,
  guestUnit,
} from './guest-motion'

let serial = 0
const portrait = (parts: string) =>
  `<svg viewBox="-120 0 240 ${guestHeight}" width="240" height="${guestHeight}" stroke-linecap="round" stroke-linejoin="round">${parts}</svg>`

export function customer(parent: HTMLElement, visit: Visit) {
  const { kind } = visit
  const host = document.createElement('div')
  host.className = 'counter-guest'
  host.dataset.kind = String(kind)
  host.dataset.lane = String(visit.lane)
  const { cx, cy, direction } = portraits[kind]
  const align = `scale(${direction * zoom} ${zoom}) translate(${-cx} ${-cy})`
  const id = 'visitor' + serial++ + '-'
  // Only the paws can rest over the worktop. Clip the lower end of the
  // clothing even when a step brings the shoulders closer to the viewer.
  const paws = arms(kind)
  const art =
    guestPaint(kind) +
    `<clipPath id="counter"><rect x="-155" y="-50" width="310" height="${guestHeight + 50}"/></clipPath>
     <g data-figure clip-path="url(#counter)">
       <g data-underlay><g transform="${align}">${underSleeves(kind)}</g></g>
       ${paws.rear}
       <g data-coat><g transform="${align}">${body(kind)}</g></g>
       <g data-neck><g transform="${align}">${face(kind)}</g></g>
     </g>` +
    paws.front
  host.innerHTML = portrait(art.replace(/url\(#|id="|href="#/g, (token) => token + id))
  const nodes = (name: string) => Array.from(host.querySelectorAll<SVGElement>('[data-' + name + ']'))
  const torso = nodes('coat')[0],
    lining = nodes('underlay')[0],
    head = nodes('neck')[0]
  const features = animateFace(kind, nodes)
  const forearms = nodes('forearms')[0],
    wrists = nodes('paw'),
    upper = nodes('upper-paw')
  parent.append(host)
  const reaction = guestReaction(visit)
  let front: HTMLElement | undefined
  function pose(f: CounterFrame, time: number, age: number, instant: boolean) {
    const p = guestMotion(visit, time, age, reaction(time, instant), instant)
    const { facing, x, size } = guestPosition(f, visit, p)
    const unit = innerHeight / f.h
    const position = `translate3d(calc(-50% + ${n(x * unit)}px),0,0) scale(${size * facing},${size})`
    host.style.transform = position
    host.classList.toggle('departing', age >= 0)
    // Only the folded fronts move above the arriving bouquet.
    if (!front && age >= 0) {
      front = document.createElement('div')
      front.className = 'guest-hold'
      front.dataset.lane = host.dataset.lane
      front.innerHTML = portrait('')
      front.firstElementChild!.append(forearms)
      parent.parentElement!.append(front)
    }
    if (front) (front.firstElementChild as SVGSVGElement).style.transform = position
    const coat = coatPose(p, kind)
    const pivot = guestHeight - collarY
    // Let the shoulders shift above a planted paw without sliding it along the desk.
    const bodyX = p.lean + p.waiting.lean
    const coatTransform =
      move(bodyX, collarY + p.lift + p.greeting.shoulders + p.waiting.shoulders, coat.angle) +
      ` scale(${n(coat.width)} 1) translate(0 ${pivot})`
    torso.setAttribute('transform', coatTransform)
    lining.setAttribute('transform', coatTransform)
    const chin = guestHeight - 64
    const tilt = p.tilt * 0.72 + p.greeting.tilt + p.waiting.tilt + p.joy.tilt + 1.2 * p.down
    const settle = Math.abs(tilt - coat.angle) * 1.13 + 1 + p.headLift * 0.62 + 1.6 * p.down
    head.setAttribute(
      'transform',
      move(bodyX + 2 * p.turn, chin + p.lift + settle + p.greeting.dip + p.waiting.dip + p.joy.dip, tilt) +
        ' translate(0 64)',
    )
    features(p)
    for (const [i, w] of wrists.entries()) {
      const side = i ? 1 : -1
      const { wrist, angle } = armPose(p, kind, side)
      const transform = move(wrist.x, wrist.y, angle)
      upper[i].setAttribute('transform', transform)
      w.setAttribute('transform', transform)
    }
    const scale = guestUnit(f)
    return {
      x: x + facing * p.grip.x * scale,
      y: f.edge * f.h + (p.grip.y - guestHeight) * scale,
      angle: facing * p.grip.angle,
    }
  }
  return {
    pose,
    remove() {
      host.remove()
      front?.remove()
    },
  }
}
