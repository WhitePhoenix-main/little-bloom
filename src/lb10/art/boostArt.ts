import { tr } from '../../i18n'
import type { Booster } from '../order'
import { Brush, cached, random, shade, shine, stamp } from './brush'
import { fitArt } from './draw'
import { plank } from './grove'
import { head, leaf } from './petals'
import { bow } from './trimmings'

export function boosterLabel(id: Booster) {
  switch (id) {
    case 'clock':
      return tr('Часы', 'Clock')
    case 'cookie':
      return tr('Печенье', 'Cookie')
    case 'basket':
      return tr('Корзинка', 'Basket')
    case 'bee':
      return tr('Буся', 'Busya')
    case 'dew':
      return tr('Роса', 'Dew')
    case 'magic':
      return tr('Магия', 'Magic')
  }
}
export const boosterArt = (id: Booster) =>
  `<canvas class="booster-art" aria-hidden="true" data-booster="${id}"></canvas>`
export function paintBoosters(host: HTMLElement) {
  fitArt(host, 'canvas[data-booster]', (node) => painted(node.dataset.booster!))
}
const painted = cached(6, (id) =>
  stamp(288, (b) => {
    const paint: Record<Booster, (b: Brush) => void> = {
      clock: clockFace,
      cookie,
      basket,
      bee: busya,
      dew,
      magic,
    }
    paint[id as Booster](b)
  }),
)
function clockFace(b: Brush) {
  plank(b, 41, 3, 18, 20)
  plank(b, 35, 3, 30, 11, '#ffb717')
  b.oval(50, 56, 41, 41, b.linear(0, 16, 0, 97, '#fff664', '#ee9514', '#c34d11', '#fed137'), '#80300b', 3)
  b.oval(50, 56, 33, 33, b.radial(50, 58, 33, '#ffffff', '#fff6c1', '#ecac58'), '#a74c15', 2)
  b.stroke('M50 33V56L68 62', '#7c3116', 7)
  b.oval(50, 56, 5, 5, '#ee6d0f')
  b.stroke('M27 37Q37 23 54 26', '#ffffffbc', 4)
}
function busya(b: Brush) {
  const fur = b.radial(53, 34, 41, '#fffeb8', '#ffcb28', '#ee6b06')
  b.oval(50, 92, 32, 5, b.radial(50, 92, 32, '#7f381765', '#bb4b0112'))
  for (const s of [-1, 1])
    b.within(50, 54, 0, s, 1, () => {
      b.oval(28, -3, 23, 11, b.linear(38, -12, 28, 8, '#fffffa', '#98ebfe', '#419ec2'), '#3373a1', 0.84, -35)
      b.oval(26, 9, 17, 9, b.linear(38, 1, 28, 19, '#fffaf8', '#b2f3ff', '#527ac0'), '#3373a1', 0.84, 12)
      b.stroke('M33 -13Q44 -19 44 -12', '#ffffff', 2.5)
      b.stroke('M12 -29Q11 -40 20 -44', '#632e1d', 2.4)
      b.oval(20, -44, 4, 4, b.radial(19, -45, 5, '#dd9242', '#542511'), '#532216', 1)
      b.oval(8, 27, 6, 6, '#57251b')
    })
  b.path('M44 76L51 91L57 76Z', '#382023')
  const body = b.oval(
    50,
    64,
    18,
    19,
    b.linear(34, 63, 67, 65, '#bf5005', '#ffdc31', '#ff9600', '#a34405'),
    '#652a0f',
    1.13,
  )
  b.clip(body, () => b.stroke('M28 66Q50 76 72 66M28 54Q50 66 72 54', '#572218', 6))
  b.shadow(3, 3)
  b.oval(50, 38, 28, 24, fur, '#983c06', 1.12)
  b.shadow()
  for (const s of [-1, 1])
    b.within(50 + 11 * s, 37, 0, s, 1, () => {
      b.oval(0, 0, 7, 8, '#fff9e2', '#57261d', 0.8)
      b.oval(-0.5, 0, 5.3, 6.4, b.linear(0, -5, 0, 6, '#250d13', '#431318', '#bd650d'), '#49220a', 0.6)
      b.oval(-0.7, 0, 3.8, 4.7, '#220d19')
      b.oval(-1 * s, -2.8, 2, 2, '#fff')
      b.stroke('M1 -8Q5 -5 8 -11M3 -6Q6 -4 10 -7', '#57261d', 1.15)
      b.oval(7, 10, 5.3, 3.4, '#ff73599a')
      b.oval(6, 28, 5, 6, b.radial(5, 26, 6, '#8e4834', '#482020'))
    })
  b.path('M43 48Q50 51 57 48Q50 62 43 48', '#75230d', '#4e1b14', 0.9)
  b.path('M46 52Q50 50 54 52Q50 57 46 52', '#fd7d65')
  head(b, 'daisy.white', 28, 23, 20, -13, true)
}

function cookie(b: Brush) {
  const k = random(917)
  const shape =
    'M11 45Q6 35 17 26Q19 15 31 16Q37 6 50 10Q59 4 67 15Q80 13 83 26Q96 31 90 43Q97 52 89 60Q91 74 79 76Q75 86 63 84Q53 93 43 86Q30 92 24 80Q10 80 13 66Q3 59 11 45Z'
  b.shadow(3, 3, 0.32)
  b.within(0, 6, 0, 1, 1, () =>
    b.path(shape, b.linear(12, 38, 77, 83, '#f9a844', '#a63809', '#f79124', '#b0320a'), '#773015', 1.22),
  )
  b.shadow()
  const outline = b.path(
    shape,
    b.radial(40, 34, 52, '#fff6bb', '#ffc259', '#f99022', '#ca4508'),
    '#9d4006',
    1.2,
  )
  b.clip(outline, () => {
    b.stroke(outline, b.linear(0, 10, 0, 91, '#fffec3', '#fff9ab68', '#ffbb6270'), 3.2)
    for (let i = 0; i < 130; i++) {
      const x = 8 + k() * 80,
        y = 8 + k() * 80
      const color = i % 3 ? '#a447126e' : '#fffee0b0'
      b.oval(x, y, 0.4 + k() * 0.9, 0.4 + k() * 0.65, color)
    }
  })
  for (const [x, y, a] of [
    [29, 26, -11],
    [51, 19, 23],
    [75, 30, 18],
    [79, 52, 55],
    [67, 72, 48],
    [38, 76, 45],
    [20, 55, 31],
  ]) {
    b.within(x, y, a, 0.7, 0.7, () => {
      b.shadow(2, 1.8, 0.65)
      b.path(
        'M-7 0Q-5 -5 1 -7Q7 -9 8 0Q7 7 -3 7Q-8 7 -7 0Z',
        b.radial(-3, -6, 14, '#b56129', '#6c2511', '#38111a'),
        '#69220f',
        1.55,
      )
      b.shadow()
      b.stroke('M-4 -1Q-3 -4 2 -5', '#ffd18a8f', 1.43)
    })
  }
  b.shadow(2.6, 2.4, 0.51)
  b.path(
    'M49 61C25 50 24 24 48 36C69 17 83 46 49 61',
    b.linear(35, 32, 49, 61, '#ffb2b0', '#fa2452', '#e40229', '#9d1432'),
    '#fff1c8',
    3,
  )
  b.shadow()
  b.oval(56, 35, 3.8, 1.8, '#fff3cf', undefined, 0, -13)
  b.spark(48, 31, 5)
}
function basket(b: Brush) {
  const ink = '#85360e'
  b.shadow(2.5, 2.2, 0.35)
  b.stroke('M17 56C1 -4 98 -7 82 56', ink, 9.3)
  b.shadow()
  b.stroke(
    'M17 56C1 -4 98 -7 82 56',
    b.linear(14, 32, 86, 32, '#d56a13', '#ffff95', '#f9b348', '#a94914'),
    6.7,
  )
  b.stroke('M15 39Q19 8 52 11', '#fff1ad', 1.34)
  const sling = 'M6 48Q9 74 22 86Q48 97 78 86Q96 70 94 48Z'
  b.shadow(3.2, 3.1)
  const tub = b.path(
    sling,
    b.linear(7, 32, 92, 32, '#a6360a', '#fdad43', '#ffdb6f', '#ca5e11', '#80330e'),
    ink,
    1.42,
  )
  b.shadow()
  b.clip(tub, () => {
    for (let i = -6; i < 7; i++)
      b.stroke(`M${50 + 9 * i} 44Q${50 + 10 * i} 66 ${50 + 5 * i} 99`, '#9b410f', 1.25)
    for (let i = 0; i < 6; i++)
      b.within(0, 53 + i * 6, 0, 1, 1, () => {
        const weave = 'M3 -1Q50 12 96 -1'
        b.stroke(weave, '#84310a', 5)
        b.stroke(weave, b.linear(3, 0, 94, 0, '#a94b0c', '#ffc64b', '#ffe871', '#dc801e', '#91370a'), 3.5)
        b.stroke('M19 2Q48 8 69 4', '#ffde8a', 1)
      })
  })
  b.oval(50, 45, 46, 9, b.linear(5, 44, 95, 44, '#be4c0d', '#ffd961', '#9d3e0f'), ink, 1)
  b.oval(50, 44, 39, 7, '#762d0d')
  for (const s of [-1, 1]) {
    leaf(b, 50, 45, 50 * s, 38, 10)
    leaf(b, 50 + s * 27, 46, 33 * s, 30, 9)
    head(b, s < 0 ? 'camellia.red' : 'tulip.red', 50 + s * 25, 37, 29, 25 * s, true)
  }
  head(b, 'daisy.white', 48, 31, 36, -16, true)
  b.stroke('M7 46Q49 59 94 46', '#753013', 6.8)
  b.stroke('M7 46Q49 59 94 46', '#faab23', 4.15)
  b.stroke('M14 46Q49 56 85 46', '#ffed92', 1.1)
  b.within(49, 59, -3, 0.99, 0.96, () => bow(b, '#ee2145'))
  b.spark(28, 66, 4.2)
}
function dew(b: Brush) {
  leaf(b, 38, 89, -40, 48, 13)
  leaf(b, 55, 88, 49, 47, 14)
  const shape = 'M51 5C46 24 18 42 17 62C17 102 83 103 83 62C85 42 57 23 51 5Z'
  b.shadow(3, 3)
  const drop = b.path(
    shape,
    b.radial(43, 34, 55, '#c7ffff', '#34efff', '#00a4f6', '#0745ae'),
    '#145598',
    1.94,
  )
  b.shadow()
  b.clip(drop, () => {
    b.stroke(shape, b.linear(0, 12, 0, 92, '#ffffff', '#c2fcff', '#389cff'), 4)
    b.oval(50, 78, 24, 10, b.radial(52, 70, 23, '#c9ffff', '#5aefffbb', '#1abbfd11'))
    b.path(
      'M24 59Q37 70 48 62Q68 48 78 58Q76 86 53 89Q27 89 24 59Z',
      b.linear(50, 60, 50, 88, '#178bfb68', '#75effcb3', '#defbff'),
    )
    b.oval(37, 44, 7, 15, '#ffffffce', undefined, 0, 32)
    b.oval(66, 71, 6, 3, '#ecffff', undefined, 0, -46)
    b.oval(35, 60, 2.1, 2.1, '#ffffff')
  })
  b.spark(67, 37, 10)
  b.spark(47, 15, 4)
  for (const [x, y, s] of [
    [14, 35, 6],
    [85, 27, 5],
    [92, 57, 4],
  ]) {
    b.oval(
      x,
      y,
      s,
      s,
      b.radial(x - s * 0.6, y - s * 0.5, s * 1.6, '#efffff', '#3adeff', '#0188d0'),
      '#0467b8',
      0.8,
    )
    b.oval(x - s * 0.36, y - s * 0.42, s * 0.29, s * 0.24, '#ffffff')
  }
}
function magic(b: Brush) {
  b.shadow(3, 2, 0.48)
  b.stroke('M17 87L62 43', '#682f17', 14)
  b.shadow()
  b.stroke('M17 87L62 43', b.linear(37, 61, 44, 68, '#6326a2', '#f992ff', '#993cee', '#510899'), 10)
  b.stroke('M18 83L57 45', '#f5cfff', 1.6)
  for (const x of [17, 44, 52])
    b.oval(
      x,
      104 - x,
      8,
      4,
      b.linear(x - 7, 97 - x, x + 8, 112 - x, '#a65606', '#fff799', '#ffbe00', '#863607'),
      '#80300a',
      1,
      43,
    )
  b.within(64, 36, 13, 1, 1, () => {
    const trail =
      'M0 -32L9 -12Q11 -10 14 -10L32 -8L16 6Q14 8 15 12L19 30L1 20Q0 19 -2 20L-20 30L-16 9L-32 -7L-10 -11Z'
    b.shadow(2, 2)
    b.path(
      trail,
      b.linear(-23, -24, 23, 21, '#fd9b00', '#fff996', '#ffb900', '#f7750a', '#ffcf33'),
      '#90360e',
      3.65,
    )
    b.shadow()
    b.stroke(trail, '#ffea76', 1.95)
    b.path(
      'M0 -11Q-8 -17 -11 -8Q-15 1 0 12Q15 1 11 -8Q9 -16 0 -11',
      b.radial(-3, -8, 17, '#ffd3e8', '#ff237f', '#ae1449'),
      '#9c3011',
      0.84,
    )
    b.oval(-5, -8, 2.7, 1.8, '#ffffff')
  })
  for (const [x, y, s, color] of [
    [17, 35, 8, '#db56f8'],
    [34, 12, 6, '#ffd83d'],
    [75, 78, 8, '#08d1db'],
  ] as const) {
    b.within(x, y, 0, s / 6, s / 6, () => {
      b.path('M0 -7L2 -2L7 0L2 2L0 7L-2 2L-7 0L-2 -2Z', shine(color, 0.34), shade(color, 0.23), 1.24)
      b.spark(0, 0, 3.5)
    })
  }
  b.spark(51, 29, 6)
}
