import atlas from './art/shop-furnishings.json'
import { Brush, cached, canvas, mix, shade, shine } from './art/brush'
import { foliage, head, leaf } from './art/petals'
import { papers, ribbons } from './art/trimmings'
import { escapeText, fitArt } from './art/draw'
import { hue, kind, type Paper, type Ribbon } from './catalog'

type Sprite = keyof typeof atlas.frames
// The oak countertop and its pockets share one perspective grid. Interactive
// contents use these measurements too; never draw an entire game screen here.
export const at = (x: number, y: number, w: number, h: number) =>
  `left:${(100 * x) / 1843}%;top:${(100 * y) / 853}%;width:${(100 * w) / 1843}%;height:${(100 * h) / 853}%;`
export function sprite(key: Sprite, cls = '', place = false) {
  const { w, h, u, v, x, y } = atlas.frames[key]
  const style = `background-size:${(100 * atlas.width) / w}% ${(100 * atlas.height) / h}%;background-position:${(100 * u) / (atlas.width - w)}% ${(100 * v) / (atlas.height - h)}%`
  return `<i class="sb-sprite ${cls}" aria-hidden="true" style="${place ? at(x, y, w, h) : ''}${style}"></i>`
}
export const counterDecor = () =>
  ['sprigs', 'labels', 'scissors'].map((name) => sprite(('station-' + name) as Sprite, '', true)).join('')
export const trinkets = ['pile-leaf', 'pile-acorn', 'pile-mushroom'] as const
const gold = ['#7b3205', '#e99b26', '#ffeb86', '#ffb127', '#f5860c', '#863400']
const wood = ['#682002', '#bf6928', '#ffca72', '#cd7e3b', '#792906', '#4a1601']

function skein(b: Brush, id: Ribbon) {
  const c = ribbons[id]
  const dark = shade(c, 0.66),
    fold = shade(c, 0.31),
    light = shine(c, 0.48)
  const metal = b.linear(28, 8, 66, 79, ...gold)
  b.shadow(4, 4, 0.65)
  b.oval(105, 74, 65, 11, '#46181277')
  b.path('M16 33H181Q190 41 181 48H16Q10 41 16 33Z', b.linear(35, 33, 35, 48, ...wood), '#481404', 0.98)
  b.oval(16, 40.5, 4.12, 7.5, b.linear(14, 33, 18, 48, ...gold))
  b.shadow()
  for (const x of [138, 131]) {
    b.oval(x, 40, 18.2, 36.3, b.linear(x, 3, x, 76, ...gold), '#803300', 1)
    b.oval(x - 2, 40, 15, 34, metal, '#fffdae', 0.79)
  }
  b.path(
    'M57 7L133 7C149 9 154 71 132 73H55Z',
    b.linear(73, 7, 70, 75, fold, c, light, shine(c, 0.7), c, dark, fold),
    dark,
    1.05,
  )
  // The free end curls away from the core. Alternate the loose and folded
  // ends to catch the light differently along the three rows of satin.
  const long = id === 'gold' || id === 'violet'
  const folded = id === 'red' || id === 'blue' || id === 'white'
  const tail = long
    ? 'M68 8C83 16 86 43 75 58C65 71 43 65 29 75Q19 81 13 96C39 78 64 101 88 95C126 85 146 70 144 36Q143 11 133 8Z'
    : folded
      ? 'M68 8C86 16 87 46 72 60C64 68 55 74 61 88C72 79 91 89 121 88C114 74 131 70 140 56Q151 20 133 8Z'
      : 'M68 8C86 16 87 46 72 60C59 73 49 74 50 89C64 76 81 93 108 92C105 77 130 78 140 59Q151 20 133 8Z'
  b.shadow(4, 3.8, 0.52)
  const p = b.path(
    tail,
    b.linear(76, 8, 75, 97, fold, c, shine(c, 0.55), c, fold, dark, fold, c, light, c, fold),
    dark,
    0.9,
  )
  b.shadow()
  b.clip(p, () => {
    b.path(tail, b.linear(70, 0, 141, 4, dark + '42', light + '13', '#fff9de42', dark + '42'))
    for (let i = 0; i < 32; i++) {
      const d = i * 2
      b.stroke(`M${69 + d} 8Q${98 + d} 55 ${48 + d} 98`, i % 2 ? '#ffffff10' : dark + '0b', 0.55)
    }
    b.stroke(tail, '#fff4bdab', 3.14)
    b.stroke(tail, dark, 0.91)
    b.stroke('M79 23Q108 27 143 22', '#fffdde4c', 3.1)
    b.stroke(long ? 'M30 77Q65 67 114 83' : 'M51 83Q78 77 108 87', '#fff5cb51', 1.9)
  })
  b.shadow(2.6, 2.4, 0.36)
  b.oval(63, 40, 18.4, 36.7, b.linear(63, 3, 63, 76, ...gold), '#762804', 0.84)
  b.shadow()
  b.oval(57, 40, 18.7, 36.7, b.linear(54, 3, 54, 76, ...gold), '#853206', 1.22)
  b.oval(55, 40, 15.2, 32, b.linear(42, 4, 59, 67, '#fff0bb', '#da7825', '#9a460b'), '#8b3c05', 0.84)
  b.oval(53, 40, 8.5, 14.4, b.linear(53, 19, 53, 52, ...gold), '#8f3405', 1)
  b.path('M25 33H52C59 33 59 48 52 48H25Z', b.linear(35, 33, 35, 48, ...wood))
  b.stroke('M45 19Q55 -8 67 22M74 8Q90 10 126 8', '#fffdc8c0', 1.68)
}
function print(b: Brush, x: number, y: number, r: number) {
  b.within(x, y, -14, r, r, () => {
    for (let j = 0; j < 5; j++)
      b.within(0, 0, j * 72, 1, 1, () => b.oval(0, -0.52, 0.32, 0.49, '#fff6e2fb', '#9f4b0625', 0.065))
    b.oval(0, 0, 0.37, 0.36, b.radial(0, -0.14, 0.55, '#fffa7f', '#ffca18', '#d25408'), '#b4450355', 0.052)
  })
}
function sleeve(b: Brush, id: Paper) {
  const c = papers[id]
  const dark = shade(c, 0.56),
    fold = shade(c, 0.28),
    light = shine(c, 0.73),
    edge = mix(c, '#75340c', 0.66)
  b.shadow(4, 4, 0.54)
  b.path('M7 34H194Q202 41 194 48H7Q-2 42 7 34Z', b.linear(5, 34, 5, 49, ...wood), '#541802', 0.88)
  b.oval(6.7, 41, 4.8, 7.1, b.linear(6, 33, 6, 48, ...gold))
  b.path('M55 5L149 5C177 6 175 78 149 80L54 80Z', b.linear(51, 5, 51, 80, fold, light, c, dark), dark, 1)
  b.shadow()
  const front =
    'M58 5H151C137 8 129 25 131 44C134 68 123 82 115 88Q107 96 94 96Q57 98 8 87Q42 83 40 56C37 31 39 7 58 5Z'
  b.shadow(2.9, 3.8, 0.51)
  const p = b.path(
    front,
    b.linear(51, 3, 49, 97, fold, shine(c, 0.28), light, c, fold, c, shine(c, 0.5), c),
    edge,
    1,
  )
  b.shadow()
  b.clip(p, () => {
    const patterned = ['pink', 'sky', 'lilac', 'mint', 'peach'].includes(id)
    for (let j = 0; j < 118; j++)
      b.stroke(`M${35 + j} 4Q${32 + j} 84 ${8 + j} 99`, j % 2 ? '#fff5bc12' : dark + '13', 0.33)
    if (patterned) {
      for (const [x, y, size] of [
        [56, 14, 9],
        [107, 12, 10],
        [82, 40, 16],
        [123, 57, 9],
        [48, 52, 10],
        [49, 85, 11],
        [95, 81, 12],
      ])
        print(b, x, y, size)
      for (const [x, y, a] of [
        [57, 42, 45],
        [93, 24, 52],
        [108, 76, 45],
        [66, 67, 53],
      ])
        leaf(b, x, y, a, 13, 6.1)
    }
    if (id === 'signature')
      for (const [x, y, r] of [
        [55, 23, 9],
        [113, 19, 8],
        [83, 51, 14],
        [43, 81, 8],
        [103, 81, 11],
      ])
        b.spark(x, y, r)
    b.stroke(front, '#fff4d5ca', 3.3)
    b.stroke(front, edge, 1.04)
    b.path(front, b.linear(0, 10, 0, 91, light + '30', '#ffffff00', dark + '2a', '#ffffff22'))
    b.stroke('M27 81Q66 90 117 86', b.linear(28, 85, 95, 85, ...gold), 1.53)
  })
  b.oval(151, 42, 20.8, 37.5, b.linear(141, 6, 160, 79, light, edge, fold), edge, 0.73)
  for (let i = 0; i < 4; i++)
    b.oval(
      151,
      42,
      18.4 - i * 3.4,
      34 - i * 6.4,
      shade(c, 0.42),
      b.linear(137, 28, 165, 68, c, light, c),
      1.94,
    )
  b.path('M151 34H193Q201 40 193 48H151Q145 43 151 34Z', b.linear(151, 34, 151, 48, ...wood), '#6b2706', 0.72)
  b.stroke('M40 43Q39 7 58 5H144M123 76Q129 69 130 53', '#fff8dbbe', 1.4)
}
function bunch(b: Brush, id: string) {
  const k = kind(id)
  const spike = k === 2,
    tulip = k === 1,
    iris = k === 4
  b.shadow(4, 2, 0.56)
  b.oval(100, 74, 77, 10, '#0e28107d')
  b.shadow()
  // Keep the deep foliage behind the flowers soft, with a few sharp tips
  // showing through. The front leaves overlap the rim of the brass well.
  for (let j = -6; j <= 6; j++) {
    foliage(b, 100 + j * 6.7, 83, j * 12, 45 - Math.abs(j % 2) * 9, 36)
    foliage(b, 100 + j * 5.6, 83, j * 10 + 3, 68 - Math.abs(j) * 5, 35)
  }
  // The number of decorative heads doesn't represent inventory. One bucket
  // contains only its actual variety, at different angles and depths.
  const bud = (x: number, y: number, a: number, size: number, aspect = 1) => {
    b.within(x, y, a, aspect, 1, () => {
      b.shadow(2.1, 2.5, 0.62)
      head(b, id, 0, 0, size)
    })
  }
  if (spike) {
    bud(44, 58, -44, 66, 0.82)
    bud(71, 41, -13, 81, 0.81)
    bud(115, 49, 8, 76, 0.82)
    bud(152, 52, 35, 75, 0.8)
    leaf(b, 63, 81, -6, 41, 6)
    leaf(b, 127, 80, 14, 54, 7)
    bud(61, 58, -28, 68, 0.86)
    bud(95, 48, -5, 83, 0.85)
    bud(137, 61, 38, 63, 0.84)
    leaf(b, 105, 85, 21, 33, 5.4)
  } else if (tulip) {
    bud(34, 57, -42, 49, 0.93)
    bud(90, 34, -5, 58, 0.87)
    bud(159, 49, 38, 52, 0.95)
    leaf(b, 69, 75, -8, 53, 9.5)
    leaf(b, 107, 77, 20, 67, 10.1)
    bud(61, 50, -26, 63, 0.93)
    bud(142, 55, 24, 63, 0.94)
    bud(103, 54, -13, 69, 0.93)
    leaf(b, 83, 85, -30, 43, 8.8)
    leaf(b, 123, 86, 23, 35, 7.8)
  } else {
    const tilted = iris ? 1 : 0.85
    bud(40, 58, -25, 34, tilted)
    bud(67, 38, -23, 54, 0.95)
    bud(119, 32, 13, 54)
    bud(159, 48, 28, 47, tilted)
    leaf(b, 47, 76, 13, 43, 8)
    leaf(b, 104, 70, -32, 48, 7.5)
    leaf(b, 147, 72, -3, 38, 7.7)
    bud(56, 59, -27, 46, tilted)
    bud(138, 61, 24, 49, 0.95)
    bud(96, 59, -4, 59)
  }
  if (tulip || iris) {
    leaf(b, 56, 79, -76, 35, 7.8)
    leaf(b, 60, 76, -120, 35, 8.5)
    leaf(b, 112, 85, 74, 42, 7.2)
    leaf(b, 132, 72, 124, 37, 6.2)
  } else {
    leaf(b, 58, 75, -124, 31, 7.5)
    leaf(b, 44, 83, 37, 26, 6.6)
    leaf(b, 78, 82, -64, 23, 5)
    leaf(b, 116, 84, 77, 33, 7.2)
    leaf(b, 157, 84, -50, 28, 6.8)
  }
  // The highlights on the petals can disappear against a pale well.
  // Repeat the same four-point glint on the darker leaves.
  if (hue(id) === 'legend') {
    for (const [x, y, r] of [
      [45, 80, 11],
      [143, 77, 9],
    ]) {
      b.oval(x, y, r, r, b.radial(x, y, r, '#fffac1', '#ffcf1daa', '#ffcf0000'))
      b.spark(x, y, r)
    }
  }
}
const painted = cached(28, (key) => {
  const [type, id] = key.split(':')
  const pic = canvas(440, 220)
  const b = new Brush(pic.getContext('2d')!)
  b.within(0, 0, 0, pic.width / 200, pic.height / 100, () => {
    if (type === 'flowers') bunch(b, id)
    if (type === 'ribbon') skein(b, id as Ribbon)
    if (type === 'paper') sleeve(b, id as Paper)
  })
  return pic
})
export const goods = (type: 'flowers' | 'paper' | 'ribbon', id: string) =>
  `<canvas class="sb-goods" aria-hidden="true" data-goods="${type}:${escapeText(id)}"></canvas>`
export function paintGoods(root: ParentNode) {
  fitArt(root, 'canvas[data-goods]', (node) => painted(node.dataset.goods!))
}
