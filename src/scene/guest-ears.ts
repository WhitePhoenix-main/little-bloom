import type { GuestPose } from './guest-motion'
import { move, n, portraits } from './guest-paint'

// Each line crosses the ear just above the forehead, hair or hat.
// Coordinates are local to the individual, unscaled portrait.
type Root = [x: number, y: number, slope: number, width: number, height: number, joint?: number]
const roots: [Root, Root][] = [
  [
    [158, 156, -10, 178, 170, 64],
    [323, 169, 22, 166, 172, 70],
  ],
  [
    [122, 239, -49, 190, 103],
    [369, 202, 27, 176, 98],
  ],
  [
    [94, 146, -59, 194, 103],
    [361, 78, 34, 168, 88],
  ],
  [
    [179, 74, -40, 148, 74],
    [454, 114, 61, 185, 69],
  ],
]
const radians = Math.PI / 180

export function portraitWithEars(kind: number) {
  const { x, y, w, h } = portraits[kind]
  let crown = `M${x} ${y}h${w}v${h}h${-w}Z`
  const ears = roots[kind].map(([u, v, slope, width, height, joint], i) => {
    const cx = x + u,
      cy = y + v
    const c = Math.cos(slope * radians),
      s = Math.sin(slope * radians)
    const point = (a: number, b: number) => `${n(cx + c * a - s * b)} ${n(cy + s * a + c * b)}`
    const r = width / 2
    crown += `M${point(-r, 0)}L${point(r, 0)}L${point(r, -height)}L${point(-r, -height)}Z`
    // Keep an underlap on the same texture to cover sub-pixel rounding.
    const section = (part: string, bottom: number, top: number) => `
      <clipPath id="${part}${i}"><rect x="${-r}" y="${-top}" width="${width}" height="${top - bottom + 5}"/></clipPath>
      <g data-${part} clip-path="url(#${part}${i})">
        <use href="#sheet" transform="rotate(${-slope}) translate(${-cx} ${-cy})"/>
      </g>`
    return `<g transform="${move(cx, cy, slope)}">
      ${joint ? section('tip', joint, height) : ''}
      ${section('ear', 0, joint ?? height)}
    </g>`
  })
  return `${ears.join('')}
    <clipPath id="crown"><path d="${crown}" clip-rule="evenodd"/></clipPath>
    <g clip-path="url(#portrait)"><g clip-path="url(#crown)"><use href="#sheet"/></g></g>`
}

// Turn the centre line while keeping every point on the base in place.
// The tip starts exactly where the lower section ends, even when it lags.
export function animateEars(kind: number, ears: SVGElement[], tips: SVGElement[]) {
  return (pose: GuestPose) => {
    pose.ears.forEach(({ angle, tip }, i) => {
      const a = angle * radians
      const sin = Math.sin(a),
        cos = Math.cos(a)
      ears[i].setAttribute('transform', `matrix(1 0 ${-sin} ${cos} 0 0)`)
      const joint = roots[kind][i][5]
      if (!joint) return
      const t = tip * radians
      const dx = Math.sin(t),
        dy = Math.cos(t)
      tips[i].setAttribute(
        'transform',
        `matrix(1 0 ${-dx} ${dy} ${joint * (sin - dx)} ${joint * (dy - cos)})`,
      )
    })
  }
}
