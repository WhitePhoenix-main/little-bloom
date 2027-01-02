import type { Bouquet } from '../bouquet'
import { groomPortrait } from '../shopFriends'
import { paintBouquet } from './arrangement'
import { Brush, cached, canvas, stamp, random, tau, mix, shade } from './brush'
import { fitArt } from './draw'
import { archBridge, bush, growTree, plank, rail, shadow } from './grove'
import { cottage } from './cottage'
import { head, leaf } from './petals'
import { bow, ribbons } from './trimmings'

export type Chapter = 1 | 2 | 3
type Rng = () => number
const bloom = ['daisy.white', 'tulip.pink', 'daisy.yellow', 'lavender.violet', 'daisy.coral']
const cherry = ['camellia.red', 'peony.pink', 'chrysanthemum.yellow', 'daisy.white', 'peony.pink']
const lake = ['lily.white', 'iris.violet', 'forgetmenot.blue', 'lily.peach', 'iris.pink']
const flower = cached(18, (id) => stamp(174, (b) => head(b, id, 50, 50, 96, -11, true)))
function bud(b: Brush, id: string, x: number, y: number, d: number, a = 0) {
  b.within(x, y, a, 1, 1, () => b.c.drawImage(flower(id), -d / 2, -d / 2, d, d))
}
function halo(b: Brush, x: number, y: number, d: number, tint: string) {
  b.oval(x, y, d, d, b.radial(x, y, d, tint + 'c1', tint + '52', tint + '00'))
}
function rays(b: Brush, x: number, y: number, lit: boolean) {
  const c = b.c
  c.save()
  c.globalCompositeOperation = 'screen'
  for (let i = 0; i < 17; i++)
    b.within(x, y, (i * 360) / 17, 1, 1, () => {
      const w = i % 2 ? 124 : 32
      b.path(
        `M-3 0L${-w} 866H${w}L3 0Z`,
        b.linear(0, 0, 0, 866, lit ? '#fff5896b' : '#fdb44b44', '#fbe57400'),
      )
    })
  c.restore()
}
function sky(b: Brush, id: Chapter, k: Rng) {
  const night = id === 2
  const colors = night
    ? ['#221143', '#513378', '#ce5d88', '#ffba7d']
    : id === 1
      ? ['#51b5f2', '#76e0f9', '#fbffd8', '#ffe893']
      : ['#63bae9', '#93eeff', '#ffdb95', '#fca762']
  b.c.fillStyle = b.linear(0, 0, 0, 481, ...colors)
  b.c.fillRect(-360, 0, 2520, 900)
  const x = night ? 1258 : 655,
    y = night ? 170 : 174,
    r = night ? 76 : 98
  if (night) {
    for (let i = 0; i < 170; i++) {
      const px = -300 + k() * 2450,
        py = k() * 347
      if (i % 11 === 0) b.spark(px, py, 4 + k() * 6)
      else b.oval(px, py, 1.3, 1.3, '#fffae7ad')
    }
  }
  halo(b, x, y, 354, night ? '#ffca99' : '#fff79a')
  if (!night) rays(b, x, y, true)
  b.oval(x, y, r, r, b.linear(x, y - r, x, y + r, '#fffef3', '#fff6a6'))
  for (let i = 0; i < 24; i++) {
    const left = -344 + k() * 2500,
      top = 80 + k() * 234
    for (let j = 0; j < 4; j++)
      b.oval(
        left + k() * 133,
        top + k() * 15,
        25 + k() * 57,
        4 + k() * 15,
        night ? '#ffcad425' : '#fffffc59',
        undefined,
        1,
        -4,
      )
  }
  for (let layer = 0; layer < 3; layer++) {
    const tint = night ? ['#7c527c', '#3e3a73', '#163654'][layer] : ['#73bec6', '#62ac89', '#3d9859'][layer]
    const base = 366 + layer * 52
    const path = new Path2D()
    path.moveTo(-364, base)
    for (let i = 0; i < 14; i++) {
      const x = -364 + i * 190
      path.quadraticCurveTo(x + 89, base - 90 - k() * 182, x + 190, base - k() * 65)
    }
    path.lineTo(2164, 568)
    path.lineTo(-364, 568)
    path.closePath()
    b.path(path, b.linear(0, base - 160, 0, base + 50, tint, mix(tint, night ? '#bea7ea' : '#fff2ad', 0.61)))
  }
}
function water(b: Brush, k: Rng) {
  const top = 431
  b.c.fillStyle = b.linear(0, top, 0, 900, '#db889b', '#7165a3', '#305298', '#153866', '#10244d')
  b.c.fillRect(-360, top, 2520, 900 - top)
  for (let j = 0; j < 21; j++) {
    const x = -314 + k() * 2430
    const radius = 60 + k() * 87
    const tint = j % 2 ? '#b990fc' : '#e79bc7'
    b.oval(x, 441, radius, 257, b.radial(x, 430, 210, tint + '34', tint + '00'))
  }
  for (let j = 0; j < 650; j++) {
    const f = k(),
      x = -350 + k() * 2500,
      y = top + Math.pow(f, 1.64) * 449
    const w = k() * 12 + 8 + 32 * f
    b.oval(x, y, w, 0.47 + f * 2.35, j % 3 ? '#ffefdf38' : '#12255259', undefined, 0.3, (k() - 0.5) * 6)
  }
  for (const x of [271, 637, 928, 1258, 1531, 1847]) {
    for (let j = 0; j < 53; j++) {
      const px = x + (k() - 0.5) * (39 + j * 1.89)
      const py = 439 + j * (2.5 + k() * 4.6)
      b.oval(px, py, 4 + k() * 16, j % 2 ? 1.57 : 2.13, j % 2 ? '#fee6848c' : '#ffb05a80')
    }
  }
}
function grass(b: Brush, k: Rng) {
  b.c.fillStyle = b.linear(0, 423, 0, 900, '#e1eb5b', '#9bbe31', '#578a17', '#164e2d')
  b.c.fillRect(-360, 423, 2520, 477)
  b.path(
    'M845 421Q1031 486 800 566C609 650 692 786 490 920L1429 914Q1048 677 1082 600Q1150 492 928 422Z',
    b.linear(0, 450, 0, 900, '#ffefa6', '#f3be7b', '#9b5219'),
  )
  for (let j = 0; j < 1290; j++) {
    const x = -310 + k() * 2460,
      y = 429 + k() * 466
    if (Math.abs(x - 890) < (y - 420) * 0.61) continue
    b.oval(
      x,
      y,
      1 + k() * 9,
      0.51 + k() * 2.2,
      j % 2 ? '#ffe67968' : '#21532355',
      undefined,
      1,
      k() * 47 - 24,
    )
  }
  for (let j = 0; j < 55; j++) {
    const x = 60 + k() * 1700,
      y = 427 + k() * 167
    if (j % 3 === 0) bud(b, 'daisy.white', x, y, 9 + k() * 13, k() * 45)
    else b.oval(x, y, 3.8, 2.4, '#ffed97')
  }
}
function scenery(b: Brush, id: Chapter) {
  const night = id === 2
  const k = random(id * 73413)
  sky(b, id, k)
  if (night) water(b, k)
  else grass(b, k)
  for (let i = 0; i < 28; i++) {
    const x = -406 + i * 98
    if (night && x > 189 && x < 1611) continue
    growTree(b, x, 450 - k() * 37, 156 + k() * 123, night ? 5 : i % 6)
    bush(b, x, 466, 123 + k() * 58, i % 3)
  }
  if (night) {
    for (const [x, y, d] of [
      [342, 256, 207],
      [1434, 206, 259],
      [1289, 318, 140],
    ])
      b.c.drawImage(cottage('east'), x, y, d, d)
    archBridge(b, 887, 427, 528, -2, true)
    b.c.fillStyle = b.linear(0, 0, 0, 577, '#34257708', '#171b586e')
    b.c.fillRect(-360, 0, 2520, 580)
  } else if (id === 1) {
    b.c.drawImage(cottage('forest'), 322, 216, 278, 278)
    b.within(127, 496, 0, 0.98, 1.13, () => rail(b, 0, 0, 1565))
  } else {
    b.c.drawImage(cottage('manor:6'), 355, 69, 443, 443)
    b.c.drawImage(cottage('own:1'), 961, 71, 474, 474)
    b.within(60, 519, 0, 1.34, 1.42, () => rail(b, 0, 0, 1231))
  }
  for (const s of [-1, 1]) {
    const x = s === -1 ? 229 : 1571
    growTree(b, x + s * 238, 590, 902, night || id === 3 ? 3 : 2)
    growTree(b, x, 545, 636, night ? 3 : 0)
    growTree(b, x + s * 136, 525, 603, id === 1 ? 4 : 3)
    for (let j = 0; j < 6; j++)
      bush(b, x + (j - 2.8) * 87, 576 + k() * 46, 239 + k() * 110, night ? 5 : j % 3)
  }
  if (night) {
    b.c.fillStyle = b.linear(0, 0, 0, 820, '#3b0e5638', '#31155673', '#24125200')
    b.c.fillRect(-360, 0, 2520, 900)
  } else {
    halo(b, 629, 133, 362, '#fff8b1')
  }
}

function drape(b: Brush, x: number, y: number, d: number, h: number, tint: string, pearl = true) {
  b.within(x, y, 0, d / 100, h / 100, () => {
    const border = shade(tint, 0.52)
    b.shadow(1.7, 2.4, 0.51)
    b.path(
      'M0 0Q48 81 100 0Q97 92 50 99Q4 89 0 0',
      b.linear(0, 0, 0, 99, border, tint, '#fff6f1', shade(tint, 0.13), tint, '#fffdfa', shade(tint, 0.24)),
      border,
      0.36,
    )
    b.shadow()
    for (let j = 0; j < 4; j++)
      b.stroke(`M3 9Q48 ${98 + j * 25} 97 9`, j % 2 ? '#ffffffa6' : border + '65', 1.6)
    if (pearl)
      for (let i = 0; i < 20; i++) {
        const a = (i / 19) * Math.PI
        const left = 50 - 48 * Math.cos(a),
          top = 10 + 93 * Math.sin(a)
        b.oval(
          left,
          top,
          1.22,
          2.4,
          b.linear(left, top - 2, left, top + 3, '#fffef9', '#fff1b7', '#ce781a'),
          border,
          0.16,
        )
      }
  })
}
const frond = cached(1, () => stamp(96, (b) => leaf(b, 50, 98, 0, 93, 28)))
function garland(b: Brush, k: Rng, x: number, y: number, d: number, ids: string[], n = 5) {
  b.oval(x, y, d * 0.47, d * 0.35, b.radial(x, y - d * 0.22, d * 0.51, '#abd71e', '#3d7c09', '#224413'))
  const leaves = frond('green')
  for (let i = 0; i < n * 2; i++) {
    const t = (i * tau) / (n * 2) + k() * 0.4
    b.within(x + Math.cos(t) * d * 0.15, y + Math.sin(t) * d * 0.13, (t * 360) / tau + 90, d, d, () =>
      b.c.drawImage(leaves, -0.23, -0.33 - k() * 0.19, 0.46, 0.54),
    )
  }
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / (n - 1) + k() * 0.27
    const r = i === n - 1 ? 0 : d * 0.35
    bud(
      b,
      ids[Math.floor(k() * ids.length)],
      x + Math.cos(a) * r,
      y + Math.sin(a) * r * 0.63,
      d * (r ? 0.43 + k() * 0.23 : 0.72),
      k() * 116,
    )
  }
}
function tiara() {
  const c = canvas(460, 220)
  const b = new Brush(c.getContext('2d')!)
  const k = random(51)
  b.c.scale(2, 2)
  b.stroke('M10 85Q101 -27 223 73', '#6b7b17', 7)
  for (let j = -4; j <= 4; j++) {
    const x = 115 + j * 23,
      y = 33 + 2.25 * j * j
    for (let i = 0; i < 2; i++) leaf(b, x, y, (i ? 44 : -44) + j * 12, 32 + k() * 14, 8)
    bud(b, j % 2 ? 'daisy.white' : 'tulip.pink', x, y, j === 0 ? 55 : 42, j * 14)
    b.oval(x, y + 15, 3.8, 3.8, b.radial(x - 1, y + 13, 5, '#fffdee', '#fffed0', '#c58430'))
  }
  b.spark(134, 22, 12)
  return c
}
function wedding(b: Brush, k: Rng) {
  const satin = ['#ca814d', '#fff8ef', '#fff8fe', '#ddb7b7', '#fffaff', '#e9c494', '#be6335']
  const gold = ['#ac4518', '#ffac30', '#fff897', '#ffc735', '#a34a10']
  const petals = ['peony.pink', 'daisy.white', 'tulip.pink', 'daisy.pink', 'peony.white']
  shadow(b, 918, 615, 516, 132)
  for (const x of [560, 1240]) {
    b.shadow(18, 9, 0.44)
    b.path(`M${x - 31} 374h62l7 261h-76Z`, b.linear(x - 39, 0, x + 39, 0, ...satin), '#84440e', 2.2)
    b.shadow()
    for (const y of [374, 391, 580, 600, 616])
      b.oval(x, y, y % 2 ? 54 : 47, 15, b.linear(x - 52, y - 5, x + 52, y + 4, ...gold), '#974017', 1.7)
  }
  const ring = 'M559 385C561 103 1239 103 1241 385'
  b.shadow(19, 13, 0.44)
  b.stroke(ring, '#7c3c0d', 76)
  b.shadow()
  b.stroke(ring, b.linear(536, 170, 1264, 400, ...gold), 71)
  b.stroke(ring, b.linear(536, 170, 1264, 400, ...satin), 52)
  b.stroke(ring, '#ffffe9', 7)
  for (const s of [-1, 1])
    b.within(900, 0, 0, s, 1, () => {
      b.path(
        'M312 403C342 543 209 565 214 642Q265 613 286 646C252 568 363 548 364 413Z',
        b.linear(243, 529, 354, 581, ...satin),
        '#fff4c4',
        2.2,
      )
      const v = 'M297 390C281 329 179 226 0 181Q90 245 163 298Q222 365 318 405Z'
      b.shadow(8, 9, 0.51)
      b.path(v, b.linear(190, 243, 125, 335, ...satin), '#dd926d', 2)
      b.shadow()
      b.stroke('M314 397C222 371 113 254 9 189', '#fff9d1', 4.6)
      for (let j = 0; j < 9; j++) {
        const t = (j + 0.45) / 9
        const phi = (t * Math.PI) / 2
        const x = 343 * Math.sin(phi),
          y = 386 - 217 * Math.cos(phi)
        garland(b, k, x, y, 66 + k() * 51, petals, 5)
        if (j % 2 === 0) bud(b, 'daisy.white', x - 24, y - 31, 37 + k() * 15, j * 21)
      }
      b.within(342, 399, -11, 2.7, 2.82, () => bow(b, ribbons.pink))
      bud(b, 'daisy.white', 342, 399, 48, -7)
      for (let i = 1; i <= 5; i++) {
        const y = 438 + i * 25
        leaf(b, 343, y, k() * 66 + 122, 38 + k() * 15, 13)
        bud(b, i % 2 ? 'daisy.pink' : 'peony.white', 341 + Math.sin(i * 1.52) * 24, y, 36, i * 20)
      }
      garland(b, k, 366, 603, 168, petals, 7)
    })
  garland(b, k, 900, 175, 134, ['peony.pink', 'daisy.white', 'daisy.pink'], 7)
  b.within(900, 182, 0, 2.9, 2.5, () => bow(b, ribbons.gold))
  bud(b, 'peony.pink', 900, 180, 67, 0)
  // Backlit tulle behind the bride.
  const veil = b.path(
    'M783 334C669 337 677 471 596 535Q562 595 594 617Q634 664 684 623Q740 661 774 619Q819 678 914 609Q972 511 829 353Z',
    b.linear(613, 557, 710, 585, '#fff4e586', '#fff8ecd3', '#fff9f966', '#fff8eacf'),
    '#fff7dd',
    5,
  )
  b.clip(veil, () => {
    for (let i = 0; i < 16; i++)
      b.stroke(`M784 329Q${571 + i * 22} 520 ${548 + i * 27} 648`, '#fffcee51', 6 + (i % 3))
    for (let j = 0; j < 82; j++) b.oval(565 + k() * 314, 350 + k() * 295, 2.9, 2.3, '#fffbe6ac')
  })
  for (const x of [338, 477, 1314, 1478]) shadow(b, x, 672, 156, 71)
  halo(b, 877, 338, 303, '#fff4b1')
}
function banquet(b: Brush, k: Rng) {
  const front = 'M598 605Q902 613 1204 605L1233 819H562Z'
  const table = b.path(
    front,
    b.linear(610, 589, 1201, 741, '#eed0b1', '#fff7f1', '#f5d6b3', '#faf6ef', '#fbc0ae'),
    '#ad6128',
    3,
  )
  b.clip(table, () => {
    for (let i = 0; i < 20; i++) {
      b.within(586 + i * 32, 599, (10 - i) * 0.8, 1, 1, () => {
        b.path(
          'M0 0Q18 86 31 204L0 216Q5 132 0 0',
          b.linear(0, 10, 31, 9, '#89512a4d', '#fff6c106', '#fffce897'),
        )
      })
    }
  })
  b.oval(901, 605, 303, 18, b.linear(901, 588, 901, 624, '#f9d9a8', '#fffde8', '#fbe4d9'), '#f7b487', 2.4)
  for (const x of [600, 900]) drape(b, x, 616, 300, 78, '#fc93ae')
  for (const x of [639, 1161]) {
    garland(b, k, x, 625, 109, ['daisy.white', 'peony.pink', 'tulip.pink'], 6)
    b.within(x, 649, 6, 1.95, 1.98, () => bow(b, ribbons.gold))
  }
  for (let j = 0; j < 6; j++) {
    const x = 689 + j * 81
    bud(b, j % 2 ? 'daisy.white' : 'peony.pink', x, 616, 34 + k() * 20, j * 21)
  }
}
function lantern(b: Brush, x: number, y: number, d: number, tilt: number, featured = false) {
  const metals = ['#aa4609', '#ff9d14', '#fffa87', '#ffb416', '#9e3309']
  halo(b, x, y, d * 1.52, '#ffb930')
  b.within(x, y, tilt, d / 60, d / 60, () => {
    b.stroke('M-8 -32Q0 -49 8 -32', '#ffc150', 1.26)
    b.path(
      'M-2 37Q-4 44 -6 54Q0 56 6 54Q3 45 3 37Z',
      b.linear(-6, 44, 6, 44, '#9b1300', '#ff531c', '#eb2a11', '#810702'),
    )
    for (let j = 0; j < 5; j++)
      b.stroke(`M${j - 2} 38L${j * 2 - 4} 53`, j % 2 ? '#ff8e2873' : '#ffaf4679', 0.71)
    b.oval(0, 37, 3.8, 4.2, b.radial(-2, 35, 6, '#ffff74', '#ffa92f', '#922305'))
    const lamp = b.path(
      'M-13 -31C-34 -21 -34 22 -13 31Q0 35 13 31C34 22 34 -21 13 -31Q0 -34 -13 -31',
      b.radial(-5, -1, 36, '#fffcad', '#ffdc5d', '#ff8709', '#f83813', '#c60d09'),
      '#f8aa36',
      1.2,
    )
    b.clip(lamp, () => {
      for (let j = -5; j <= 5; j++) {
        b.stroke(`M-37 ${5 * j}q37 1.8 74 0`, '#9a120579', 0.84)
        b.stroke(`M-37 ${5 * j + 1}q37 1.8 74 0`, '#ffffdb6a', 0.52)
      }
      for (const side of [-1, 1]) {
        const x = side * 16
        b.stroke(`M${x} -31q${side * 12} 30 0 62`, '#fffebe63', 0.67)
      }
      b.stroke('M-32 -19Q-20 -19 0 -21T32 -19M-32 19Q-20 19 0 21T32 19', '#f9c02a', 1.3)
      b.oval(-8, -3, 14, 18, b.radial(-8, -3, 17, '#ffffb9d1', '#fffaa000'))
    })
    for (const at of [-33, 29]) {
      b.path(`M-13 ${at}h26l2 5q-15 2 -30 0Z`, b.linear(-15, 0, 15, 0, ...metals), '#871f09', 0.65)
      b.stroke(`M-14 ${at}h28`, '#92240c', 2)
    }
    if (featured) {
      bud(b, 'lily.white', 0, -2, 32, 14)
      bud(b, 'iris.violet', 8, 3, 23, -25)
      bud(b, 'forgetmenot.blue', -7, 5, 17, 28)
    }
  })
}
function cherryTwigs(b: Brush, k: Rng) {
  for (const side of [-1, 1])
    b.within(900, 0, 0, side, 1, () => {
      for (let j = 0; j < 3; j++)
        b.within(490 + j * 104, -75 + j * 84, -4 + j * 9, 1, 1, () => {
          const branch = 'M490 -107Q313 17 232 38Q69 62 34 134'
          b.stroke(branch, '#602632', 27)
          b.stroke(branch, '#b55931', 9)
          b.stroke(
            'M242 29Q176 48 137 124Q85 175 11 168M185 54Q199 112 157 170M474 -82Q303 111 289 156',
            '#69313a',
            7.2,
          )
          for (let i = 0; i < 46; i++) {
            const x = k() * 451
            const y = 154 - x * 0.41 + Math.sin(x * 0.061) * 27 + (k() - 0.53) * 117
            const d = 23 + k() * 51
            const col = i % 3 ? '#fb93a1' : '#ffd7ce'
            b.oval(x, y, d * 0.39, d * 0.34, b.radial(x, y - d * 0.17, d * 0.55, col, '#d64676', '#8f2249'))
            bud(
              b,
              i % 4 === 0 ? 'camellia.pink' : i % 4 === 1 ? 'peony.pink' : 'daisy.pink',
              x,
              y - 6,
              d,
              k() * 81,
            )
          }
        })
    })
}
function pier(b: Brush, x: number, y: number, side: number) {
  b.within(x, y, 0, side, 1, () => {
    b.oval(4, 51, 394, 48, b.radial(4, 42, 323, '#251637e5', '#241a2d00'))
    for (let i = -1; i < 3; i++) {
      plank(b, i * 117, -8, 37, 95, '#ab5020', 6)
      b.oval(i * 117 + 18, 79, 49, 6, '#fee49746')
    }
    for (let j = 0; j < 4; j++)
      plank(b, -98 - j * 6, j * 15 - 42, 432 + j * 21, 21, j % 2 ? '#e98d38' : '#bf682c', 6)
    plank(b, -117, 20, 538, 23, '#472237', 7)
    plank(b, -117, 16, 543, 12, '#ffc460', 7)
    for (const x of [-95, 107, 222]) {
      plank(b, x - 18, -18, 36, 78, '#944627', 4)
      b.oval(x, -15, 21, 6, '#ffc262', '#602516', 2)
      for (let j = 0; j < 2; j++) plank(b, x - 24, j * 8 + 9, 48, 9, '#ffbd4c')
    }
    for (const u of [135, 270]) {
      plank(b, u, -140, 23, 152, '#ae2912')
      plank(b, u - 10, -155, 43, 21, '#c78816')
      lantern(b, u + 12, -215, u === 135 ? 87 : 78, -3)
    }
    shadow(b, 17, -4, 128, 29)
  })
}
function twilight(b: Brush, k: Rng) {
  cherryTwigs(b, k)
  const cord = 'M-366 -77C56 218 344 -70 900 147C1375 -60 1718 230 2166 -88'
  b.stroke(cord, '#5d2435', 6)
  b.stroke(cord, '#f99e40', 2)
  for (let i = -7; i <= 7; i++) {
    const x = 900 + i * 131
    const y = i === 0 ? 241 : 110 + k() * 96
    const d = i === 0 ? 126 : Math.abs(i) === 1 ? 73 : 104 + k() * 34
    b.stroke(`M${x} -20v${y + 18}`, '#471528', 4)
    b.stroke(`M${x + 1} -20v${y + 16}`, '#e38939', 1.6)
    lantern(b, x, y, d, Math.sin(i * 3.53) * 9, !i)
  }
  for (let i = 0; i < 9; i++) {
    const x = 900 + (i % 2 ? -1 : 1) * (203 + k() * 265),
      y = 289 + k() * 127
    lantern(b, x, y, 12 + k() * 22, (k() - 0.5) * 21)
  }
  for (const side of [-1, 1]) {
    pier(b, 900 + side * 492, 676, side)
    for (let j = 0; j < 5; j++)
      garland(b, k, 900 + side * (679 + j * 97), 676 + k() * 42, 156 + k() * 55, lake, 7)
  }
  shadow(b, 913, 701, 475, 48, 0.94)
  b.oval(904, 698, 437, 59, b.radial(899, 690, 414, '#fb914155', '#fc891600'))
  for (let i = 0; i < 31; i++) {
    const x = 545 + k() * 691,
      y = 699 + k() * 25
    b.oval(x, y, 14 + k() * 39, 1.3 + k() * 2.9, '#ffd1656c')
  }
}
function boat() {
  const c = canvas(1762, 400)
  const b = new Brush(c.getContext('2d')!)
  const k = random(320)
  b.c.scale(2, 2)
  b.c.translate(440, 0)
  const gold = ['#fff5b0', '#ffdb52', '#ff9814', '#922409']
  const hull = 'M-399 42Q-322 81 -13 80Q319 82 398 42Q370 152 232 181Q36 200 -230 181Q-364 151 -399 42'
  b.shadow(8, 4, 0.63)
  b.path(
    hull,
    b.linear(0, 79, 0, 191, '#551020', '#b6141b', '#fb382a', '#9a1519', '#74132a', '#411329'),
    '#4b2033',
    4,
  )
  b.shadow()
  for (const h of [103, 139, 159])
    b.stroke(
      `M-363 ${h - 48}Q-12 ${h + 57} 363 ${h - 48}`,
      b.linear(-348, 0, 358, 0, '#bc4a11', '#fff881', '#ff9211', '#ffea7e', '#c75010'),
      h === 139 ? 11 : 3,
    )
  for (const sign of [-1, 1])
    b.within(0, 0, 0, sign, 1, () => {
      b.path(
        'M0 65Q282 65 370 39Q410 25 392 12C417 -4 443 19 421 49Q405 72 351 84Q219 102 0 95Z',
        b.linear(0, 32, 0, 94, '#ff4a24', '#ae2016', '#72132a', '#e43628', '#a21c15'),
        '#4b1117',
        4,
      )
      b.stroke('M0 66Q292 71 370 39Q413 20 392 15', b.linear(0, 12, 0, 75, ...gold), 11)
      b.stroke('M0 93Q349 103 401 59Q439 32 412 19Q400 28 415 29', '#ffd964', 5.7)
      for (let i = 1; i < 8; i++) {
        const x = 28 + 38 * i,
          y = 119 - i * i * 0.41
        b.stroke(`M${x - 13} ${y}q19 29 38 0q-19 6 -19 -15q-2 23 -19 15`, '#f7a43c', 3)
        b.oval(x + 6, y - 3, 3, 7, '#fff5b0')
      }
      garland(b, k, 335, 69, 105, lake, 6)
      garland(b, k, 264, 83, 78, lake, 5)
    })
  return c
}
function lilies(b: Brush, k: Rng) {
  for (const side of [-1, 1])
    for (let i = 0; i < 12; i++) {
      const x = 900 + side * (417 + i * 75),
        y = 757 + k() * 115
      const d = 77 + k() * 36
      b.oval(x, y + 21, d * 1.03, d * 0.29, '#1714389a')
      b.oval(x, y + 25, d * 1.1, d * 0.32, '#172a441c', '#86e6f480', 2)
      b.oval(x, y, d, d * 0.33, b.radial(x - 16, y - 7, d, '#58cc61', '#27694d', '#134b44'), '#afe78f', 1.4)
      bud(b, i % 3 ? 'lily.lilac' : 'lily.white', x, y - 12, d, k() * 24 - 12)
    }
}
function pennants(b: Brush, k: Rng, x0: number, y0: number, x1: number, y1: number, h: number, n: number) {
  const colors = ['#fd5050', '#ffc720', '#31c6a9', '#e555ac', '#67bf21', '#ff730b']
  b.stroke(`M${x0} ${y0}Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + h * 2} ${x1} ${y1}`, '#9b480e', 5)
  const w = ((x1 - x0) * 0.43) / n
  for (let j = 0; j < n; j++) {
    const f = (j + 0.5) / n
    const x = x0 + (x1 - x0) * f
    const y = y0 + (y1 - y0) * f + 4 * h * f * (1 - f)
    const a = (Math.atan((y1 - y0 + 4 * h * (1 - 2 * f)) / (x1 - x0)) * 360) / tau
    b.within(x, y, a, w, w * (1 + k() * 0.23), () => {
      const color = colors[j % colors.length]
      b.shadow(0.2, 0.2, 0.39)
      b.path(
        'M-1 0Q-.85 1.21 -.03 2.45Q.68 1.73 1 0Z',
        b.linear(-1, 1, 1, 1, color, mix(color, '#ffecdb', 0.46), color, shade(color, 0.24)),
        shade(color, 0.52),
        0.052,
      )
      b.shadow()
      b.stroke('M-.93 .16L.9 .16M-.87 .37Q-.44 1.46 -.04 2.07Q.48 1.48 .8 .38', '#fff8c6aa', 0.077)
    })
  }
}
function inaugural(b: Brush, k: Rng) {
  const gold = ['#ac4e05', '#ffdc5d', '#fff8b6', '#ffa014', '#ac3b06']
  const blue = ['#104369', '#37e1da', '#008799', '#13bdc0', '#005984']
  pennants(b, k, -366, 16, 648, -47, 160, 17)
  pennants(b, k, 1141, -54, 2178, -15, 167, 17)
  for (const side of [-1, 1])
    b.within(900, 0, 0, side, 1, () => {
      for (let j = 0; j < 3; j++) {
        const [x, y] = [
          [285, 438],
          [468, 411],
          [586, 480],
        ][j]
        b.within(x, y, j * 4 - 5, 1.67, 1.68, () => bow(b, j === 2 ? ribbons.gold : ribbons.red))
        garland(b, k, 498 + j * 90, 549 - k() * 48, 153 + k() * 33, cherry, 7)
      }
      for (let i = 1; i < 5; i++) {
        const x = 567 + k() * 271,
          y = 122 + k() * 210
        const color = ['#f81646', '#00cdb8', '#ffd32d', '#eb6492'][i - 1]
        b.stroke(`M${x} ${y}Q${x - 34} ${y + 72} 638 543`, '#ffe9b9', 2.4)
        b.shadow(17, 9, 0.35)
        b.path(`M${x - 4} ${y + 51}l-9 12h25l-8 -12Z`, color)
        b.oval(
          x,
          y,
          48,
          57,
          b.radial(x - 16, y - 25, 83, '#fff6ee', mix(color, '#ffffbc', 0.48), color, shade(color, 0.29)),
          shade(color, 0.3),
          1.2,
          i * 11 - 21,
        )
        b.shadow()
        b.oval(x - 19, y - 27, 12, 5, '#fffdeede', undefined, 1, -45)
      }
    })
  shadow(b, 918, 694, 435, 118, 0.86)
  for (const x of [342, 477, 603, 1198, 1332, 1473]) shadow(b, x, 665, 132, 52)
  for (const shade of ['#ffffd3', '#ffe123']) halo(b, 900, 352, shade === '#ffe123' ? 269 : 369, shade)
  rays(b, 901, 425, true)
  const stack = 'M693 577Q899 600 1107 577L1126 726Q887 773 674 726Z'
  b.shadow(18, 19, 0.49)
  const shadeBand = b.path(stack, b.linear(677, 612, 1124, 612, ...blue), '#3d220f', 3)
  b.shadow()
  b.clip(shadeBand, () => {
    for (let j = 0; j < 24; j++) {
      const x = 673 + j * 20
      b.path(`M${x} 555l-6 209h15Z`, b.linear(x - 6, 660, x + 8, 661, '#fffecc41', '#06336739', '#02315379'))
    }
  })
  for (const y of [689, 705]) {
    b.stroke(`M677 ${y}Q900 ${y + 33} 1121 ${y}`, '#944111', 13)
    b.stroke(`M677 ${y}Q900 ${y + 33} 1121 ${y}`, b.linear(677, 655, 1121, 655, ...gold), 10)
  }
  b.oval(900, 580, 228, 48, b.linear(672, 580, 1128, 580, ...gold), '#9d450c', 2)
  b.oval(
    900,
    569,
    228,
    47,
    b.linear(900, 524, 900, 621, '#ffb110', '#fff3ae', '#ffe694', '#ffad0e'),
    '#bd5e04',
    2,
  )
  b.oval(900, 568, 197, 36, b.linear(900, 535, 900, 604, ...blue), '#e79d17', 4.4)
  b.oval(900, 568, 137, 24, b.radial(900, 570, 135, '#072534ca', '#00202716'))
  for (const side of [-1, 1]) {
    const x = 900 + side * 196
    garland(b, k, x, 574, 109, bloom, 6)
    b.within(x, 598, side * -17, 2, 2, () => bow(b, ribbons.gold))
    bud(b, 'camellia.red', x, 593, 39, -6)
  }
}
const layers = cached(5, (key) => {
  const [chapter, part] = key.split(':')
  if (part === 'couple') return stamp(584, groomPortrait)
  if (part === 'crown') return tiara()
  if (part === 'boat') return boat()
  const c = canvas(2520, 900)
  const b = new Brush(c.getContext('2d')!)
  b.c.translate(360, 0)
  const scene = Number(chapter) as Chapter
  const k = random(12471 * scene)
  if (part === 'ground') {
    scenery(b, scene)
    if (scene === 1) wedding(b, k)
    if (scene === 2) twilight(b, k)
    if (scene === 3) inaugural(b, k)
  } else if (part === 'front') {
    if (scene === 1) banquet(b, k)
    if (scene === 2) lilies(b, k)
    if (scene !== 2) {
      for (const side of [-1, 1])
        b.within(900, scene === 1 ? 676 : 660, 0, side, 1, () => {
          const edge = scene === 1 ? 308 : 216
          b.shadow(8, 7, 0.6)
          plank(b, edge + 8, 8, 476, 62, '#9b480d', 6)
          b.shadow()
          plank(b, edge, 0, 490, 28, '#ed9332', 11)
          plank(b, edge, 2, 490, 7, '#ffec91', 5)
          drape(b, edge + 6, 10, 226, 54, scene === 1 ? '#faa2ba' : '#0da8a7', false)
          drape(b, edge + 237, 10, 222, 54, scene === 1 ? '#faa2ba' : '#0da8a7', false)
        })
      for (const side of [-1, 1])
        for (let i = 0; i < 13; i++) {
          const x = 900 + side * (358 + i * 86)
          const y = 753 - i * 10 + k() * 46
          bush(b, x, y + 80, 227 + k() * 134, i % 3)
          garland(b, k, x, y - 28, 111 + k() * 67, scene === 1 ? bloom : cherry, 7)
        }
    }
  }
  return c
})

const hue = ['#ff7b99', '#fff1bb', '#f4bd15', '#fc7c35', '#19ccaa', '#ee4d7b']
const glow = cached(hue.length, (color) =>
  stamp(100, (b) => {
    halo(b, 50, 50, 50, color)
    b.spark(50, 50, 32)
  }),
)
const paperHeart = 'M0 10C-27 -6 -5 -20 0 -7C9 -20 25 -5 0 10'
function particles(b: Brush, index: Chapter, t: number, burst: number) {
  const k = random(index * 1425)
  const night = index === 2
  const gold = glow(hue[2])
  if (night) {
    for (let j = 0; j < 93; j++) {
      const x = -130 + k() * 2082,
        y = 152 + k() * 467
      const pulse = 0.51 + 0.48 * Math.sin(k() * tau + t * (1 + k()))
      const d = (5 + k() * 29) * pulse
      if (x < 641 || x > 1198 || y < 305)
        b.c.drawImage(
          gold,
          x + Math.sin(j + t * 0.86) * 24 - d / 2,
          y + Math.cos(j + t * 0.43) * 19 - d / 2,
          d,
          d,
        )
    }
    for (let j = 0; j < 38; j++) {
      const x = 467 + k() * 886
      const y = 692 + k() * 36
      const w = 4 + k() * 32
      const pulse = 0.55 + 0.44 * Math.sin(j + t * 3.1)
      b.oval(x + Math.sin(j + t) * 77, y, w * pulse, 1.1 + k() * 1.8, '#ffeaa766')
    }
    for (let i = 0; i < 5; i++) {
      const f = (t * 0.065 + k()) % 1
      const x = (i % 2 === 0 ? 465 : 1181) + i * 31 + Math.sin(t * 0.56 + i) * 27
      b.c.globalAlpha = Math.min(1, f * 7, (1 - f) * 7)
      lantern(b, x, 431 - f * 263, 28 - f * 13, Math.sin(t + i) * 11)
    }
    b.c.globalAlpha = 1
  } else {
    const count = index === 1 ? 73 : 90
    for (let j = 0; j < count; j++) {
      const rate = 0.4 + k() * 0.9
      const f = (k() + t * 0.119 * rate) % 1
      const x = 1876 * k() - 39 + Math.sin(t * 0.82 + j) * 93
      const y = f * 805 - 34
      const d = 0.32 + k() * 0.85
      const scale = Math.sin(t * rate * 3.6 + j)
      if (x > 647 && x < 1160 && y > 306 && y < 543) continue
      b.within(x, y, Math.cos(j + t * rate) * 121, d, d * scale, () => {
        if (index === 1)
          b.path('M-12 -3 Q-4 -14 11 -3Q9 7 0 7Q-5 5 -12 -3', j % 3 ? '#ffc9df' : '#fff4dc', '#fa6374a6', 1)
        else b.path('M-7 -4L10 -5L7 5L-9 4Z', hue[j % hue.length])
      })
    }
  }
  for (let i = 0; i < 21; i++) {
    const a = k() * tau
    const r = 0.7 + k() * 0.51
    const pulse = 4.6 + k() * 14 + Math.cos(i + t * 2.7) * 7.4
    const x = 900 + Math.cos(a) * (index === 1 ? 337 : 182) * r,
      y = (index === 1 ? 428 : 409) + Math.sin(a) * 210 * r
    if (pulse > 3 && (!night || y < 320 || y > 570)) b.spark(x, y, pulse)
  }
  if (burst >= 2.46) return
  // Two fountains start just behind the party, far enough apart for the
  // centre of the composition (especially the player's bouquet) to stay clear.
  for (const side of [-1, 1])
    for (let i = 0; i < 49; i++) {
      const age = burst - k() * 0.46
      const duration = 1.38 + k() * 0.58
      const angle = k() * tau,
        speed = 66 + k() * 209,
        d = k() * 1.2 + 0.67
      if (age < 0 || age > duration) continue
      const f = age / duration
      const vx = speed * Math.cos(angle) * 1.2,
        vy = speed * Math.sin(angle) - 271
      const x = 900 + side * 459 + vx * age
      const y = 390 + vy * age + 134 * age * age
      b.c.globalAlpha = (1 - f ** 3) * Math.min(1, age * 9)
      if (index === 1 && i % 4 === 0) {
        b.within(x, y, Math.sin(t + i) * 40, d, d, () =>
          b.path(paperHeart, i % 8 ? '#fb6283' : '#fff4dd', '#ffc63b', 0.83),
        )
      } else {
        const color = night ? hue[i % 3] : hue[i % hue.length]
        b.stroke(`M${x} ${y}l${-vx * 0.08} ${-(vy + 268 * age) * 0.08}`, color + 'd4', 2.4 * d)
        b.c.drawImage(glow(color), x - 14 * d, y - 14 * d, 28 * d, 28 * d)
      }
    }
  b.c.globalAlpha = 1
}
function animate(host: HTMLElement, index: Chapter) {
  const c = host.querySelector<HTMLCanvasElement>('.cp-sparks')!
  const context = c.getContext('2d')!
  const b = new Brush(context)
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let elapsed = 0,
    burst = 0,
    frame = 0,
    last = 0
  function render() {
    context.clearRect(-360, 0, 2520, 900)
    particles(b, index, elapsed, burst)
  }
  function size() {
    c.width = Math.min(2520, Math.round(c.clientWidth * (devicePixelRatio || 1)))
    c.height = Math.round(c.width / 2.8)
    const scale = c.width / 2520
    context.setTransform(scale, 0, 0, scale, 360 * scale, 0)
    context.lineCap = 'round'
    render()
  }
  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    if (document.hidden || host.closest('[inert]')) {
      last = now
      return
    }
    if (now - last < 30) return
    const dt = Math.min(0.07, (now - last) / 1000)
    last = now
    elapsed += dt
    burst += dt
    render()
  }
  function start() {
    cancelAnimationFrame(frame)
    if (!motion.matches) frame = requestAnimationFrame(tick)
    else {
      elapsed = 2
      burst = 3
      render()
    }
  }
  size()
  start()
  window.addEventListener('resize', size)
  motion.addEventListener('change', start)
  return {
    dispose() {
      cancelAnimationFrame(frame)
      motion.removeEventListener('change', start)
      window.removeEventListener('resize', size)
    },
    sparkle() {
      burst = motion.matches ? (burst > 0.99 ? 0.8 : 1.04) : 0
      if (motion.matches) render()
    },
  }
}
export function celebrate(host: HTMLElement, index: Chapter, flower: Bouquet) {
  fitArt(host, '[data-party-layer]', (n) => layers(index + ':' + n.dataset.partyLayer))
  fitArt(host, '[data-party-bouquet]', () => stamp(720, (b) => paintBouquet(b, flower, 'finished')))
  return animate(host, index)
}
