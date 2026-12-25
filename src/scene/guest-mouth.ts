import { MathUtils } from 'three'
import type { GuestPose } from './guest-motion'
import { move, n } from './guest-paint'

// Coordinates on the original sheet, measured from the join below the nose.
// The far cheek is foreshortened. Leave the bridge and sides of the muzzle
// in place, continuing its light across just the painted-in smile.
const muzzles = [
  {
    anchor: [400, 392, -12],
    bridge: 'M3 -16 Q2 -6 0 0',
    sides: [2.95, 2.2],
    fur: ['f9d5bd', 'f9d6bc', 'f4c8ad'],
    area: 'M-60 -19 Q-32 -11 0 -9 Q22 -9 44 -20 L47 5 Q6 27 -57 10Z',
  },
  {
    anchor: [940, 423, -11.5],
    bridge: 'M3 -13 Q2 -4 0 0',
    sides: [3.05, 2.03],
    fur: ['f1cfc0', 'edcabb', 'd4a897'],
    area: 'M-66 -26 Q-32 -9 0 -9 Q21 -10 46 -25 L46 -4 Q18 53 -12 44 Q-47 41 -66 -7Z',
  },
  {
    anchor: [424, 943, -16],
    bridge: 'M3 -18 Q3 -6 0 0',
    sides: [3.06, 2.17],
    fur: ['f7c392', 'fac491', 'eba574'],
    area: 'M-66 -20 Q-28 -10 0 -9 Q24 -9 46 -20 L48 6 Q-9 24 -64 9Z',
  },
  {
    anchor: [876, 1010, 10],
    bridge: 'M-2 -17 Q-2 -7 0 0',
    sides: [2.26, 3.03],
    fur: ['fadace', 'fbdcd0', 'efc6b8'],
    area: 'M-41 -14 Q-17 -9 0 -9 Q27 -9 54 -16 L55 3 Q23 38 3 31 Q-24 31 -41 2Z',
  },
]

export function muzzle(kind: number) {
  const {
    anchor: [x, y, angle],
    fur,
    area,
    bridge,
  } = muzzles[kind]
  return `<g transform="${move(x, y, angle)}">
    <defs>
      <linearGradient id="muzzle" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-12" y2="43">
        <stop stop-color="#${fur[0]}"/><stop offset=".42" stop-color="#${fur[1]}"/><stop offset="1" stop-color="#${fur[2]}"/>
      </linearGradient>
      <clipPath id="lips"><path data-lips/></clipPath>
      <filter id="softLip" filterUnits="userSpaceOnUse" x="-80" y="-25" width="160" height="95"><feGaussianBlur stdDeviation=".7"/></filter>
      <path id="rim" data-lip/>
    </defs>
    <path d="${area}" fill="url(#muzzle)" filter="url(#weave)"/>
    <path d="${bridge}" fill="none" stroke="#924630" stroke-width="1.7" opacity=".76"/>
    <g data-smile>
      <use href="#rim" fill="none" stroke="#a4492b" stroke-width="7" filter="url(#feather)" opacity=".25" y="1"/>
      <g clip-path="url(#lips)">
        <rect x="-72" y="-24" width="144" height="84" fill="url(#mouth)"/>
        <ellipse data-tongue fill="url(#tongue)"/>
      </g>
      <use href="#rim" fill="none" stroke="#6b2118" stroke-width="2.2" filter="url(#softLip)"/>
    </g>
  </g>`
}

// The upper lip continues into the cheeks. Split each Bézier at t so a
// small opening starts in the middle and grows out towards the dimples.
export function mouthShape(kind: number, p: Pick<GuestPose, 'width' | 'open' | 'curl' | 'skew'>) {
  const { smoothstep: smooth, lerp: mix } = MathUtils
  const [left, right] = muzzles[kind].sides
  const gap = Math.max(0, p.open * 2.25)
  const jaw = smooth(gap, 0, 14)
  const round = smooth(-p.curl, 0, 2.8)
  const t = mix(0.43 + 0.48 * smooth(gap, 0, 30), 1, round)
  const point = (x: number, y: number) => n(x) + ' ' + n(y)
  const middle = (right - left) * p.width * 0.46 * jaw * t * (1 - round)
  const side = (span: number, skew: number) => {
    const x = span * p.width
    const y = mix(-p.curl * 1.65 + skew, gap * 0.5, round)
    const ax = x * mix(0.24, 0.55, round)
    const ay = 6.8 * (1 - round)
    const bx = x * mix(0.74, 1, round)
    const by = 7.6 * (1 - round)
    // First portion of the cubic from (0,0) to (x,y), by de Casteljau.
    const ux = ax * t,
      uy = ay * t
    const mx = mix(ax, bx, t),
      my = mix(ay, by, t)
    const vx = mix(ux, mx, t),
      vy = mix(uy, my, t)
    const edgeX = mix(vx, mix(mx, mix(bx, x, t), t), t)
    const edgeY = mix(vy, mix(my, mix(by, y, t), t), t)
    return {
      corner: point(x, y),
      outer: point(bx, by),
      inner: point(ax, ay),
      edge: point(edgeX, edgeY),
      a: point(ux, uy),
      b: point(vx, vy),
      lowerA: point(mix(ux, mix(middle, edgeX, 0.55), jaw), gap + uy * (1 - jaw)),
      lowerB: point(mix(vx, edgeX, jaw * mix(0.4, 1, round)), vy + gap * mix(0.36, 0.78, round)),
    }
  }
  const l = side(-left, p.skew),
    r = side(right, -p.skew)
  const bottom = `C${r.lowerB} ${r.lowerA} ${point(middle, gap)}C${l.lowerA} ${l.lowerB} ${l.edge}`
  const top = `M${l.corner}C${l.outer} ${l.inner} 0 0C${r.inner} ${r.outer} ${r.corner}`
  const path = top + (gap ? `M${r.edge}` + bottom : '')
  const fill = `M${l.edge}C${l.b} ${l.a} 0 0C${r.a} ${r.b} ${r.edge}${bottom}Z`
  return {
    path,
    fill,
    gap: n(gap),
    x: n(middle),
    y: n(gap * 1.12),
    rx: n(p.width * (right + left) * t * 0.35),
    ry: n(gap * 0.64),
    tongue: n(smooth(gap, 5, 16)),
  }
}
