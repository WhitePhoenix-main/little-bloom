import { MathUtils } from 'three'
import { pupilOffset, type GazeTarget, type GuestPose } from './guest-motion'
import { eyes } from './guest-face'
import { mouthShape } from './guest-mouth'
import { animateBrow } from './guest-brows'
import { animateEars } from './guest-ears'
import { move, n } from './guest-paint'

export type Nodes = (name: string) => SVGElement[]
const opacity = (node: SVGElement, value: number) => node.setAttribute('opacity', String(n(value)))

function eye(kind: number, i: number, nodes: Nodes) {
  const pupil = nodes('pupil')[i],
    lid = nodes('lid')[i],
    cover = nodes('cover')[i],
    lash = nodes('lash')[i]
  const fringe = lid.querySelector('[data-fringe]')
  const [x, y, rx, ry, cx, cy] = eyes[kind][i]
  const offsetX = kind === 1 || i ? 4 : -4
  const offsetY = [0, -10, 1, -7][kind]
  return (p: GuestPose, target?: GazeTarget) => {
    // Both eyes track the same point. Account for the convergence and
    // downward gaze already painted into the three-quarter portraits.
    const gaze = (p.glance - 1.1) * 2 + offsetX
    const down = p.gazeY * 2.7 + offsetY
    // Let both pupils settle on the same distant exit. The convergence
    // painted for the bouquet would leave one eye looking at the florist.
    const dx = MathUtils.clamp(cx - x + gaze, -rx * 0.46, rx * 0.46)
    const dy = MathUtils.clamp(cy - y + down, -ry * 0.45, ry * 0.46)
    const focus = target && pupilOffset(target, x, y, rx, ry)
    const px = x + (focus?.x ?? MathUtils.lerp(dx, -rx * p.pivot.focus, p.pivot.gaze))
    const py = y + (focus?.y ?? MathUtils.lerp(dy, 0, p.pivot.gaze))
    pupil.setAttribute('transform', move(px, py) + ` scale(${n(p.iris)})`)
    const wink = i === 1 ? p.wink : 0
    const shut = Math.max(p.eye, wink)
    lid.dataset.shut = String(n(shut))
    const joy = Math.max(p.thank, wink, p.cheek * 0.56)
    // The upper lid follows the iris, the lower one is lifted by the
    // cheek. Both share the same end points and meet along a single arc.
    const w = n(rx * (0.98 - 0.12 * shut))
    const corner = n(ry * (0.14 + 0.24 * shut))
    const closed = ry * (0.68 - 1.16 * joy)
    const upper = n(MathUtils.lerp(ry * (-1.24 + 1.62 * p.lid + 0.36 * p.squeeze), closed, shut))
    const lower = n(MathUtils.lerp(ry * (1.04 - 1.25 * p.squeeze), closed, shut))
    const handle = n(w * (1 - shut * 0.13))
    const cheek = n(w * (1.13 - shut * 0.26))
    const arch = `M${-w} ${corner}C${-handle} ${upper} ${handle} ${upper} ${w} ${corner}`
    const opening = `${arch}C${cheek} ${lower} ${-cheek} ${lower} ${-w} ${corner}Z`
    if (cover.getAttribute('d') === opening) return
    cover.setAttribute('d', opening)
    lash.setAttribute(
      'd',
      arch + `C${handle + 3} ${n(upper - 7)} ${-handle - 3} ${n(upper - 7)} ${-w} ${corner}Z`,
    )
    if (fringe) {
      const side = i ? 1 : -1
      const root = MathUtils.lerp(corner, upper, 0.48 - 0.25 * shut)
      fringe.setAttribute(
        'transform',
        move(side * w * 0.87, root, side * (24 - 17 * shut)) + ` scale(${side} 1)`,
      )
    }
  }
}

export function animateFace(kind: number, nodes: Nodes) {
  const ears = animateEars(kind, nodes('ear'), nodes('tip'))
  const sockets = [eye(kind, 0, nodes), eye(kind, 1, nodes)]
  const brows = nodes('brow').map((node, i) => animateBrow(kind, i, node))
  const smile = nodes('smile')[0],
    lips = nodes('lips')[0],
    lip = nodes('lip')[0]
  const tongue = nodes('tongue')[0],
    blush = nodes('blush')[0]
  return (p: GuestPose, target?: GazeTarget) => {
    ears(p)
    sockets.forEach((update) => update(p, target))
    brows.forEach((update) => update(p))
    opacity(blush, p.cheek * 0.24 + p.flush * 0.14)
    const mouth = mouthShape(kind, p)
    if (lip.getAttribute('d') === mouth.path) return
    smile.dataset.gap = String(mouth.gap)
    lips.setAttribute('d', mouth.fill)
    lip.setAttribute('d', mouth.path)
    tongue.setAttribute('cx', String(mouth.x))
    tongue.setAttribute('cy', String(mouth.y))
    tongue.setAttribute('rx', String(mouth.rx))
    tongue.setAttribute('ry', String(mouth.ry))
    opacity(tongue, mouth.tongue)
  }
}
