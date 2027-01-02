import { tr } from '../../i18n'
import { Brush, cached, canvas, random, stamp } from './brush'
import { escapeText, fitArt } from './draw'
import { head, leaf } from './petals'
import { archBridge, bush, growTree, plank, rail } from './grove'
import { cottage } from './cottage'
import { feature } from './features'

export const rewardName = (id: string) =>
  ({
    leaBasket: tr('Корзинка Леи', 'Lea’s basket'),
    nuts: tr('Орешки', 'Acorns'),
    archFlowers: tr('Цветы для арки', 'Arch flowers'),
    ducklings: tr('Утята', 'Ducklings'),
    lantern: tr('Фонарь', 'Lantern'),
    teaSet: tr('Чайный сервиз', 'Tea set'),
    lanternString: tr('Бумажные фонарики', 'Paper lanterns'),
    goldFountain: tr('Золотой фонтан', 'Gold fountain trim'),
    keepsake: tr('Памятная композиция', 'Keepsake flowers'),
    frame: tr('Рамка', 'Picture frame'),
    garland: tr('Гирлянда фото', 'Photo garland'),
    table: tr('Праздничный стол', 'Party table'),
    photo: tr('Общее фото', 'Group photo'),
  })[id] ?? ''

export const rewardArt = (id: string) =>
  `<canvas data-keepsake="${escapeText(id)}" aria-hidden="true"></canvas>`
export const postcard = (id: string) =>
  `<canvas data-postcard="${escapeText(id)}" aria-hidden="true"></canvas>`
export function paintPeople(root: ParentNode) {
  fitArt(root, 'canvas[data-keepsake]', (el) => keepsake(el.dataset.keepsake!))
  fitArt(root, 'canvas[data-postcard]', (el) => panorama(el.dataset.postcard!))
}

const sky = (b: Brush, x: number, y: number, w: number, h: number, scene: number) => {
  const light = [
    ['#53ccf6', '#defdeb', '#fff5a6', '#699d42', '#a2c337'],
    ['#8c88d5', '#ffaf9e', '#ffe595', '#b76c72', '#574a94'],
    ['#272561', '#477cb8', '#f1b1b1', '#664f8e', '#28547e'],
  ][scene]
  b.c.fillStyle = b.linear(x, y, x, y + h, light[0], light[1], light[2])
  b.c.fillRect(x, y, w, h)
  const cy = y + h * 0.46,
    cx = x + w * 0.68
  b.oval(cx, cy, h * 0.46, h * 0.46, b.radial(cx, cy, h * 0.46, '#fffed4', '#fff87677', '#fff17700'))
  b.oval(cx, cy, h * 0.12, h * 0.12, scene === 2 ? '#fffbd9' : '#fff496')
  for (const [j, color] of [light[3], light[4]].entries()) {
    const d = y + h * (0.73 + j * 0.11)
    b.path(
      `M${x} ${d} q${w * 0.22} ${-h * (0.34 - j * 0.13)} ${w * 0.4} ${-h * 0.1} t${w * 0.34} ${h * 0.01} Q${x + 0.8 * w} ${d - h * 0.2} ${x + w} ${d - h * 0.03} V${y + h} H${x}Z`,
      color,
    )
  }
}

function basket(b: Brush) {
  const base = 'M12 46Q13 84 25 89Q52 96 76 89Q87 80 88 46Z'
  const handle = 'M20 53Q22 9 50 10Q81 12 81 53'
  b.stroke(handle, '#873312', 7)
  b.stroke(handle, '#ffb847', 4.4)
  for (let i = 0; i < 8; i++) {
    const x = 17 + i * 9
    head(
      b,
      ['daisy.white', 'tulip.pink', 'daisy.yellow'][i % 3],
      x,
      47 - Math.sin(i * 0.68) * 15,
      25,
      i * 56,
      true,
    )
  }
  b.path(base, b.linear(11, 60, 90, 60, '#a54411', '#ffcf59', '#ed8129', '#9b320e'), '#873111', 2)
  b.clip(base, () => {
    for (let i = 0; i < 8; i++) b.stroke(`M${10 + i * 12} 42l${7 - 2 * i} 52`, '#9b480dbb', 2.2)
    for (let j = 0; j < 5; j++)
      b.stroke(`M10 ${52 + j * 8}q40 11 80 0`, j % 2 ? '#fff58755' : '#8c300d77', 3.3)
  })
  b.stroke('M10 48Q50 58 90 48', '#a13f0a', 8)
  b.stroke('M10 47Q50 57 90 47', '#ffc242', 5)
  head(b, 'daisy.white', 51, 56, 28, -10, true)
}
function acorn(b: Brush) {
  b.path(
    'M-16 -2C-16 19 -8 19 0 24C7 20 17 20 16 -2Z',
    b.linear(-13, 10, 14, 10, '#903007', '#ffa735', '#cb5a12', '#7d2509'),
    '#803306',
    1.8,
  )
  b.stroke('M0 -7q2 -12 7 -12', '#633007', 4)
  b.path(
    'M-19 1Q-22 -15 0 -15Q20 -15 19 1C14 6 -17 7 -19 1Z',
    b.linear(0, -16, 0, 6, '#a67121', '#784121', '#532005'),
    '#663306',
    1.4,
  )
  for (let i = 0; i < 5; i++) b.oval(-12 + i * 6, -6 + (i % 2) * 4, 2, 2.1, '#da913c')
  b.oval(-6, 11, 2.2, 4.7, '#fff4c9a8', undefined, 0, -12)
}
function duck(b: Brush) {
  b.oval(4, 21, 34, 8, '#01899466')
  b.path(
    'M-17 4Q4 10 29 -6Q36 21 5 23Q-23 27 -17 4',
    b.linear(0, -3, 0, 24, '#fff276', '#ffcf16', '#e77d0b'),
    '#b05508',
    1.5,
  )
  b.oval(7, 11, 12, 6, '#fff279', '#e39014', 1, -18)
  b.oval(-13, -3, 16, 16, b.radial(-19, -11, 25, '#feffac', '#ffd11c', '#f59016'), '#b05508', 1)
  b.oval(-18, -5, 2.5, 3.8, '#31151b')
  b.oval(-19, -7, 1, 1, '#fff')
  b.oval(-10, 1, 4, 2.2, '#ff9051')
  b.oval(-29, 2, 7, 3.3, '#ff931a', '#ba4107', 1)
}
function tea(b: Brush) {
  const glaze = b.linear(-21, 0, 21, 1, '#007684', '#6ffff6', '#25bac4', '#02686b')
  b.stroke('M15 -8C35 -19 34 9 15 6', '#237484', 5)
  b.stroke('M15 -9C34 -19 32 6 16 5', '#9dffed', 2)
  b.oval(0, 12, 28, 5, glaze, '#664020', 1.6)
  b.path('M-21 -10Q-21 4 -11 11H11Q21 4 21 -10Z', glaze, '#164553', 1.2)
  b.oval(0, -10, 21, 5, '#fff2c8', '#955317', 1.6)
  b.oval(0, -9, 18, 3.4, b.linear(-18, -9, 14, -9, '#592405', '#b5570b', '#933408'))
  b.oval(-12, -1, 2.5, 4, '#ffffe4b7', undefined, 0, -17)
  b.stroke('M-14 8Q0 11 14 8', '#ffce46', 2)
}
function lantern(b: Brush, tint: string) {
  b.stroke('M0 -25V-12M0 13V27M-2 23L-3 29M2 23L3 29', '#9f3414', 2)
  b.oval(0, 0, 14.6, 18.3, b.radial(-4, -6, 26, '#fffaa5', tint, '#b52f1b'), '#922e0e', 1.8)
  for (let i = 0; i < 4; i++) b.stroke(`M-13 ${-10 + i * 6}q13 5 26 0`, '#b92c1666', 1.5)
  b.oval(-7, -8, 2, 5, '#fff093', undefined, 1, 24)
  for (const y of [-18, 15]) plank(b, -7, y, 14, 4, '#fabc35', 1)
}
function miniature(b: Brush, shade: number) {
  plank(b, -14, -13, 28, 28, '#fff3c9', 2)
  sky(b, -12, -11, 24, 21, shade)
  head(b, shade === 1 ? 'tulip.red' : 'daisy.white', -4, 2, 11, -18, true)
}

const keepsake = cached(38, (id) =>
  stamp(226, (b) => {
    b.shadow(1.3, 1.8, 0.34)
    switch (id) {
      case 'leaBasket':
        return basket(b)
      case 'nuts':
        leaf(b, 47, 63, 235, 49, 26)
        leaf(b, 37, 42, -52, 54, 24)
        b.within(34, 56, 48, 1.36, 1.36, () => acorn(b))
        b.within(65, 64, -36, 1.3, 1.3, () => acorn(b))
        return
      case 'archFlowers':
        b.c.drawImage(feature('arch'), -1, 0, 103, 103)
        return
      case 'ducklings':
        b.within(37, 34, -8, 1, 1, () => duck(b))
        b.within(64, 68, 6, 0.94, 0.94, () => duck(b))
        return
      case 'lantern':
        b.within(50, 43, 0, 1.68, 1.68, () => lantern(b, '#ff8229'))
        return
      case 'teaSet':
        b.within(62, 34, 0, 1.12, 1.12, () => tea(b))
        b.within(39, 68, 0, 1.33, 1.33, () => tea(b))
        return
      case 'lanternString':
      case 'garland':
        b.stroke('M2 19Q50 47 98 19', '#612b0b', 2.8)
        for (const [i, x] of [19, 50, 81].entries()) {
          b.within(x, i === 1 ? 58 : 49, (1 - i) * 12, 1, 1, () =>
            id === 'garland' ? miniature(b, i) : lantern(b, i === 1 ? '#ff8b23' : '#ff4751'),
          )
        }
        return
      case 'goldFountain':
        b.c.drawImage(feature('fountain'), 4, 5, 92, 92)
        for (const x of [19, 50, 81]) b.spark(x, x === 50 ? 10 : 48, 10)
        return
      case 'keepsake':
        b.c.drawImage(feature('decor:tulip.legend:lily.legend:camellia.legend'), -2, -5, 104, 104)
        b.spark(28, 27, 9)
        b.spark(67, 50, 11)
        return
      case 'table':
      case 'bench':
        for (const x of [16, 74]) plank(b, x, 59, 11, 31)
        if (id === 'bench') {
          plank(b, 9, 38, 82, 17)
          plank(b, 9, 49, 82, 10)
        }
        plank(b, 4, 57, 92, 14)
        if (id === 'table') {
          b.within(4, 4, 0, 0.57, 0.57, () => basket(b))
          b.within(69, 51, 0, 0.71, 0.71, () => tea(b))
        }
        return
      case 'frame':
      case 'photo':
        b.within(50, 49, -6, 2.72, 2.72, () => {
          plank(b, -16, -15, 32, 31, '#ffba31', 2)
          miniature(b, id === 'frame' ? 0 : 1)
        })
        head(b, 'daisy.white', 21, 77, 32, -21, true)
        return
      case 'wreath':
        b.stroke('M14 50a36 36 0 1 0 72 0a36 36 0 1 0 -72 0', '#437510', 8)
        for (let i = 0; i < 10; i++)
          b.within(50, 50, 36 * i, 1, 1, () =>
            head(b, i % 2 ? 'daisy.white' : 'daisy.yellow', 0, -35, 26, 12, true),
          )
        return
      case 'boat':
        b.oval(50, 90, 48, 6, '#04547970')
        b.path(
          'M2 61Q48 71 98 57L85 86Q51 99 16 87Z',
          b.linear(0, 59, 0, 92, '#8e3710', '#f5a647', '#893911'),
          '#5a240f',
          1.8,
        )
        b.stroke('M4 62Q48 72 96 58', '#ffdb75', 4)
        b.stroke('M11 75Q48 83 92 70', '#994115', 1.1)
        b.stroke('M15 81Q49 89 89 77', '#994115', 1.1)
        b.stroke('M21 91Q45 95 61 91M65 93Q80 92 93 86', '#acffff', 2.4)
        b.within(68, 76, 34, 1, 1, () => {
          plank(b, -19, -2, 39, 4, '#c3834d', 2)
          plank(b, 11, -4, 23, 8, '#eeb056', 3)
        })
        head(b, 'daisy.white', 30, 76, 19, -34, true)
        return
      case 'cup':
        b.within(47, 64, 0, 1.5, 1.5, () => tea(b))
        b.stroke('M39 37C30 29 44 24 39 15M52 33C46 25 58 21 54 7', '#fff8e4a8', 4)
        return
      default:
        if (id.startsWith('easel')) {
          for (const i of [-1, 1]) b.within(50, 11, i * 20, 1, 1, () => plank(b, -4, 0, 8, 90))
          plank(b, 8, 15, 84, 62, '#f29642', 4)
          sky(b, 12, 19, 76, 54, Number(id.at(-1)))
          plank(b, 3, 69, 94, 8)
        } else if (id.startsWith('case-')) {
          plank(b, 9, 12, 82, 70, '#bd5421')
          plank(b, 14, 17, 72, 60, '#b4eace')
          head(b, id.slice(5), 50, 45, 56, -8, true)
          b.path('M18 18H39L18 60ZM46 18H52L24 75H18Z', '#fff7db5e')
          plank(b, 4, 78, 92, 11, '#cc7325')
        }
    }
  }),
)

// A second view of the estate for keepsake photos. Character cutouts sit between
// the scenery and the moving foreground flowers, so gestures can be paused.
const panorama = cached(10, (id) => {
  const c = canvas(944, 472)
  const b = new Brush(c.getContext('2d')!)
  const k = random(377)
  const water = id === 'oli' || id === 'duck'
  const east = id === 'mei'
  const party = id === 'festival'
  const dusk = party ? 1 : id === 'flora' ? 2 : 0
  b.within(0, 0, 0, c.height / 100, c.height / 100, () => {
    sky(b, 0, 0, 200, 100, dusk)
    for (let i = 0; i < 6; i++) b.oval(k() * 200, 12 + k() * 23, 8 + k() * 17, 2 + k() * 2, '#fffce666')
    if (dusk) for (let i = 0; i < 25; i++) b.spark(k() * 200, k() * 58, 1.5 * k() + 0.4)
    if (water || east) {
      b.oval(110, 77, 146, 34, b.linear(0, 53, 0, 100, '#85ebe1', '#00a4c4', '#048fa5'))
      for (let j = 0; j < 50; j++) b.oval(k() * 200, 59 + k() * 38, 1 + k() * 6, 0.22, '#fffdbfa6')
      archBridge(b, 95, 60, 72, -8, east)
    } else {
      for (let j = 0; j < 12; j++) bush(b, j * 18, 64, 28 + k() * 14, j % 2)
      b.within(7, 74, 0, 0.32, 0.32, () => rail(b, 0, 0, 580))
      for (let j = 0; j < 20; j++)
        head(b, j % 3 ? 'daisy.white' : 'daisy.coral', k() * 194, 56 + k() * 11, 4 + k() * 4, k() * 190, true)
    }
    if (party) b.c.drawImage(cottage('manor:6'), 53, -13, 94, 94)
    if (water) b.c.drawImage(cottage('mill'), 105, -5, 79, 79)
    if (east) b.c.drawImage(cottage('east'), 25, -5, 76, 76)
    if (id === 'rik' || id === 'squirrel') b.c.drawImage(cottage('forest'), 24, -4, 82, 82)
    for (const side of [1, -1])
      b.within(side === 1 ? 0 : 200, 0, 0, side, 1, () => {
        growTree(b, 4, 65, 84, east || party ? 3 : side === 1 ? 0 : 2)
        bush(b, 15, 72, 49, 1)
        if (!water) growTree(b, 34, 57, 45, east ? 3 : 5)
      })
    if (id === 'marta') b.c.drawImage(feature('arch'), 54, -6, 95, 108)
    if (party || east) {
      b.stroke('M-5 -3Q105 28 205 -4', '#682309', 1.2)
      for (let i = 0; i < 9; i++)
        b.within(14 + i * 21, 10 + Math.sin(i * 0.39) * 11, Math.cos(i) * 8, 0.37, 0.37, () =>
          lantern(b, i % 2 ? '#ff4744' : '#ff9b23'),
        )
    }
    for (let j = 0; j < 13; j++) {
      const x = j * 16
      if (!water || x < 35 || x > 168) bush(b, x, 112 - k() * 11, 27 + k() * 27, east ? 3 : j % 5)
    }
    for (let i = 0; i < 32; i++) {
      const x = k() * 202
      if (water && x > 31 && x < 167) continue
      head(
        b,
        ['daisy.white', 'tulip.red', 'daisy.yellow', 'camellia.pink'][i % 4],
        x,
        88 + k() * 18,
        6 + k() * 10,
        i * 43,
        true,
      )
    }
  })
  return c
})
