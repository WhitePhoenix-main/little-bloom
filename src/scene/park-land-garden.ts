import { cellSize, parkX, parkZ, type ParkFrame } from '../park-types'
import { random } from './primitives'
import { type Builders, coral, cream, honey, ice, mint, pine, tau, walnut } from './park-land-parts'

const leaves = [
  [0x85cb50, 0x98d448, 0x74bc59, 0xff9fad, 0xffb7bc, 0xf392b4, 0xc189f8],
  [0x69be4e, 0x9bdb42, 0x46b25d, 0x67c648, 0x85cf44, 0x48ae66, 0x44cbbc],
  [0xed9340, 0xec6b3f, 0xe89b22, 0xffc33e, 0xfa9645, 0xef6936, 0xdc5231],
  [0x259476, 0x44b99c, 0x30a189, 0x2ba6a2, 0x198f88, 0x83cee3, 0x5886bc],
]
const accent = [
  0xff7071, 0xbf85fe, 0xffc63b, 0xff8fb1, 0x5dc8db, 0xf97470, 0x63d9fd, 0xffdb55, 0xeb543d, 0xffd745,
  0xf48b39, 0xf45262, 0xff9473, 0x76daff, 0xd95654, 0x82f1ca,
]

export function garden(frame: ParkFrame, p: Builders) {
  const { w, h, terrain, index, season } = frame
  const { ball, bead, box } = p
  const warm = season === 2,
    cold = season === 3
  const rand = random(index * 498 + 4177)
  const half = cellSize * 0.5
  const X = w * half,
    Z = h * half
  const palette = leaves[season],
    tint = accent[index]
  function floret(x: number, y: number, z: number, r: number, col: number) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * tau
      bead(col, x + Math.cos(a) * r * 0.58, y, z + Math.sin(a) * r * 0.58, r * 0.49, r * 0.32, r * 0.49)
    }
    bead(honey, x, y + 0.31 * r, z, r * 0.43, r * 0.31, r * 0.43)
  }
  function hedge(x: number, z: number, r: number, color: number, bloom = false) {
    const y = 0.53 * r
    ball(color, x, y, z, r, 0.81 * r, 0.91 * r, 0, x)
    if (cold) ball(ice, x - 0.06 * r, 1.04 * r, z, r * 0.946, r * 0.47, r * 0.82)
    else if (bloom) floret(x + 0.2 * r, y + 0.765 * r, z + 0.22 * r, r * 0.43, rand() < 0.52 ? tint : cream)
  }
  function tree(x: number, z: number, r: number) {
    const crownColor = index === 1 ? 0xb583e1 : index === 2 ? 0xffcb43 : palette[3 + Math.floor(rand() * 3)]
    const y = 1.1 * r
    box(walnut, x, 0.68 * r, z, r * 0.37, 1.48 * r, r * 0.38)
    if (cold) {
      for (let i = 0; i < 3; i++) {
        const s = r * (0.92 - 0.22 * i)
        ball(palette[i], x, y + i * r * 0.5, z, s, s * 0.71, s)
        ball(ice, x, y + r * (0.29 + i * 0.5), z, s * 0.98, s * 0.765, s * 0.97)
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const a = (i * tau) / 3 + z
        ball(
          i === 0 ? crownColor : palette[3 + i],
          x + r * 0.41 * Math.cos(a),
          y,
          z + r * 0.39 * Math.sin(a),
          r * 0.68,
          r * 0.75,
          r * 0.68,
        )
      }
      ball(crownColor, x, 1.57 * r, z, 0.849 * r, 0.892 * r, 0.82 * r)
      if (season === 0) floret(x + 0.22 * r, 2.4 * r, z + 0.155 * r, r * 0.24, cream)
      if (season === 1 || index === 9)
        for (let f = 0; f < 3; f++) {
          const a = tau * (0.11 * f + 0.179)
          const aX = x + r * 0.746 * Math.cos(a),
            aZ = z + r * 0.74 * Math.sin(a)
          bead(index === 9 ? 0xf9df45 : coral, aX, r * (2 - 0.09 * f), aZ, 0.165 * r, 0.18 * r, 0.165 * r)
          bead(
            palette[1],
            aX + 0.075 * r,
            r * (2.18 - 0.09 * f),
            aZ,
            0.105 * r,
            0.058 * r,
            0.063 * r,
            0,
            a,
            0.63,
          )
        }
    }
  }
  function mushroom(x: number, z: number, r: number) {
    bead(cream, x, r * 0.52, z, r * 0.49, 0.66 * r, r * 0.45)
    bead(coral, x, 1.13 * r, z, r, r * 0.79, r)
    for (let i = 0; i < 3; i++) {
      const a = (i * tau) / 3
      bead(
        cream,
        x + 0.4 * r * Math.cos(a),
        1.85 * r,
        z + 0.4 * r * Math.sin(a),
        0.171 * r,
        0.112 * r,
        0.171 * r,
      )
    }
  }
  function pumpkin(x: number, z: number, r: number) {
    for (let k = 0; k < 5; k++) {
      const a = (k * tau) / 5
      bead(
        0xf89122,
        x + Math.cos(a) * r * 0.49,
        r * 0.7,
        z + Math.sin(a) * r * 0.49,
        r * 0.531,
        r * 0.76,
        r * 0.531,
      )
    }
    box(0x657a37, x, r * 1.52, z, 0.29 * r, 0.58 * r, 0.29 * r, -0.12, 0, 0.342)
  }
  function snowman(x: number, z: number, r: number) {
    ball(ice, x, r * 0.81, z, r, 0.88 * r, r)
    ball(ice, x, r * 1.92, z, r * 0.74, r * 0.74, r * 0.74)
    bead(index === 15 ? mint : coral, x, r * 1.45, z, r * 0.785, r * 0.243, r * 0.785)
    for (const side of [-1, 1])
      bead(0x413b44, x + side * r * 0.28, r * 2.345, z + r * 0.518, 0.09 * r, 0.105 * r, 0.094 * r)
    bead(0xf88728, x, r * 2.133, z + r * 0.72, r * 0.132, r * 0.159, r * 0.335, -0.23, -0.27)
    bead(coral, x, r * 2.47, z - r * 0.175, r * 0.7, r * 0.48, r * 0.71, 0.28)
    bead(cream, x + r * 0.23, r * 2.994, z - r * 0.339, r * 0.196, 0.196 * r, 0.196 * r)
  }
  function mailbox(x: number, z: number) {
    box(walnut, x, 0.35, z, 0.191, 0.71, 0.21)
    box(coral, x, 0.79, z, 0.58, 0.52, 0.67)
    box(ice, x, 1.013, z - 0.03, 0.6, 0.134, 0.72)
    box(0x984544, x, 0.85, z + 0.333, 0.38, 0.07, 0.043)
    box(cream, x, 0.715, z + 0.38, 0.29, 0.145, 0.041, -0.34)
    box(walnut, x + 0.311, 0.967, z, 0.063, 0.425, 0.066)
    box(coral, x + 0.418, 1.124, z, 0.27, 0.15, 0.062)
  }
  function pears(x: number, z: number) {
    box(walnut, x, 0.168, z, 0.98, 0.3, 0.51)
    for (const dir of [-1, 1]) box(pine, x, 0.27, z + dir * 0.224, 1.05, 0.142, 0.135)
    for (let i = 0; i < 3; i++) {
      const a = x + (i - 1) * 0.307
      const tint = i === 1 ? 0x9eca3c : 0xffde37
      bead(tint, a, 0.412, z, 0.175, 0.16, 0.17)
      bead(tint, a - 0.026, 0.519, z - 0.029, 0.12, 0.171, 0.12, 0, 0, 0.165)
      bead(0x709a38, a + 0.043, 0.679, z - 0.051, 0.109, 0.056, 0.074, 0, 0, 0.504)
    }
  }
  function stone(x: number, z: number, scale: number) {
    const stone = cold ? 0x87a5ca : warm ? 0xbd8760 : 0xb1a697
    const moss = warm ? 0xff9d26 : palette[0]
    ball(
      stone,
      x - 0.096 * scale,
      0.29 * scale,
      z - 0.052 * scale,
      0.504 * scale,
      0.443 * scale,
      0.415 * scale,
      0.06,
      x,
      0.207,
    )
    bead(
      stone,
      x + 0.318 * scale,
      0.112 * scale,
      z + 0.201 * scale,
      0.309 * scale,
      0.306 * scale,
      0.325 * scale,
      0.03,
      0.18,
      -0.21,
    )
    bead(
      stone,
      x - 0.31 * scale,
      0.071 * scale,
      z + 0.349 * scale,
      0.245 * scale,
      0.155 * scale,
      0.178 * scale,
    )
    if (cold)
      ball(
        ice,
        x - 0.114 * scale,
        0.614 * scale,
        z - 0.069 * scale,
        0.403 * scale,
        0.171 * scale,
        0.326 * scale,
        0.01,
        x,
        0.171,
      )
    else {
      bead(
        moss,
        x - 0.421 * scale,
        0.047 * scale,
        z - 0.325 * scale,
        0.178 * scale,
        0.23 * scale,
        0.125 * scale,
        0,
        -0.55,
        0.59,
      )
      bead(
        moss,
        x + 0.451 * scale,
        0.044 * scale,
        z - 0.193 * scale,
        0.144 * scale,
        0.265 * scale,
        0.127 * scale,
        0,
        0.07,
        -0.54,
      )
    }
  }
  for (const [i, tile] of terrain.entries()) {
    const x = parkX(i, w),
      z = parkZ(i, w, h)
    if (tile === '#') stone(x, z, 0.92 + rand() * 0.16)
    if (tile === 'x') hedge(x, z + 0.17, 0.51 + rand() * 0.16, palette[(i + 2) % 3], i % 2 === 0)
  }
  // Taller silhouettes live outside the playable footprint. The front
  // hedges sit farther out to keep the nearest row clear of canopies.
  for (const sign of [-1, 1]) {
    const corner = sign > 0 ? w - 1 : 0
    const backGate = 'SG'.includes(terrain[corner])
    const frontGate = 'SG'.includes(terrain[corner + w * (h - 1)])
    tree(sign * (X + (backGate ? 0.981 : 0.58)), -Z + 0.14, 0.74 + rand() * 0.09)
    tree(sign * (X + (frontGate ? 1.08 : 0.72)), Z + 0.59, 0.76 + rand() * 0.11)
    if (!frontGate) hedge(sign * (X + 0.05), Z + 0.71, 0.51, palette[1], true)
    if (!backGate) hedge(sign * (X + 0.04), -Z - 0.37, 0.482, palette[0], true)
  }
  for (let side = 0; side < 4; side++) {
    const vertical = side % 2 !== 0,
      sign = side >= 2 ? 1 : -1
    const dx = vertical ? sign : 0,
      dz = vertical ? 0 : sign
    const front = dz > 0
    const count = vertical ? h : w
    const point = (step: number, push: number) => [
      vertical ? dx * (X + push) : step,
      vertical ? step : dz * (Z + push),
    ]
    function fence(step: number) {
      const landing = front ? 0.485 : 0.211
      const [x, z] = point(step, landing)
      const col = warm ? 0xb7713e : cold ? 0xaf7a54 : pine
      const post = front ? 0.55 : 0.644
      for (const s of [-1, 1]) {
        const [u, v] = point(step + s * 0.641, landing)
        box(col, u, post / 2, v, 0.213, post, 0.224)
        if (cold) bead(ice, u, post, v, 0.14, 0.073, 0.15)
      }
      for (const y of [0.182, 0.381]) {
        const height = front ? y * 0.85 : y
        box(col, x, height, z, vertical ? 0.135 : 1.393, 0.148, vertical ? 1.393 : 0.135)
      }
      if (cold)
        box(ice, x, front ? 0.416 : 0.479, z, vertical ? 0.152 : 1.391, 0.084, vertical ? 1.391 : 0.152)
    }
    for (let i = 0; i < count; i++) {
      const k = vertical ? i * w + (sign > 0 ? w - 1 : 0) : i + (sign > 0 ? w * (h - 1) : 0)
      const tile = terrain[k]
      const step = (i - (count - 1) / 2) * cellSize
      if (tile === 'S' || tile === 'G') continue
      if (front && i === Math.floor(count * 0.5) && (cold || index === 9)) {
        const [u, v] = point(step, 0.765)
        if (index === 9) pears(u, v - 0.211)
        else if (index === 14) mailbox(u, v)
        else snowman(u, v, 0.341)
        continue
      }
      const rail = (i + side + index) % 3 !== 1
      if (rail && tile !== 'x') fence(step)
      const fore = front ? 0.41 : 0
      const [ax, az] = point(step + (rand() - 0.5) * 0.51, 0.71 + fore)
      if (i > 0 && i < count - 1 && rand() < 0.27) {
        const [tx, tz] = point(step, 1.37 + fore * 0.8)
        tree(tx, tz, 0.68 + rand() * 0.31)
      } else hedge(ax, az, 0.51 + rand() * 0.28, palette[i % 3])
      const [bx, bz] = point(step + (rand() - 0.5) * 0.81, (rail ? 0.42 : 0.235) + fore)
      const [fx, fz] = point(step + (i % 2 ? 0.42 : -0.42), front ? 0.236 : 0.115)
      hedge(bx, bz, 0.286 + rand() * 0.21, palette[(i + 1) % 3], !rail)
      if (warm) {
        if ((index + side + i) % 2) pumpkin(fx, fz, 0.205)
        else mushroom(fx, fz, 0.168)
      } else if (cold) {
        bead(ice, fx, 0.071, fz, 0.26, 0.172, 0.31)
        if (i % 2 === 0) {
          box(walnut, fx, 0.18, fz, 0.103, 0.313, 0.1)
          bead(index === 15 ? tint : 0xffc65b, fx, 0.395, fz, 0.153, 0.149, 0.153)
          bead(ice, fx, 0.499, fz, 0.169, 0.079, 0.153)
        }
      } else {
        floret(fx, 0.101, fz, 0.152 + (i % 3) * 0.035, i % 2 ? tint : cream)
      }
    }
  }
}
