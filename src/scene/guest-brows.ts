import type { GuestPose } from './guest-motion'
import { move, n, portraits } from './guest-paint'

// Coordinates on the portrait sheet. The two sides have different lengths
// and resting slopes because the heads are drawn in three-quarter view.
type Brow = [x: number, y: number, angle: number, halfWidth: number, thickness: number, arc: number]
const brows: [Brow, Brow][] = [
  [
    [279, 268, -32, 26, 5.7, 9],
    [424, 242, 14, 23, 5.4, 8],
  ],
  [
    [820, 278, -23, 29, 7.4, -5],
    [959, 239, 0, 27, 7.1, 7],
  ],
  [
    [281, 823, -30, 29, 6.5, -4],
    [433, 772, 12, 22, 5.4, 4],
  ],
  [
    [817, 878, -9, 21, 4.5, 6],
    [993, 863, 24, 25, 5.3, 7],
  ],
]
// Continue the forehead over the two fixed marks without obscuring the
// tuft, the edge of the raccoon's mask or the brim above Lea's glasses.
const paint = [
  {
    hair: ['ca8155', '964827'],
    fur: ['ffd4ac', 'f8c7a2', 'f5c5a1', 'edb997'],
    patches: [
      'M249 285 Q270 236 307 246 L309 267 Q287 267 262 292Z',
      'M396 227 Q424 212 454 249 L446 259 Q426 244 398 251Z',
    ],
  },
  {
    hair: ['825e58', '422629'],
    fur: ['c3a49e', 'b99b94', 'b99b98', 'ad908c'],
    patches: [
      'M788 282 L838 251 L852 267 Q843 290 807 297 L790 297Z',
      'M926 250 L929 218 Q963 208 994 244 L990 248 Q958 236 934 254Z',
    ],
  },
  {
    hair: ['b55b2a', '772506'],
    fur: ['e37536', 'd5652b', 'df7036', 'd1662c'],
    patches: [
      'M246 837 L301 793 L315 803 Q307 834 257 846Z',
      'M406 757 L435 756 L461 772 L456 785 L405 777Z',
    ],
  },
  {
    hair: ['dda897', 'bc806b'],
    fur: ['', '', 'f8d3c7', 'fcddd0'],
    patches: ['', 'M965 846 Q988 842 1007 857 L1025 877 L1013 884 L963 859Z'],
  },
]

export function eyebrows(kind: number) {
  const { hair, fur, patches } = paint[kind]
  return (
    `<defs>
    <linearGradient id="browInk" x2="0" y2="1">
      <stop stop-color="#${hair[0]}"/><stop offset="1" stop-color="#${hair[1]}"/>
    </linearGradient>
  </defs>` +
    patches
      .map((area, i) => {
        const base = area
          ? `<defs>
      <linearGradient id="browFur${i}" x2="${i}" y2="1">
        <stop stop-color="#${fur[2 * i]}"/><stop offset="1" stop-color="#${fur[2 * i + 1]}"/>
      </linearGradient>
    </defs><path d="${area}" fill="url(#browFur${i})" filter="url(#feather)"/>`
          : ''
        // The beret hides most of the far brow. Only its low edge can enter
        // the lens, behind the rim.
        const clip = kind === 3 && !i ? ' clip-path="url(#lens0)"' : ''
        return (
          base +
          `<g${clip}><g data-brow>
      <use href="#brow${i}" fill="#672208" opacity=".25" y="2.5" filter="url(#feather)"/>
      <path id="brow${i}" fill="url(#browInk)" stroke="#${hair[1]}" stroke-width="1" filter="url(#softInk)"/>
    </g></g>`
        )
      })
      .join('')
  )
}

export function animateBrow(kind: number, i: number, brow: SVGElement) {
  const [x, y, angle, w, h, arc] = brows[kind][i]
  const side = i ? 1 : -1
  const hair = brow.querySelector('path')!
  const axis = (portraits[kind].eyeAngle * Math.PI) / 180
  let lastBend: number
  return (p: GuestPose) => {
    const lift = (p.brow - side * p.uneven) * (kind === 3 ? 0.7 : 1)
    const tilt = angle + side * p.cant
    brow.setAttribute(
      'transform',
      move(x + Math.sin(axis) * lift, y - Math.cos(axis) * lift, tilt) + ` scale(${side} 1)`,
    )
    const bend = n(arc + p.arch)
    if (bend === lastBend) return
    lastBend = bend
    // Round at the nose and taper towards the ear, keeping the inner
    // thickness when the outer tip rises.
    const inner = -w + h
    hair.setAttribute(
      'd',
      `M${inner} ${-h}
      C${-w * 0.1} ${n(-h - bend)} ${w * 0.62} ${n(-h * 0.66 - bend * 0.82)} ${w} -1.5
      Q${w + 2} 0 ${w} 1.6
      C${w * 0.45} ${n(h * 0.54 - bend * 0.82)} ${-w * 0.12} ${n(h - bend)} ${inner} ${h}
      C${-w - 2} ${h} ${-w - 2} ${-h} ${inner} ${-h}Z`,
    )
  }
}
