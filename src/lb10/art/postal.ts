import { Brush, cached, shade, shine, stamp } from './brush'
import { fitArt, escapeText } from './draw'
import { plank, shadow } from './grove'
import { head, leaf } from './petals'
import { bow } from './trimmings'

export const postalArt = (id: string) =>
  `<canvas class="postal-art" data-postal="${escapeText(id)}" aria-hidden="true"></canvas>`
export function paintPostal(host: HTMLElement) {
  fitArt(host, 'canvas[data-postal]', (node) => illustration(node.dataset.postal!))
}
const ink = '#7c3715'
const honey = ['#8b3508', '#f78902', '#ffcf36', '#fff7ad', '#ffc40e', '#dc6701', '#9d3e09']
const gem = (b: Brush, x: number, y: number, r: number) => {
  b.oval(
    x,
    y,
    r,
    r,
    b.radial(x - 0.32 * r, y - 0.5 * r, r * 1.52, '#fff6b8', '#ffbe1e', '#a23806'),
    ink,
    0.53,
  )
  b.oval(x - 0.28 * r, y - 0.43 * r, 0.36 * r, 0.23 * r, '#fffde1')
}
function flourish(b: Brush, x: number, y: number, s: number) {
  b.within(x, y, 0, s, s, () => {
    leaf(b, -4, 4, -42, 17, 5)
    leaf(b, 4, 4, 43, 17, 5)
    head(b, 'camellia.red', -8, 0, 14, -14)
    head(b, 'daisy.white', 3, -3, 19, 12)
    head(b, 'forgetmenot.blue', 13, 1, 13, 5)
  })
}
function seal(b: Brush) {
  b.shadow(2, 2)
  for (let i = 0; i < 16; i++) b.within(50, 50, i * 22.5, 1, 1, () => b.oval(0, -29, 11, 12, '#ba2c13'))
  b.shadow()
  b.oval(50, 50, 37, 37, b.radial(40, 26, 62, '#ffb35a', '#fb502f', '#aa130d'), '#a32008', 1)
  b.oval(50, 50, 30, 30, b.radial(53, 38, 43, '#bc2110', '#db4018', '#ff795f'), '#ffba61', 2.2)
  b.path(
    'M49 73C9 44 36 24 49 40C67 22 87 47 49 73Z',
    b.linear(43, 31, 53, 71, '#fffad3', '#ffd355', '#f5a919', '#ffbd4c'),
    '#922511',
    1.33,
  )
  b.oval(36, 41, 4, 2, '#fff8c4', undefined, 0, -28)
  b.spark(69, 24, 7)
}
function letter(b: Brush) {
  b.shadow(3, 3)
  b.path('M6 22H94V80H6Z', b.linear(0, 20, 0, 80, '#ffeac9', '#fff4dc', '#e5b05a'), '#a84916', 1.6)
  b.shadow()
  b.path(
    'M7 79L48 42Q50 40 53 42L93 79Z',
    b.linear(0, 50, 0, 80, '#c67e32', '#fff4cb', '#f9d793'),
    '#cf8b38',
    1,
  )
  b.path(
    'M6 22L45 58Q50 62 55 58L94 22Z',
    b.linear(0, 21, 0, 62, '#fffaf0', '#ffefc0', '#f4bd6d'),
    '#bc611e',
    1.12,
  )
  b.stroke('M10 24H89', '#fffbe1', 2)
  b.within(33, 38, 0, 0.34, 0.34, () => seal(b))
}
function parcel(b: Brush) {
  b.shadow(3, 3)
  b.path(
    'M13 38L51 32L89 40L86 81L55 92L13 82Z',
    b.linear(
      13,
      60,
      88,
      60,
      '#b26024',
      '#fdb24d',
      '#fda340',
      [0.56, '#ec8928'],
      [0.58, '#b55914'],
      '#673010',
    ),
    ink,
    1.56,
  )
  b.shadow()
  b.path('M50 89L56 91L57 43L46 43Z', '#ffba44')
  b.path(
    'M7 28L42 15L93 26L94 44L54 57L7 47Z',
    b.linear(11, 26, 92, 44, '#ffd57b', '#f7a737', '#d57215'),
    ink,
    1.44,
  )
  b.path('M7 28L41 16L93 26L55 40Z', '#ffe19d', ink, 1.27)
  b.path(
    'M25 86V33L67 20L78 22L37 36V88Z',
    b.linear(21, 46, 37, 46, '#9b1300', '#ff4146', '#f41521', '#ad070e'),
    '#af2c12',
    0.84,
  )
  b.path(
    'M67 87V36L23 22L33 18L79 32L78 84Z',
    b.linear(67, 36, 78, 40, '#80070c', '#f82322', '#af1014'),
    '#7c1607',
    0.96,
  )
  b.within(47, 22, 6, 1.18, 0.92, () => bow(b, '#ea173e'))
  b.within(31, 48, 8, 0.35, 0.34, () => letter(b))
  b.spark(17, 30, 5)
}
function sign(b: Brush) {
  shadow(b, 52, 88, 39, 9)
  plank(b, 43, 16, 15, 74, '#b56125', 2)
  plank(b, 40, 9, 21, 11, '#ffac34', 4)
  for (const s of [-1, 1])
    b.within(50, 44 + s * 12, s * 7, s, 1, () => {
      b.shadow(2, 2, 0.42)
      const d = 'M-38 -10H26L41 0L26 11H-38Q-42 0 -38 -10Z'
      b.path(d, b.linear(0, -10, 0, 11, '#ffe39e', '#f6a541', '#b95d17'), ink, 1.37)
      b.shadow()
      b.stroke('M-34 -7H25L35 0', '#fff3b7', 1.28)
      gem(b, -31, 0, 2.4)
      b.stroke('M-14 0L22 0 M14 -5L22 0L14 5', '#9d3d0c', 4.45)
      b.stroke('M-14 -1L22 -1 M14 -6L22 -1L14 4', '#fffbcb', 2.84)
    })
  flourish(b, 46, 84, 1)
  head(b, 'daisy.white', 23, 30, 18, 0, true)
}
function hut(b: Brush, butterfly = false) {
  const tone = butterfly ? '#e04894' : '#ef4930'
  shadow(b, 50, 91, 36, 7)
  plank(b, 44, 55, 14, 37, '#a85b1e')
  b.path('M17 39L49 14L83 38V75H17Z', b.linear(18, 38, 78, 76, '#ffc057', '#fff0ad', '#ec9540'), ink, 1.29)
  for (let i = 0; i < 6; i++) b.stroke(`M${24 + i * 10} ${43 - Math.min(i, 5 - i) * 7}V74`, '#b6622957', 1.16)
  b.shadow(2, 2, 0.41)
  b.path(
    'M5 38L44 8Q50 4 56 8L95 37Q100 44 88 47L50 20L12 47Q2 46 5 38Z',
    b.linear(50, 9, 49, 47, shine(tone, 0.53), tone, shade(tone, 0.49)),
    ink,
    1.55,
  )
  b.shadow()
  b.stroke('M8 38L45 10Q50 6 55 10L92 37', '#ffefad', 1.46)
  plank(b, 11, 70, 78, 9, '#0eb4b6')
  if (butterfly) {
    for (const x of [37, 50, 63]) plank(b, x - 3, 35 + Number(x !== 50) * 6, 6, 24, '#59303d', 2)
    for (const [x, y, a, color] of [
      [17, 53, -15, '#29c8ff'],
      [75, 24, 29, '#ffc832'],
      [66, 68, -19, '#ec36a6'],
    ] as const)
      b.within(x, y, a, 0.57, 0.57, () => {
        for (const s of [-1, 1])
          b.within(0, 0, 0, s, 1, () => {
            b.oval(
              12,
              -7,
              14,
              8,
              b.radial(11, -8, 18, shine(color, 0.6), color, shade(color, 0.45)),
              '#67235b',
              1.34,
              -41,
            )
            b.oval(10, 8, 10, 7, shine(color, 0.25), '#67235b', 1.41, 23)
            b.oval(15, -12, 4, 3, '#fff6da')
            b.stroke('M0 -7L6 -17', '#502342', 1.65)
          })
        b.oval(0, 1, 3.8, 12, '#5d2938')
      })
  } else {
    b.oval(50, 47, 14, 14, b.linear(55, 32, 55, 62, '#511b0f', '#a0380a', '#fd8720'), ink, 1)
    b.oval(50, 47, 11, 11, '#491d10')
    b.oval(53, 47, 8, 8, b.radial(50, 42, 11, '#fffa8a', '#ff9e13', '#d7540d'))
    b.oval(50, 45, 1.45, 1.9, '#39212c')
    b.path('M46 47L39 49L47 51Z', '#ff7b00', ink, 0.65)
    plank(b, 43, 60, 15, 5, '#c6751d')
    gem(b, 51, 63, 4)
  }
  flourish(b, 30, 72, 0.72)
}
function picnic(b: Brush) {
  b.shadow(3, 3)
  b.stroke('M17 56C19 -1 81 0 84 56', ink, 10)
  b.shadow()
  b.stroke('M17 56C19 -1 81 0 84 56', b.linear(17, 45, 82, 45, '#ad4115', '#ffd46d', '#a74913'), 7)
  const shape = 'M9 49Q8 79 25 86Q48 92 76 86Q90 82 92 49Z'
  const basket = b.path(
    shape,
    b.linear(8, 50, 91, 50, '#90360e', '#eba43d', '#ffc14c', '#ce6c20', '#983809'),
    ink,
    1.4,
  )
  b.clip(basket, () => {
    for (let i = 0; i < 6; i++) b.stroke(`M5 ${48 + i * 7}Q50 ${57 + i * 7} 93 ${48 + i * 7}`, ink, 1.32)
    for (let i = 0; i < 9; i++)
      b.stroke(`M${8 + i * 10} 46Q${5 + i * 11} 70 ${24 + i * 6} 92`, '#91420e', 2.24)
    for (let i = 0; i < 5; i++)
      b.stroke(`M8 ${50 + i * 7}Q50 ${59 + i * 7} 92 ${50 + i * 7}`, '#ffe07498', 2.57)
  })
  b.oval(50, 45, 45, 11, '#823913', '#bc610b', 3.65)
  for (const s of [-1, 1]) {
    leaf(b, 50, 40, 59 * s, 38, 10)
    head(b, s < 0 ? 'peony.pink' : 'forgetmenot.blue', 50 + s * 22, 39, 32, 12 * s, true)
  }
  head(b, 'camellia.red', 48, 30, 31, 20, true)
  b.path('M48 54L84 48L78 78L68 76L57 78Z', '#fff2c2', ink, 0.87)
  b.stroke('M55 54L61 73M65 52L69 77M76 51L76 74M53 62L82 57M55 72L79 67', '#e6423b86', 4.28)
  b.within(34, 54, -7, 0.69, 0.64, () => bow(b, '#0ebcb3'))
}
function garland(b: Brush) {
  const chain = 'M7 25Q50 69 93 25'
  b.stroke(chain, ink, 4)
  b.stroke(chain, '#fad556', 2)
  const colors = ['#e53655', '#1fbdcc', '#ffaf25', '#bb59ee', '#74c43e']
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 16
    const tone = colors[i]
    b.within(50 + x, 47 - x * x * 0.011, -x * 0.94, 0.92, 1, () => {
      b.shadow(2, 2)
      b.path(
        'M-8 0L8 0L1 24Q0 27 -1 24Z',
        b.linear(-7, 1, 6, 12, shine(tone, 0.53), tone, shade(tone, 0.2)),
        shade(tone, 0.4),
        1.06,
      )
      b.shadow()
      b.stroke('M-6 2L5 2', '#fffbbe', 1.14)
      b.spark(0, 9, 4)
    })
  }
  for (const x of [11, 89]) b.within(x, 28, 5, 0.47, 0.59, () => bow(b, '#fc2545'))
}
function can(b: Brush) {
  const ink = '#185166'
  const enamel = b.linear(21, 46, 76, 45, '#06718d', '#21cfda', '#a7fff5', '#1ac7c7', '#0093ad', '#116981')
  shadow(b, 52, 84, 38, 10)
  b.stroke('M30 50C18 4 77 3 68 45M67 39C103 19 107 71 71 68', ink, 9.95)
  b.stroke('M30 50C18 4 77 3 68 45M67 39C103 19 107 71 71 68', '#11b3c2', 6.9)
  b.stroke('M27 27Q35 8 56 18M75 36Q96 29 94 48', '#a8f4ec', 2)
  b.path(
    'M32 75Q16 66 8 33L16 30Q21 46 37 53Z',
    b.linear(8, 50, 29, 44, '#045667', '#4be9e9', '#bafff7', '#1b7a95'),
    ink,
    1.15,
  )
  b.oval(11, 31, 11, 7, b.linear(6, 23, 16, 42, ...honey), '#87391b', 1.09, -28)
  for (const [x, y] of [
    [5, 32],
    [11, 29],
    [12, 33],
    [16, 27],
  ])
    b.oval(x, y, 1.03, 1.03, '#85320e')
  b.path('M27 40L30 78Q48 92 74 78L76 40Z', enamel, ink, 1.68)
  b.oval(51.5, 40, 25, 7, '#0c6a7c', '#13dce2', 2.77)
  b.stroke('M29 77Q51 88 74 77', '#286784', 2.6)
  b.stroke('M29 76Q51 86 74 76', '#c5ffff', 1.17)
  head(b, 'daisy.white', 51, 62, 27, -10, true)
  b.spark(38, 51, 6)
}
function statue(b: Brush) {
  const ivory = (x: number, y: number, r: number) =>
    b.radial(x, y, r, '#fffada', '#ebdbb0', '#cbc1a8', '#8e7c77')
  const edge = '#716157'
  shadow(b, 46, 91, 41, 9)
  b.oval(48, 85, 36, 9, ivory(39, 77, 39), edge, 1.33)
  b.oval(48, 81, 31, 7, ivory(40, 76, 34), edge, 1)
  b.oval(50, 67, 18, 18, ivory(44, 55, 33), edge, 1.28)
  for (const s of [-1, 1]) {
    b.oval(49 + 14 * s, 26, 8.5, 21, ivory(45 + 14 * s, 13, 35), edge, 1.17, 14 * s)
    b.oval(49 + 14 * s, 26, 4.4, 15, '#a6917a', undefined, 0, 14 * s)
    b.oval(50 + 15 * s, 77, 10, 6, ivory(46 + 15 * s, 74, 16), edge, 1.22, 8 * s)
  }
  b.oval(49, 45, 25, 18, ivory(41, 32, 41), edge, 1.14)
  for (const s of [-1, 1])
    b.within(49 + 10 * s, 45, 0, s, 1, () => {
      b.stroke('M-5 -2Q1 3 6 -4', '#55483b', 1.94)
      b.oval(-1, 23, 6, 9, ivory(-3, 19, 12), edge, 0.87, 13)
    })
  b.path('M45 49Q49 46 53 49Q49 55 45 49', '#796955')
  b.stroke('M50 52Q49 55 44 54M49 52Q51 55 54 54', '#796955', 0.77)
  flourish(b, 51, 66, 0.68)
  flourish(b, 24, 84, 0.82)
}
function postbox(b: Brush) {
  shadow(b, 50, 86, 42, 11)
  const gold = b.linear(24, 56, 71, 53, ...honey)
  b.path('M32 86L41 58H56L66 86Z', gold, ink, 1.43)
  plank(b, 29, 82, 40, 8, '#ffb700')
  b.path('M10 56V34Q13 14 35 17L76 21Q92 24 92 43V58L55 65Z', b.linear(53, 17, 52, 64, ...honey), ink, 1.64)
  b.path('M10 55V31C12 10 54 7 55 37V65Z', b.linear(10, 26, 56, 49, ...honey), ink, 1.55)
  plank(b, 15, 30, 32, 6, '#7f1f0a', 2)
  b.within(16, 25, 7, 0.32, 0.34, () => letter(b))
  b.stroke('M11 55L55 65L92 58', '#9c4208', 4.54)
  b.stroke('M12 54L55 64L91 57', '#ffeb62', 2.82)
  plank(b, 68, 8, 5, 39, '#ffca28')
  b.path(
    'M69 8Q79 2 94 9L92 23Q82 19 69 22Z',
    b.linear(69, 12, 91, 14, '#e12507', '#ff7264', '#bb1004'),
    ink,
    1,
  )
  gem(b, 70, 44, 5)
  b.spark(78, 31, 9)
  b.spark(52, 59, 7)
  flourish(b, 29, 84, 0.79)
}
const icons: Record<string, (b: Brush) => void> = {
  sign,
  birdhouse: (b) => hut(b),
  basket: picnic,
  garland,
  wateringCan: can,
  butterflies: (b) => hut(b, true),
  statue,
  goldenPost: postbox,
  letter,
  seal,
  parcel,
}
const illustration = cached(Object.keys(icons).length, (id) => stamp(282, icons[id]))
