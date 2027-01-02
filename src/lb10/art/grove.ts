import { Brush, cached, mix, random, shade, shine, sheet, tau } from './brush'

type Palette = [string, string, string, string]
const trees: Palette[] = [
  ['#13482a', '#358335', '#80c234', '#e6ef43'],
  ['#0c5043', '#19835a', '#52b745', '#b5e74c'],
  ['#294e35', '#6c9d1c', '#b9ce20', '#fff270'],
  ['#864363', '#d95078', '#ff94a0', '#ffe2d8'],
  ['#315a2c', '#73a319', '#dde72a', '#fff994'],
  ['#113d48', '#146b5d', '#339957', '#92d14e'],
]
export function shadow(b: Brush, x: number, y: number, w: number, h: number, alpha = 0.55) {
  b.within(x, y, -4, w, h, () => {
    b.c.globalAlpha *= alpha
    b.oval(0, 0, 1, 1, b.radial(0, 0, 1, '#153e26', '#14381388', '#26421700'))
  })
}

function cloud(b: Brush, x: number, y: number, r: number, p: Palette, k: () => number) {
  const [edge, dark, mid, top] = p
  const c = b.radial(x - r * 0.31, y - r * 0.56, r * 1.48, top, mid, dark, edge)
  b.oval(x, y, r, 0.87 * r, c)
  for (let i = 0; i < 11; i++) {
    const a = (tau * i) / 11
    const x1 = x + Math.sin(a) * r * 0.69,
      y1 = y + Math.cos(a) * r * 0.55
    const radius = r * (0.31 + k() * 0.18)
    const light = ((y - y1) / r) * 0.78 + 0.52
    b.oval(
      x1,
      y1,
      radius,
      radius * (0.73 + 0.25 * k()),
      b.radial(
        x1 - radius * 0.32,
        y1 - radius * 0.78,
        radius * 1.85,
        mix(mid, top, Math.min(1, light)),
        mix(dark, mid, light),
        mix(edge, dark, light),
      ),
    )
  }
  // The lobes cast a soft contact shadow. Keep the 55 leaf highlights
  // on the canopy surface so they don't each allocate a separate blur.
  if (b.c.shadowBlur) b.shadow()
  for (let i = 0; i < 55; i++) {
    const a = tau * k(),
      u = Math.sqrt(k()) * r * 0.93
    const x1 = x + Math.cos(a) * u,
      y1 = y + Math.sin(a) * u * 0.78
    const l = ((y - y1 - (x1 - x) * 0.24) / r) * 0.46 + 0.48
    const tint = mix(mix(edge, mid, Math.max(0, l)), l > 0.42 ? top : dark, k() * 0.85)
    const w = r * (0.055 + k() * 0.132)
    b.oval(x1, y1, w, w * (0.45 + k() * 0.29), tint + 'c5', undefined, 0, k() * 105 - 46)
  }
}
function foliageSprite(size: number, draw: (b: Brush) => void) {
  const image = sheet(size)
  const c = image.getContext('2d', { willReadFrequently: true })!
  c.scale(size / 100, size / 100)
  draw(new Brush(c))
  return image
}
export const thicket = cached(15, (key) =>
  foliageSprite(176, (b) => {
    const p = trees[Number(key) % trees.length],
      k = random(719 + Number(key) * 35)
    cloud(b, 50, 53, 40, p, k)
    cloud(b, 27, 69, 21, p, k)
    cloud(b, 73, 71, 20, p, k)
    cloud(b, 42, 37, 29, p, k)
    if (key === '3' || Number(key) > 5)
      for (let i = 0; i < 25; i++) {
        const x = 12 + k() * 76,
          y = 58 + k() * 22 - 28 * Math.sin((x - 9) * 0.039)
        b.oval(x, y, 2.4, 2, key === '3' ? '#ffced2' : key === '7' ? '#fffade' : '#ff7498')
        b.oval(x - 0.4, y - 0.6, 1.3, 1.05, '#fff6bd')
      }
  }),
)
// Conifers have a narrow, uninterrupted leader. The fork used for the
// round fruit trees would stick out beyond the top whorls on the right.
function fir(b: Brush, [deep, dark, green, tip]: Palette, k: () => number) {
  b.path(
    'M36 95Q46 91 45 76L47 53H54L55 81Q55 90 64 94Q58 95 54 93L52 97L47 94Q42 96 36 95Z',
    b.linear(42, 0, 57, 0, '#743a1e', '#be7333', '#91471c', '#512819'),
    '#492a18',
    0.6,
  )
  b.stroke('M41 94Q49 87 48 77M51 92L51 84', '#f8aa5688', 0.85)
  b.stroke('M56 92Q52 88 53 80', '#582717', 0.79)
  const ledge =
    'M-34 -8Q-21 -12 -3 -28Q0 -32 3 -28Q19 -12 34 -9Q32 -5 25 -4Q22 -1 16 -3Q11 2 6 -1Q2 6 -5 1Q-10 3 -16 -2Q-22 0 -25 -4Q-30 -3 -34 -8Z'
  const plume = 'M0 -21C-2 -16 -9 -6 -6 -3L-4 -5Q-4 -1 0 2Q3 1 4 -5L6 -3C8 -10 3 -16 0 -21Z'
  // Paint all the needles of a tier onto one reusable layer. Applying its
  // outline once keeps the antialiased edge identical on both canvas types.
  const layer = sheet(b.c.canvas.width)
  const c = layer.getContext('2d', { willReadFrequently: true })!
  const needles = new Brush(c)
  for (let j = 0; j < 4; j++) {
    const y = 81 - j * 16,
      r = 33 - j * 5.2
    b.within(50, y, (j % 2 ? 1 : -1) * 2.2, r / 30, 1, () => {
      b.shadow(3, 3.2, 0.48)
      b.path(ledge, b.radial(-10, -21, 38, tip, green, dark, deep), deep, 0.55)
      b.shadow()
      c.clearRect(0, 0, layer.width, layer.height)
      c.save()
      c.setTransform(b.c.getTransform())
      needles.path(ledge, needles.linear(0, -29, 0, 4, '#a5e54e33', '#02372b00', '#03384c7a'))
      for (let i = 0; i < 32; i++) {
        const u = k() * 2 - 1
        const x = u * 32
        const h = 2.2 + k() * 3.5
        needles.oval(x, -5 - k() * 16, h * 0.42, h, (u < 0.1 ? green : dark) + 'b0', undefined, 0, -u * 45)
      }
      c.globalCompositeOperation = 'destination-in'
      needles.path(ledge, '#fff')
      c.restore()
      b.c.save()
      b.c.resetTransform()
      b.c.drawImage(layer, 0, 0)
      b.c.restore()
      // A fan of feathery shoots. The sunny face of each shoot follows
      // the direction of the morning light, with deeper colour below.
      for (const i of [-3, 3, -2, 2, -1, 1, 0]) {
        const d = Math.abs(i)
        b.within(i * 9.1, 0.56 - 2.33 * d + k(), -i * 13.2, 1.02 - 0.093 * d, 1.33 - d * 0.19, () => {
          const light = i < 0 ? tip : i === 0 ? mix(green, tip, 0.6) : green
          b.path(plume, b.linear(-6, -18, 6, -5, light, green, dark, deep), deep + '70', 0.42)
          b.path('M-3.5 -6Q-3 -13 0 -20Q-1.6 -11 0 -4Z', light + '90')
          for (let t = 0; t < 3; t++) {
            const a = -10 + t * 3
            b.stroke('M-1 ' + a + 'l-3 2', light + '72', 0.8)
            b.stroke('M1 ' + a + 'l3 2', dark + 'a6', 0.88)
          }
        })
      }
    })
  }
}
const tree = cached(17, (key) =>
  foliageSprite(320, (b) => {
    const index = Number(key),
      k = random(107 + index * 607)
    const p = trees[index % trees.length]
    if (index % 6 === 5) return fir(b, p, k)
    b.path(
      'M34 94Q54 86 41 52L22 34L31 31L45 42L47 18L63 19L54 54L83 31L84 42L55 70Q51 88 71 95Q54 92 50 98L45 93Z',
      b.linear(37, 13, 61, 17, '#682c15', '#bd6f29', '#9c541d', '#6d301a', '#441d13'),
      '#763518',
      0.74,
    )
    b.stroke('M39 92Q54 83 44 54M45 77Q51 81 49 90', '#df984444', 0.81)
    b.stroke('M64 91Q52 88 52 69M50 75L68 59', '#3f1c107d', 1.2)
    const clusters = [
      [50, 53, 21],
      [26, 53, 17],
      [72, 48, 21],
      [23, 32, 14],
      [43, 37, 25],
      [68, 29, 17],
      [47, 18, 16],
      [32, 47, 14],
    ]
    for (const [x, y, r] of clusters) {
      b.shadow(4, 3, 0.23)
      cloud(b, x + k() * 5 - 2, y + k() * 5 - 2, r * (0.86 + k() * 0.25), p, k)
      b.shadow()
    }
    if (index % 6 === 3) {
      for (let i = 0; i < 100; i++) {
        const a = tau * k(),
          u = Math.sqrt(k())
        const x = 49 + Math.cos(a) * u * 38,
          y = 39 + Math.sin(a) * u * 31
        b.oval(x, y, 0.44 + k() * 1.35, 0.93, '#fff2e4bb', undefined, 0, k() * 120)
      }
    }
  }),
)
export function bush(b: Brush, x: number, y: number, w: number, index: number) {
  shadow(b, x, y, w * 0.6, w * 0.17, 0.65)
  b.c.drawImage(thicket(String(index)), x - w * 0.5, y - w * 0.63, w, w * 0.69)
}
export function growTree(b: Brush, x: number, y: number, h: number, index: number) {
  shadow(b, x + h * 0.14, y - h * 0.02, h * 0.59, h * 0.18, 0.76)
  b.c.drawImage(tree(String(index)), x - h * 0.47, y - h * 0.963, h * 0.94, h)
}

export function plank(
  b: Brush,
  x: number,
  y: number,
  w: number,
  h: number,
  color = '#dc8131',
  radius = 4,
  edge = '#813f19',
) {
  const r = new Path2D()
  const corner = Math.min(radius, h / 2, w / 2)
  r.roundRect(x, y, w, h, corner)
  b.path(r, b.linear(x, y, x, y + h, shine(color, 0.49), color, shade(color, 0.24)), edge, 0.94)
  // Keep the bevel and the grain inside the rounded ends. A separate clip
  // for every board would also soften the outside edge of each rail.
  const inset = Math.min(w * 0.36, corner + 0.4)
  const span = w - inset * 2
  b.stroke(`M${x + inset} ${y + Math.max(0.7, h * 0.17)}h${span}`, '#fff2969a', 1)
  b.stroke(
    `M${x + inset} ${y + h * 0.8}q${span * 0.64} ${-h * 0.44} ${span} 0`,
    shade(color, 0.37) + '82',
    0.77,
  )
}
export function rail(b: Brush, x: number, y: number, length: number, angle = 0) {
  b.within(x, y, angle, 1, 1, () => {
    const sections = Math.max(1, Math.round(length / 68))
    for (let i = 0; i < sections; i++) plank(b, (i * length) / sections, -25, length / sections + 8, 11)
    for (let i = 0; i <= sections; i++) {
      const left = (i * length) / sections
      shadow(b, left, 0, 13, 6)
      plank(b, left - 6, -37, 13, 40, '#b56324', 3)
      b.oval(left, -36, 8, 4, '#ffb65c', '#913f10', 1)
      b.oval(left, -20, 1.65, 1.65, '#692d0d')
    }
  })
}
export function archBridge(b: Brush, x: number, y: number, width: number, angle = 0, east = false) {
  const color = east ? '#e24527' : '#c87925'
  b.within(x, y, angle, width / 220, width / 220, () => {
    shadow(b, 8, 15, 145, 51, 0.74)
    const curve = 'M-108 18 Q-2 -57 108 18'
    b.stroke(curve, '#74341b', 32)
    for (let i = 0; i < 20; i++) {
      const dx = (i - 10) * 11,
        dy = -42 + 0.0026 * dx * dx
      b.within(dx, dy, 0, 1, 1, () => {
        const slope = dx * 0.061
        b.path(
          `M0 0 L11 ${slope}l2 40L0 40Z`,
          b.linear(0, 0, 3, 41, '#ffe79d', '#f6af54', '#b8641b'),
          '#8d461b',
          1.15,
        )
      })
    }
    b.stroke('M-110 19Q0 -36 110 19', color, 9)
    for (const s of [-1, 1]) {
      const y = s === -1 ? -58 : -15
      for (const dx of [-105, -55, 0, 55, 105]) {
        const top = y - 20 + 0.0027 * dx * dx
        plank(b, dx - 5, top, 11, 38, color, 3)
        b.oval(dx, top, 8, 7, b.radial(dx - 2, top - 5, 12, '#fff098', '#fcaa2c', '#9c370c'), '#9f4e13', 1.2)
      }
      b.stroke(`M-110 ${y + 22}Q0 ${y - 38} 110 ${y + 22}`, '#7f2e11', 8)
      b.stroke(`M-110 ${y + 21}Q0 ${y - 39} 110 ${y + 21}`, color, 6)
      b.stroke(`M-110 ${y + 19}Q0 ${y - 41} 110 ${y + 19}`, '#ffef9c', 1.6)
    }
  })
}
