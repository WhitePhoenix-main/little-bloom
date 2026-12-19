import type { FestivalFrame } from '../festival-types'
import { smooth } from './flowers'
import { type Kit, ribbons, tau, gold, ivory, pitch, sides, xOf, zOf } from './festival-parts'
import { tints } from './corolla'

function notes(k: Kit, x: number, y: number, z: number, r: number, c: number, t: number) {
  k.bead(c, x, y, z, 0.126 * r, 0.064 * r, 0.125 * r)
  k.bar(c, x + 0.091 * r, y + 0.159 * r, z, 0.063 * r, 0.34 * r, 0.061 * r, -0.43, 0, -0.139)
  k.bar(c, x + 0.191 * r, y + 0.297 * r, z - 0.061 * r, 0.203 * r, 0.074 * r, 0.061 * r, -0.43, 0, -0.42)
  k.glow(x, y, z, 0.32 * r, 0xff85ca)
  k.starlet(x + 0.18 * r, y - 0.14 * r, z, 0.095 * r, ivory, t)
}
function ovation(k: Kit, f: FestivalFrame, phase: number, reduce: boolean) {
  const c = ribbons[f.accent]
  for (let i = 0; i < 3; i++) {
    const lit = f.stars > i
    const show = reduce ? 1 : smooth(phase, 4.2 + i * 0.329, 4.67 + i * 0.329) - smooth(phase, 10.43, 11)
    if (show < 0.001) continue
    const h = (i === 1 ? 0.235 : 0.182) * show
    const x = (i - 1) * 0.491
    k.gem(lit ? gold : c, x, 0.227, 6.037, h, h, h, -pitch, 0, 0.215 * (1 - i))
    if (lit) k.glow(x, 0.342, 6.144, h * 1.95)
  }
}
export function sparkle(k: Kit, f: FestivalFrame, t: number, elapsed: number, reduce: boolean) {
  const display = f.finale && !reduce,
    program = f.program
  const c = ribbons[f.accent],
    accent = [0xff8598, 0x94f8ff, 0xd78dff][f.accent]
  const palette = [ivory, accent, gold, c, 0xffca59, 0x7adce2]
  const party = display ? smooth(elapsed, 3.8, 5.3) - smooth(elapsed, 9.43, 10.74) : 0
  for (let j = 0; j < 57; j++) {
    const h = j * 2.41 + t * 0.233
    const x = (j % 2 ? 1 : -1) * (3.721 + ((j * 1.79) % 5.138) + 0.156 * Math.sin(h))
    const z = ((j * 2.687) % 17) - 8.5
    const size = (0.121 + 0.075 * Math.cos(t * 2.68 + j)) * 0.53
    if (!program) {
      const u = (t * 0.189 + j * 0.618) % 1
      k.bead(
        palette[j % 6],
        x + Math.sin(h),
        3.7 * (1 - u),
        z + 0.523 * Math.cos(h),
        0.086,
        0.024,
        0.062,
        h,
        t * 2 + j,
        h,
      )
    } else {
      k.starlet(x, 0.41 + 0.264 * Math.cos(h), z, size, ivory, h * 0.19)
      if (j % 3 === 0) k.glow(x, 0.5 + 0.264 * Math.cos(h), z, 0.236, accent)
    }
  }
  for (const s of sides)
    for (let i = 0; i < 3; i++) {
      const u = (t * (0.077 + i * 0.013) + i * 0.315 + 0.855) % 1
      const x = s * (4.226 + Math.sin(t * 0.79 + i) * 0.3 + i * 0.193),
        z = 3.09 + Math.cos(t + i * 4.77) * 0.28
      const y = program === 1 ? 0.59 + u * 5.13 : 1.73 + 0.222 * i + 0.189 * Math.sin(t + i)
      const colour = palette[(i + f.accent + 2) % 6]
      if (program === 0) {
        k.string(ivory, 3.936 * s, 0.114, z, x, y, z, 0.012)
        k.ball(colour, x, y, z, 0.264, 0.337, 0.264)
        k.bead(ivory, x - 0.073, y + 0.231, z + 0.132, 0.042, 0.087, 0.033, -0.759)
      } else if (program === 1) {
        k.disk(i === 1 ? accent : gold, x, y, z, 0.158, 0.387, 0.158)
        for (const a of sides) k.disk(0xd76236, x, y + a * 0.178, z, 0.174, 0.046, 0.174)
        k.glow(x, y + 0.13, z + 0.127, 0.625, i === 1 ? accent : 0xff9b45)
      } else {
        notes(k, x, y + i * 0.238, z - i * 0.634, 1.22, colour, t)
      }
    }
  if (f.finale) ovation(k, f, elapsed, reduce)
  if (!display) return
  for (let n = 0; n < 9; n++) {
    const i = f.order[n],
      e = f.cells[i]
    if (!e) continue
    const u = (elapsed - n * 0.5 + 11) % 11
    const colour = tints[(e.flower >> 1) % 4]
    if (u < 1)
      for (let j = 0; j < 11; j++) {
        const a = (tau * j) / 11 + u
        const r = 0.461 + u * 0.823
        k.starlet(
          xOf(i) + r * Math.sin(a),
          1.69 + 0.51 * u,
          zOf(i) + r * Math.cos(a),
          Math.sin(u * Math.PI) * 0.093,
          j % 2 ? ivory : gold,
          a,
        )
      }
    if (program === 2) {
      if (u < 1.6) notes(k, xOf(i) + 0.69, 1.51 + u * 0.796, zOf(i), Math.sin((Math.PI * u) / 1.6), colour, t)
      if (n && u < 4.86) {
        const j = f.order[n - 1]
        k.string(ivory, xOf(i), 0.212, zOf(i), xOf(j), 0.212, zOf(j), 0.03)
      }
    }
  }
  if (party > 0.001)
    for (let j = 0; j < 74; j++) {
      const u = (t * 0.448 + j * 0.618) % 1
      const sign = j % 2 ? 1 : -1
      const x = sign * (3.138 + 0.66 * Math.cos(j * 2.4) - u * (0.87 + 0.933 * Math.sin(j)))
      const y = 0.381 + u * (1 - u) * 11.8
      const z = 5.21 - 8.278 * u
      const r = 0.087 * party * Math.sin(u * Math.PI)
      if (program === 0) k.bar(palette[j % 6], x, y, z, 1.58 * r, 1.08 * r, 0.34 * r, t * 7.8 + j, j, t * 2)
      else if (program === 1) {
        k.bead(j % 2 ? gold : ivory, x, y, z, 0.54 * r, r, 0.51 * r)
        if (j % 3 === 0) k.glow(x, y, z, 3.76 * r)
      } else k.gem(palette[j % 6], x, y, z, r, r, r, -pitch, 0, t * 3 + j)
    }
  for (let i = 0; i < 4; i++) {
    const u = (elapsed - (6.07 + i * 0.924) + 11) % 11
    if (u >= 1.94) continue
    const x = (i % 2 ? 1 : -1) * (i < 2 ? 3.707 : 1.891)
    const z = i < 2 ? -0.602 : -2.535
    const colour = (
      f.signature === 1 ? [accent, gold, 0x7ed7ff, 0xff6b91] : [0xff4b7f, 0xff85a4, accent, 0xff4d70]
    )[i]
    const w = smooth(u, 0, 0.51)
    const h = 0.357 + 2.438 * w
    k.glow(x, h, z, w === 1 ? 0.944 * (1 - smooth(u, 0.51, 1.39)) : 0.619, colour)
    if (w < 1) {
      k.starlet(x, h, z, 0.19, gold)
      continue
    }
    const age = (u - 0.51) / 1.43
    const radius = 1.521 * Math.sqrt(age)
    // Neighbours send up hearts. Travellers trace a compass rose.
    for (let j = 0; j < 32; j++) {
      const a = (tau * j) / 32
      const stretch = 0.76 + 0.366 * Math.cos(a * 4)
      const dx = f.signature === 1 ? Math.cos(a) * stretch : Math.sin(a) ** 3
      const dy =
        f.signature === 1
          ? Math.sin(a) * stretch
          : (13 * Math.cos(a) - 5 * Math.cos(a * 2) - 2 * Math.cos(a * 3) - Math.cos(a * 4)) / 16
      const X = x + radius * dx,
        Y = h + 0.847 * radius * dy - 0.87 * age * age,
        Z = z - 0.751 * radius * dy
      const size = 0.065 * (1 - age * age)
      k.lamp(j % 3 ? colour : ivory, X, Y, Z, size, size * 1.42, size, -pitch, 0, Math.atan2(dy, dx) - 1.571)
      if (!(j % 2)) k.glow(X, Y + 0.089, Z + 0.093, size * 3, colour)
    }
  }
}
