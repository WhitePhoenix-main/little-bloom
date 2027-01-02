import { Brush, cached, canvas, mix, random, shade, shine } from './art/brush'
import { head, leaf } from './art/petals'
import { bow, ribbons, trim } from './art/trimmings'
import { bush, growTree } from './art/grove'
import type { Shop } from './order'

// Pavilion finishes can be mixed independently of the species and recipe book.
// Keep the foreground pockets, handoff destinations and sightlines identical.
export type ShopLook = { view?: Shop; cloth?: Shop; trim?: Shop; sign?: string }
type Look = Required<Omit<ShopLook, 'sign'>> & { rank: number; own: boolean }
const glass =
  'M176 -3H1667V175H1601Q1570 163 1522 176H1440L1414 221H1395L1390 203Q1420 147 1386 126Q1366 120 1340 125Q1297 87 1254 116Q1170 101 1163 179L1156 218H1141L1138 170Q1106 121 1062 166L1049 214L1040 224H804L791 167Q727 123 697 169L689 219H654L644 164Q622 101 568 109Q539 108 522 128Q460 110 446 170L440 214H418L402 177H310Q281 168 242 177H176Z'
const mat =
  'M777 369L1064 369Q1074 369 1077 379L1165 651Q1169 665 1157 665H693Q677 665 681 649L763 382Q766 369 777 369Z'
const brass = ['#9c4311', '#ffd040', '#fff68e', '#fca717', '#af4f04']
const schemes = {
  forest: ['#158463', '#ffdfab', '#aa4111'],
  lake: ['#007d93', '#ffeda9', '#036480'],
  east: ['#a2132e', '#ffc26c', '#690d27'],
  own: ['#067467', '#ffdb78', '#0b624d'],
}
const drops = (b: Brush, x: number, y: number, r: number, color: string) => {
  for (let j = 0; j < 5; j++)
    b.within(x, y, 72 * j, 1, 1, () => {
      b.oval(0, r * 0.5, r * 0.32, r * 0.51, color, '#b038421d', 0.5)
    })
  b.oval(x, y, r * 0.2, r * 0.2, '#ffb229')
}
function farHills(b: Brush, style: Shop) {
  const east = style === 'east',
    own = style === 'own'
  const rnd = random(57)
  b.path(
    'M0 0H1843V245H0Z',
    east
      ? b.linear(0, 0, 0, 130, '#9b70cf', '#fc9aa6', '#ffdb8d', '#fda26a')
      : b.linear(0, 0, 0, 126, '#10acff', '#79e5ff', '#b0faf7', '#fff6ae'),
  )
  b.oval(1049, 54, 112, 112, b.radial(1049, 54, 113, '#ffffb3fb', '#ffe5ab00'))
  for (let i = 0; i < 32; i++) {
    const x = 180 + rnd() * 1400,
      y = 14 + rnd() * 62,
      w = 24 + rnd() * 54
    const light = east ? '#fff5d09c' : '#fffdf7af'
    b.oval(x, y, w, 6, light)
    b.oval(x + w * 0.16, y - 7, w * 0.52, 12, light)
  }
  for (const j of [0, 1, 2]) {
    const ridge = new Path2D()
    ridge.moveTo(0, 146)
    for (let i = 0; i < 16; i++) {
      const x = i * 120
      ridge.quadraticCurveTo(x + 66, 25 + j * 19 + rnd() * 20, x + 120, 85 + j * 18 + rnd() * 9)
    }
    ridge.lineTo(1930, 166)
    ridge.lineTo(0, 166)
    const color = (east ? ['#9580b8', '#80507c', '#7a4665'] : ['#8ad6be', '#52bead', '#248b7f'])[j]
    b.path(ridge, b.linear(0, 42 + j * 18, 0, 131, color, shine(color, 0.28)))
  }
  b.path(
    'M0 107H1843V245H0Z',
    own
      ? b.linear(0, 97, 0, 214, '#85c349', '#bedb52', '#e5b356')
      : east
        ? b.linear(0, 106, 0, 231, '#f28a75', '#ad6095', '#6a6ca6', '#7bc1db')
        : b.linear(0, 107, 0, 223, '#25bdcb', '#42edf1', '#0077bd', '#4bded7'),
  )
  for (let j = 0; j < 314; j++) {
    const x = 158 + rnd() * 1527,
      y = 108 + rnd() * 109
    if (own) b.oval(x, y, 2 + rnd() * 4, 2, ['#fffca4', '#ff3489', '#ffdc91', '#6ea832'][j % 4])
    else b.oval(x, y, 3 + rnd() * 22, 1 + rnd() * 1.5, j % 3 ? '#fffad17d' : '#25549066')
  }
}
function duck(b: Brush, x: number, y: number, scale: number, baby = false) {
  b.within(x, y, 0, scale, Math.abs(scale), () => {
    b.oval(0, 12, 51, 5.2, '#9dfff590', '#efffff', 1.8)
    b.oval(0, 11, 40, 4.2, '#168aa9bb')
    const fur = b.radial(
      -8,
      -18,
      41,
      ...(baby ? ['#fff8a4', '#ffde2b', '#ffa903'] : ['#fffdf6', '#fffde8', '#abdddf']),
    )
    b.shadow(3, 3, 0.32)
    b.path(
      'M-29 -6Q-39 -8 -43 -16Q-47 -7 -37 5C-21 17 10 16 24 6Q33 -1 31 -15L13 -21Q12 -13 -3 -12Z',
      fur,
      baby ? '#bf6305' : '#5191a4',
      1.4,
    )
    b.shadow()
    b.path(
      'M-25 -5C-14 -14 10 -11 8 -2C5 8 -20 11 -32 0Z',
      b.linear(0, -12, 0, 10, '#ffffd9', baby ? '#ffc127' : '#dcfdff'),
      '#698e902e',
      1,
    )
    b.oval(21, -17, 16, 15, fur, baby ? '#bf6305' : '#5191a4', 0.96)
    b.path('M30 -17L45 -14Q45 -10 32 -9Z', b.linear(0, -17, 0, -9, '#ffbd12', '#ff6400'), '#af460c', 1)
    b.oval(24, -20, 3.8, 4.7, '#221421')
    b.oval(23, -22, 1.4, 1.5, 'white')
    b.oval(15, -13, 4.8, 2.9, '#ffa69a')
  })
}
function waterside(b: Brush) {
  duck(b, 240, 143, 0.8)
  duck(b, 300, 155, 0.53, true)
  duck(b, 343, 133, 0.4, true)
  duck(b, 1553, 140, -0.9)
  duck(b, 1620, 155, -0.49, true)
  b.within(893, 129, -3, 1, 1, () => {
    b.shadow(3, 4, 0.34)
    b.path('M-44 0H48Q42 18 -25 16Z', b.linear(0, 0, 0, 16, '#ffce37', '#c84c1f', '#8c2516'), '#733718', 1.4)
    b.shadow()
    b.stroke('M-6 6V-67', '#643c23', 3)
    b.path('M-9 -62Q-28 -27 -50 -6H-9Z', b.linear(-45, 0, -6, 0, '#fcfff0', '#fff2c7', '#dbb97f'))
    b.path('M-3 -52Q35 -38 40 -7H-3Z', b.linear(0, 0, 39, -45, '#ff3817', '#ffab27', '#fff18e'))
    b.path('M-7 -67L-33 -61L-7 -56Z', '#ec1713')
  })
  for (const s of [-1, 1])
    b.within(921, 0, 0, s, 1, () => {
      b.stroke('M105 151Q61 183 32 156', '#c57c33', 5)
      for (const x of [37, 90]) {
        b.oval(x, 202, 15, 4, '#053f6436')
        b.path(`M${x - 5} 144h10V208h-10Z`, b.linear(x - 7, 0, x + 6, 0, '#8e491a', '#ed9c4a', '#893f17'))
        b.oval(x, 144, 6.1, 4.7, '#ffdf84')
      }
      for (const [x, y] of [
        [706, 159],
        [592, 141],
        [148, 122],
        [24, 190],
      ]) {
        b.oval(x, y, 22, 4, '#187e47', '#84c75b', 1.75)
        b.within(x, y - 2, 0, 1, 0.62, () => drops(b, 0, -2, 13, '#ffedf8'))
      }
    })
}
function bridge(b: Brush) {
  for (const s of [-1, 1])
    b.within(921, 165, 0, s, 1, () => {
      for (let i = 0; i < 6; i++) b.stroke(`M${i * 27} ${(i * 27) ** 2 * 0.0024 - 49}v31`, '#9f261e', 5.8)
      b.stroke('M-3 -15Q66 -15 148 34', '#751425', 15)
      b.stroke('M-3 -21Q66 -21 148 29', '#eb5430', 5)
      b.stroke('M-3 -48Q66 -48 149 -3', '#810e19', 7.4)
      b.stroke('M-3 -51Q66 -51 148 -6', '#ffac49', 2.45)
      for (const x of [10, 78, 130]) {
        const y = x * x * 0.0024 - 51
        b.stroke(`M${x} ${y - 4}v39`, '#9b230f', 9)
        b.oval(x, y - 6, 5.2, 6.2, '#ffc635', '#8f3d16', 0.85)
      }
    })
  b.within(1156, 115, 0, 1, 1, () => {
    for (let i = 0; i < 3; i++)
      b.within(0, -i * 23, 0, 1 - 0.16 * i, 1, () => {
        b.path('M-35 2V-24H36V2Z', '#da5146')
        for (let j = -2; j <= 2; j++) b.oval(j * 11, -11, 3, 7, '#ffda82')
        b.path(
          'M-53 -30Q-18 -26 0 -45Q21 -26 53 -30Q47 -20 30 -18H-30Q-44 -20 -53 -30',
          '#65355d',
          '#f7a042',
          2,
        )
      })
  })
}
function pavilion(b: Brush) {
  const k = random(243)
  // Match the garden outside the pavilion. A lighter, distant tree line
  // keeps the foreground heads and ticket borders clean against the windows.
  for (let i = 0; i < 38; i++) {
    const x = 181 + 41 * i
    growTree(b, x, 119 + k() * 8, 28 + k() * 42, i % 3)
  }
  b.path('M161 21H1688V128H161Z', b.linear(0, 29, 0, 131, '#aff7f500', '#d8ffd890'))
  b.path('M792 233Q864 207 903 137H947Q984 206 1051 233Z', b.linear(0, 142, 0, 232, '#dc9f4e', '#ffdb9c'))
  for (const s of [-1, 1])
    b.within(921, 163, 0, s, 1, () => {
      for (let i = 0; i < 4; i++) {
        const x = 130 + i * 179
        growTree(b, x + 48, -17, 64 + k() * 49, i === 1 ? 3 : i % 3)
        bush(b, x, -9, 109 + k() * 37, i % 2)
        bush(b, x + 59, 3, 68 + k() * 58, (i + 2) % 3)
        for (let j = 0; j < 12; j++)
          drops(b, x - 57 + k() * 136, -22 + 21 * k(), 2 + k() * 5, j % 3 ? '#fff9a3' : '#ffafad')
      }
      b.path(
        'M-5 30Q57 32 84 19L77 34Q22 52 -7 41',
        b.linear(0, 18, 0, 47, '#fff1c8', '#ae7547', '#ffe99a'),
        '#894520',
        1,
      )
      b.oval(0, 21, 80, 10, '#73efe4', '#ffe5b1', 4)
      b.stroke('M0 16V-24', '#fbeaab', 13)
      b.stroke('M-8 -37 Q30 -40 44 -39Q39 -25 -3 -23', '#f8c460', 8)
      for (let i = 0; i < 5; i++) {
        const x = 10 + i * 3.1
        b.stroke(
          `M3 -38Q${x + 19} ${-91 + i * 8} ${x + 25} -41M${x + 20} -37Q${x + 27} -34 ${x + 31} 19`,
          '#b7fff8cf',
          2.25,
        )
      }
    })
}
function frames(b: Brush, theme: Shop) {
  const [ink, gilt, shadow] = schemes[theme]
  for (const x of [183, 397, 674, 806, 922, 1036, 1169, 1446, 1660]) {
    const width = x === 922 ? 6 : [806, 1036].includes(x) ? 9 : 17
    b.path(
      `M${x - width} -4h${2 * width}V230h${-2 * width}Z`,
      b.linear(x - width, 0, x + width, 0, shadow, ink, shine(ink, 0.52), ink, shadow),
      '#643316',
      1.6,
    )
    b.stroke(`M${x + width - 4} 0V237`, gilt, 2.5)
    if (theme === 'east')
      for (const s of [-1, 1])
        b.within(x, 28, 0, s, 1, () => {
          b.stroke('M0 22H40V3H57V73H38V36H0', shadow, 6.4)
          b.stroke('M0 22H40V3H57V73H38V36H0', gilt, 1.9)
        })
  }
  for (const s of [-1, 1])
    b.within(921, 143, 0, s, 1, () => {
      b.oval(16, 0, 12, 11, b.radial(13, -6, 15, '#ffffbc', '#ffbf06', '#a74e05'), '#9d5715', 1)
    })
}
function cherries(b: Brush, x: number, s: number) {
  const rnd = random(x)
  b.within(x, -6, 0, s, 1, () => {
    for (const [u, v, size] of [
      [19, 59, 1.13],
      [149, 61, 0.96],
      [263, 34, 0.91],
      [334, 35, 0.76],
      [427, 46, 0.63],
    ]) {
      b.within(u, v, 0, size, size, () => {
        b.stroke('M-136 -122Q-75 -25 -11 -7Q55 13 79 -13', '#5f1c33', 9)
        b.stroke('M-51 -31Q-18 17 7 28M-10 -1Q13 -16 22 -36', '#5c1a32', 5.2)
        b.stroke('M-86 -62Q-14 3 6 -5', '#b94d48', 2.1)
        for (let i = 0; i < 57; i++) {
          const dx = (rnd() - 0.5) * 140,
            dy = (rnd() - 0.5) * 76
          const c = ['#ff3e86', '#fa7199', '#f9a4c1', '#ffdeec', '#fff5e0'][Math.floor(rnd() * 5)]
          drops(b, dx, dy, 5 + rnd() * 10, c)
        }
      })
    }
  })
}
function lantern(b: Brush, x: number, y: number, scale: number, color: string) {
  b.within(x, y, 0, scale, scale, () => {
    b.stroke('M0 -46V-294', '#54230d', 3)
    b.stroke('M0 48V82', '#aa1900', 4)
    b.oval(0, 0, 95, 116, b.radial(0, 0, 98, '#ffb23edc', '#ff831238', '#ffa00000'))
    b.shadow(5, 3, 0.36)
    const plum = b.path(
      'M-25 -45C-56 -34 -56 32 -25 44Q0 49 25 44C56 32 56 -34 25 -45Q0 -49 -25 -45',
      b.radial(-8, -3, 57, shine(color, 0.56), color, shade(color, 0.45)),
      '#921600',
      1.5,
    )
    b.shadow()
    b.clip(plum, () => {
      for (let i = -5; i <= 5; i++) {
        b.stroke(`M-49 ${i * 8}Q0 ${i * 8 + 9} 49 ${i * 8}`, '#7f100949', 1.8)
        b.stroke(`M-49 ${i * 8 - 2}Q0 ${i * 8 + 7} 49 ${i * 8 - 2}`, '#ffc65b69', 1.4)
      }
      for (let i = -1; i <= 1; i++) b.stroke(`M${20 * i} -49Q${i * 43} 0 ${20 * i} 49`, '#7b151446', 1.8)
      drops(b, 0, 1, 20, '#ffe899e8')
    })
    for (const j of [-1, 1])
      b.within(0, 45 * j, 0, 1, j, () => {
        b.path('M-25 -2H25V6Q0 10 -25 6Z', b.linear(-25, 0, 25, 0, ...brass), '#541d13', 1.48)
        b.oval(0, 6, 14, 3.2, '#7d2010')
      })
    b.oval(0, 61, 6.4, 7.4, b.linear(-6, 0, 6, 0, ...brass))
    b.path(
      'M-3 70H3L8 92Q0 96 -8 92Z',
      b.linear(-6, 0, 6, 0, '#ad0801', '#ff5e06', '#932005'),
      '#952b07',
      0.5,
    )
  })
}
function canopy(b: Brush, style: Shop) {
  const [ink, gilt] = style === 'forest' ? ['#ad5116', '#ffdb62'] : schemes[style]
  const count = 21,
    w = 1500 / count
  b.shadow(5, 6, 0.45)
  for (let i = 0; i < count; i++) {
    const x = 171 + i * w,
      c = i % 2 ? '#fff2c4' : ink
    b.path(
      `M${x} 26H${x + w}V47Q${x + w - 0.5} 83 ${x + w / 2} 83Q${x} 84 ${x} 47Z`,
      b.linear(0, 26, 0, 86, shade(c, 0.44), c, shine(c, 0.17), c, shade(c, 0.38)),
      shade(c, 0.48),
      1.2,
    )
  }
  b.shadow()
  for (let i = 0; i < count; i++) {
    const x = 171 + i * w,
      c = i % 2 ? '#fff2c4' : ink
    b.path(
      `M${x - 3} -5L${x + w + 3} -5L${x + w} 45H${x}Z`,
      b.linear(0, 0, 0, 45, shade(c, 0.12), shine(c, 0.22), c, shade(c, 0.16)),
      c,
      0.5,
    )
    b.stroke(`M${x + 2} 49Q${x + 4} 79 ${x + w / 2} 79Q${x + w - 5} 79 ${x + w - 2} 49`, gilt, 1.68)
  }
  b.stroke('M172 44H1670', b.linear(0, 41, 0, 47, ...brass), 6.1)
}
function rope(b: Brush) {
  for (const s of [-1, 1])
    b.within(921, 0, 0, s, 1, () => {
      b.stroke('M153 -10Q294 151 450 40Q619 134 755 26', '#783504', 6.8)
      b.stroke('M153 -12Q294 148 450 37Q619 131 755 23', '#f8c366', 3.3)
      for (const [x, y] of [
        [520, 68],
        [561, 78],
        [605, 79],
        [650, 75],
        [695, 61],
      ]) {
        b.within(x, y, -4, 1, 1, () => {
          b.path(
            'M-19 0H17L0 34Z',
            b.linear(-15, 0, 14, 33, x % 2 ? '#ffcd42' : '#fc7462', '#eb4523'),
            '#fff2be',
            1,
          )
          b.spark(0, 11, 6)
        })
      }
    })
}
// In the pavilion a forest cornice is a separate choice from the view.
// The acorns hang below the canopy too, clear of the sign and rank lanterns.
function oakGarland(b: Brush) {
  for (const s of [-1, 1])
    b.within(921, 0, 0, s, 1, () => {
      b.stroke('M758 20 Q544 75 330 -11', '#703213', 13)
      b.stroke('M758 17 Q544 72 330 -14', '#f2a539', 4)
      for (let i = 0; i < 13; i++) {
        const x = 736 - 30 * i,
          y = 31 - (x - 588) ** 2 * 0.00081
        leaf(b, x, y, -58 - 8 * (i % 3), 59, 18)
        leaf(b, x, y, -135 + 12 * (i % 3), 66, 20)
      }
      for (const [x, y, angle] of [
        [584, 76, -17],
        [454, 60, 16],
        [414, 46, -23],
      ]) {
        b.within(x, y, angle, 1, 1, () => {
          b.stroke('M0 8Q0 -33 -7 -53', '#60200b', 5)
          b.shadow(4, 4)
          b.path(
            'M-16 0Q-22 26 0 34Q22 26 16 0Z',
            b.linear(-19, 0, 18, 12, '#7b2900', '#e88306', '#ffd445', '#b13b05'),
            '#72300b',
            2,
          )
          b.oval(0, 0, 21, 12, b.linear(-2, -11, 0, 13, '#fed169', '#a4480b', '#522005'), '#5b2207', 2)
          b.shadow()
          b.stroke('M-16 1Q-10 6 -6 0Q0 7 6 0Q12 6 16 0', '#fcc15b', 2)
          b.spark(6, 16, 5)
        })
      }
    })
}
function arch(b: Brush) {
  for (const s of [-1, 1])
    b.within(921, 0, 0, s, 1, () => {
      const path = 'M221 -13Q671 -23 685 208'
      b.stroke(path, '#6a3616', 26)
      b.stroke(path, '#ffe8a6', 21)
      b.stroke(path, '#c46e19', 6)
      for (let i = 0; i < 12; i++) {
        const t = i / 11,
          x = 433 + 254 * (1 - (1 - t) ** 2),
          y = 8 + 185 * t * t
        leaf(b, x, y, 60 + i * 7, 39, 9)
        if (i % 2 === 0) head(b, i % 4 ? 'peony.pink' : 'peony.peach', x + 2, y, 41, -14, true)
      }
    })
}
function flowerBoxes(b: Brush) {
  for (const s of [-1, 1])
    b.within(921, 0, 0, s, 1, () => {
      b.shadow(4, 4, 0.4)
      b.path(
        'M543 224H741L730 266H554Z',
        b.linear(0, 223, 0, 268, '#22ba8e', '#047467', '#134339'),
        '#64360d',
        2,
      )
      b.shadow()
      b.stroke('M548 229H737M554 260H730', b.linear(548, 0, 736, 0, ...brass), 3.7)
      for (let i = 0; i < 8; i++) {
        const x = 552 + i * 25
        leaf(b, x, 225, i % 2 ? 54 : -37, 32, 12.41)
        head(b, ['daisy.white', 'tulip.red', 'peony.pink'][i % 3], x, 211 + (i % 2) * 5, 39, -12, true)
      }
    })
}
function nameplate(b: Brush, title: string, ratio: number) {
  b.within(268, 129, -3, 1, ratio, () => {
    b.stroke('M-69 -310V-30M69 -310V-30', '#855020', 6)
    b.stroke('M-70 -310V-30M68 -310V-30', '#ffcf58', 2)
    b.shadow(5, 5, 0.53)
    const shape =
      'M-103 -19Q-103 -35 -77 -36Q-33 -41 0 -40Q35 -41 78 -36Q103 -34 103 -19V21Q103 38 86 39Q-8 49 -82 40Q-103 40 -103 20Z'
    const p = b.path(shape, b.linear(0, -42, 0, 44, '#33cec0', '#018477', '#055344'), '#833407', 8)
    b.shadow()
    b.stroke(p, b.linear(0, -41, 0, 44, ...brass), 5)
    // User lettering is rasterized as plain text, never interpreted as markup.
    const text = title.trim().replace(/\s+/g, ' ') || 'Little Bloom'
    const c = b.c
    c.font = '900 29px Nunito,Arial,sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineWidth = 2.5
    c.fillStyle = '#fffae5'
    c.strokeStyle = '#352000'
    const parts = Array.from(text)
    const breaks = parts.flatMap((ch, i) => (ch === ' ' ? [i] : []))
    const width = (s: string) => c.measureText(s).width
    const split = (i: number) => [parts.slice(0, i).join(''), parts.slice(i).join('').trim()]
    const longest = (lines: string[]) => Math.max(...lines.map(width))
    const fallback = Math.ceil(parts.length * 0.5)
    const cut = breaks.sort((a, b) => longest(split(a)) - longest(split(b)))[0] ?? fallback
    const lines = width(text) <= 186 ? [text] : split(cut)
    c.font = `900 ${Math.max(20, Math.min(29, Math.floor((29 * 179) / longest(lines))))}px Nunito,Arial,sans-serif`
    lines.forEach((line, i) => {
      const y = lines.length === 1 ? 0 : i === 0 ? -13 : 16
      c.strokeText(line, 0, y, 181)
      c.fillText(line, 0, y, 181)
    })
    b.spark(-92, -26, 5)
    b.spark(84, 26, 6)
  })
}
// A sample of the signature wrap hangs below the sign. Earning the gold
// ribbon dresses this same plaque. The normal gold roll remains a story item.
function samples(b: Brush, ratio: number, decorated: boolean) {
  const signature = trim('paper.signature')
  b.within(268, 129, -3, 1, ratio, () => {
    for (const side of [-1, 1])
      b.within(side * 47, 72, side * -19, side * 0.96, 0.96, () => {
        b.shadow(6, 5, 0.51)
        b.c.drawImage(signature, -50, -50, 100, 100)
        b.shadow()
        b.stroke('M-28 15L19 29', '#005758', 6)
        b.stroke('M-28 14L19 28', b.linear(-28, 12, 16, 24, ...brass), 3.7)
      })
    if (decorated) b.within(0, 68, 0, 2.4, 2.09, () => bow(b, ribbons.gold))
  })
}
function medallion(b: Brush, ratio: number) {
  b.within(1564, 132, 0, 1, ratio, () => {
    b.stroke('M-28 -81L0 -29L28 -81', '#cb1130', 17)
    b.shadow(5, 5, 0.45)
    b.oval(0, 0, 46, 46, b.linear(-32, -32, 41, 39, ...brass), '#7a3507', 2.6)
    b.shadow()
    b.oval(0, 0, 38, 38, b.radial(-13, -16, 56, '#31cfbd', '#016862', '#0a3446'), '#99520e', 2.6)
    for (let i = 0; i < 7; i++)
      b.within(0, 0, (i * 360) / 7, 1, 1, () =>
        b.oval(0, -19, 8, 14, b.linear(-6, -27, 6, -14, ...brass), '#8f3404', 1),
      )
    b.oval(0, 0, 12, 12, b.radial(-5, -6, 17, 'white', '#ffcf04', '#af5105'), '#8a2800', 1.4)
    b.spark(-33, -27, 13)
  })
}
function wovenMat(b: Brush, style: Shop) {
  const [ink, gilt, shadow] = schemes[style]
  const tint = b.linear(700, 371, 1096, 651, shine(ink, 0.33), ink, shade(ink, 0.26), ink, shade(ink, 0.39))
  b.path(mat, tint, shadow, 1.5)
  b.clip(mat, () => {
    for (let x = 650; x < 1190; x += 3)
      b.stroke(`M${921 + (x - 921) * 0.61} 365L${x} 669`, x % 2 ? '#ffffff17' : '#250d0818', 0.8)
    for (let y = 370; y < 670; y += 3) b.stroke(`M670 ${y}H1172`, y % 2 ? '#fff8c416' : '#02091816', 1.16)
    if (style === 'lake')
      for (let j = 0; j < 13; j++) {
        for (let i = 0; i < 14; i++) {
          b.within(649 + i * 40 + (j % 2) * 20, 390 + j * 23, 0, 1, 0.84, () => {
            for (let k = 0; k < 3; k++)
              b.stroke(`M${-19.7 + k * 4} 0Q0 ${-26 + 8 * k} ${19.7 - k * 4} 0`, '#a8feff65', 1.37)
          })
        }
      }
    else if (style === 'east') {
      b.stroke(
        'M654 624 Q751 574 788 515M706 602 Q829 597 848 545M1240 688Q1066 565 966 609M1121 639L1105 556',
        '#ffbd6eb5',
        3.1,
      )
      for (const [x, y, r] of [
        [731, 589, 21],
        [751, 557, 12],
        [775, 591, 15],
        [810, 571, 11],
        [1041, 603, 14],
        [1106, 582, 17],
        [986, 603, 12],
        [1135, 632, 13],
      ])
        drops(b, x, y, r, '#ffd6c4df')
    } else {
      for (let y = 380; y < 680; y += 39)
        for (let x = 680; x < 1170; x += 53)
          b.within(x + (y % 2) * 26, y, 0, 1, 1, () => {
            b.stroke('M-26 0L0 -19L26 0L0 19Z', '#ffe3aa60', 1.17)
            b.spark(0, 0, 3.8)
          })
    }
    b.stroke(mat, mix(ink, '#310513', 0.63), 31)
    b.stroke(mat, gilt, 22)
    b.stroke(mat, ink, 16)
    b.stroke(mat, gilt, 6)
  })
}
function counterFinish(b: Brush, style: Shop) {
  const [base, edge] = schemes[style]
  const strip = 'M67 687 Q66 673 115 672 H1727 Q1770 673 1775 687 Q1773 704 1731 700 H105 Q65 704 67 687Z'
  b.path(strip, b.linear(0, 672, 0, 702, edge, base, shade(base, 0.5), base, edge), '#682509', 2)
  for (let i = 0; i < 65; i++) b.oval(89 + i * 26, 685, 3.4, 3.4, edge)
}
const wallpaper = cached(2, (key) => {
  const { view, trim, cloth, own, rank } = JSON.parse(key) as Look
  const scene = canvas(1843, 853)
  const b = new Brush(scene.getContext('2d')!)
  const inside = canvas(1843, 348)
  const room = new Brush(inside.getContext('2d')!)
  if (view !== 'forest')
    room.clip(glass, () => {
      farHills(room, view)
      if (view === 'east') bridge(room)
      if (view === 'lake') waterside(room)
      if (view === 'own') pavilion(room)
      frames(room, view)
    })
  if (trim === 'east') {
    cherries(room, 170, 1)
    cherries(room, 1673, -1)
    if (!own || rank >= 4) for (const x of [265, 1578]) lantern(room, x, 111, 0.96, '#ed1532')
  }
  // Hang the garlands below the valance once a striped canopy is earned.
  const canopyEdge = own && rank >= 8 ? 43 : 0
  if (trim === 'lake') room.within(0, canopyEdge, 0, 1, 1, () => rope(room))
  if (own && trim === 'forest') room.within(0, canopyEdge, 0, 1, 1, () => oakGarland(room))
  if (own && rank >= 7) arch(room)
  if ((!own && trim === 'lake') || (own && rank >= 8)) canopy(room, trim)
  if (own && rank >= 4)
    for (const x of [408, 1434]) lantern(room, x, 86, 0.56, trim === 'lake' ? '#088cbf' : '#fc6c14')
  if (own && rank >= 3) flowerBoxes(room)
  b.c.save()
  b.c.filter = 'blur(1.45px)'
  b.c.drawImage(inside, 0, 0)
  b.c.restore()
  if (cloth !== 'forest') wovenMat(b, cloth)
  if (own && rank >= 9) counterFinish(b, cloth)
  return scene
})
export function scenery(board: HTMLElement, shop: Shop, rank: number, look: ShopLook = {}) {
  if (shop === 'forest') return
  const own = shop === 'own'
  const variant: Look = {
    view: own ? (look.view ?? shop) : shop,
    trim: own ? (look.trim ?? shop) : shop,
    cloth: own ? (look.cloth ?? shop) : shop,
    rank: own ? rank : 0,
    own,
  }
  const layer = canvas(1843, 853)
  layer.className = 'sb-landscape'
  layer.setAttribute('aria-hidden', 'true')
  layer.getContext('2d')!.drawImage(wallpaper(JSON.stringify(variant)), 0, 0)
  board.querySelector('.sb-light')!.before(layer)
  if (own && rank >= 2) {
    const badge = canvas(1843, 286)
    badge.className = 'sb-landscape sb-insignia'
    badge.setAttribute('aria-hidden', 'true')
    board.querySelector('.sb-light')!.after(badge)
    const paintBadge = () => {
      const ratio = Math.max(
        0.56,
        Math.min(1.13, (board.clientWidth * 853) / Math.max(1, board.clientHeight) / 1843),
      )
      const b = new Brush(badge.getContext('2d')!)
      b.c.clearRect(0, 0, badge.width, badge.height)
      if (rank >= 5) samples(b, ratio, rank >= 6)
      nameplate(b, look.sign ?? '', ratio)
      if (rank >= 10) medallion(b, ratio)
    }
    paintBadge()
    return paintBadge
  }
}
