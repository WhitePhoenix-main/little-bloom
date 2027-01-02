import { Brush, mix, rad, random, shade, shine } from './brush'

// The heads are viewed from just above the front rim. Back rows turn up to
// the light, front petals curl around the stamens. All measures are in the
// local 100-unit square used by the rest of the flower renderer.
const lobed =
  'M0 4 C-11 -1 -26 -12 -21 -29 C-20 -35 -17 -41 -11 -41 C-6 -45 -3 -46 1 -42 C7 -46 14 -42 15 -38 C24 -37 24 -22 18 -13 C15 -5 5 1 0 4'
const round =
  'M0 3 C-8 1 -26 -5 -27 -22 C-28 -31 -23 -40 -14 -41 C-3 -46 13 -46 21 -36 C30 -24 22 -11 12 -5 Q6 0 0 3'
const lip =
  'M-21 -10 C-25 -22 -21 -33 -14 -38 Q-6 -43 -1 -41 C7 -46 23 -35 22 -15 Q20 -8 12 -14 C4 -21 -6 -21 -14 -12 Q-20 -6 -21 -10'
const tip = 'M0 2 C-6 -2 -11 -17 -7 -33 C-5 -43 1 -48 6 -43 C11 -37 8 -18 4 -8 Q1 -2 0 2'

export function filaments(b: Brush, count: number, x: number, y: number, spread: number, height: number) {
  const rand = random(167 + count)
  const gold = b.linear(x, y, x, y - height, '#c24507', '#ffbc14', '#ffea66')
  b.oval(
    x,
    y - 2,
    spread * 0.62,
    height * 0.31,
    b.radial(x - 1, y - 4, spread, '#ffd731', '#ed7b00', '#702601'),
  )
  for (let j = 0; j < count; j++) {
    const d = (j * 2) / (count - 1) - 1
    const px = x + d * spread
    const py = y - height * (1 - 0.39 * d * d) * (1 - rand() * 0.48)
    const w = 1.05 + rand() * 0.72
    b.stroke(`M${x + d * 2} ${y} Q${px} ${y - height * 0.45} ${px} ${py}`, gold, 1.05)
    b.oval(
      px,
      py,
      w,
      w * 1.52,
      b.radial(px - 0.7, py - 1, w * 2.35, '#fffdd1', '#ffdc26', '#ef8b02', '#ba4a09'),
      '#a7390544',
      0.34,
      d * 35,
    )
  }
}

function velvet(b: Brush, c: string, d: string, light: number, front: boolean) {
  const pale = c === '#fff4e8' || c === '#fff2dd'
  const rim = pale ? '#c88045' : shade(c, 0.52)
  const base = pale ? '#e7b08d' : shade(c, 0.29)
  const pink = shine(c, pale ? 0.95 : 0.42)
  const h = front ? 0.65 : 0.33
  b.shadow(1.9, 1.25, front ? 0.39 : 0.32, 0.36)
  const shape = b.path(d, b.radial(light * 9 - 3, -32, 37, shine(c, h), c, base, rim), rim, 0.58)
  b.shadow()
  b.clip(shape, () => {
    b.path(shape, b.linear(-23, -36, 25, -20, rim + '71', c + '00', pink + '62', c + '04', rim + '75'))
    // Curved ridges, grouped by colour so tiny thumbnails do not turn into
    // a line pattern. Rim lighting leaves the fold at the base in shade.
    const film = new Path2D()
    for (let i = -5; i <= 5; i++) {
      const n = i * 4
      film.moveTo(n * 0.12, -3)
      film.bezierCurveTo(n * 0.8, -14, n * 1.23 + light * 5, -22, n, -43)
    }
    b.stroke(film, b.linear(0, -40, 0, -6, '#fff9e70a', '#fffbea55', base + '63', rim + '26'), 0.47)
    b.path(
      'M-16 -23C-17 -34 -13 -41 -7 -42Q-11 -35 -10 -24Q-13 -15 -16 -23',
      b.linear(0, -41, 0, -17, '#fff9ea57', '#fffcf10d'),
    )
    b.path('M2 -9Q15 -16 16 -34Q10 -17 0 -13Z', base + '58')
    b.stroke(shape, b.linear(0, -44, 0, -4, '#fff9efea', pink + 'a8', rim + '16', rim + '51'), 3.15)
    b.stroke(shape, b.linear(0, -41, 0, -10, base + 'a2', rim + 'c9'), 0.99)
  })
}

export function roundedFlower(b: Brush, c: string, peony: boolean) {
  const rnd = random(peony ? 129 : 347)
  const depth = peony ? 0.91 : 0.94
  // The layers turn toward the viewer at different heights. The angled
  // gaps between petals reveal the shaded bases of the preceding ring.
  b.within(0, 0, peony ? -7 : 4, 1, depth, () => {
    b.oval(0, 0, 39.5, 39.5, b.radial(0, -19, 60, c, shade(c, 0.54)))
    const rows = peony
      ? [
          [9, 8, 0.95, 1],
          [7, 32, 0.88, 0.81],
          [6, 10, 0.74, 0.62],
        ]
      : [
          [6, 2, 1.04, 1],
          [5, 41, 0.85, 0.77],
        ]
    for (const [row, [count, offset, w, h]] of rows.entries()) {
      for (const front of [false, true])
        for (let i = 0; i < count; i++) {
          const a = (i * 360) / count + offset + (rnd() - 0.5) * 8
          const reach = Math.cos(rad(a))
          if (reach < -0.08 !== front) continue
          const high = Math.cos(rad(a + 38))
          const size = h * (0.975 + rnd() * 0.044)
          b.within(0, 1.4 * row, a, w * (0.95 + rnd() * 0.1), size, () => {
            velvet(b, c, peony ? lobed : round, high, front)
          })
        }
    }
    const tone = mix(c, '#5f1016', 0.4)
    b.oval(0, 1, 14, 10, b.radial(-3, -1, 12, tone, tone + '99', tone + '00'))
    if (peony) {
      for (const [x, a, k] of [
        [-2, -38, 0.65],
        [2, 34, 0.64],
        [0, 2, 0.61],
      ])
        b.within(x, 4, a, 0.51, k, () => velvet(b, c, lobed, 0.65, false))
      filaments(b, 10, 0, 3, 9, 13)
      // Two cupped folds rise in front of the centre. They share the outline
      // of the outer petals, with the brightest edge now facing the viewer.
      for (const [x, y, a, sx, sy] of [
        [-9, -5, 151, 0.66, 0.73],
        [11, -7, 209, 0.75, 0.74],
        [-1, -5, 176, 0.73, 0.69],
      ])
        b.within(x, y, a, sx, sy, () => velvet(b, c, lip, -0.38, true))
    } else {
      filaments(b, 12, 0, 8, 11, 19)
      b.within(-3, 0, 176, 1, 0.67, () => velvet(b, c, lip, -0.42, true))
    }
  })
}

export function chrysanthemum(b: Brush, c: string) {
  const rand = random(1498)
  const pale = c === '#fff4e8' || c === '#fff2dd'
  const dark = pale ? '#d2894c' : shade(c, 0.37)
  const deep = pale ? '#db995b' : shade(c, 0.21)
  const upper = shine(c, pale ? 0.98 : 0.56)
  const bright = shine(c, pale ? 0.91 : 0.28)
  b.within(0, 2, 0, 1, 0.91, () => {
    b.oval(0, 0, 38, 34, b.radial(0, -16, 47, c, deep, dark))
    for (const [j, [count, length, width, direction]] of [
      [16, 0.983, 1.3, 1],
      [14, 0.85, 1.16, -1],
      [11, 0.7, 1.14, 1],
      [9, 0.545, 1, -1],
      [7, 0.37, 0.74, 1],
    ].entries()) {
      // Hooked petals splay on the outside and cup the small central buds.
      for (let i = 0; i < count; i++) {
        const a = (i * 360) / count + j * 31 + rand() * 6
        const reach = Math.cos(rad(a - 30))
        const near = reach < 0
        b.within(
          0,
          -j * 1.6,
          a,
          width * direction * (0.91 + rand() * 0.16),
          length * (0.925 + rand() * 0.1),
          () => {
            b.shadow(0.9, 1, near ? 0.34 : 0.24)
            const shape = b.path(
              tip,
              b.linear(-8, -27, 9, -30, dark, deep, c, upper, c, deep, dark),
              dark,
              0.56,
            )
            b.shadow()
            b.clip(shape, () => {
              b.path(shape, b.linear(0, -45, 0, -6, upper + '97', bright + '3b', deep + '40', dark + 'a6'))
              b.path('M-6 -26Q-1 -22 5 -40Q-2 -18 -6 -10Z', b.linear(0, -34, 0, -10, '#fffdfd52', c + '00'))
              b.stroke('M-5 -14Q-8 -28 4 -41', b.linear(0, -40, 0, -10, '#fffce7c7', '#fff6dd00'), 1.47)
              b.stroke('M3 -12Q8 -30 5 -38', deep + '96', 0.6)
              b.stroke(shape, b.linear(0, -43, 0, -21, '#fffaf38a', bright + '37', bright + '00'), 1.5)
            })
          },
        )
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = i * 137,
        x = Math.sin(rad(a)) * Math.sqrt(i) * 3.1,
        y = Math.cos(rad(a)) * Math.sqrt(i) * 2.8 - 6
      b.oval(x, y, 3.8, 5.6, b.radial(x - 0.7, y - 2, 7, upper, c, deep), dark, 0.55, a)
    }
  })
}
