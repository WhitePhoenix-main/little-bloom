import { MathUtils } from 'three'
import type { Visit } from '../counter'
import { arms } from './guest-arms'
import { body, coatSide, underSleeves } from './guest-clothes'
import { face } from './guest-face'
import { animateFace, type Nodes } from './guest-features'
import {
  armPose,
  chinOffset,
  coatPose,
  collarY,
  guestHeight,
  shoulderX,
  type GazeTarget,
  type GuestPose,
} from './guest-motion'
import { move, n, portraits, zoom } from './guest-paint'

// The counter and welcome screen both place objects between the sleeves and the fingers.
export function guestLayers(kind: number) {
  const { cx, cy } = portraits[kind]
  const align = `scale(${zoom}) translate(${-cx} ${-cy})`
  const paws = arms(kind)
  return {
    figure: `<g data-back>
      ${coatSide(kind)}
      <g data-underlay><g transform="${align}">${underSleeves(kind)}</g></g>
    </g>
    ${paws.rear}
    <g data-portrait>
      <g data-coat><g transform="${align}">${body(kind)}</g></g>
      <g data-neck><g transform="${align}">${face(kind)}</g></g>
    </g>`,
    fingers: paws.front,
  }
}

export function animateGuest(actor: Pick<Visit, 'kind' | 'lane'>, nodes: Nodes, shoulderFollow = 0) {
  const { kind } = actor
  const torso = nodes('coat')[0],
    sidePanel = nodes('coat-side')[0],
    lining = nodes('underlay')[0],
    head = nodes('neck')[0]
  const features = animateFace(kind, nodes)
  const wrists = nodes('paw')
  const upper = nodes('upper-paw')
  return (p: GuestPose, constrain: boolean, target?: GazeTarget) => {
    const tilt = p.tilt * 0.72 + p.greeting.tilt + p.waiting.tilt + p.joy.tilt + 1.2 * p.down
    const bodyX = shoulderX(p, actor, tilt, constrain)
    const coat = coatPose(p, kind)
    const settle = chinOffset(p, tilt, coat.roll)
    const far = armPose(p, kind, -1)
    const near = armPose(p, kind, 1)
    if (!p.pivot.view) {
      const waist = guestHeight - collarY
      // In close-up the shoulders turn with the head, keeping the chin
      // against the collar. At the counter the arms brace the body instead.
      const shoulders = p.greeting.shoulders + p.waiting.shoulders
      const dip = 1 + settle + p.greeting.dip + p.waiting.dip
      const collar = move(
        bodyX + p.pivot.collar,
        collarY + p.lift + shoulders,
        MathUtils.lerp(coat.angle, tilt, shoulderFollow),
      )
      const coatTransform = collar + ` scale(${n(coat.width)} 1) translate(0 ${waist})`
      sidePanel.setAttribute(
        'transform',
        collar + ` translate(${n(coat.seam)} 0) scale(${n(p.pivot.side)} 1)`,
      )
      torso.setAttribute('transform', coatTransform)
      lining.setAttribute('transform', coatTransform)
      const chin = guestHeight - 64
      const headX = bodyX + p.headLead
      const headY = chin + p.lift + MathUtils.lerp(dip, shoulders, shoulderFollow)
      // The base of the chin follows the same joint as the collar until the
      // entire front view is exchanged for a single connected side view.
      head.setAttribute('transform', move(headX, headY, tilt) + ' translate(0 64)')
      // Undo this frame's nod and head rotation in portrait coordinates.
      if (target) {
        const { cx, cy } = portraits[kind]
        const angle = MathUtils.degToRad(tilt)
        const dx = target.x - headX
        const dy = target.y - headY
        features(p, {
          ...target,
          x: cx + (dx * Math.cos(angle) + dy * Math.sin(angle)) / zoom,
          y: cy + (dy * Math.cos(angle) - dx * Math.sin(angle) - 64) / zoom,
        })
      } else features(p)
    }
    for (const [i, w] of wrists.entries()) {
      const { wrist, angle } = i ? near : far
      const transform = move(wrist.x, wrist.y, angle)
      upper[i].setAttribute('transform', transform)
      w.setAttribute('transform', transform)
    }
    return { bodyX, tilt, settle, near, far }
  }
}
