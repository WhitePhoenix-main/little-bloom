import type { CounterFrame, Visit } from '../counter'
import { matches, type Tray } from '../free-trays'
import { readyToGive } from '../shifts'
import { face } from './guest-face'
import { followStep, profilePlayer, profiles } from './guest-profile'
import { animateFace } from './guest-features'
import { body, coatSide, underSleeves } from './guest-clothes'
import { arms, carryArm, holdSleeve } from './guest-arms'
import { guestPaint, portraits, n, move, zoom } from './guest-paint'
import {
  armPose,
  chinOffset,
  coatPose,
  collarY,
  guestMotion,
  guestReaction,
  guestPosition,
  shoulderX,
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
  // Mirror the visit once, at the lane. The beret flower and the scarf
  // knot must stay on the same side in the standing and turning artwork.
  const { cx, cy, eyeAngle } = portraits[kind]
  const align = `scale(${zoom}) translate(${-cx} ${-cy})`
  const id = 'visitor' + serial++ + '-'
  // Only the paws can rest over the worktop. Clip the lower end of the
  // clothing even when a step brings the shoulders closer to the viewer.
  const paws = arms(kind)
  const art =
    guestPaint(kind) +
    `<clipPath id="counter"><rect x="-210" y="-50" width="420" height="${guestHeight + 50}"/></clipPath>
     <g data-figure clip-path="url(#counter)">
       <g data-back>
         ${coatSide(kind)}
         <g data-underlay><g transform="${align}">${underSleeves(kind)}</g></g>
       </g>
       ${paws.rear}
       <g data-portrait>
         <g data-coat><g transform="${align}">${body(kind)}</g></g>
         <g data-neck><g transform="${align}">${face(kind)}</g></g>
       </g>
       ${profiles(kind)}
       ${carryArm(kind)}
     </g>` +
    paws.front
  host.innerHTML = portrait(art.replace(/url\(#|id="|href="#/g, (token) => token + id))
  const nodes = (name: string) => Array.from(host.querySelectorAll<SVGElement>('[data-' + name + ']'))
  const torso = nodes('coat')[0],
    sidePanel = nodes('coat-side')[0],
    lining = nodes('underlay')[0],
    head = nodes('neck')[0]
  const features = animateFace(kind, nodes)
  const faceOn = [nodes('portrait')[0], nodes('back')[0]]
  const outfit = nodes('outfit')[0]
  const showProfile = profilePlayer(kind, nodes('angle')[0])
  const tips = nodes('ear-profile')[0]
  const elbow = nodes('carry')[0]
  const reveal = nodes('reveal')[0]
  const farPaw = nodes('far-paw')[0]
  const rim = nodes('rim')[0]
  const fold = nodes('fold')[0]
  let currentView = 0
  const forearms = nodes('forearms')[0],
    wrists = nodes('paw'),
    upper = nodes('upper-paw')
  parent.append(host)
  const reaction = guestReaction(visit)
  let frame: CounterFrame | undefined
  let front: HTMLElement | undefined
  function pose(f: CounterFrame, time: number, age: number, instant: boolean, work?: Tray) {
    const ready = work ? matches(work, visit.ticket) : readyToGive(visit.ticket)
    const cues = reaction(time, instant, work, ready)
    const p = guestMotion(visit, time, age, cues, instant, ready)
    const { facing, x, size } = guestPosition(f, visit, p)
    const unit = innerHeight / f.h
    if (frame !== f) {
      frame = f
      host.style.setProperty('--seat-x', f.seats[visit.lane][kind].x * unit + 'px')
    }
    const position = `translate3d(calc(-50% + ${n(x * unit)}px),0,0) scale(${size * facing},${size})`
    host.style.transform = position
    host.classList.toggle('departing', age >= 0)
    host.classList.toggle('arriving', time < visit.stop)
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
    const tilt = p.tilt * 0.72 + p.greeting.tilt + p.waiting.tilt + p.joy.tilt + 1.2 * p.down
    const bodyX = shoulderX(p, visit, tilt, f.sideOrders)
    const { view } = p.pivot
    const coat = coatPose(p, kind)
    const settle = chinOffset(p, tilt, coat.roll)
    const near = armPose(p, kind, 1)
    if (view !== currentView) {
      if (Math.sign(view) !== Math.sign(currentView)) {
        for (const part of faceOn) part.setAttribute('visibility', view ? 'hidden' : 'visible')
        // The far arm disappears behind the bouquet. The other elbow
        // moves in front of the jacket as the guest turns away.
        for (const part of upper) part.setAttribute('visibility', view > 0 ? 'hidden' : 'visible')
        elbow.setAttribute('display', view > 0 ? 'inline' : 'none')
        farPaw.setAttribute('display', view < 0 ? 'inline' : 'none')
      }
      showProfile(view)
      currentView = view
    }
    if (view) {
      // The starting portrait has a painted head tilt. Carry it into the
      // first angles and settle into the rocking motion of the walk.
      const walkTilt = tilt * p.pivot.profileTilt
      const turnTilt = walkTilt + (eyeAngle + tilt - walkTilt) * (1 - p.pivot.level)
      const shoulderY = collarY + p.lift + settle * (1 - p.pivot.level)
      outfit.setAttribute('transform', move(bodyX + p.pivot.collar, shoulderY, turnTilt))
      if (view > 0) holdSleeve(elbow, kind, view, bodyX + p.pivot.collar, shoulderY, turnTilt, near.wrist)
      followStep(tips, p)
    } else {
      const waist = guestHeight - collarY
      // Let the shoulders shift above a planted paw without sliding it along the desk.
      const collar = move(
        bodyX + p.pivot.collar,
        collarY + p.lift + p.greeting.shoulders + p.waiting.shoulders,
        coat.angle,
      )
      const coatTransform = collar + ` scale(${n(coat.width)} 1) translate(0 ${waist})`
      sidePanel.setAttribute(
        'transform',
        collar + ` translate(${n(coat.seam)} 0) scale(${n(p.pivot.side)} 1)`,
      )
      torso.setAttribute('transform', coatTransform)
      lining.setAttribute('transform', coatTransform)
      const chin = guestHeight - 64
      // The base of the chin follows the same joint as the collar until the
      // entire front view is exchanged for a single connected side view.
      head.setAttribute(
        'transform',
        move(bodyX + p.headLead, chin + p.lift + 1 + settle + p.greeting.dip + p.waiting.dip, tilt) +
          ' translate(0 64)',
      )
      features(p)
    }
    // At full profile only the tips of the far paw curl around the paper.
    fold.setAttribute('cx', String(n(p.pivot.fold * 35)))
    fold.setAttribute('rx', String(n(65 - p.pivot.fold * 47)))
    fold.setAttribute('ry', String(n(38 - p.pivot.fold * 21)))
    // Reveal the far paw from behind the chest on the way to the counter.
    reveal.setAttribute('cx', String(n(112 * p.pivot.tuck)))
    // Swing behind the worktop until the palms clear the wooden edge.
    rim.setAttribute('height', String(n(guestHeight + 50 + 50 * Math.max(0, 1 - 4 * p.farHang))))
    for (const [i, w] of wrists.entries()) {
      const { wrist, angle } = i ? near : armPose(p, kind, -1)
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
