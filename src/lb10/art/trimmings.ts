import type { Charm, Paper, Ribbon } from '../catalog'
import { Brush, cached, mix, random, shade, shine, stamp } from './brush'
import { leaf } from './petals'

export const papers: Record<Paper, string> = {
  cream: '#ffdfb2',
  pink: '#ff8fab',
  sky: '#6ac7f3',
  lilac: '#cb8df5',
  mint: '#71dbbf',
  pearl: '#eee9ff',
  wine: '#b33349',
  peach: '#ffab7b',
  sun: '#ffcf52',
  signature: '#008f96',
}
export const ribbons: Record<Ribbon, string> = {
  red: '#ed0b22',
  pink: '#ff6290',
  gold: '#ffb504',
  blue: '#18b1f1',
  green: '#0ab16a',
  violet: '#a152ee',
  white: '#fff6e2',
  silver: '#a9c5e0',
}
const gold = ['#ac4c04', '#ffb217', '#ffffbc', '#ffcd46', '#ffae08', '#a24807']
export function bow(b: Brush, color: string) {
  const dark = shade(color, 0.65),
    fold = shade(color, 0.4),
    hi = shine(color, 0.48),
    lit = shine(color, 0.17)
  const satin = b.linear(-3, 0, -22, 0, fold, color, lit, hi, color, fold)
  const side = () => {
    const tail = 'M-1 0C-2 8 -5 16 -9 24Q-9.4 25 -10 24L-14 17L-21 19Q-22 19 -21.4 17.8Q-15 6 -4 -1Z'
    b.shadow(1.65, 1.3, 0.51)
    const t = b.path(tail, b.linear(-16, 6, -6, 15, fold, color, lit, hi, lit, color, fold), dark, 0.36)
    b.shadow()
    b.clip(t, () => {
      b.stroke(t, '#fff7e660', 1.25)
      b.stroke(t, fold, 0.53)
      for (let i = 0; i < 20; i++)
        b.stroke(`M-3 -1 Q-6 7 ${-11 - i * 0.68} 24`, i % 2 ? '#ffffff23' : fold + '25', 0.11)
      b.path(tail, b.linear(-8, 0, -10, 14, dark, fold + 'ab', fold + '00'))
      b.path(
        'M-3 3 Q-7 11 -10.3 24 Q-11 13 -4.4 4',
        b.linear(-6, 7, -10, 24, dark + 'b3', fold + '57', fold + '13'),
      )
      b.stroke('M-5 5 Q-11 10 -16 17', b.linear(-7, 5, -15, 17, hi + '00', '#ffedd96d', hi + '13'), 0.6)
    })
    const loop = 'M-2 -2C-6 -8 -12 -13 -17 -11Q-21 -10 -22 1Q-23 11 -3 4Z'
    b.shadow(1.8, 1.2, 0.55)
    b.path(loop, satin, dark, 0.49)
    b.shadow()
    b.path(
      'M-3 3C-15 -.4 -21 1 -21.2 3.4Q-21 8.6 -3 3',
      b.linear(-20, 5, -4, 2, color, fold, dark, shade(color, 0.82), fold),
      dark,
      0.33,
    )
    b.stroke('M-21.4 3.9Q-19 8 -4 3.6', lit, 0.5)
    const top = b.path(
      'M-2 -2C-6 -8 -12 -13 -17 -11Q-21 -10 -22 1L-21.5 4C-21 -1 -11 1 -2 2.7Z',
      b.linear(-3, 0, -22, -5, fold, color, lit, hi, lit, color, fold),
      fold,
      0.25,
    )
    b.clip(top, () => {
      b.path(top, b.linear(0, -12, 0, 3, lit + '8a', hi + '00', color + '13', fold + 'b2'))
      b.path('M-3 -.5Q-11 -7 -19 -5Q-13 -6 -3 1', fold + '4d')
      b.path('M-4 -.9Q-16 -9 -20 -6Q-15 -11 -4 -.9', '#fff9ec39')
      b.stroke('M-20.7 -.6Q-15 -2.6 -3 2', lit, 0.73)
      for (let i = 0; i < 37; i++) {
        b.stroke(
          `M-2 ${3 - i * 0.13}Q-15 ${-0.7 - i * 0.47} -23 ${3.4 - i * 0.38}`,
          i % 2 ? '#ffffff20' : fold + '23',
          0.1,
        )
      }
      b.stroke(top, b.linear(0, -11, 0, 1, '#fff5dcca', '#ffffff09', lit), 1.24)
      b.stroke(top, fold, 0.7)
    })
  }
  for (const s of [-1, 1]) b.within(0, 0, 0, s, 1, side)
  b.shadow(1.1, 0.55, 0.61)
  const knot = b.path(
    'M-3.1 -4.1Q-1.6 -5.3 -.3 -4.5Q3.8 -6 4 -2Q5 4.7 2 4.9Q-.2 4.2 -1.8 4.7Q-5 5 -4.1 -2Q-4 -3.4 -3.1 -4.1',
    b.linear(-4, 0, 4, 0, dark, color, lit, color, lit, color, dark),
    dark,
    0.32,
  )
  b.shadow()
  b.clip(knot, () => {
    b.path(knot, b.linear(0, -5, 0, 5, fold + '91', color + '09', hi + '66', color + '3e', dark + 'd1'))
    for (let i = 0; i < 17; i++) {
      const x = -4 + i * 0.52
      b.stroke(`M${x} -5 q${x * 0.36} 4.3 0 10`, i % 2 ? '#fff5cd38' : dark + '2d', 0.13)
    }
    b.path('M-3.4 -.8 Q-1 -2.6 3.4 -1.7 Q-.6 -1.25 -2.8 .27Z', '#fff2dd55')
    b.stroke('M-3 -2Q-2.4 -3.4 -.7 -3.5', '#ffefdf98', 0.28)
    b.stroke(knot, dark, 0.47)
  })
}
function daisyPrint(b: Brush, x: number, y: number, r: number) {
  b.within(x, y, 0, r, r, () => {
    for (let i = 0; i < 6; i++)
      b.within(0, 0, i * 60, 1, 1, () => b.oval(0, -0.52, 0.294, 0.48, '#fff1dce5', '#ba611234', 0.05))
    b.oval(0, 0, 0.32, 0.32, '#ffb617')
  })
}
export function wrapperBack(b: Brush, color: string, left: number, right: number, reach: number) {
  const top = Math.min(left, right)
  // The cut edge of the cascade runs diagonally behind the flowers.
  const bend = right > left ? [50 + reach * 0.68, right - 8] : [49 + reach, top - 8]
  const outline = `M${50 - reach} ${left} C${46 - reach} ${top - 8} ${bend[0]} ${bend[1]} ${50 + reach} ${right} L59 81 L41 81 Z`
  b.shadow(2, 1.6, 0.47)
  b.path(
    outline,
    b.linear(0, top - 5, 0, 62, shade(color, 0.2), shade(color, 0.64), shade(color, 0.46)),
    '#944316',
    0.61,
  )
  b.shadow()
  b.stroke(outline, b.linear(0, top - 5, 0, 66, ...gold), 1.12)
  b.path(
    'M41 74L59 74Q60 89 63 96Q50 102 37 96Q41 81 41 74Z',
    b.linear(37, 89, 63, 89, shade(color, 0.3), color, shine(color, 0.91), color, shade(color, 0.4)),
    shade(color, 0.45),
    0.4,
  )
  b.stroke('M37.6 95Q50 100.6 62.4 95', '#fffae7bc', 0.51)
}
export function wrapper(b: Brush, paper: Paper, left: number, right: number, reach: number) {
  const color = papers[paper]
  const side = (origin: number, end: number, front: boolean) => {
    const x = 50 - reach
    const cascade = !front && right > left
    const fold = cascade ? [47, end - 20, 60] : [40, end - 13, front ? 59 : 54]
    const lip = `M${x + 0.8} ${origin - 3.1} C${x - 3.2} ${origin + 5} ${fold[0]} ${fold[1]} ${fold[2]} ${end}`
    const shape = `${lip}L57 80L43 81Q${x - 2} ${origin + 5.4} ${x + 0.8} ${origin - 3.1}Z`
    b.shadow(1.6, 1.6, 0.42)
    const p = b.path(
      shape,
      b.linear(
        x + 8,
        origin + 14,
        44,
        end - 4,
        shade(color, 0.34),
        color,
        shine(color, 0.86),
        shine(color, 0.29),
        shade(color, 0.19),
      ),
      shade(color, 0.5),
      0.44,
    )
    b.shadow()
    b.clip(p, () => {
      b.path(
        shape,
        b.linear(0, origin, 0, 78, shine(color, 0.94) + '7d', color + '00', shade(color, 0.4) + '50'),
      )
      b.path(p, b.linear(x, origin + 1, 36, 66, '#ffb32c37', '#fff0ad08', '#ffd28f0d', '#a3440347'))
      const rng = random(12)
      for (let i = 0; i < 87; i++) {
        const px = rng() * 36
        const py = rng() * 21
        b.stroke(
          `M${x - 1 + px} ${origin - 4 + py} l${2 + py * 0.32} ${3 + py * 0.3}`,
          i % 2 ? '#fffcec51' : '#8c280414',
          0.084,
        )
      }
      if (['pink', 'lilac', 'sky', 'mint', 'peach'].includes(paper))
        for (const [u, v] of [
          [0.23, 0.26],
          [0.55, 0.47],
          [0.85, 0.64],
          [0.47, 0.65],
        ]) {
          daisyPrint(b, x + reach * u, origin + (end - origin) * v, 2.4 + u * 0.44)
        }
      if (paper === 'signature')
        for (const [u, v] of [
          [0.27, 0.35],
          [0.52, 0.52],
          [0.74, 0.61],
        ])
          b.spark(x + reach * u, origin + (end - origin) * v, 3.8)
      b.stroke(lip, '#fff9e8', 4.38)
      b.stroke(lip, '#a75210', 3.76)
      b.stroke(lip, b.linear(x, 0, 58, 0, ...gold), 3.12)
    })
    b.stroke(lip, b.linear(x, 0, 50, 0, '#fff5ce', '#ffdc7b', '#f4ac26', '#fff8e2'), 0.42)
  }
  const low = Math.max(left, right)
  side(left, right > left ? low + 5 : Math.max(64, low + 12), false)
  b.within(100, 0, 0, -1, 1, () => side(right, Math.max(69, low + 15), true))
}
export function charm(b: Brush, ch: Charm | null) {
  const metal = b.linear(20, 18, 80, 85, ...gold)
  const light = b.radial(40, 25, 61, '#fffbe6', '#ffe53c', '#fcaa00', '#b45300')
  b.shadow(4, 4, 0.46)
  if (!ch) {
    b.stroke('M26 75L75 25', '#bd7945', 8)
    b.oval(50, 50, 35, 35, '#ffd39230', '#aa5e2a', 11)
    b.shadow()
    b.oval(50, 50, 35, 35, '#ffd29125', b.linear(0, 10, 0, 90, '#ffd798', '#eab170', '#d68345'), 8)
    b.stroke('M26 75L75 25', '#ffc07e', 6)
  }
  if (ch === 'leaf') {
    b.shadow()
    leaf(b, 20, 76, 45, 79, 31)
    b.stroke('M12 88L37 60', '#537509', 4)
  }
  if (ch === 'heart') {
    const d = 'M50 88Q-3 54 11 28C18 12 38 13 50 28C64 5 97 17 90 43Q87 62 50 88Z'
    b.path(d, b.radial(36, 19, 66, '#ffb5a3', '#fe303c', '#ec0b1c', '#a40715'), '#8d1b09', 2.4)
    b.shadow()
    b.stroke('M18 37Q22 18 37 25M61 25Q77 16 84 31', '#fff9ddbd', 4.9)
  }
  if (ch === 'pearl') {
    b.oval(50, 51, 35, 35, metal, '#b36a2d', 2)
    b.shadow()
    b.oval(50, 49, 32, 31, b.radial(42, 35, 47, '#ffffff', '#fff6e3', '#edcaa4', '#dfa165', '#ffffdb'))
    b.oval(42, 31, 10, 6, '#ffffffdc', undefined, 0, -25)
  }
  if (ch === 'butterfly') {
    for (const s of [-1, 1])
      b.within(50, 54, 0, s, 1, () => {
        b.path(
          'M0 0C2 -28 50 -58 39 -19Q39 -3 20 -1Q44 8 26 23Q12 32 0 3Z',
          b.linear(0, -34, 19, 24, '#fee0ff', '#ef55bb', '#9930c1', '#fee161'),
          '#89278c',
          2,
        )
        b.oval(28, -22, 6, 9, '#ffefe9', undefined, 0, 35)
        b.stroke('M0 -7Q3 -29 12 -30', '#974b0c', 3)
      })
    b.oval(50, 52, 5, 21, metal)
  }
  if (ch === 'star' || ch === 'emblem') {
    const d =
      ch === 'star'
        ? 'M50 8L64 32L92 37L72 58L77 86L50 73L23 86L28 58L8 37L36 32Z'
        : 'M50 19C76 -14 99 24 79 42C113 63 78 94 63 76Q50 108 33 76C1 92 -3 52 21 41C0 16 37 -4 50 19Z'
    b.path(d, light, '#ad520b', 3)
    b.shadow()
    b.stroke(d, metal, 4)
    if (ch === 'emblem')
      b.oval(50, 47, 19, 19, b.radial(40, 35, 31, '#83fff4', '#00a6a7', '#014b5e'), metal, 4)
  }
  b.shadow()
}
export function roll(b: Brush, c: string, paper?: Paper) {
  const dark = shade(c, 0.45)
  b.shadow(4, 3, 0.44)
  b.path(
    'M15 68Q22 54 24 34Q25 12 42 13L85 21Q105 25 90 54L81 64L61 70L47 91Z',
    b.linear(70, 13, 65, 58, c, shine(c, 0.89), c, dark),
    dark,
    1.1,
  )
  b.shadow()
  const edge = mix(c, '#804114', 0.5)
  b.oval(81, 44, 13, 21, b.linear(70, 20, 80, 55, shine(c, 0.52), c, dark), edge, 1.2, 19)
  for (let i = 0; i < 4; i++)
    b.oval(
      80 - i * 0.38,
      46.6 + i * 0.31,
      11 - i * 2.15,
      17 - i * 3.1,
      dark,
      b.linear(64, 30, 85, 54, c, shine(c, 0.66), c),
      1.4,
      19,
    )
  const front = 'M4 74C37 65 8 10 42 13L85 21C60 21 77 73 51 86Z'
  const floral = paper && ['pink', 'lilac', 'sky', 'mint', 'peach'].includes(paper)
  const sheet = b.path(
    front,
    b.linear(
      50,
      16,
      40,
      82,
      shine(c, 0.3),
      shine(c, floral ? 0.6 : 0.9),
      c,
      shade(c, 0.1),
      shine(c, 0.44),
      c,
    ),
    edge,
    1.25,
  )
  // The ticket can show the roll at 13 px. Reuse the wrap's print, leaving
  // most of the sheet clear so the paper colour is still easy to match.
  if (floral || paper === 'signature')
    b.clip(sheet, () => {
      if (floral) {
        b.shadow(0.9, 0.7, 0.35)
        daisyPrint(b, 51, 34, 10.6)
        daisyPrint(b, 35, 60, 11.4)
      } else {
        b.spark(55, 30, 7)
        b.spark(39, 45, 14)
        b.spark(54, 64, 10)
      }
    })
  b.stroke('M6 73Q25 69 25 36M32 17Q35 13 43 14L78 21M53 84Q66 72 67 48', '#fffce4b5', 1.8)
}
export const trim = cached(30, (key) =>
  stamp(176, (b) => {
    const [section, id] = key.split('.')
    if (section === 'paper') roll(b, papers[id as Paper], id as Paper)
    if (section === 'ribbon') b.within(50, 37, 0, 2.03, 1.96, () => bow(b, ribbons[id as Ribbon]))
    if (section === 'charm') charm(b, id === 'none' ? null : (id as Charm))
  }),
)
