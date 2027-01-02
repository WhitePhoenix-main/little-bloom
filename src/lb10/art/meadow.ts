import { Brush, sheet, mix, random, tau } from './brush'
import { archBridge, bush, growTree, plank, rail, shadow } from './grove'
type Rng = () => number
const stream =
  'M1614 -50 C1452 171 1893 233 1694 387 C1316 617 1893 515 1882 676 C1843 843 2012 864 2119 863 C2197 862 2267 827 2322 862 C2463 969 2056 1198 1991 1220 C1792 1308 1748 1373 1877 1600'
const lake =
  'M2510 -90L2034 -20 Q2188 89 1984 181 C1750 286 2028 317 1822 455 Q1714 543 1786 616 C1840 685 2143 608 2222 740 C2285 813 2235 886 2302 950 Q2367 1032 2165 1096 C2089 1118 2121 1247 1998 1300 C1909 1328 1956 1467 2152 1600 H2550Z'
const brook =
  'M-50 192C267 238 597 158 449 326C383 404 90 401 242 571C395 653 89 681 67 825Q-10 1038 171 1090Q234 1180 83 1262C-115 1394 383 1363 268 1594'
const road = [
  [
    'M-100 1223Q191 897 432 1017Q663 1156 837 985T1168 757C1337 690 1487 937 1628 819Q1688 798 1741 795Q1796 794 1786 722',
    86,
  ],
  ['M1068 762Q993 662 1079 582Q1209 458 1076 342Q897 263 815 59T650 -55', 71],
  ['M1096 715Q903 813 690 694T523 480', 46],
  ['M1340 793Q1506 783 1492 616T1668 435Q1901 324 1926 158', 47],
  ['M1786 1557Q1636 1350 1666 1123Q1665 872 1285 1045Q1066 1126 963 879', 68],
  ['M1189 1544Q1362 1329 1195 1020Q1118 929 1234 861', 63],
  ['M412 938Q358 719 564 658Q704 629 827 699', 39],
  ['M496 1015Q603 1176 591 1342L534 1560', 45],
] as const
function terrain(b: Brush, k: Rng) {
  const { width: w, height: h } = b.c.canvas
  const c = b.c
  c.fillStyle = b.linear(0, 0, 0, h, '#7bc6c1', '#8bca76', '#bada56', '#c5dc52', '#8dce44', '#468e43')
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 115; i++) {
    const x = k() * w,
      y = k() * h,
      r = 60 + k() * 350
    const color = ['#f7ff6267', '#4ba43f7a', '#f7f4757d', '#3e9f5873'][i % 4]
    b.oval(x, y, r, r, b.radial(x, y, r, color, color.slice(0, 7) + '00'))
  }
  const skyline =
    'M-4 -1H2406V217Q2075 117 1974 193T1698 219Q1422 112 1274 184T970 206Q707 99 489 177T-4 186Z'
  b.path(skyline, b.linear(0, 0, 0, 245, '#61c6f5', '#c1eff8', '#ffffcc'))
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 20; j++) {
      const x = j * 139 + k() * 40,
        y = 150 + i * 51 + k() * 40,
        r = 134 + k() * 133
      b.oval(
        x,
        y,
        r,
        r * (0.42 + 0.18 * k()),
        b.linear(
          0,
          y - r * 0.6,
          0,
          y + 44,
          ['#53a5c8', '#27929d', '#61b980'][i],
          ['#84c8e2', '#85cebb', '#a6db50'][i],
        ),
      )
    }
  }
  for (let i = 0; i < 3600; i++) {
    const x = k() * w,
      y = 270 + k() * (h - 270)
    const size = k() * 4.1 + 1
    b.oval(x, y, size * 1.6, size * 0.42, k() < 0.62 ? '#ffffa04d' : '#3e851c22', undefined, 0, k() * 50 - 25)
    if (i % 3 === 0) b.stroke(`M${x} ${y}l-3 -5M${x} ${y}l1 -7M${x} ${y}l5 -4`, '#538a1245', 2)
  }
}
// Cached at a coarse scale for culling only. Full-size paths in the source
// mask still control the visible edge. Cover a full grid cell beyond the
// largest pattern radius and keep the seed stream unchanged in empty cells.
function nearPath(b: Brush, paths: ReadonlyArray<readonly [string, number]>, reach: number, solid?: string) {
  const { width: w, height: h } = b.c.canvas
  const block = 20
  const screen = sheet(Math.ceil(w / block), Math.ceil(h / block))
  const c = screen.getContext('2d', { willReadFrequently: true })!
  c.scale(1 / block, 1 / block)
  c.lineCap = c.lineJoin = 'round'
  for (const [path, size] of paths) {
    c.lineWidth = size + 2 * (reach + block)
    c.stroke(new Path2D(path))
  }
  if (solid) c.fill(new Path2D(solid))
  const cw = screen.width
  const alpha = c.getImageData(0, 0, cw, screen.height).data
  return (x: number, y: number) =>
    !!alpha[
      (Math.max(0, Math.min(cw - 1, Math.floor(x / block))) + Math.max(0, Math.floor(y / block)) * cw) * 4 + 3
    ]
}

function paths(b: Brush, k: Rng) {
  const { width: w, height: h } = b.c.canvas
  for (const [d, width] of road) {
    b.stroke(d, '#b5923a7d', width + 18)
    b.stroke(d, '#db9247', width + 7)
    b.stroke(d, '#fcce7f', width)
  }
  for (const [d, width] of road) {
    b.stroke(d, b.linear(0, 0, 0, h, '#e2af61', '#ffe3a3', '#ffd681', '#ffde93', '#db9748'), width - 2)
    b.stroke(d, '#fff6bb55', width * 0.65)
  }
  const c = b.c
  // Clipping by stroke alpha on a separate sheet keeps the mosaic inside bends.
  const mask = sheet(w, h)
  const m = mask.getContext('2d', { willReadFrequently: true })!
  m.lineCap = m.lineJoin = 'round'
  m.strokeStyle = '#ffcf88'
  for (const [d, width] of road) {
    m.lineWidth = width - 5
    m.stroke(new Path2D(d))
  }
  m.globalCompositeOperation = 'source-atop'
  const tile = new Brush(m)
  const nearRoad = nearPath(b, road, 20)
  for (let y = 0; y < h; y += 20)
    for (let x = y % 40 ? 13 : -12; x < w; x += 37) {
      const dx = x + k() * 5,
        dy = y + k() * 4,
        r = 7 + k() * 9
      const base = k() * 3 + 5,
        ry = 6 + k() * 2,
        tint = k() * 0.9,
        tilt = k() * 14 - 7
      if (!nearRoad(dx, dy)) continue
      tile.oval(dx + 1.5, dy + 2, r, base, '#fff6b8bf')
      tile.oval(dx, dy, r, ry, mix('#ffd087', '#fff0b0', tint), '#d982303d', 1.52, tilt)
    }
  c.save()
  c.globalAlpha = 0.53
  c.drawImage(mask, 0, 0)
  c.restore()
  mask.width = mask.height = 1
}
// The front rim and the water behind the supports stay visible below the
// localised sign in the overview. No second canvas or per-frame shoreline pass.
function lakePier(b: Brush) {
  for (const [x, y, scale] of [
    [2244, 795, 1],
    [1879, 863, -0.78],
  ]) {
    b.within(x, y, 0, scale, Math.abs(scale), () => {
      shadow(b, 3, 0, 40, 11)
      b.stroke('M-17 1Q3 6 36 2', '#d2fff5b0', 2)
      for (const [dx, dy] of [
        [-8, -38],
        [6, -49],
        [19, -31],
      ]) {
        b.stroke(`M0 0Q${dx * 0.81} -12 ${dx} ${dy}`, '#537727', 2.8)
        b.oval(
          dx,
          dy,
          3.8,
          10,
          b.linear(dx - 4, dy, dx + 4, dy, '#ae4721', '#ffbc42', '#8e3617'),
          '#79400e',
          1,
          dx / 2,
        )
      }
      for (const a of [-62, -37, -17, 15, 41, 67]) {
        b.within(a * 0.08, 0, a, 1, 1, () => {
          b.path(
            'M-2 0 Q-8 -17 1 -31 Q7 -11 2 0Z',
            b.linear(0, -30, 0, 0, '#dbef37', '#73ae24', '#237337'),
            '#3e751f',
            1.2,
          )
          b.stroke('M0 -3V-23', '#ebf76cbd', 1.5)
        })
      }
    })
  }
  function bollard(x: number, y: number, height: number) {
    b.within(x, y, 0, 1, 1, () => {
      const timber = b.linear(-11, 0, 11, 0, '#9d4a19', '#ffbc4c', '#d07121', '#823015')
      b.path(`M-10 0Q0 10 10 0V-${height}H-10Z`, timber, '#733817', 1.8)
      for (const dy of [8, 12]) {
        const cord = `M-11 ${dy - height}q10 6 22 0`
        b.stroke(cord, '#743513', 5)
        b.stroke(cord, '#ffdc88', 3)
      }
      b.oval(
        0,
        -height,
        11.6,
        6,
        b.linear(-4, -height - 6, 3, -height + 6, '#fff8be', '#ec9b36'),
        '#7c3711',
        1.5,
      )
      b.oval(0, -height, 6.7, 3.2, 'transparent', '#bd6a2a', 1.2)
      b.oval(0, -height, 2.2, 1.2, '#c37123')
    })
  }
  shadow(b, 2017, 851, 236, 74, 0.88)
  b.within(2010, 846, 0, 1, 1, () => {
    // Board ends and dark wet pilings sit below the walking surface.
    b.path('M-144 2H144L100 44H-90Z', b.linear(0, 4, 0, 42, '#0f535dba', '#1d785c00'))
    for (const x of [-124, -45, 45, 124]) {
      b.oval(x, 35, 29, 6.5, '#176d706f', '#b9fff688', 2)
      b.path(
        `M${x - 10} -2h20l-1 35q-8 7-18 1Z`,
        b.linear(x - 10, 0, x + 10, 1, '#763412', '#cf7731', '#823518', '#5d301c'),
        '#642610',
        1.5,
      )
      b.stroke(`M${x - 14} 33q11 9 31 1`, '#aeffed', 2)
      b.stroke(`M${x - 15} 41q9 3 19 2`, '#e1fff8b6', 1.8)
    }
    plank(b, -156, -4, 312, 17, '#a24e16', 4)
    for (let i = 0; i < 7; i++) {
      const radius = 130 + i * 4.65
      const top = -91 + i * 13
      const shade = ['#da8233', '#f1a440', '#e99536'][i % 3]
      plank(b, -radius, top, 2 * radius, 14.4, shade, 2)
      for (const side of [-1, 1]) {
        const edge = (radius - 8) * side
        b.oval(edge, top + 7, 2.1, 1.65, '#873816')
        b.stroke(`M${edge - side * 9} ${top + 5} q${-11 * side} -2 ${-27 * side} 0`, '#ffec9c94', 1.2)
      }
    }
    b.stroke('M-159 1H159', '#ffdf85', 2)
    for (const x of [-124, -45, 45, 124]) b.oval(x, 7.5, 2.7, 2.4, '#592d19', '#fabc52', 1.4)
    for (const s of [-1, 1])
      b.within(0, 0, 0, s, 1, () => {
        const cord = 'M149 -28Q172 -36 133 -78'
        b.stroke(cord, '#612d16', 6.5)
        b.stroke(cord, '#ffbd50', 4)
        b.stroke('M149 -29Q172 -37 133 -79', '#ffeeb3', 1.5)
        bollard(134, -58, 33)
        shadow(b, 144, -5, 30, 8)
        bollard(150, -2, 38)
      })
  })
}
function waterways(b: Brush, k: Rng) {
  const { width: w, height: h } = b.c.canvas
  const water = b.linear(0, 0, 0, h, '#7ceddf', '#5fe3db', '#21baca', '#32c6c3', '#2bc4c8', '#1585b2')
  const shapes = [
    [brook, 123],
    [stream, 122],
    [lake, 16],
  ] as const
  for (const [p, size] of shapes) {
    b.stroke(p, '#539b3b', size + 33)
    b.stroke(p, '#be9c50', size + 25)
    b.stroke(p, '#faf096', size + 18)
    b.stroke(p, '#c67e3d', size + 13)
    b.stroke(p, '#995327', size + 6)
    b.stroke(p, '#d7f5a8', size + 2)
    b.stroke(p, '#a4f5d6', size - 3)
    b.stroke(p, '#4ad8ca', size - 10)
    if (p === lake) b.path(p, water)
    else b.stroke(p, water, size - 19)
  }
  const m = sheet(w, h),
    g = m.getContext('2d', { willReadFrequently: true })!,
    foam = new Brush(g)
  foam.path(lake, water)
  foam.stroke(brook, water, 110)
  foam.stroke(stream, water, 110)
  g.globalCompositeOperation = 'source-atop'
  const nearWater = nearPath(b, shapes, 40, lake)
  for (let i = 0; i < 3800; i++) {
    const x = k() * w,
      y = k() * h,
      width = 5 + 32 * k()
    const color = i % 4 ? '#f1ffff94' : '#08799154'
    const height = k() * 3 + 0.6,
      angle = k() * 9 - 4,
      star = i % 8 ? 0 : 4.7 + k() * 7
    if (!nearWater(x, y)) continue
    foam.oval(x, y, width, height, color, undefined, 0, angle)
    if (star) foam.spark(x - width * 0.28, y, star)
  }
  b.c.drawImage(m, 0, 0)
  m.width = m.height = 1
  for (const [x, y] of [
    [1860, 565],
    [2140, 479],
    [2245, 650],
    [2320, 879],
    [245, 418],
    [128, 709],
    [100, 1038],
    [1982, 1222],
    [1635, 496],
  ]) {
    for (let i = 0; i < 7; i++) {
      const dx = x + k() * 63,
        dy = y + k() * 34,
        r = k() * 9 + 8
      b.oval(dx, dy + 4, r, 0.54 * r, '#036d72bb')
      b.oval(
        dx,
        dy,
        r,
        0.53 * r,
        b.linear(dx, dy - r * 0.6, dx, dy + r * 0.5, '#bcf04e', '#46a443', '#1e7a2c'),
        '#438639',
      )
      if (i === 4)
        for (let j = -2; j <= 2; j++)
          b.oval(
            dx,
            dy - 5,
            3.8,
            8,
            b.linear(dx, dy - 14, dx, dy, '#fffced', '#ff6da5'),
            undefined,
            0,
            j * 26,
          )
    }
  }
  lakePier(b)
  archBridge(b, 124, 1110, 237, -18)
  archBridge(b, 1646, 449, 225, -27, true)
  archBridge(b, 1882, 737, 217, 14)
  archBridge(b, 538, 307, 187, -27)
  archBridge(b, 1780, 1364, 206, 8)
}
const woodlots = [
  [0, 350, 380, 6],
  [2280, 200, 192, 5],
  [1414, 245, 210, 3],
  [626, 273, 132, 3],
  [849, 270, 173, 3],
  [200, 826, 135, 0],
  [463, 540, 122, 1],
  [1700, 637, 107, 0],
  [836, 1430, 56, 2],
  [46, 998, 71, 1],
  [1490, 257, 93, 3],
  [1881, 1355, 65, 1],
  [1466, 1427, 81, 1],
  [353, 1397, 209, 0],
  [906, 1460, 90, 1],
  [2124, 1369, 146, 1],
  [1937, 1445, 100, 2],
  [2361, 1163, 94, 0],
] as const
function foliage(b: Brush, k: Rng) {
  const { width: w, height: h } = b.c.canvas
  const stamps: number[][] = []
  for (let i = 0; i < 85; i++) {
    const x = (i * w) / 84,
      y = 195 + k() * 70
    stamps.push([x, y, 87 + 84 * k(), x > 585 && x < 1515 ? (i % 4 === 0 ? 3 : 1) : [0, 1, 5, 0, 5][i % 5]])
  }
  for (const [x, y, r, p] of woodlots) {
    for (let i = 0; i < Math.floor(4 + r / 22); i++) {
      const a = tau * k(),
        u = Math.sqrt(k())
      stamps.push([
        x + r * u * Math.cos(a),
        y + u * r * 0.52 * Math.sin(a),
        112 + 120 * k(),
        p === 3 ? p : [p, 1, 0, 5][i % 4],
      ])
    }
  }
  for (let i = 0; i < 38; i++) {
    const x = (i * w) / 37,
      y = h - 10 + k() * 152
    stamps.push([x, y, 222 + k() * 148, i % 4 === 2 ? 5 : i % 3])
  }
  for (const [x, y, height, index] of stamps.sort((a, b) => a[1] - b[1])) {
    growTree(b, x, y, height, index)
    if (k() < 0.67) bush(b, x + (k() - 0.5) * height * 0.7, y + 6, 53 + 48 * k(), k() < 0.22 ? 6 : 1)
  }
}
function meadows(b: Brush, k: Rng) {
  for (const [x, y] of [
    [838, 1288],
    [747, 835],
    [1460, 1094],
    [1071, 1140],
    [615, 785],
    [1347, 515],
    [950, 448],
    [521, 615],
    [1332, 602],
    [281, 938],
    [1381, 920],
    [1814, 1130],
    [1852, 1040],
    [1298, 1213],
    [1608, 774],
    [1022, 1295],
    [1514, 558],
    [2030, 1073],
  ]) {
    for (let i = 0; i < 36; i++) {
      const a = k() * tau,
        u = k() ** 0.59
      const dx = x + u * 94 * Math.cos(a),
        dy = y + u * 48 * Math.sin(a),
        r = k() * 2.2 + 1.3
      const petal = i % 6 === 1 ? '#ff8b84' : '#fffee6'
      b.oval(dx, dy + 2, r * 1.9, r, '#3c7b2193')
      b.oval(dx, dy, r * 2, r, petal)
      b.oval(dx, dy, r, r * 1.44, petal)
      b.oval(dx, dy, r * 0.8, r * 0.62, '#ffc500')
    }
  }
  for (const [x, y, len, deg] of [
    [314, 1090, 182, 12],
    [704, 752, 111, 12],
    [585, 1140, 188, -3],
    [1079, 538, 127, -8],
    [1386, 299, 151, 6],
    [1544, 356, 155, -6],
    [1829, 918, 154, 11],
    [2010, 952, 207, -5],
    [1148, 1198, 119, -3],
    [936, 660, 122, 19],
    [1464, 1216, 122, -11],
    [402, 705, 129, 9],
  ]) {
    rail(b, x, y, len, deg)
    bush(b, x - 6, y + 5, k() * 26 + 48, k() < 0.5 ? 6 : 7)
    bush(b, x + len, y + Math.sin((deg * Math.PI) / 180) * len, 59, 1)
  }
  for (const [x, y] of [
    [394, 693],
    [604, 704],
    [1913, 658],
    [902, 624],
    [1216, 510],
    [1251, 494],
    [2110, 630],
    [1682, 934],
    [1450, 632],
    [912, 1016],
  ]) {
    shadow(b, x, y, 53, 13)
    b.oval(x, y - 14, 32, 19, b.linear(x, y - 31, x, y + 5, '#fff1c8', '#aca587', '#6f7267'))
    bush(b, x + 21, y + 12, 44, 6)
  }
}
export function drawLandscape(w: number, h: number, wing: number) {
  const el = sheet(w, h),
    b = new Brush(el.getContext('2d', { alpha: false, willReadFrequently: true })!),
    k = random(314318)
  terrain(b, k)
  b.c.save()
  b.c.beginPath()
  b.c.rect(0, 150, w, h)
  b.c.clip()
  paths(b, k)
  waterways(b, k)
  b.c.restore()
  meadows(b, k)
  foliage(b, k)
  // Extend the distant banks for extra-wide phones. This margin has no hit targets.
  const full = sheet(w + wing * 2, h)
  const pad = new Brush(full.getContext('2d', { alpha: false, willReadFrequently: true })!)
  pad.c.drawImage(el, wing, 0)
  for (const sign of [-1, 1]) {
    pad.within(wing + (sign > 0 ? w : 0), 0, 0, -1, 1, () => {
      const u = sign > 0 ? w - wing : 0
      pad.c.drawImage(el, u, 0, wing, h, sign > 0 ? -wing : 0, 0, wing, h)
    })
    for (let row = 0; row < 21; row++) {
      const n = row === 0 ? 12 : 5
      for (let i = 0; i < n; i++) {
        const x = wing + (sign > 0 ? w : 0) + sign * (k() * wing + 12)
        const y = row * 79 + k() * 92
        if (sign > 0 && y > 224 && y < 1110 && x < w + wing + 190) continue
        growTree(pad, x, y, 163 + k() * 210, i % 3 === 0 ? 5 : i % 3)
      }
    }
  }
  el.width = el.height = 1
  return full
}
