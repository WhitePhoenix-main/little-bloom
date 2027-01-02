import { Brush, cached, random, mapSprite } from './brush'
import { bush, plank, shadow } from './grove'
import { foliage, head } from './petals'

// A restored planting is a small group of flowers rooted in the lawn.
// All heads use the very same cultivar as the album and the counter.
export const restoredShrub = cached(5, (id) =>
  mapSprite(188, (b) => {
    shadow(b, 50, 83, 49, 13, 0.84)
    bush(b, 50, 82, 77, 1)
    for (const direction of [-1, 1]) {
      foliage(b, 50, 76, direction * 34, 65, 34)
      foliage(b, 50, 81, direction * 69, 51, 36)
    }
    b.shadow(2.1, 2.5, 0.61)
    head(b, id, 47, 36, 54, -13)
    head(b, id, 75, 58, 42, 23)
    head(b, id, 23, 58, 38, -18)
    b.shadow()
    foliage(b, 49, 84, -66, 32, 24)
    foliage(b, 49, 84, 55, 32, 25)
    b.shadow(1.7, 1.8, 0.53)
    head(b, id, 48, 65, 36, 6)
    b.shadow()
  }),
)

function sun(b: Brush, x: number, y: number, r: number) {
  b.within(x, y, 0, r / 10, r / 10, () => {
    b.oval(0, 0, 24, 24, b.radial(0, 0, 24, '#fff355e6', '#fff12800'))
    for (let j = 0; j < 12; j++)
      b.within(0, 0, j * 30, 1, 1, () => b.path('M-3 -8Q-4 -9 0 -16Q4 -9 3 -8Z', '#ffba13', '#d8770a', 0.6))
    b.oval(0, 0, 10, 10, b.radial(-3, -4, 12, '#fffcb5', '#ffce21', '#ff8300'), '#de680b', 1.24)
    b.stroke('M-7 1Q-7 -7 0 -7', '#ffffaa', 1.65)
    b.spark(6, -6, 4)
  })
}
function basin(b: Brush, x: number, y: number, r: number) {
  b.within(x, y, 0, r / 40, r / 40, () => {
    b.shadow(3, 3, 0.44)
    for (let i = 0; i < 3; i++) {
      b.oval(
        0,
        8 - i * 4,
        40,
        13,
        b.linear(-40, 0, 40, 0, '#dda760', '#fff3b7', '#d79441', '#9f562d'),
        '#a3612b',
        1.16,
      )
      b.shadow()
    }
    b.oval(0, 0, 39, 13, b.linear(0, -12, 0, 12, '#ffe9b6', '#fffabb', '#f7a640'), '#ffc165', 1.17)
    b.oval(0, 0, 34, 10, b.linear(0, -12, 0, 8, '#005f89', '#13c9d5', '#65eeea'), '#ae7322', 1.35)
    for (let i = 0; i < 6; i++) b.oval(i * 8 - 21, Math.cos(i) * 5, 3.8, 0.89, '#e4fffc')
  })
}
function fountain(b: Brush) {
  shadow(b, 52, 79, 47, 19, 0.7)
  basin(b, 50, 73, 43)
  const stone = b.linear(37, 0, 63, 0, '#ab6216', '#ffc650', '#fff6a6', '#ec9234', '#ac580e')
  b.path('M42 40Q47 64 34 74Q50 82 66 74Q53 64 58 40Z', stone, '#af6021', 1.4)
  for (let i = 0; i < 4; i++) b.oval(50, 72 - i * 4, 14 - i * 2.15, 3.2, stone, '#b3622b', 1)
  for (const dir of [-1, 1]) {
    b.within(50, 50, 0, dir, 1, () => {
      b.path(
        'M19 0Q24 10 23 25Q29 28 30 23Q30 8 21 -3Z',
        b.linear(19, 0, 31, 0, '#059fbf', '#40f3ff', '#ffffea', '#40eaff99'),
        '#2dcbeb',
        0.72,
      )
      b.oval(27, 25, 7, 2.4, '#dbfeffa4', '#fffda8', 0.59)
      for (let i = 0; i < 4; i++) b.oval(21 + i * 4, 18 + (i % 3) * 3, 1, 2.5, 'white')
    })
  }
  basin(b, 50, 42, 26)
  b.oval(50, 43, 8, 2, '#fff9b3')
  plank(b, 47, 23, 6, 19, '#ffb328')
  sun(b, 50, 23, 12)
  for (const d of [-1, 1]) {
    b.within(50, 39, 0, d, 1, () => {
      b.stroke('M8 -5Q15 -16 17 2', '#00aecc', 3.3)
      b.stroke('M8 -5Q15 -16 17 2', '#cefcff', 1.6)
      b.spark(30, -7, 3)
    })
  }
  bush(b, 15, 89, 29, 6)
  bush(b, 86, 86, 25, 1)
  head(b, 'tulip.red', 14, 80, 10, 2, true)
  head(b, 'daisy.white', 23, 83, 10, 2, true)
}
function mailbox(b: Brush) {
  shadow(b, 50, 85, 42, 11)
  plank(b, 41, 38, 15, 49, '#c4712d')
  for (const y of [62, 80]) plank(b, 39, y, 19, 5, '#ffbe3a', 1)
  b.path(
    'M11 55V33Q14 15 35 17L76 23Q92 25 92 44V58L55 65Z',
    b.linear(0, 19, 0, 65, '#fe9266', '#ff5446', '#8c2510'),
    '#962813',
    1.36,
  )
  b.path(
    'M10 55V32C12 10 53 6 55 38V65Z',
    b.linear(0, 18, 0, 59, '#ff965a', '#e02f16', '#c5320d'),
    '#9d240c',
    1.56,
  )
  plank(b, 16, 30, 31, 7, '#842113', 2)
  b.path('M15 33H47L41 49L9 47Z', '#fff2c7', '#ba6618', 0.86)
  b.stroke('M15 33L27 43L46 34', '#e0993f', 1.1)
  b.stroke('M13 57L55 65L91 58', '#ffb332', 3.44)
  b.stroke('M57 64L91 57', '#fff79f', 0.88)
  plank(b, 68, 9, 5, 39, '#ffac29')
  b.path('M69 8Q78 2 94 9L92 23Q83 19 69 22Z', '#ffbf1e', '#c1570b')
  b.oval(70, 46, 5.3, 5.3, '#ffcc42', '#a84b17', 0.9)
  head(b, 'daisy.white', 70, 46, 14, 0)
  bush(b, 26, 87, 39, 1)
  bush(b, 69, 87, 38, 6)
  head(b, 'daisy.pink', 24, 77, 20, 17, true)
}
function board(b: Brush) {
  shadow(b, 50, 83, 47, 12)
  for (const x of [18, 73]) {
    plank(b, x, 23, 9, 65, '#b16023', 2.4)
    plank(b, x - 1, 76, 11, 6, '#cb7629', 1.2)
  }
  plank(b, 8, 21, 84, 47, '#864822', 3)
  for (let i = 0; i < 5; i++) plank(b, 10, 22 + i * 9, 80, 9, '#b26b2e', 2)
  const roof = 'M4 23Q19 22 50 6Q79 21 96 23V32Q70 29 50 18Q27 29 4 32Z'
  b.path(roof, b.linear(0, 6, 0, 33, '#fa9a35', '#ca4014', '#9c3619'), '#812810', 1.3)
  b.stroke('M5 24Q22 22 50 7Q76 21 95 24', '#ffba32', 2.7)
  for (let i = 0; i < 3; i++)
    b.within(26 + i * 23, 36 + Math.sin(i) * 4, i === 1 ? 10 : -7, 1, 1, () => {
      b.shadow(1, 2)
      plank(b, -9, -3, 19, 24, '#fff3cc', 1)
      b.shadow()
      for (let j = 0; j < 3; j++) b.stroke(`M-6 ${4 + j * 4}h${j === 2 ? 6 : 11}`, '#ae824e', 1)
      b.oval(0, -2, 2.5, 2.5, ['#f05325', '#12afa4', '#ffc725'][i], '#9c5815', 0.5)
    })
  head(b, 'daisy.white', 50, 17, 20, 2, true)
  bush(b, 13, 87, 26, 6)
  bush(b, 82, 87, 30, 1)
}
function album(b: Brush) {
  shadow(b, 50, 84, 45, 11)
  plank(b, 42, 54, 13, 33)
  plank(b, 28, 79, 43, 7)
  plank(b, 9, 41, 82, 26, '#954716', 3)
  b.shadow(4, 4, 0.75)
  const pages = 'M7 16Q27 10 50 22Q66 9 92 16L96 59Q74 53 50 67Q24 55 5 59Z'
  b.path(pages, '#ffe3a2', '#692309', 7.4)
  b.shadow()
  b.path(pages, b.linear(6, 0, 95, 0, '#ffd56d', '#fffed3', '#f4be63', '#fff4ba', '#ffc564'), '#ffe2a3', 2.55)
  b.stroke('M50 24V65', '#bc7726', 1.5)
  for (let i = 0; i < 4; i++) b.stroke(`M57 ${31 + i * 6}q11 -6 25 -4`, '#be8547', 1.7)
  b.path('M77 37L78 69L83 65L89 68L86 36Z', '#db3832', '#9d2d11', 0.7)
  head(b, 'tulip.red', 28, 34, 30, -15, true)
  bush(b, 19, 85, 39, 6)
  bush(b, 79, 84, 33, 1)
}
function planter(b: Brush, types: string[], round: boolean) {
  shadow(b, 51, 79, 47, 15, 0.74)
  const stone = round ? '#dea556' : '#c97329'
  const bed = 'M5 65Q5 49 50 48Q94 49 94 65V74Q91 91 50 91Q7 91 5 74Z'
  b.path(bed, b.linear(5, 0, 94, 0, '#8e491a', stone, '#e4a95c', '#8f4218'), '#763617', 1.2)
  for (let i = -5; i < 6; i++) {
    const x = 50 + i * 8
    b.stroke(`M${x} ${86 - i * i * 0.36}v-6`, '#833c12', 1.25)
    b.stroke(`M${x - 1} ${86 - i * i * 0.36}v-6`, '#ffc471', 0.66)
  }
  b.oval(50, 66, 45, 18, b.linear(0, 52, 0, 87, '#dc7a28', '#fff191', stone), '#974512', 1.14)
  b.oval(50, 66, 41, 14, b.linear(0, 55, 0, 77, '#572215', '#ab612d', '#873a12'), '#77370e', 1.2)
  if (types.length) {
    const k = random(round ? 174 : 644)
    for (let i = 0; i < 5; i++) bush(b, 22 + i * 14, 71 - Math.sin(i * 0.7) * 3, 35, 1)
    const seeds = round
      ? [
          [30, 55, 32],
          [50, 41, 36],
          [72, 56, 31],
        ]
      : [
          [23, 45, 27],
          [45, 38, 29],
          [69, 43, 32],
          [35, 58, 27],
          [58, 59, 26],
          [80, 56, 23],
          [16, 57, 20],
        ]
    seeds.slice(0, round ? types.length : seeds.length).forEach(([x, y, d], j) => {
      head(b, types[j % types.length], x, y, d, k() * 48 - 24, true)
    })
  }
  for (const i of [0, 1]) bush(b, 9 + i * 81, 82, 16, 1)
}
function arch(b: Brush) {
  shadow(b, 50, 86, 48, 9)
  const d = 'M13 86V43 C12 0 87 0 87 43 V86'
  b.stroke(d, '#a35816', 10)
  b.stroke(d, '#ffecab', 8)
  b.stroke(d, '#fffedc', 3)
  for (const x of [6, 80]) plank(b, x, 76, 14, 11, '#ffd986')
  for (let j = 0; j < 10; j++) {
    const x = 13 + (74 * j) / 9,
      y = 56 - Math.sqrt(Math.max(0, 1 - ((x - 50) / 37) ** 2)) * 38
    bush(b, x, y, 23, 3)
    head(b, j % 2 ? 'peony.pink' : 'daisy.white', x, y - 7, 17, 41 * j)
  }
  for (const x of [12, 86]) head(b, 'daisy.pink', x, 73, 18, 0, true)
}
function boat(b: Brush) {
  b.oval(50, 80, 45, 10, '#04627c66')
  b.stroke('M46 69V7', '#884a13', 3)
  b.path(
    'M43 10Q18 32 11 62Q23 50 43 56Z',
    b.linear(11, 10, 42, 59, '#fffec2', '#fff6c1', '#faa964'),
    '#c3671a',
    1.42,
  )
  b.path('M51 16Q76 46 79 58Q65 55 50 46Z', '#f45633', '#b14112', 1.28)
  b.path(
    'M5 61Q65 80 96 54L81 79Q28 94 13 76Z',
    b.linear(0, 62, 0, 90, '#64310e', '#e79844', '#944414'),
    '#65311b',
    1.47,
  )
  b.stroke('M6 62Q60 82 95 54', '#ffc859', 4)
  head(b, 'daisy.white', 29, 41, 14, 0)
  b.stroke('M15 82Q34 89 47 86M59 85L76 83', '#ebffff', 2)
}
export const feature = cached(35, (key) =>
  mapSprite(282, (b) => {
    const [id, ...ids] = key.split(':')
    switch (id) {
      case 'mail':
        return mailbox(b)
      case 'album':
        return album(b)
      case 'notice':
        return board(b)
      case 'fountain':
        return fountain(b)
      case 'boat':
        return boat(b)
      case 'arch':
        return arch(b)
      case 'decor':
      case 'crop':
        return planter(b, ids, id === 'decor')
      default:
        throw new Error('Undefined landscape feature ' + id)
    }
  }),
)
