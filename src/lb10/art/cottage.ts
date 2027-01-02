import { Brush, cached, random, shade, shine, mapSprite } from './brush'
import { bush, plank, shadow } from './grove'
import { head } from './petals'

export type RoofStyle = 'forest' | 'lake' | 'east' | 'manor' | 'own' | 'mill' | 'glass'

const gold = '#fab343'
function profile(b: Brush, d: string, color: string, width: number) {
  b.stroke(d, shade(color, 0.61), width + 1.4)
  b.stroke(d, color, width)
  b.within(0, -width * 0.28, 0, 1, 1, () => b.stroke(d, shine(color, 0.76), width * 0.27))
}
function frame(b: Brush, x: number, y: number, w: number, h: number, door = false, tint = '#247b88') {
  b.within(x, y, 0, w / 20, h / 30, () => {
    const trim = door ? '#a95319' : '#a16126'
    const arch = 'M0 30V10C0-3.5 20-3.5 20 10V30Z'
    b.shadow(1.7, 0.72, 0.56)
    b.path(arch, b.linear(0, 0, 0, 30, '#074456', '#1e9fa8', '#8bf5ed', '#4eabc9'), trim, 3.8)
    b.shadow()
    b.clip(arch, () => {
      b.oval(15, 21, 21, 7, '#226e68a5')
      b.path('M-3 16L10 -5H24L-1 27Z', '#fff7cc3d')
      for (let i = 0; i < 5; i++) {
        b.oval(i * 4, 24 - (i % 3) * 1.5, 3.5, 3.5, '#5e8f388f')
        b.oval(i * 4 + 1, 19 - (i % 3) * 1.5, 1.3, 1.2, i % 2 ? '#ff8b89' : '#fff79f')
      }
      b.stroke('M0 13H20M10 -1V31', door ? tint : trim, 1.6)
      b.stroke('M0 12.5H20M9.6 0V31', door ? shine(tint, 0.42) : '#ffcd72', 0.43)
      if (door) {
        b.path(
          'M0 16H20V30H0Z',
          b.linear(0, 17, 0, 30, shine(tint, 0.25), tint, shade(tint, 0.4)),
          shade(tint, 0.5),
          1.1,
        )
        for (let j = 0; j < 2; j++) {
          b.path(`M${3 + j * 8} 18h6v9h-6Z`, tint, shade(tint, 0.35), 0.9)
          b.stroke(`M${3 + j * 8} 27h6v-8`, shine(tint, 0.57), 0.48)
        }
        b.oval(3, 19, 1.7, 1.7, b.radial(2.4, 18, 3, '#ffff94', '#f7a425', '#703014'), '#823913', 0.36)
      }
    })
    b.path(arch, undefined, door ? tint : '#ffe693', 0.94)
    b.stroke('M0 28V12Q0 3 6 1', '#fffac080', 1)
    plank(b, -3, 29, 26, 3, '#b66b27', 1.8)
  })
}

function attic(b: Brush, x: number, y: number, r: number, tone: string) {
  b.within(x, y, 0, r / 10, r / 10, () => {
    b.path(
      'M-11 13V0Q-10 -11 0 -13Q9 -12 11 0V13Z',
      b.linear(0, -11, 0, 13, '#a24e16', '#ffe3aa', '#e69744'),
      '#864020',
      1,
    )
    frame(b, -7, -5, 14, 18)
    profile(b, 'M-13 0Q-1 -27 13 0', tone, 3)
  })
}
function shingles(b: Brush, d: string, tone: string, overhang = false) {
  b.shadow(3, 2, 0.58, 1)
  const p = b.path(
    d,
    b.linear(35, 0, 70, 53, shine(tone, 0.53), tone, shade(tone, 0.29)),
    shade(tone, 0.65),
    0.9,
  )
  b.shadow()
  const k = random(521)
  b.clip(p, () => {
    for (let j = 6; j >= 0; j--) {
      const y = 9 + j * 6.4
      for (let i = 0; i < 10; i++) {
        const x = 8 + i * 10 + (j % 2 ? 5 : 0) + j * 1.25
        const color = shine(tone, k() * 0.22)
        b.within(x, y, overhang ? 4 : 6, 0.99, 1, () => {
          const tile = 'M-5 -2L5 -2L7 3.2Q8 9.2 2 9Q-3 8 -4 5Z'
          b.path(
            tile,
            b.linear(-4, 1, -1, 9, shade(color, 0.35), color, shade(color, 0.11)),
            shade(tone, 0.55),
            0.55,
          )
          b.stroke('M-3 5Q-1 9 4.1 8', shine(color, 0.68) + '8c', 0.68)
        })
      }
    }
    b.path(d, b.linear(52, 11, 57, 51, '#fffaae80', '#fffbd300', '#19263642'))
  })
}
function flag(b: Brush, x: number, y: number, color: string) {
  b.stroke(`M${x} ${y + 14}v-14`, '#9b480d', 1.2)
  b.path(`M${x} ${y + 1}q4 -3 13 1l-4 2l3 3q-7 -3 -12 0Z`, color, '#9e3014', 0.36)
  b.oval(x, y, 1.52, 1.52, '#ffe173', '#b55d16', 0.4)
}
function awning(b: Brush, x: number, y: number, n: number, tint: string, slant = 0) {
  b.within(x, y, slant, 1, 1, () => {
    const length = n * 6
    b.shadow(2.4, 2.4, 0.51)
    b.path(`M1 0h${length}l-4 12h${-length}Z`, '#76421c')
    b.shadow()
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? '#ffedcd' : tint,
        u = i * 6
      const front = `M${u} 0h6l-4 10h-6Z`
      b.path(front, b.linear(u, 0, u, 10, shade(c, 0.22), shine(c, 0.13), c), shade(c, 0.24), 0.14)
      b.path(
        `M${u - 4} 10h6v1.2q-3 6 -6 0Z`,
        b.linear(0, 10, 0, 14, c, shade(c, 0.11), shade(c, 0.28)),
        shade(c, 0.43),
        0.2,
      )
      b.stroke(`M${u - 3.7} 10.1h5.6`, shine(c, 0.71), 0.37)
    }
    profile(b, `M0 0h${length}`, '#da8427', 1.7)
  })
}
function planter(b: Brush, x: number, y: number, w: number, id = 'daisy.white') {
  b.within(x, y, 0, w / 26, w / 26, () => {
    shadow(b, 0, 0, 18, 4)
    plank(b, -13, -7, 26, 8, '#be6c26', 1)
    for (let i = 0; i < 4; i++) plank(b, -12 + i * 6, -7, 6, 7, '#d57f2c', 1)
    plank(b, -14, -8, 28, 2.4, '#e6953c', 1)
    for (let i = -1; i <= 1; i++) bush(b, i * 8, -6, 16, i + 2)
    for (let j = 0; j < 7; j++) {
      head(
        b,
        j % 3 === 0 ? 'daisy.white' : id,
        4 * j - 12,
        -11 + (j % 2 ? 2 : -2),
        j % 3 === 0 ? 6.6 : 8,
        j * 47,
      )
    }
  })
}
const walls = ['#ffe2ac', '#e2f0de', '#ffe0c4', '#fff0ba', '#ffdcc3']
const tints = ['#008ca3', '#086a92', '#b42638', '#17938d', '#754385']
const stripes = ['#ff5847', '#1893b9', '#d6313e', '#fb7d2c', '#f15b80']
function pagoda(b: Brush, x: number, y: number, s: number) {
  b.within(x, y, 0, s, s, () => {
    b.path('M-30 20L-18 5L0-4L18 5L30 20Z', '#f3c683', '#ad5725', 0.7)
    const shape = 'M-43 11Q-19 20 -6 -3H9Q20 21 43 11Q37 27 1 17Q-37 27 -43 11Z'
    shingles(b, shape, '#345072', true)
    profile(b, 'M-43 11Q-37 27 1 17Q37 27 43 11', '#d26023', 2.45)
    b.oval(0, -4, 3.4, 3.4, b.radial(-1, -6, 5, '#fff9b9', gold, '#c65906'), '#963207', 0.52)
    for (const dir of [-1, 1]) {
      const x = dir * 31
      b.stroke(`M${x} 19v14`, '#812f13', 0.86)
      b.oval(x, 25, 4, 5.1, b.radial(x - 1, 24, 7, '#fff293', '#fc432e', '#a50919'), '#ad2a0a', 0.51)
      b.stroke(`M${x - 2.6} 20.7h5.2M${x - 2.4} 29h4.8`, '#fabc3b', 1.34)
    }
  })
}
function facade(b: Brush, index: number, phase: number) {
  const east = index === 2,
    home = index === 3,
    own = index === 4
  const tint = tints[index],
    wall = walls[index]
  shadow(b, 52, 84, 48, 13, 0.85)
  b.oval(50, 84, 42, 10, '#be6b30', '#8c4d2b', 1)
  b.oval(50, 82.4, 42, 10, b.linear(0, 72, 0, 92, '#ffb96a', '#ffe8ac', '#df8840'), '#f7d598', 1)
  if (home && phase >= 2) {
    for (const s of [-1, 1]) {
      const x = 50 + s * 32
      b.path(
        `M${x - 11} 73V33h22V73Z`,
        b.linear(x - 11, 0, x + 11, 0, '#cc874a', '#ffedc7', '#db9342'),
        '#783a1d',
        0.5,
      )
      b.within(x, phase >= 5 ? 28 : 32, 0, 1, 1, () => {
        const d = 'M-16 7Q-5 -3 0-22Q7 0 16 7Q0 14 -16 7'
        b.path(d, b.linear(-15, 0, 15, 0, '#114c73', '#5ac4bd', '#12788a', '#084258'), '#754317', 1)
        profile(b, 'M-16 7Q0 14 16 7', gold, 2)
        if (phase >= 5) flag(b, 0, -13, '#ff5050')
      })
    }
  }
  b.path(
    'M13 44L66 48V87L14 83Z',
    b.linear(10, 44, 12, 84, '#884627', '#d58746', wall, '#ffe2ac'),
    '#8d4a20',
    1,
  )
  b.path('M65 47L91 42V77L65 87Z', b.linear(65, 0, 95, 0, shade(wall, 0.18), shade(wall, 0.37)), '#804b21', 1)
  for (const x of [13, 63, 88]) plank(b, x, 44, 3.3, x === 88 ? 31 : 39, '#b9682b', 1)
  frame(b, 18, 53, 21, 26)
  frame(b, 44, 54, 15.8, 31, true, tint)
  b.within(70, 52, -9, 1, 1, () => frame(b, 0, 0, 14, 22))
  if (!east) {
    const chimneyX = home ? 60 : 68
    const chimneyTop = home ? 7 : 13
    plank(b, chimneyX, chimneyTop, 7, 23, '#b96130', 1)
    plank(b, chimneyX - 1.6, chimneyTop - 2, 10.2, 4.7, '#d28356', 1)
    for (let i = 0; i < 3; i++) b.stroke(`M${chimneyX + 0.4} ${chimneyTop + 6 + 4 * i}h6`, '#ffdfae', 0.57)
    shingles(b, 'M32 13 Q40 10 69 16 C81 19 84 39 96 40 Q96 49 63 51 L27 23 Z', tint)
    profile(b, 'M65 50Q89 50 96 42', '#c96c24', 3.3)
    const d = 'M6 45C23 41 16 11 34 12C49 11 47 41 69 48L66 51L8 48Z'
    b.path(d, b.linear(22, 16, 24, 50, shade(wall, 0.38), wall, '#ffdd9e'), '#9f4f1b', 1)
    profile(b, 'M6 45C23 41 16 11 34 12C49 11 47 41 69 48', '#e08a2b', 4)
    profile(b, 'M10 47L67 50', '#ca7825', 2.6)
    if (!home || phase >= 1) attic(b, 71, 31, 0.64 * 10, '#f3a342')
    if (!home) {
      head(b, index === 0 ? 'daisy.white' : index === 1 ? 'lily.pink' : 'peony.pink', 35, 33, 23, 1, true)
      awning(b, 13, 48, 6, stripes[index], 3)
      awning(b, 69, 50, 4, stripes[index], -12)
    } else {
      b.oval(34, 33, 9, 9, '#ffda80', '#9c590a', 1)
      b.oval(34, 33, 7, 7, b.radial(32, 29, 11, '#8de6ed', '#216375', '#13314d'), '#705821', 0.7)
      b.stroke('M34 33L33 27M34 33L38 35', '#fff2ab', 1.4)
      if (phase >= 3) awning(b, 14, 48, 5, stripes[3], 2)
      if (phase >= 6) head(b, 'daisy.legend', 34, 32, 21, 0, true)
    }
    const trim = 'M41 62Q43 40 56 48Q62 50 64 58'
    profile(b, trim, '#bb6f29', 2)
    if (own && phase < 1) {
      for (const x of [20, 45, 68])
        b.within(x, 66, -23, 1, 1, () => plank(b, -3, 0, 19, 4.2, '#d79f54', 0.65))
    }
  } else {
    b.path('M26 44V23H72V44Z', b.linear(25, 21, 25, 44, '#e9b65e', '#ffefd7'), '#853418', 1)
    for (let i = 0; i < 4; i++) frame(b, 28 + i * 11, 25, 7, 12)
    pagoda(b, 50, 13, 0.73)
    pagoda(b, 51, 32, 1.08)
  }
  if (!home || phase >= 1) planter(b, 25, 85, 27, east ? 'peony.pink' : 'daisy.coral')
  if (!home || phase >= 4) planter(b, 78, 82, 24, 'daisy.pink')
  if (home && phase >= 3) planter(b, 69, 47, 14, 'daisy.pink')
  if (home && phase >= 4) flag(b, 38, 16, '#f84d36')
  b.oval(52, 57, 2.1, 2.7, b.radial(51, 56, 4, '#fffbc8', '#ffca14', '#ee4105'), '#693511', 0.65)
  b.oval(52, 57, 6, 6, b.radial(52, 57, 6, '#ffcd409d', '#fff56700'))
  if (!home || phase > 1) bush(b, 9, 84, 19, 6)
  bush(b, 90, 81, 18, 7)
}
function conservatory(b: Brush) {
  shadow(b, 52, 84, 48, 14, 0.86)
  const border = '#268776'
  const d = 'M7 79V51C7 6 92 5 92 52V79Q58 95 7 79Z'
  b.path(d, b.linear(0, 20, 0, 85, '#d7ffec', '#5bdddb', '#26bdb4', '#31668c'), border, 2)
  b.clip(d, () => {
    for (let i = 0; i < 11; i++) {
      const h = i % 3 === 0 ? 43 : i % 3 === 1 ? 52 : 63
      bush(b, 9 + 8 * i, h + 11, 25, 1 + (i % 3))
      bush(b, 9 + 8 * i, 76, 34, (i % 3) + 5)
      head(b, ['tulip.red', 'daisy.yellow', 'iris.violet'][i % 3], 10 + i * 8, h - 1, 12, i * 17)
    }
    b.path(d, b.linear(12, 18, 70, 95, '#ffffff8e', '#86f9dda6', '#107c8966'))
    b.path('M-3 31L23 14H40L-5 72M26 84L95 20V40L55 103Z', '#ffffea50')
    for (const x of [6, 21, 36, 64, 78, 92]) {
      const y = 43 - Math.abs(x - 50) * 0.18
      b.stroke(`M50 14Q${x} 19 ${x} ${y}V91`, border, 3.8)
      b.stroke(`M50 14Q${x - 0.6} 19 ${x - 0.6} ${y}V91`, '#9bffcc', 1.22)
    }
    for (const y of [42, 68, 76, 82])
      profile(b, `M3 ${y}Q50 ${y + 14} 95 ${y}`, y < 60 ? '#21a58b' : '#dd8b3c', y < 60 ? 2.8 : 5.7)
  })
  profile(b, 'M7 78V51C7 6 92 5 92 52V78', '#219584', 3.4)
  profile(b, 'M45 15H55', gold, 4)
  b.oval(50, 9, 4, 4, b.radial(49, 7, 6, '#fff7b2', gold, '#ae4906'), '#bd5e16', 0.76)
  frame(b, 37, 48, 25, 38, true, '#25aea1')
  profile(b, 'M30 59Q48 25 68 59', gold, 3.2)
  head(b, 'daisy.white', 49, 42, 19, 0, true)
  planter(b, 19, 86, 26, 'daisy.yellow')
  planter(b, 82, 86, 25, 'tulip.red')
  for (const [x, y] of [
    [17, 36],
    [72, 28],
    [26, 22],
  ])
    b.spark(x, y, 5)
}
function workshop(b: Brush) {
  shadow(b, 52, 84, 48, 13, 0.75)
  b.path(
    'M18 45Q45 57 74 40L80 82Q59 95 12 82Z',
    b.linear(13, 0, 83, 0, '#e0ad5d', '#fff3ba', '#ffd486', '#965222'),
    '#89401a',
    1,
  )
  for (let row = 0; row < 5; row++)
    for (let j = 0; j < 5; j++)
      plank(
        b,
        15 + 12 * j + (row % 2) * 4,
        68 + row * 3.1,
        12,
        3.5,
        (row + j) % 2 ? '#d49757' : '#eda95f',
        0.9,
      )
  profile(b, 'M16 58Q46 69 75 55', '#c97c2a', 3.8)
  frame(b, 24, 51, 17, 34, true, '#de622e')
  frame(b, 51, 46, 16, 24)
  const roof = 'M7 45C18 40 14 9 44 9Q73 8 83 39Q68 54 7 45Z'
  shingles(b, roof, '#c24f2e')
  profile(b, 'M7 45Q68 54 83 39', '#f29728', 3.7)
  attic(b, 36, 32, 8, '#22b299')
  b.within(73, 67, -16, 0.84, 1, () => {
    b.oval(0, 1, 24, 24, '#481c0e80', '#864b16', 4)
    b.oval(0, 0, 21, 21, '#c6843690', '#da903e', 4)
    for (let i = 0; i < 10; i++)
      b.within(0, 0, i * 36, 1, 1, () => {
        plank(b, -1.7, -23, 3.4, 23, '#d58032', 2)
        plank(b, -6, -25, 12, 5, i % 2 ? '#ad5d26' : '#ce782e', 1)
      })
    b.oval(0, 0, 16, 16, '#ffffff00', '#ffca62', 1.62)
    b.oval(0, 0, 6, 6, b.radial(-3, -3, 8, '#fff69e', '#f2a135', '#864f19'), '#99520e', 0.89)
  })
  b.oval(72, 90, 25, 4, b.linear(0, 86, 0, 93, '#26c8bc', '#61cced', '#117689'), '#078782', 1)
  b.stroke('M52 90Q65 93 71 90M81 91L91 89', '#dbfff3', 1.55)
  planter(b, 17, 87, 19, 'daisy.coral')
  head(b, 'daisy.yellow', 37, 44, 12, 1, true)
}
const styles: RoofStyle[] = ['forest', 'lake', 'east', 'manor', 'own', 'mill', 'glass']
export const cottage = cached(14, (key) =>
  mapSprite(504, (b) => {
    const [style, phase = '0'] = key.split(':')
    if (style === 'glass') conservatory(b)
    else if (style === 'mill') workshop(b)
    else facade(b, styles.indexOf(style as RoofStyle), Number(phase))
  }),
)
