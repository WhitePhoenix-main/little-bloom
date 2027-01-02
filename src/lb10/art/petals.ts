import { hue, kind } from '../catalog'
import { chrysanthemum, filaments, roundedFlower } from './doubleFlowers'
import { Brush, cached, mix, rad, random, shade, shine, stamp, tau } from './brush'

export const pigments: Record<string, string> = {
  white: '#fff4e8',
  red: '#ff101a',
  yellow: '#ffce0b',
  violet: '#8720ed',
  pink: '#ff62a4',
  orange: '#ff7905',
  lilac: '#c375ff',
  blue: '#2347ff',
  sky: '#30caff',
  peach: '#ff9658',
  raspberry: '#d41961',
  coral: '#ff4837',
  legend: '#fff2dd',
}
export function leaf(b: Brush, x: number, y: number, angle: number, length = 32, width = 10) {
  b.within(x, y, angle, width / 10, length / 32, () => {
    const shape = 'M0 0C-12 -7 -12 -24 -.8 -32C10 -29 14 -8 0 0Z'
    b.shadow(1.7, 1.1, 0.38)
    const p = b.path(
      shape,
      b.linear(-9, 0, 9, 0, '#173504', '#4b8a02', '#9acd14', '#438400', '#153504'),
      '#384905',
      0.6,
    )
    b.shadow()
    b.clip(p, () => {
      b.path(
        'M0 1 Q-2 -18 -.6 -32 C13 -28 13 -4 0 1',
        b.linear(0, -29, 0, -1, '#cce84090', '#59890033', '#143600a6'),
      )
      b.path('M-8 -16 Q-6 -25 -.8 -31 Q-3 -18 -8 -10', b.linear(0, -28, 0, -10, '#edff83aa', '#eaff6000'))
      for (let i = 0; i < 6; i++)
        for (const d of [1, -1]) {
          const y = -4 - i * 3.4
          b.stroke(
            `M-0.8 ${y} Q${d * 5} ${y - 3} ${d * 8} ${y - 9}`,
            d === 1 ? '#2734034a' : '#d7ed4445',
            0.4,
          )
        }
      b.stroke('M0 0Q-1.6 -16 -.7 -31', b.linear(0, 0, 0, -31, '#334d06', '#e4fb56', '#96c022'), 0.9)
      b.stroke('M-8 -18Q-7 -26 -.7 -31.3Q4 -29 7 -24', '#f3ff7dba', 0.68)
    })
  })
}
const green = cached(1, () => stamp(144, (b) => leaf(b, 50, 96, 0, 90, 26), { willReadFrequently: true }))
export function foliage(b: Brush, x: number, y: number, angle: number, length: number, width: number) {
  b.within(x, y, angle, 1, 1, () => b.c.drawImage(green('l'), -width * 0.5, -length * 0.96, width, length))
}

function pollen(b: Brush, x: number, y: number, r: number, tilt = 1) {
  b.within(x, y, 0, r / 13, (r / 13) * tilt, () => {
    b.shadow(3, 2, 0.56)
    const p = b.oval(
      0,
      0,
      13,
      13,
      b.radial(-3, -6, 20, '#fff034', '#ffbd00', '#f48c00', '#ad3704'),
      '#b85b05',
      0.77,
    )
    b.shadow()
    b.clip(p, () => {
      const rng = random(12)
      for (let i = 0; i < 58; i++) {
        const radius = Math.sqrt(i + 0.5) * 1.7 + (rng() - 0.5) * 0.81,
          a = i * 2.399963 + (rng() - 0.5) * 0.086
        const x = Math.cos(a) * radius,
          y = Math.sin(a) * radius,
          sz = 1.14 + rng() * 0.87
        b.oval(
          x,
          y,
          sz,
          sz,
          b.radial(
            x - 0.28,
            y - 0.68,
            2.18,
            y < 1 ? '#fff78a' : '#ffde17',
            '#ffca05',
            y > 3 ? '#c95404' : '#e98b00',
          ),
        )
      }
      b.oval(0, 0, 13, 13, b.radial(-3, -5, 18, '#fff89a40', '#ffff0010', '#e458004a', '#8e180967'))
      b.stroke('M-11 -5Q-6 -14 5 -11.2', '#fff9a786', 0.7)
    })
  })
}
// Local y=0 is the corolla centre, y=-45 the tip. Cross-petal gradients
// describe the bulge, with a second gradient for translucency along the grain.
function petal(b: Brush, color: string, point = false, fold = 0) {
  const pale = color === '#fff4e8'
  const rim = pale ? '#c3733f' : shade(color, 0.47)
  const dark = pale ? '#f3cda9' : shade(color, 0.23)
  const tip = shine(color, pale ? 0.97 : 0.44)
  const light = shine(color, pale ? 0.94 : 0.12)
  const curve = point
    ? 'M0 -2C-13 -6 -16 -28 0 -46C16 -30 15 -7 0 -2Z'
    : fold
      ? 'M0 -1C-11 -5 -17 -34 -8 -42Q-3 -46 0 -42Q6 -47 10 -41C16 -33 12 -5 0 -1Z'
      : 'M0 -1C-8 -4 -16 -27 -10 -39C-6 -48 7 -47 11 -37C15 -25 8 -4 0 -1Z'
  b.shadow(1.65, 1.3, 0.44, 0.28)
  const p = b.path(curve, b.linear(-12, 0, 13, 0, rim, dark, light, tip, light, color, dark, rim), rim, 0.53)
  b.shadow()
  b.clip(p, () => {
    b.path(
      curve,
      b.linear(
        0,
        -45,
        0,
        -3,
        shine(color, 0.82) + '5d',
        color + '00',
        color + '36',
        (pale ? '#c87632' : shade(color, 0.62)) + 'a2',
        rim,
      ),
    )
    for (let j = -5; j <= 5; j++) {
      const x = j * 2.1
      b.stroke(
        `M${x * 0.22} -6Q${x * 1.12} -24 ${x * 0.94} -45`,
        j % 2 ? '#ffffff30' : dark + '46',
        0.34 + ((0.1 * (j + 5)) % 0.3),
      )
    }
    b.stroke('M-8 -13Q-13 -30 -5 -43', shine(color, 0.95) + '4f', 1.45)
    b.stroke('M-2 -11Q-6 -33 -.7 -43', '#ffffff4a', 1)
    b.stroke(curve, b.linear(0, -44, 0, -7, '#ffffffaf', '#ffffff00', '#66120055'), 1.64)
    b.stroke(curve, rim, 0.79)
  })
}
function wheel(
  b: Brush,
  color: string,
  n: number,
  a: number,
  sx: number,
  sy: number,
  point = false,
  fold = 0,
  legend = false,
) {
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => (a % 2) - (b % 2))
  for (const i of order) {
    const c = legend ? ['#ffdee6', '#c8e9ff', '#fff1ac', '#cacefe', '#ffe4f2'][i % 5] : color
    b.within(0, 0, a + (i * 360) / n, sx, sy * (1 + 0.023 * Math.sin(i * 7)), () => petal(b, c, point, fold))
  }
}
function daisy(b: Brush, c: string, legend = false) {
  // Shorter back petals turn away from the table. The first and last
  // ranks meet at the yellow centre without forming a perfect pinwheel.
  const whites = ['#ffdee6', '#c8e9ff', '#fff1ac', '#cacefe', '#ffe4f2']
  const petalPath = 'M0 -3C-9 -5 -15 -26 -10 -37C-6 -47 5 -48 10 -37C15 -27 10 -8 0 -3Z'
  const pale = c === pigments.white
  for (const i of [1, 3, 5, 7, 9, 0, 2, 4, 6, 8]) {
    const color = legend ? whites[i % whites.length] : c
    const front = i % 2 === 0
    const angle = 6 + 36 * i + 1.6 * Math.sin(i * 4.85)
    const rotation = rad(angle)
    const k = 1 + 0.016 * Math.sin(i * 5)
    b.within(0, 0, angle, k * (front ? 1.01 : 1.05), k * (0.996 - 0.021 * Math.cos(rotation)), () => {
      const base = pale ? '#edb68d' : shade(color, 0.29)
      const rim = pale ? '#b46123' : shade(color, 0.54)
      const raised = shine(color, pale ? 0.98 : 0.32)
      const shineAt = Math.cos(rotation - 0.63) * 2
      b.shadow(front ? 2.15 : 1.7, 1.15, front ? 0.4 : 0.31, 0.4)
      const pet = b.path(
        petalPath,
        b.linear(-12, 0, 12, 0, rim, base, color, raised, color, base, rim),
        rim,
        0.44,
      )
      b.shadow()
      b.clip(pet, () => {
        b.path(
          pet,
          b.radial(shineAt - 1.6, -33, 31, raised + 'fb', color + '58', base + '4e', rim + 'e2', rim),
        )
        // Fine striations curve around the raised midrib.
        for (let j = -4; j <= 4; j++) {
          const x = j * 2.7
          b.stroke(
            `M${x * 0.32} -9Q${x * 1.14 + shineAt} -31 ${x * 0.82} -43`,
            b.linear(
              0,
              -12,
              0,
              -42,
              '#ffffff00',
              j % 2 ? '#ffffff85' : pale ? '#dd9b6356' : rim + '2e',
              '#ffffff0d',
            ),
            j % 2 ? 0.83 : 0.44,
          )
        }
        b.stroke(
          pet,
          b.linear(0, -44, 0, -12, shine(color, 0.95) + 'df', raised + '27', base + '1a', rim + '4d'),
          2.1,
        )
        b.stroke(pet, rim + '9c', 0.66)
      })
    })
  }
  pollen(b, -0.6, 1.3, 15.6, 0.87)
}
function cup(b: Brush, c: string) {
  const edge = shade(c, c === pigments.white ? 0.37 : 0.56)
  const base = shade(c, 0.55)
  const lobe = (d: string, v: number, w: number, light: number) => {
    b.shadow(2.4, 1.2, 0.51)
    const p = b.path(d, b.radial(v, -25, w, shine(c, light), c, shade(c, 0.13), base), edge, 0.65)
    b.shadow()
    b.clip(p, () => {
      const r = random(3477)
      for (let i = 0; i < 68; i++) {
        const offset = r() * w * 1.8 - w * 0.9
        b.stroke(
          `M${v + offset} -51 Q${v + offset * 1.7} 5 ${(v + offset) * 0.23} 41`,
          r() > 0.5 ? '#ffffff17' : edge + '27',
          r() * 0.41,
        )
      }
      b.path(
        p,
        b.linear(
          -6,
          -38,
          3,
          43,
          shine(c, 0.55) + '4f',
          c + '00',
          c + '00',
          shade(c, 0.29) + '32',
          base + '9b',
        ),
      )
      b.stroke(d, b.linear(0, -43, 0, 29, '#fff9e9d8', '#ffedc848', '#ffe1b100', '#6401076b'), 2)
      b.stroke(d, edge + 'd6', 0.96)
    })
  }
  lobe('M-30 -6C-36 -30 -19 -52 -6 -40C9 -54 34 -34 32 -10Q26 39 1 39Q-20 37 -30 -6', 0, 42, 0.13)
  lobe('M-19 14C-24 -20 -10 -42 8 -41C21 -42 30 -15 25 9L1 30Z', -1, 39, 0.32)
  lobe('M-4 40C-35 33 -43 -3 -34 -29C-22 -51 -8 -19 -6 -11Q11 18 -4 40', -28, 42, 0.45)
  lobe('M-3 40C24 19 9 -26 26 -33C38 -42 43 -2 32 19Q20 41 -3 40', 29, 41, 0.37)
  // Two overlapping front petals wrap around a continuous cup. A
  // narrow glint follows the curled edge, fading before the base.
  lobe('M-1 40C-11 38 -17 -16 7 -29C24 -39 31 -23 30 -9C29 20 17 40 -1 40', 14, 54, 0.36)
  lobe('M-1 40C-27 34 -37 -11 -25 -26C-16 -37 1 -29 8 -8C14 9 10 34 -1 40', -17, 58, 0.41)
  b.path('M-25 -25 Q-21 -31 -15 -29 C-20 -28 -24 -21 -26 -14Q-27 -20 -25 -25', '#fff9db72')
  b.path('M-18 -29C-9 -32 1 -19 5 -11C-5 -23 -12 -27 -18 -29Z', '#fff4cb52')
  b.stroke(
    'M-24 -27C-12 -38 3 -23 8 -7Q13 11 8 25',
    b.linear(0, -30, 0, 20, '#fff7e2bb', '#fff0e027', '#ffab7100'),
    1.03,
  )
}
function spire(b: Brush, c: string) {
  b.stroke('M0 45Q2 12 -1 -26', '#3e680d', 4)
  b.stroke('M1 43Q3 12 0 -26', '#8ac325', 1)
  const bract = (x: number, y: number, a: number, k: number, t: number) => {
    b.within(x, y, a, k, k, () => {
      const color = mix(c, '#2e0052', t)
      const d = 'M0 0C-10 -5 -10 -21 -3 -28Q0 -32 3 -28C10 -20 11 -7 0 0'
      b.shadow(1.9, 1.2, 0.53)
      b.path(
        d,
        b.radial(
          -3,
          -22,
          23,
          shine(color, 0.69),
          shine(color, 0.18),
          color,
          shade(color, 0.32),
          shade(color, 0.67),
        ),
        shade(color, 0.48),
        0.7,
      )
      b.shadow()
      b.stroke('M-3 -8Q-9 -21 -3 -28', b.linear(0, -29, 0, -8, '#fff8e6ab', '#fff2dd00'), 1.25)
      b.stroke('M2 -5Q7 -18 1 -27', '#fff5ff40', 0.79)
      b.stroke('M-.5 -4Q-4 -21 0 -29', '#fff9ff6e', 0.64)
      b.stroke('M.5 -4Q4 -22 .8 -28', '#fff9ff2a', 0.39)
      b.stroke('M-2 -26Q-4 -21 -4 -16', '#fffce87c', 0.86)
    })
  }
  bract(0, -21, -1.5, 0.93, 0)
  for (let row = 0; row < 4; row++) {
    const y = -10.6 + row * 15.2
    const w = [0.88, 1.06, 1.15, 0.88][row]
    for (const s of [-1, 1])
      bract(s * 1.6, y + (s === 1 ? 1.5 : 0), s * (33 + row * 6), w * (1 + s * 0.027), 0.087 + row * 0.051)
    if (row < 3) bract(0, y + 5, row % 2 ? -3 : 1, 0.94 * w, 0.025)
  }
}
function iris(b: Brush, c: string) {
  for (let i = -1; i <= 1; i++)
    b.within(0, 1, i * 35, i === 0 ? 1.66 : 1.38, i === 0 ? 1.02 : 0.93, () => petal(b, c, false, 1))
  for (const a of [-99, 99, 180]) {
    b.within(0, 0, a, 1.45, 0.99, () => {
      petal(b, shine(c, 0.1), false, 1)
      b.path(
        'M0 -4C-8 -9 -6 -20 0 -28Q9 -19 0 -4',
        b.linear(0, -29, 0, -4, '#fffbd9', '#ffd13b', '#fc8500', '#ffe449'),
      )
      const veins = b.linear(0, -29, 0, -5, '#fffefa04', '#fff6ffd4', '#ffd13b80')
      for (let i = -3; i <= 3; i++) b.stroke(`M0 -7Q${i * 2.2} -13 ${i * 2.4} -34`, veins, 0.59)
      b.stroke('M0 -6Q2 -16 0 -21', '#ffdb52', 1.6)
    })
  }
  pollen(b, 0, 0, 5)
}
function cluster(b: Brush, c: string) {
  for (const [x, y, a, s] of [
    [-19, -12, 0, 0.59],
    [17, -18, 36, 0.65],
    [4, 21, 19, 0.58],
  ]) {
    b.within(x, y, a, s, s, () => {
      wheel(b, c, 5, 0, 1.72, 0.99)
      pollen(b, 0, 0, 11)
    })
  }
}
function waterLily(b: Brush, c: string) {
  const pool = 'M-5 41C-26 40 -48 35 -47 23Q-42 9 2 9Q41 7 47 21Q49 36 6 41L-3 27Z'
  b.shadow(1.7, 1.3, 0.52)
  b.path(pool, b.radial(-3, 19, 45, '#234601', '#438001', '#639b0c', '#badb25', '#457508'), '#2d5508', 1.25)
  b.shadow()
  b.clip(pool, () => {
    b.stroke(pool, b.linear(0, 15, 0, 41, '#d7f44d', '#81af19', '#edf537'), 3.2)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * tau
      b.stroke(`M0 22Q${Math.cos(a) * 33} 25 ${Math.cos(a) * 48} ${Math.sin(a) * 18 + 23}`, '#2144025e', 0.78)
    }
  })
  // Spreading outer petals, upright inner petals, then the short front fan.
  b.within(0, 10, 0, 1, 0.56, () => wheel(b, c, 11, 7, 1.18, 0.97, true))
  for (let i = -3; i <= 3; i++) {
    const tilt = i * 21 + Math.sin(i * 2.7) * 3
    b.within(0, 11, tilt, 1.19, 1.18 - Math.abs(i) * 0.055, () => petal(b, c, true))
  }
  for (const a of [-39, 35, 3]) b.within(0, 11, a, 1.08, 0.94, () => petal(b, c, true))
  filaments(b, 13, 0, 11, 12, 19)
  for (const a of [-78, 77, -107, 111, -144, 146, 182]) {
    const s = Math.abs(a)
    const front = s > 120
    b.within(0, front ? 10 : 12, 0, 1, front ? 0.52 : 0.7, () => {
      b.within(0, 0, a, 1.32, s > 126 ? 0.78 : 0.89, () => petal(b, c, true))
    })
  }
}
export const blossom = cached(48, (id) =>
  stamp(
    272,
    (b) => {
      const c = pigments[hue(id)],
        k = kind(id),
        legend = hue(id) === 'legend'
      if (legend) b.oval(50, 50, 50, 50, b.radial(50, 50, 50, '#fff4c6', '#ffe657b0', '#ffcc1100'))
      b.within(50, 51, 0, 1, 0.96, () => {
        if (k === 0) daisy(b, c, legend)
        else if (k === 1) cup(b, c)
        else if (k === 2) spire(b, c)
        else if (k === 3) waterLily(b, c)
        else if (k === 4) iris(b, c)
        else if (k === 5) cluster(b, c)
        else if (k === 7) chrysanthemum(b, c)
        else roundedFlower(b, c, k === 6)
      })
      if (legend) {
        b.c.globalCompositeOperation = 'source-atop'
        b.path(
          'M0 0H100V100H0Z',
          b.linear(6, 0, 96, 68, '#45eaff51', '#ffe33b33', '#ff66c247', '#916cff53', '#30bbff42'),
        )
        b.c.globalCompositeOperation = 'source-over'
        for (let i = 0; i < 5; i++)
          b.spark(50 + 40 * Math.cos((i * tau) / 5), 50 + 40 * Math.sin((i * tau) / 5), 5)
      }
    },
    { willReadFrequently: true },
  ),
)
export function head(b: Brush, id: string, x: number, y: number, size: number, a = 0, leaves = false) {
  b.within(x, y, a, size / 100, size / 100, () => {
    if (leaves) {
      const k = kind(id)
      for (const d of [-1, 1]) {
        foliage(b, 0, 30, d * (k === 0 ? 104 : 80), 54, 39)
        if (k !== 3) foliage(b, 0, 16, d * 46, 64, 33)
      }
    }
    const k = kind(id)
    const s = leaves ? 0.96 : 1
    b.c.drawImage(blossom(id), -50 * s, (k === 2 ? -46 : -50) * s - (leaves ? 2 : 0), 100 * s, 100 * s)
  })
}
