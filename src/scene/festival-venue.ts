import type { FestivalFrame } from '../festival-types'
import { random } from './primitives'
import {
  type Kit,
  sides,
  blossom,
  gold,
  knot,
  wood,
  bronze,
  ribbons,
  ivory,
  pitch,
  tau,
} from './festival-parts'

function orchard(k: Kit) {
  const rng = random(827)
  for (const s of sides) {
    for (let i = 0; i < 17; i++) {
      const x = s * (i < 9 ? 5.93 + rng() * 0.91 : 2.81 + (i % 4) * 1.57),
        z = i < 9 ? i * 1.56 - 6.4 : i < 13 ? 6.92 : -6.35
      const flowering = i % 3 === 0,
        green = i % 2 ? 0xa3cf38 : 0x64b53d
      const c = flowering ? 0xff96a2 : green
      const r = 0.77 + rng() * 0.58
      k.shade(x, 0.01, z, r * 1.85, r * 1.85)
      k.ball(c, x, r * 0.52, z, r, r * 0.94, r)
      k.ball(flowering ? 0xffb69e : 0xc2dc43, x - 0.53, 0.69, z - 0.45, r * 0.69, r * 0.81, r * 0.73)
      k.ball(0x71b333, x + 0.59, 0.35, z + 0.47, 0.77, 0.71, 0.76)
      if (i % 2) blossom(k, x - 0.14, r * 1.36, z + r * 0.42, 0.29, i % 3 ? ivory : 0xff6176)
    }
    for (const z of [-5.7, 5.94]) {
      for (let i = 0; i < 5; i++) {
        const x = s * (2.84 + 0.81 * i)
        k.bar(wood, x, 0.43, z, 0.19, 0.91, 0.19)
        k.ball(ivory, x, 0.89, z, 0.14)
      }
      for (const y of [0.29, 0.63]) k.bar(wood, 4.39 * s, y, z, 3.54, 0.14, 0.12)
    }
  }
}
function water(k: Kit) {
  const rng = random(698)
  for (let i = 0; i < 48; i++) {
    const s = i % 2 ? 1 : -1
    const x = s * (4.44 + rng() * 4.83),
      z = -7 + 15 * rng()
    const r = 0.17 + 0.44 * rng()
    k.disk(i % 3 ? 0x108e8d : 0x3fba95, x, 0.027, z, r, 0.067, r * 0.866)
    if (i % 3 === 0) blossom(k, x, 0.151, z, r * 0.67, i % 2 ? ivory : 0xff939e, 1.34)
  }
  for (const s of sides) {
    for (let i = 0; i < 16; i++) {
      const x = s * (4.56 + 2.8 * rng()),
        z = -6.87 + 14 * rng()
      k.disk(bronze, x, 0.22, z, 0.23, 0.46, 0.23)
      k.ball(i % 4 ? 0xff9348 : 0xff6381, x, 0.577, z, 0.224, 0.343, 0.224)
      k.disk(gold, x, 0.931, z, 0.15, 0.043, 0.15)
      k.glow(x, 0.69, z + 0.157, 0.77, 0xff842d)
      k.lamp(0xffeda6, x, 0.67, z + 0.164, 0.128, 0.187, 0.142)
    }
  }
}
function heavens(k: Kit) {
  const rng = random(641)
  for (let i = 0; i < 21; i++) {
    const s = i % 2 ? 1 : -1,
      x = s * (5.6 + rng() * 3.5),
      z = rng() * 17 - 8.5
    const c = [0x697ac5, 0x714ea5, 0x5452a0][i % 3]
    k.ball(c, x, 0.135, z, 1.53, 0.39, 0.916)
    for (const a of sides) k.ball(c, x + 0.55 * a, 0.246, z, rng() * 0.47 + 0.43, rng() * 0.65 + 0.23, 0.654)
    k.gem(gold, x, 0.992, z, 0.19, 0.19, 0.19, -pitch, 0, s * 0.27)
    k.glow(x, 1.085, z + 0.03, 0.464)
  }
}

function banner(k: Kit, program: number, colour: number, trim?: number) {
  const pole = program === 0 ? wood : program === 1 ? 0x8c4f4a : 0x955fb2
  const z = -5.407
  for (const s of sides) {
    k.disk(pole, 4.19 * s, 1.03, z, 0.136, 2.035, 0.136)
    for (const h of [0.31, 1.836, 2.04]) k.disk(gold, 4.19 * s, h, z, 0.173, 0.092, 0.173)
    k.ball(colour, 4.19 * s, 2.265, z, 0.244, 0.269, 0.244)
    k.disk(pole, 4.19 * s, 0.143, z, 0.343, 0.29, 0.343)
    knot(k, 4.19 * s, 1.43, z + 0.15, 0.62, colour)
  }
  const light = [ivory, colour, gold]
  function at(i: number) {
    return 1.291 + 0.742 * ((i - 10) / 10) ** 2
  }
  for (let i = 0; i <= 20; i++) {
    const x = (i - 10) * 0.419
    const y = at(i)
    if (i) k.string(bronze, x - 0.419, at(i - 1), z, x, y, z, 0.033)
    if (i > 8 && i < 12) continue
    if (!i || i === 20) continue
    if (trim === 0) {
      for (const s of sides)
        k.bead(
          s < 0 ? 0x7db836 : 0xafd446,
          x + s * 0.137,
          y + 0.036,
          z - 0.075,
          0.136,
          0.22,
          0.079,
          -pitch,
          0,
          s * -0.64,
        )
      blossom(k, x, y - 0.123, z + 0.083, 0.241, i % 2 ? colour : ivory, pitch)
      continue
    }
    if (trim === 1) {
      for (const s of sides)
        k.bar(i % 2 ? colour : gold, x + s * 0.082, y - 0.197, z, 0.168, 0.488, 0.074, -0.24, 0, s * -0.166)
      if (i % 2) knot(k, x, y + 0.082, z + 0.082, 0.402, ivory)
    } else if (program === 0)
      k.bar(light[i % 3], x, y - 0.144, z, 0.328, 0.429, 0.083, -0.101, 0, -0.013 * (i - 10))
    else if (program === 1) {
      k.ball(i % 2 ? colour : gold, x, y - 0.185, z, 0.157, 0.211, 0.157)
      k.disk(0xffc157, x, y - 0.329, z, 0.098, 0.047, 0.098)
      k.glow(x, y - 0.07, z + 0.13, 0.523, 0xff9f3b)
    } else if (i % 2) {
      k.gem(ivory, x, y - 0.235, z, 0.211, 0.211, 0.211, -pitch, 0, -0.216)
      k.glow(x, y - 0.15, z + 0.127, 0.533)
    }
    k.lamp(0xffffcc, x, y + 0.057, z + 0.08, 0.087)
  }
  if (!program) {
    k.disk(colour, 0, 1.58, z, 0.704, 0.192, 0.704, 0.791)
    k.ring(gold, 0, 1.65, z + 0.079, 0.627, 0.627, 0.627, -pitch)
    blossom(k, 0, 1.692, z + 0.115, 0.557, ivory, pitch)
    knot(k, 0, 1.069, z + 0.54, 0.563, colour)
  } else {
    if (program === 1) k.moon(0xffdc76, 0, 1.621, z, 0.649, 0.649, 0.649, -pitch, 0, -0.41)
    else k.gem(gold, 0, 1.57, z, 0.759, 0.759, 0.759, -pitch, 0.19, 0.06)
    k.glow(0, 1.683, z + 0.17, 1.25, 0xffce73)
    for (const s of sides) k.starlet(0.62 * s, 1.925, z, 0.146)
  }
}

function footlights(k: Kit, colour: number, craft: number) {
  for (const s of sides)
    for (const z of [-2.552, 0.18, 3.98]) {
      const x = s * 4.47
      k.shade(x, 0.016, z, 0.752, 0.534)
      k.disk(0xa65237, x, 0.094, z, 0.427, 0.185, 0.39)
      k.disk(gold, x, 0.197, z, 0.401, 0.075, 0.373)
      if (craft === 0) {
        k.disk(0x9d4828, x, 0.546, z, 0.087, 0.69, 0.087)
        k.disk(colour, x, 0.792, z, 0.224, 0.112, 0.224)
        k.ball(0xffa143, x, 1.148, z, 0.365, 0.466, 0.365)
        k.lamp(0xfff395, x, 1.218, z + 0.163, 0.288, 0.31, 0.277)
        k.disk(colour, x, 1.58, z, 0.275, 0.089, 0.275)
        k.bead(gold, x, 1.689, z, 0.115)
        k.glow(x, 1.32, z + 0.256, 1.035, 0xff9836)
      } else {
        k.ball(ivory, x, 0.549, z, 0.401, 0.47, 0.401)
        k.disk(colour, x, 0.531, z, 0.407, 0.177, 0.407)
        k.disk(ivory, x, 0.975, z, 0.224, 0.324, 0.224)
        k.disk(gold, x, 1.115, z, 0.289, 0.086, 0.289)
        for (const a of sides) {
          k.bead(0x6bbd41, x + 0.213 * a, 1.283, z - 0.047, 0.152, 0.381, 0.136, 0.25, 0, -0.79 * a)
          blossom(k, x + 0.18 * a, 1.305 + 0.115 * a, z + 0.097, 0.227, a < 0 ? colour : ivory)
        }
      }
    }
}

function wings(k: Kit, colour: number, side: number, prop: number) {
  const x = 3.12 * side
  const z = 5.16
  if (prop === 0) {
    // Two gathered velvet curtains, with gold tiebacks and a finial.
    for (let j = 0; j < 4; j++) {
      const dx = (j - 1.5) * 0.154
      k.ball(j % 2 ? colour : 0xde355d, x + dx, 1.437, z, 0.142, 0.766, 0.17, 0, 0, -dx * 0.91)
      k.ball(j % 2 ? colour : 0xde355d, x + dx * 0.808, 0.752, z, 0.133, 0.451, 0.159, 0, 0, dx * 1.03)
    }
    k.bar(gold, x, 2.13, z, 1.032, 0.117, 0.139)
    k.bar(gold, x, 1.106, z + 0.14, 0.412, 0.113, 0.113)
    knot(k, x, 1.122, z + 0.233, 0.427, ivory)
    k.gem(gold, x, 2.28, z, 0.211, 0.211, 0.211, -pitch)
  } else if (prop === 1) {
    k.disk(bronze, x, 1.24, z, 0.087, 1.462, 0.087)
    for (const s of sides) {
      const direction = s * side,
        y = 1.301 + s * 0.24
      k.anchor(x, y, z + 0.125, -0.461)
      const paint = s === 1 ? colour : wood
      k.bar(paint, -direction * 0.063, 0, 0, 0.784, 0.333, 0.117)
      k.bar(paint, direction * 0.32, 0, -0.012, 0.232, 0.232, 0.115, 0, 0, 0.785)
      k.bar(ivory, 0, 0, 0.066, 0.504, 0.055, 0.031)
      for (const a of sides)
        k.bar(ivory, 0.226 * direction, 0.058 * a, 0.067, 0.188, 0.056, 0.038, 0, 0, -0.713 * direction * a)
      k.anchor()
    }
    k.ball(gold, x, 1.973, z, 0.163)
  } else {
    k.disk(0x9b472a, x, 0.85, z, 0.131, 0.48, 0.131)
    k.gem(gold, x, 1.275, z, 0.361, 0.361, 0.361, -pitch)
    k.glow(x, 1.377, z + 0.104, 0.718)
  }
}
export function venue(k: Kit, f: FestivalFrame) {
  const id = f.program,
    colour = ribbons[f.accent]
  k.start()
  if (!id) orchard(k)
  else if (id === 1) water(k)
  else heavens(k)
  banner(k, id, colour, f.props?.[0])
  const craft = f.props?.[1]
  if (craft === 0 || craft === 1) footlights(k, colour, craft)
  const z = 5.16
  const base = [wood, 0xa54a3c, 0x7645bf][id]
  k.shade(0, 0.01, z, 4.7, 1.34)
  k.bar(base, 0, 0.117, z, 6.17, 0.246, 1.481)
  for (let j = 0; j < 13; j++)
    k.bar(!id ? 0xf7bf7c : id === 1 ? 0xc47855 : 0xb773d9, (j - 6) * 0.466, 0.237, z, 0.456, 0.109, 1.363)
  k.bar(colour, 0, 0.177, z + 0.711, 5.73, 0.19, 0.153)
  for (let i = -6; i <= 6; i++) {
    k.bead(gold, i * 0.406, 0.148, z + 0.796, 0.068)
  }
  for (const s of sides) {
    const x = 3.12 * s
    k.disk(base, x, 0.219, z, 0.59, 0.444, 0.59)
    k.disk(gold, x, 0.446, z, 0.604, 0.102, 0.604)
    k.disk(colour, x, 0.548, z, 0.505, 0.128, 0.505)
    wings(k, colour, s, f.props?.[2] ?? -1)
    for (let i = 0; i < 4; i++) {
      const a = (tau * i) / 4
      blossom(k, x + 0.328 * Math.sin(a), 0.75, z + 0.298 * Math.cos(a), 0.184, i % 2 ? ivory : colour, 1)
    }
  }
  k.commit()
}
