import type { Bouquet } from '../bouquet'
import { templateFor } from '../bouquet'
import { kind, studio, type Shape } from '../catalog'
import { Brush, cached, stamp } from './brush'
import { head, foliage } from './petals'
import { bow, ribbons, papers, wrapper, wrapperBack, trim } from './trimmings'

export type Phase = 'stems' | 'paper' | 'bow' | 'finished'
export type Pose = { id: string; x: number; y: number; angle: number; size: number; index: number }
const scale = [1.06, 1.04, 1.06, 1.09, 1, 0.97, 1, 1.03, 1]
const spread: Record<Shape, number> = { classic: 36, cloud: 46, waterfall: 38, crown: 34 }
function pose(shape: Shape, n: number, [x, y, angle]: number[], id: string, index: number): Pose {
  const k = kind(id)
  const diameter = [0, 51, 43, 38, 34, 31][n]
  const top = k === 2 ? 2 : 0
  if (shape === 'classic') {
    x = 50 + (x - 50) * 0.71
    if (n === 5) y = index === 0 ? 41 : index < 3 ? 21 : 39
    if (n === 1) y = 29
    if (n === 2) y = 28
  }
  if (shape === 'cloud') {
    // Three and four flowers have larger heads. Keep the two tilted side
    // blooms above the paper fold and leave room for their outside petals.
    const fan =
      n === 3
        ? [
            [50, 21, 79],
            [22, 35, 35],
          ]
        : n === 4
          ? [
              [43, 55, 20, 80],
              [19, 41, 32, 32],
            ]
          : [
              [50, 19, 81, 37, 63],
              [17, 29, 29, 39, 39],
            ]
    x = fan[0][index]
    y = fan[1][index]
  }
  if (shape === 'crown') {
    x = 50 + (x - 50) * 0.6
    y = y * 0.92 + 1
    if (n === 5 && index > 0 && index < 3) {
      x = index === 1 ? 38 : 62
      y = 33
    }
    if (n === 5 && index >= 3) y = 46
    if (n === 5 && index === 0) y = 15
  }
  if (shape === 'waterfall') {
    x = 47 + (x - 50) * 0.91
    y = y * 0.89 + 3
    if (index === 0 && n >= 4) y += 2
    if (index === 2 && n === 5) {
      x += 3
      y += 4
    }
  }
  return { id, index, angle, x, y: Math.max(diameter * 0.47 + top, y), size: diameter * scale[k] }
}
export function geometry(b: Bouquet) {
  const shape = b.shape,
    n = b.bySlot.length
  const t = templateFor(shape, n)!
  const positions = t.slots.map((slot, i) => pose(shape, n, slot, b.bySlot[i], i))
  const reach = spread[shape] - (n === 1 ? 6 : n === 2 ? 2 : 0)
  const left = shape === 'waterfall' ? 26 : shape === 'crown' ? 51 : n < 3 ? 40 : 43
  const right = shape === 'waterfall' ? 59 : left
  return { positions, order: t.backToFront, left, right, reach, anchor: t.anchor }
}
function connect(b: Brush, p: Pose, anchor: number[], loose: boolean, offset: number) {
  const { x, y } = p
  const [ax, ay] = anchor
  const end = loose ? ay + 8 - Math.abs(offset) * 0.64 : ay
  const d = `M${x} ${y} Q${ax + offset * 1.1} ${Math.max(y, ay - 16)} ${ax + offset * 1.18} ${end}`
  b.stroke(d, '#253804', loose ? 3.14 : 2.45)
  b.stroke(d, '#609208', loose ? 2.35 : 1.8)
  b.stroke(d, '#a3cf1f', loose ? 0.98 : 0.65)
  const s = x > ax ? 1 : -1
  foliage(b, x - s * 3, y + 11, s * (Math.abs(x - ax) > 18 ? 49 : 26), 23, 13.3)
  foliage(b, x, y + 11, -s * 28, 20, 12)
}
export function paintBouquet(
  b: Brush,
  spec: Bouquet,
  phase: Phase = 'finished',
  poses?: Pose[],
  progress = 1,
) {
  if (!spec.bySlot.length) return
  const { positions, order, left, right, reach, anchor } = geometry(spec)
  const loose = phase === 'stems',
    waterfall = spec.shape === 'waterfall'
  const hanging = waterfall ? order.at(-1) : -1
  // The fifth flower hangs down freely until the wrapping draws it up to
  // the knot. Keep the centre of the blossom on the end of its curved stem.
  const drop = loose ? 1 : phase === 'paper' ? 1 - progress : 0
  let pts = poses ?? positions
  if (drop && pts.length === 5 && hanging != null && hanging >= 0) {
    const tip = pts[hanging]
    // Worktop retains its input poses between frames.
    if (poses) pts = poses.slice()
    pts[hanging] = { ...tip, x: tip.x + 2 * drop, y: tip.y + 9 * drop }
  }
  if (!loose) wrapperBack(b, papers[spec.paper], left, right, reach)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const length = waterfall && s === 1 ? 49 - i * 4 : 56 - i * 4.4
      const angle = s * (4 + i * (spec.shape === 'cloud' ? 12 : 9))
      foliage(b, 50 + s * (1 + i * 0.7), loose ? 69 : 72, angle, loose ? length - 7 : length, 13.5)
    }
  }
  for (const i of order) {
    const pos = pts[i]
    connect(b, pos, anchor, loose, (pos.x - 50) * 0.12 + (i % 2 ? 0.6 : -0.6))
  }
  if (waterfall) {
    // Break the line of parallel stems with two staggered pairs. Their tips
    // follow the blossoms down to the low lip, above the hanging flower.
    foliage(b, 55, 48, -69, 43, 23)
    foliage(b, 51, 53, 38, 38, 21)
    foliage(b, 55, 60, -52, 33, 25)
    foliage(b, 47, 54, 72, 32, 24)
  }
  for (const s of [-1, 1]) {
    const y = s === -1 ? left : right
    const x = 50 + (reach - 23) * s
    if (!waterfall) {
      const fan = spec.shape === 'cloud' && pts.length > 3
      if (pts.length >= 4 && (spec.shape === 'classic' || spec.shape === 'crown')) {
        const crown = spec.shape === 'crown'
        foliage(b, 50 + s * 10, y + 7, s * 54, crown ? 34 : 31, 16)
        foliage(b, 50 + s * 8, y - 1, s * (crown ? 15 : 23), crown ? 40 : 33, 17)
        if (loose) foliage(b, 50 + s * 12, y - 1, s * 82, 28, 17)
      }
      if (fan) {
        foliage(b, 50 + s * 5, y + 13, s * 65, 43, 23)
        foliage(b, 50 + s * 10, y + 10, s * 61, 34, 20)
      }
      foliage(
        b,
        50 + s * 5,
        spec.shape === 'crown' ? 45 : 38,
        s * (fan ? 28 : 30),
        fan ? 31 : 29,
        fan ? 18 : 14,
      )
      foliage(b, 50 + s * (reach - 16), y, s * 26, 24, 13.6)
    }
    foliage(b, x, y + 5, s * 49, 26, 16)
    foliage(b, x, y + 2, s * 77, reach === 46 ? 27 : 23, 15)
    foliage(b, 50 + s * 4, 53, 24 * s, 32, 13)
    if (loose) {
      foliage(b, x - s * 2, y + 5, s * 104, 23, 16)
      const spread = spec.shape === 'cloud' ? 45 : spec.shape === 'crown' ? 34 : 37
      foliage(b, 50 + s * 2, y + 9, s * 65, spread, 22)
      foliage(b, 50 + s * 3, 63, s * (waterfall ? 55 : 39), spread, 21)
    }
  }
  const paint = (i: number) => {
    const { x, y, angle, size, id } = pts[i]
    b.shadow(1.7, 0.96, 0.48)
    if (kind(id) === 0 && spec.shape === 'cloud')
      b.within(x, y, 0, 1, 0.915, () => head(b, id, 0, 0, size, angle))
    else head(b, id, x, y, size, angle)
    b.shadow()
  }
  order.forEach((i) => {
    if (i !== hanging) paint(i)
  })
  if (!loose) {
    // Ribbon work starts a fresh clock. Keep the preceding fold in place.
    const fold = phase === 'paper' ? progress : 1
    b.within(50, 76, 0, 0.81 + 0.19 * fold, 0.4 + 0.6 * fold, () => {
      b.c.translate(-50, -76)
      wrapper(b, spec.paper, left, right, reach)
    })
  }
  if (hanging !== undefined && hanging >= 0) paint(hanging)
  if (phase === 'bow' || phase === 'finished') {
    const k = phase === 'bow' ? progress : 1
    b.within(50, 74, 0, k * 0.94, k * 0.96, () => bow(b, ribbons[spec.ribbon]))
  }
  // A pin can be attached before the ribbon. It stays above the fabric
  // through the knot animation, including on the draggable copy.
  if (!loose && spec.charm) b.c.drawImage(trim('charm.' + spec.charm), 54, 60, 17, 17)
}
export const sticker = cached(64, (key) =>
  stamp(224, (b) => {
    const [spec, phase] = JSON.parse(key) as [Bouquet, Phase]
    paintBouquet(b, spec, phase)
  }),
)
export function keyFor(spec: Bouquet, phase: Phase = 'finished') {
  const { bySlot, shape, paper, ribbon, charm } = spec
  return JSON.stringify([{ bySlot, shape, paper, ribbon, charm }, phase])
}
// Match repeated stems independently during a shape change. The input state always
// commits immediately, even when another tap interrupts the previous transition.
// Only retain numerical poses. Keeping a canvas here also retains the old
// editor subtree, including handlers, until the player opens it again.
let active: { poses: Pose[]; at: number } | undefined
export function preview(canvas: HTMLCanvasElement, spec: Bouquet, animate: boolean) {
  if (!spec.bySlot.length) {
    active = undefined
    return
  }
  const b = new Brush(canvas.getContext('2d')!)
  const target = geometry(spec).positions
  const previous = active?.poses.slice() ?? []
  const start = target.map((p) => {
    const index = previous.findIndex((t) => kind(t.id) === kind(p.id))
    return index < 0 ? { ...p, size: p.size * 0.56, y: p.y + 4 } : previous.splice(index, 1)[0]
  })
  const current = (active = { poses: start, at: performance.now() })
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const draw = (now: number) => {
    if (current !== active || !canvas.isConnected) return
    const x = animate && !reduced ? Math.min(1, Math.max(0, now - current.at) / studio.morphMs) : 1
    const t = 1 - (1 - x) ** 3
    const lerp = (a: number, end: number) => a + (end - a) * t
    current.poses = target.map((p, i) => {
      const a = start[i]
      return {
        ...p,
        x: lerp(a.x, p.x),
        y: lerp(a.y, p.y) - Math.sin(Math.PI * t) * 1.6,
        size: lerp(a.size, p.size),
        angle: lerp(a.angle, p.angle),
      }
    })
    b.c.clearRect(0, 0, canvas.width, canvas.height)
    b.within(0, 0, 0, canvas.width / 100, canvas.height / 100, () =>
      paintBouquet(b, spec, 'finished', current.poses),
    )
    if (x < 1) requestAnimationFrame(draw)
  }
  draw(current.at)
}
