import { tr } from '../i18n'
import { Brush, cached, mix, rad, random, shade, shine, stamp } from './art/brush'
import { fitArt } from './art/draw'
import { bow } from './art/trimmings'
import { head } from './art/petals'
import './shopFriends.css'

const names = {
  lea: ['Лея', 'Lea'],
  rik: ['Рик', 'Rik'],
  marta: ['Марта', 'Marta'],
  flora: ['Флора', 'Flora'],
  oli: ['Оли', 'Oli'],
  mei: ['Мэй', 'Mei'],
  squirrel: ['Белочка', 'Squirrel'],
  duck: ['Уточка', 'Duck'],
} as const
type Friend = keyof typeof names
type Painted = Exclude<Friend, 'lea' | 'rik' | 'marta'>
const key = (id: string): Friend => (Object.hasOwn(names, id) ? (id as Friend) : 'lea')
export const friendName = (id: string) => tr(names[key(id)][0], names[key(id)][1])

// The first three portraits use the individual oak-shop cutouts. Eye and paw
// anchors are fractions of the uncropped portrait so they also work in the album.
const portraits = {
  lea: { w: 184, h: 263, left: [45.5, 50], right: [76.4, 45.3], fur: '#ffd1ab', eyes: [24, 18] },
  rik: { w: 215, h: 212, left: [42.5, 41], right: [68.7, 33.1], fur: '#42201c', eyes: [19, 19] },
  marta: { w: 219, h: 214, left: [43, 39.6], right: [73.2, 33.3], fur: '#db5d16', eyes: [18, 19] },
}

// All geometry uses a 100 × 100 local surface. Keep the paws near the
// counter lip and the middle of the chest free to receive a bouquet.
const colors = {
  flora: { fur: '#eb6417', bib: '#ffebc5', coat: '#ad2850', dark: '#8a331c' },
  oli: { fur: '#925334', bib: '#fad9a7', coat: '#176a91', dark: '#623124' },
  mei: { fur: '#fff2d6', bib: '#fffbef', coat: '#038f89', dark: '#332337' },
  squirrel: { fur: '#cf5720', bib: '#ffe2b6', coat: '#548322', dark: '#813214' },
  duck: { fur: '#ffc632', bib: '#fff3b1', coat: '#198eb9', dark: '#ac4409' },
}
const red = '#d92529'
const gold = '#ffae1c'
const poses = {
  flora: { angle: 4, cx: 51, cy: 39, spread: 15.6, sx: 1, sy: 0.96, look: 0.68, lift: -0.5, seed: 43 },
  oli: { angle: -7, cx: 51, cy: 39.5, spread: 15.9, sx: 0.92, sy: 0.95, look: -0.65, lift: 0.07, seed: 67 },
  mei: { angle: -2, cx: 50, cy: 41, spread: 15.7, sx: 0.98, sy: 0.98, look: 0.36, lift: -0.54, seed: 97 },
  squirrel: { angle: 6, cx: 54, cy: 39, spread: 14.6, sx: 0.99, sy: 1.03, look: 0.73, lift: -0.86, seed: 29 },
  duck: { angle: -4, cx: 52, cy: 39, spread: 16.3, sx: 1.03, sy: 1.08, look: -0.18, lift: -0.5, seed: 17 },
}
const phaseById: Record<Friend, number> = {
  lea: -0.2,
  rik: -1.1,
  marta: -2.31,
  flora: -0.78,
  oli: -1.76,
  mei: -3.2,
  squirrel: -4.25,
  duck: -2.8,
}

const source = {
  lea: new URL('./art/guests-lea.webp', import.meta.url).href,
  rik: new URL('./art/guests-rik.webp', import.meta.url).href,
  marta: new URL('./art/guests-marta.webp', import.meta.url).href,
}
export const guestImages = Object.values(source)

// Eyelids are CSS overlays. Transform the same centres used by the brush
// so a tilted head still closes both eyes on any size of canvas.
function anchors(id: Friend) {
  if (id === 'lea' || id === 'rik' || id === 'marta') return { ...portraits[id], angle: -10 }
  const { angle, cx, cy, spread, sx, sy } = poses[id]
  const sin = Math.sin(rad(angle))
  const cos = Math.cos(rad(angle))
  const point = (side: number) => {
    const x = cx + side * spread - 50
    const y = cy - 43
    return [50 + x * cos - y * sin, 43 + x * sin + y * cos]
  }
  const fur = id === 'mei' ? colors.mei.dark : colors[id].fur
  return { w: 100, h: 100, left: point(-1), right: point(1), eyes: [20 * sx, 21 * sy], fur, angle }
}

export function friendArt(id: string) {
  const friend = key(id)
  const { w, h, left, right, eyes, fur, angle } = anchors(friend)
  const picture =
    friend === 'lea' || friend === 'rik' || friend === 'marta'
      ? `<img draggable="false" alt="" width="${w}" height="${h}" src="${source[friend]}">`
      : `<canvas data-portrait="${friend}"></canvas>`
  const eyelids = [left, right]
    .map(
      ([x, y]) =>
        `<i class="friend-lid" style="left:${x}%;top:${y}%;width:${eyes[0]}%;height:${eyes[1]}%"></i>`,
    )
    .join('')
  const phase = phaseById[friend]
  return `<span class="lb-friend" aria-hidden="true" data-friend="${friend}" style="--portrait:${w}/${h};--fur:${fur};--lid-angle:${angle}deg;--idle-phase:${phase}s">${picture}${eyelids}</span>`
}
export function paintFriends(root: ParentNode = document) {
  fitArt(root, 'canvas[data-portrait]', (node) => faces(node.dataset.portrait!))
}

const outlines: Record<Painted, string> = {
  squirrel:
    'M19 38C17 20 30 9 51 9C74 7 87 22 87 38Q95 41 92 52C94 60 82 69 70 70Q51 78 35 71C21 71 9 62 12 51Q11 42 19 38Z',
  oli: 'M12 38C15 16 32 10 51 10C74 10 86 23 89 39C95 62 78 75 50 75C25 75 4 63 12 38Z',
  flora:
    'M15 37C18 17 30 9 50 9C70 9 83 21 86 38Q89 45 95 43Q94 47 91 48Q94 50 97 49Q95 55 89 57Q92 58 93 57C82 68 64 69 53 73C42 69 26 70 9 60Q13 60 14 59Q6 58 4 53Q8 53 10 51Q6 50 4 46Q12 46 15 37Z',
  mei: 'M11 37C14 17 28 8 49 8C73 8 87 20 89 39C98 64 77 74 50 74C23 74 4 64 11 37Z',
  duck: 'M12 42C12 17 33 11 50 11C75 11 89 25 89 43Q89 48 94 49Q92 52 89 52C93 67 69 75 52 75C28 75 7 66 12 52Q8 51 7 48Q11 48 12 42Z',
}
const bibs: Record<Painted, string> = {
  squirrel: 'M7 56C19 35 30 47 41 47Q55 39 64 46C77 48 86 36 96 53L96 78H6Z',
  oli: 'M6 48Q15 53 24 48C31 44 38 50 45 45Q51 40 59 45C73 50 76 41 95 49L96 79H6Z',
  flora:
    'M0 39C12 52 17 46 26 48Q21 48 20 45C43 53 45 42 51 40C64 48 70 50 83 44Q81 47 78 48Q89 47 99 40L99 80H0Z',
  mei: 'M2 62Q14 45 33 51Q50 40 67 50Q89 46 97 62L95 80H3Z',
  duck: 'M5 61Q14 46 24 47C35 45 37 52 49 48C65 44 77 43 94 54L95 80H3Z',
}
const crests: Record<Painted, string> = {
  squirrel: 'M37 17Q35 8 45 6Q42 10 45 11Q46 4 55 3Q51 6 52 9Q56 5 64 9Q58 9 55 16Q50 19 37 17Z',
  oli: 'M39 17Q34 16 30 13Q38 14 41 10Q39 9 35 8C42 5 49 10 54 7C61 3 65 6 66 9Q62 8 58 14Q54 18 39 17Z',
  flora: 'M33 18C36 9 45 6 54 6Q51 7 49 10C60 3 68 6 72 11Q62 8 59 15Q52 21 33 18Z',
  mei: 'M38 15Q40 9 46 9Q43 8 41 7C47 5 52 7 54 9Q58 6 64 8Q60 8 58 14Q52 19 38 15Z',
  duck: 'M36 17C26 14 30 6 36 7Q34 12 43 12C38 5 45 2 51 4Q48 7 51 10C57 4 65 6 65 11Q60 10 57 16Q44 23 36 17Z',
}

// Group short strokes by colour. Each path is built once, then clipped to
// the face after the cream cheeks and panda mask have been painted.
function nap(b: Brush, id: Painted) {
  const { cx, seed } = poses[id]
  const rand = random(seed)
  const paths = [new Path2D(), new Path2D(), new Path2D()]
  const down = id === 'duck'
  for (let i = 0; i < 1500; i++) {
    const x = 5 + rand() * 91
    const y = 8 + rand() * 63
    const side = (x - cx) / 35
    const length = (0.65 + rand() * 1.84) * (down ? 0.62 : 1)
    const dx = (side * (y < 34 ? 0.85 : 1.35) + rand() * 0.42 - 0.21) * length
    const dy = (y > 43 && y < 58 ? 0.15 - Math.abs(side) * 0.45 : 0.76 + rand() * 0.4) * length
    const p = paths[i % paths.length]
    p.moveTo(x, y)
    p.quadraticCurveTo(x + dx * 0.63, y + dy * 0.31, x + dx, y + dy)
  }
  b.stroke(paths[0], '#ffeac719', 0.29)
  b.stroke(paths[1], '#fff8d325', 0.16)
  b.stroke(paths[2], id === 'mei' ? '#80371d0d' : '#57202012', 0.18)
}

function tail(b: Brush) {
  const shape =
    'M29 91C11 87 2 72 2 50C2 31 9 19 23 19C42 19 44 43 29 46C18 48 15 36 23 33Q14 33 14 43Q15 56 33 65Z'
  const curl = b.path(shape, b.radial(10, 28, 54, '#ffd481', '#ec7720', '#ab350f', '#7b220d'), '#902e10', 0.5)
  b.clip(curl, () => {
    b.stroke(curl, b.linear(0, 20, 0, 80, '#fff3bbad', '#fbaf5248', '#b63e0800'), 2)
    b.path(
      'M23 23C2 28 4 58 9 65Q5 48 11 38Q7 51 12 57C9 35 22 28 31 30Q29 24 23 23',
      b.linear(8, 24, 8, 60, '#fff6cfc9', '#ffbc451f'),
    )
    for (let i = 0; i < 8; i++) {
      const d = i * 0.83
      b.stroke(`M${8 + d} 68Q${1 + d} 34 ${16 + d} ${24 + d}`, i % 2 ? '#90231230' : '#ffe3905c', 0.31)
    }
  })
}

function ears(b: Brush, id: Painted) {
  if (id === 'duck') return
  const { fur, dark } = colors[id]
  const outer = id === 'mei' ? dark : fur
  for (const side of [-1, 1]) {
    const near = side < 0
    const light = shine(outer, near ? 0.41 : 0.17)
    const inner = () => b.linear(0, -10, -1, 11, '#571019', '#ac3330', '#ed7d65', '#ffd793')
    if (id === 'squirrel' || id === 'flora') {
      const fox = id === 'flora'
      const x = fox ? 50 + side * 29 : 52 + side * 24
      const y = fox ? 22 : 25
      b.within(x, y, 0, side, 1, () => {
        const path = fox
          ? 'M-10 11C-6 -2 6 -14 12 -15Q19 -14 15 5Q15 12 9 17Z'
          : 'M-10 12Q-4 -1 4 -9Q8 -13 8 -17Q11 -15 12 -11Q15 -15 16 -18C19 -8 17 10 10 17Z'
        b.shadow(1.7, 1.5, 0.44)
        const ear = b.path(
          path,
          b.radial(10, -4, 19, light, outer, shade(outer, 0.42)),
          shade(dark, 0.34),
          0.46,
        )
        b.shadow()
        b.clip(ear, () => {
          b.path(
            'M-3 -5C5 -5 5 -10 9 -9Q11 -6 15 -7L20 -3V-23H-4Z',
            b.linear(10, -17, 8, -4, '#371328', '#773022', dark + '45'),
          )
          b.stroke(ear, b.linear(0, -15, 2, 10, '#fff0ab9c', '#ffc4675b', '#a12f0900'), 2)
          const velvet = b.path('M-4 9Q3 -6 11 -9Q15 4 9 12Z', inner(), '#8f291a', 0.39)
          b.stroke('M-3 6Q4 -8 11 -9Q13 -4 13 0', '#ffecb88c', 0.8)
          b.clip(velvet, () => {
            b.path(
              'M-3 9Q3 6 3 0L6 4Q8 2 9 -2Q10 1 9 6L14 3L13 14H-2Z',
              b.linear(5, 0, 7, 12, '#ffeec969', '#ffe8bd', fur),
            )
          })
        })
      })
      continue
    }
    const panda = id === 'mei'
    const x = 50 + side * (panda ? 28 : 33)
    const y = panda ? 18 : 28
    b.within(x, y, side * (panda ? 18 : 38), side, panda ? 1 : 0.79, () => {
      const r = panda ? 13.7 : 10.1
      b.shadow(1.23, 1.4, 0.47)
      const ear = b.oval(
        0,
        0,
        r,
        r,
        b.radial(2, -7, r * 1.62, light, outer, shade(outer, 0.48)),
        shade(dark, 0.4),
        0.49,
      )
      b.shadow()
      b.clip(ear, () => {
        b.stroke(ear, b.linear(0, -r, 0, r, '#fff7b590', '#f7a16b20', '#93341f1c'), 1.98)
        b.oval(1, 1, r * 0.69, r * 0.68, inner(), shade(outer, 0.52), 0.85)
        b.stroke('M-5 -6Q2 -13 8 -5', '#ffe5b350', 0.8)
        b.path('M-6 7Q-4 2 -1 0L0 4L4 2L5 7L10 6V12H-6Z', b.linear(0, 1, 0, 10, light + '86', outer))
      })
    })
  }
}

function pandaMask(b: Brush, side: number) {
  b.within(50 + side * 17.4, 41, -side * 9, side, 1, () => {
    const patch = b.path(
      'M-10 -7C-5 -16 5 -14 11 -3C20 14 9 18 -3 13C-12 10 -16 2 -10 -7',
      b.radial(0, -9, 22, '#695b60', '#362232', '#1d1420', '#34202d'),
    )
    b.stroke(patch, '#5834434d', 0.6)
    b.stroke('M-7 -10Q0 -17 9 -5', '#eee2cf44', 0.66)
  })
}

function face(b: Brush, id: Painted) {
  const { fur, bib, coat } = colors[id]
  const { cx, cy } = poses[id]
  const pale = id === 'mei' || id === 'duck'
  b.shadow(2.6, 3.2, 0.51)
  const shape = b.path(
    outlines[id],
    b.radial(40, 19, 62, shine(fur, 0.5), shine(fur, 0.16), fur, shade(fur, pale ? 0.19 : 0.39)),
    shade(fur, 0.53),
    0.46,
  )
  b.shadow()
  b.clip(shape, () => {
    // Warm reflected light at the top and the coloured bounce of the collar
    // under the chin keep the light fur legible against a pale order ticket.
    b.path(bibs[id], b.radial(cx - 3, 48, 36, shine(bib, 0.9), bib, mix(bib, fur, 0.22), shade(bib, 0.32)))
    b.path(shape, b.linear(0, 0, 100, 0, '#ffb75566', '#fff1be09', '#ffffe000', '#b7552111', '#600b165b'))
    b.path(shape, b.linear(0, 53, 0, 75, '#fff0d700', '#ffc8a400', mix(coat, '#67172b', 0.5) + '67'))
    if (id === 'mei') for (const side of [-1, 1]) pandaMask(b, side)
    nap(b, id)
    for (const side of [-1, 1]) {
      b.within(cx + side * 26, cy + 12.6, side * -7, 1, 0.73, () => {
        b.oval(0, 0, 14, 14, b.radial(0, 0, 13, '#ff6b52a3', '#ff885957', '#ffba8000'))
        b.oval(-1, -3, 9, 6, b.radial(-1, -3, 5, '#fff0c750', '#ffcab200'))
      })
    }
    b.stroke(shape, b.linear(5, 12, 72, 80, '#fffad4d9', '#ffc9715a', '#f588380d', '#54162644'), 2)
    b.stroke('M16 33Q22 14 43 10', '#fff8d240', 1.21)
  })
  // A small fan of locks catches the light on the crown.
  b.shadow(0.81, 0.61, 0.25)
  const locks = b.path(crests[id], b.linear(46, 3, 46, 18, shine(fur, 0.73), shine(fur, 0.27), fur + '00'))
  b.shadow()
  b.clip(locks, () => {
    b.stroke(locks, b.linear(0, 3, 0, 13, '#fffdd785', '#fff9df00'), 1.08)
    b.stroke('M38 15Q42 11 50 9Q56 5 61 7M43 16Q49 12 55 11', '#ffefbe58', 0.33)
  })
}

function eyes(b: Brush, id: Painted) {
  const { cx, cy, spread, sx, sy, look, lift } = poses[id]
  const lashes = id === 'flora' || id === 'mei' || id === 'duck'
  const iris = id === 'mei' ? '#9a523a' : id === 'oli' ? '#a26320' : '#c2590c'
  for (const side of [-1, 1]) {
    b.within(cx + side * spread, cy, 0, side * sx, sy, () => {
      const x = look * side - 0.46
      const y = lift + (side > 0 ? 0.16 : 0)
      b.shadow(1.76, -0.42, 0.41)
      const white = b.oval(
        0,
        0,
        8.13,
        8.49,
        b.linear(0, -8, 0, 8, '#854533', '#fdf4d7', '#fffcf0', '#f6c68f'),
        '#6c2b16',
        0.48,
      )
      b.shadow()
      b.clip(white, () => {
        b.oval(
          x,
          y,
          6.72,
          7.21,
          b.linear(0, -6, 0, 7, '#211120', '#432020', iris, '#fdae39'),
          '#351518',
          0.67,
        )
        const rays = new Path2D()
        for (let i = 0; i < 13; i++) {
          const a = 0.44 + i * 0.18
          const length = i % 2 ? 5.52 : 5.02
          rays.moveTo(x + Math.cos(a) * length, y + Math.sin(a) * length)
          rays.lineTo(x + Math.cos(a) * 6.1, y + Math.sin(a) * 6.55)
        }
        b.stroke(rays, '#ffe08a54', 0.23)
        b.oval(x, y - 0.38, 5.05, 5.61, b.radial(x, y, 6, '#100b0e', '#261019'))
        b.path(white, b.linear(0, -8, 0, 1, '#240f18ac', '#8d605f21', '#19091600'))
        b.stroke(`M${x - 3.1} ${y + 5.73}q3.7 2 6.8 -.34`, '#fff0b090', 0.38)
        b.oval(x - 2.64 * side, y - 3.03, 2.43, 2.08, '#fffdf8', undefined, 0, side * -19)
        b.oval(x + 2.91 * side, y + 2.32, 0.98, 1.04, '#fff3d4')
      })
      const edge = 'M-7.9 1Q-8 -7.5 -1 -8.55Q6 -9.24 8.2 -1.38'
      b.stroke(edge, '#421b17', lashes ? 1.34 : 1.12)
      b.stroke('M-6 -6Q0 -12 6 -6', '#ffd69e59', 0.4)
      if (lashes) {
        b.path('M3 -8Q7 -6 9 -10Q10 -7 6 -6Q9 -5 10.6 -7Q10 -3 7 -3Z', '#451d21')
      }
      const liftBrow = id === 'mei' ? 16.3 : id === 'squirrel' && side === -1 ? 14.2 : 12.6
      const angle = id === 'oli' ? 9 * side : id === 'flora' ? -7 * side : 0
      b.within(0.5, -liftBrow, angle, id === 'duck' ? 0.79 : 1, 1, () => {
        const dark = colors[id].dark
        b.shadow(0.7, 0.51, 0.33)
        b.path(
          'M-5.7 0Q-1.6 -5.3 4.8 -2.4C7.2 -1.1 6.3 0 4.6 -0.47Q0 -2 -4.8 1Q-6.3 1.4 -5.7 0',
          b.linear(0, -4, 0, 1, shine(dark, 0.38), dark, shade(dark, 0.35)),
        )
        b.shadow()
        b.stroke('M-4 -1.4Q-1.2 -4 3.6 -2.68', '#ffefad55', 0.46)
      })
    })
  }
}

function bill(b: Brush) {
  b.shadow(1.43, 1.4, 0.41)
  b.path(
    'M34 53C34 49 67 46 71 52C72 57 62 66 52 66Q37 66 34 53',
    b.linear(54, 51, 53, 67, '#b12d07', '#ff7410', '#ffb621', '#ffd865'),
    '#c85107',
    0.5,
  )
  b.shadow()
  const mouth = b.path('M36 54Q46 57 69 52C61 63 45 68 36 54', b.linear(54, 53, 52, 63, '#49111a', '#b4330e'))
  b.clip(mouth, () => {
    b.oval(53, 63, 10, 4, b.linear(53, 59, 53, 64, '#ff544e', '#ff9b67'))
    b.oval(50, 60.2, 1.6, 0.4, '#ffd5b5b0')
  })
  b.path(
    'M35 52C43 50 44 45 52 45C61 45 64 49 70 50C74 52 68 52 63 54Q46 59 35 55Q32 53 35 52',
    b.linear(53, 45, 54, 57, '#ffb214', '#ffca45', '#ff9311', '#e64a00'),
    '#be540c',
    0.45,
  )
  b.stroke('M35 53Q42 51 46 48Q50 44 58 47', '#fff394af', 0.8)
  b.oval(49, 47.8, 2.85, 0.82, '#fff3b1', undefined, 0, -19)
  for (const side of [-1, 1]) b.oval(52 + side * 6.1, 49.6, 1.09, 0.6, '#ba4408', undefined, 0, side * 26)
}

function smile(b: Brush, id: Exclude<Painted, 'duck'>) {
  const squirrel = id === 'squirrel'
  const panda = id === 'mei'
  const otter = id === 'oli'
  const fox = id === 'flora'
  const { cx } = poses[id]
  const x = cx + (squirrel ? 2 : otter ? -1.5 : 0.8)
  const { bib } = colors[id]
  const wide = otter ? 1.17 : squirrel ? 0.87 : fox ? 0.92 : 1
  const depth = panda ? 0.7 : otter ? 0.89 : 1
  b.within(x, panda ? 57 : 56, fox ? -8 : squirrel ? -5 : 1, wide, depth, () => {
    b.shadow(0.81, 0.34, 0.42)
    const lips = b.path(
      'M-10 -1Q-1 1 10 -2Q8.3 7 1.6 9Q-6 10 -10 -1',
      b.linear(0, -2, 0, 9, '#300d15', '#6b1421', '#b92324'),
      '#822c16',
      0.43,
    )
    b.shadow()
    b.clip(lips, () => {
      b.oval(1, 9, 7.6, 4.65, b.linear(0, 4, 0, 9, '#ed2444', '#ff7772', '#ffa187'))
      b.oval(-1.3, 5.78, 1.5, 0.42, '#ffa491c6', undefined, 0, -14)
      if (squirrel) {
        const tooth = b.linear(0, -1, 0, 4, '#c28762', '#fffcde', '#fffefa')
        for (const side of [-1, 1])
          b.within(0, -0.75, 0, side, 1, () => {
            b.path('M0 0H3.7L3.43 3.9Q3.1 5 0.25 4.7Z', tooth, '#bd8165', 0.2)
          })
      } else if (!panda) {
        b.path('M-7 -1Q-2 4 7 -1V-2H-7Z', b.linear(0, -3, 0, 2, '#c98c71', '#fffdef'))
      }
    })
  })
  for (const side of [-1, 1]) {
    const center = x + side * (otter ? 7.18 : 6.08)
    const width = otter ? 10.2 : squirrel ? 8.6 : 7.6
    b.oval(
      center,
      52.3,
      width,
      otter ? 5.56 : 4.5,
      b.radial(center - 1, 49, width * 1.2, shine(bib, 0.83), bib, shade(bib, 0.21), shade(bib, 0.08) + '26'),
      undefined,
      0,
      side * 9,
    )
    if (squirrel || otter)
      for (let i = 0; i < 3; i++)
        b.oval(center + side * (2.1 + i * 1.72), 51 + (i % 2) * 2.15, 0.58, 0.52, '#995739ad')
    if (otter) {
      for (const j of [-1, 0, 1]) {
        const x1 = x + side * 13,
          x2 = x + side * 22,
          x3 = x + side * (29 - j * j * 2)
        b.stroke(
          `M${x1} ${53 + j}Q${x2} ${51 + j * 3.6} ${x3} ${54 + j * 6.7}`,
          b.linear(x1, 0, x3, 0, '#77331ec0', '#5b2217cf', '#55241848'),
          0.52,
        )
      }
    }
  }
  b.within(x, panda ? 50 : 48.6, fox ? -6 : -2, wide, 1, () => {
    b.stroke('M0 3Q0 9 -9 7M0 6Q4 9 10 5', '#703122', 0.54)
    b.shadow(1.15, 1.22, 0.48)
    b.path(
      'M-6.91 -0.4Q-7 -4 0 -4.1Q7 -4 7 -0.6C6.75 1.8 2.2 4.5 0 4.45Q-5.8 3.5 -6.91 -0.4',
      b.radial(-2, -3, 9, squirrel ? '#d68755' : '#966556', '#442722', '#1d1118', '#421d1c'),
      '#55201d',
      0.32,
    )
    b.shadow()
    b.oval(-1.46, -2.05, 2.55, 0.88, '#ffedd1eb', undefined, 0, -10)
    b.stroke('M4 -2Q6 -1.5 5.5 0', '#ffe8c490', 0.57)
  })
}

function button(b: Brush, x: number, y: number, r: number) {
  b.shadow(0.75, 0.6, 0.45)
  b.oval(
    x,
    y,
    r,
    r,
    b.radial(x - r * 0.36, y - r * 0.51, r * 1.65, '#ffffdb', gold, '#9c3d09'),
    '#a8400f',
    0.32,
  )
  b.shadow()
  b.oval(x - r * 0.33, y - r * 0.5, 0.38 * r, 0.22 * r, '#fffcc3', undefined, 0, -26)
}

function sailorKnot(b: Brush) {
  b.shadow(0.96, 1, 0.39)
  for (const side of [-1, 1]) {
    b.within(51, 79, side * 4, side, 1, () => {
      b.path(
        'M-3 -2C5 -3 13 -7 17 -13L26 -4Q14 5 5 6Z',
        b.linear(0, -9, 3, 5, '#763f2e', '#f8ce90', '#fff8df', '#f3bd76'),
        '#774117',
        0.32,
      )
      b.stroke('M4 3Q13 3 23 -4', '#335994', 0.91)
      b.path(
        'M0 1C6 3 11 8 13 13L7 11L4 15Q4 7 -2 5Z',
        b.linear(0, 7, 9, 1, '#870c23', red, '#ff8170', '#af0b25'),
        '#81142e',
        0.26,
      )
    })
  }
  b.shadow()
  b.path('M45 77Q51 72 56 77Q58 84 51 84Q45 84 45 77Z', b.radial(49, 77, 7, '#ff9988', red, '#740f23'))
  b.stroke('M47 78Q49 76 52 76', '#ffd6a785', 0.5)
}

function outfit(b: Brush, id: Painted) {
  const { coat, dark } = colors[id]
  b.shadow(1.69, 1.1, 0.41)
  const shirt = b.path(
    'M12 95Q9 75 37 60L67 60Q91 74 89 95Z',
    b.linear(12, 81, 89, 84, shade(coat, 0.51), coat, shine(coat, 0.19), coat, shade(coat, 0.56)),
    shade(coat, 0.52),
    0.53,
  )
  b.shadow()
  b.clip(shirt, () => {
    b.path(shirt, b.linear(0, 64, 0, 95, '#330920da', '#57211700', '#f0d99832', '#40122383'))
    b.path('M12 79Q18 76 29 82Q17 79 15 91Z', '#ffec9c69')
    b.stroke('M82 88Q72 82 75 78Q67 77 63 84', '#300e1a3d', 1.24)
    if (id === 'oli') {
      for (const y of [83, 89, 95]) b.stroke(`M13 ${y}q33 4 77 -1`, '#ffedca', 2.43)
      b.stroke('M12 95Q43 93 86 95', '#4b1f1656', 1.5)
    } else if (id === 'mei') {
      const silk = b.linear(32, 63, 57, 91, '#70431c', '#ec9f58', '#fed88a', '#fff6d8', '#c67930')
      b.path('M30 66Q51 78 71 89L56 90L19 67Z', silk, '#62422c', 0.45)
      b.path('M81 63Q60 76 37 96H23L70 61Z', silk, '#586231', 0.38)
      b.stroke('M29 96Q43 84 78 65', red, 1.26)
      b.stroke('M22 94Q54 86 80 94', shade(coat, 0.43), 3.2)
      b.stroke('M33 95Q54 87 70 95', gold, 0.78)
    } else if (id === 'squirrel' || id === 'flora') {
      for (const side of [-1, 1]) {
        b.within(50, 80, 0, side, 1, () => {
          const strap = id === 'squirrel' ? '#98be35' : '#dc4162'
          b.path(
            'M16 -16L27 -11L17 13L6 10Z',
            b.linear(12, -9, 17, 7, shade(strap, 0.54), strap, coat),
            dark,
            0.3,
          )
          b.stroke('M17 -14L8 10', '#ffdfa886', 0.6)
          button(b, 15, -0.8, 2.12)
        })
      }
    } else {
      b.path(
        'M28 66L19 74Q23 82 31 79Q36 86 43 80Q49 86 54 80Q63 86 69 79Q77 82 83 73L70 67Z',
        b.linear(42, 64, 43, 82, '#a66727', '#ffd398', '#fffef3'),
        '#b4500b',
        0.49,
      )
    }
  })
  if (id === 'oli') sailorKnot(b)
  else if (id === 'mei') {
    button(b, 53, 83, 2.4)
    head(b, 'camellia.pink', 58, 88, 8, 16, true)
  } else {
    const hue = id === 'duck' ? '#195bab' : id === 'flora' ? '#18af9e' : '#f89715'
    if (id === 'flora') {
      b.path('M23 67Q48 80 71 65L70 71Q48 91 23 72Z', b.linear(18, 68, 51, 78, '#004850', hue, '#05b295'))
    }
    const offset = id === 'flora' ? 59 : id === 'duck' ? 50 : 49
    b.within(offset, 76, id === 'flora' ? -19 : id === 'duck' ? 5 : -5, 0.61, 0.52, () => bow(b, hue))
    button(b, 51, 90.5, 1.96)
  }
}

function paw(b: Brush, id: Painted, side: number) {
  const { fur, dark } = colors[id]
  const coat = id === 'mei' ? dark : id === 'flora' ? '#b54618' : fur
  const raised = (id === 'squirrel' && side < 0) || (id === 'duck' && side > 0)
  const x = 50 + side * (id === 'squirrel' ? 21 : id === 'oli' ? 26 : 24)
  const y = raised ? 87.6 : 89.4
  b.within(x, y, side * (raised ? -9 : 3), side, 1, () => {
    b.shadow(1.02, 0.75, 0.52)
    if (id === 'duck') {
      const wing = b.path(
        'M12 5Q6 10 -11 8Q-15 6 -11 4Q-16 5 -16 1Q-16 -2 -12 -3C-18 -10 -3 -12 7 -8Q16 -3 12 5',
        b.radial(-5, -6, 19, '#fffdd9', '#ffec68', '#ffb314', '#da6512'),
        '#b95b07',
        0.41,
      )
      b.shadow()
      b.stroke('M-12 -3Q-6 -5 1 -3M-12 4Q-5 2 4 3', '#de7616b8', 0.69)
      b.stroke('M-13 -2Q-4 -5 0 -2M-10 5Q-4 3 2 4', '#fffce299', 0.86)
      b.clip(wing, () => b.stroke(wing, b.linear(0, -9, 0, 6, '#fffde697', '#ed821122'), 1.91))
      return
    }
    const palm = b.path(
      'M-14 3C-15 -4 -6 -9 2 -9C10 -9 16 -3 14 4Q12 8 4 7.3Q-1 9 -5 7.6Q-13 8 -14 3',
      b.radial(side * -3, -6, 17.4, shine(coat, 0.47), shine(coat, 0.13), coat, shade(coat, 0.45)),
      shade(coat, 0.53),
      0.41,
    )
    b.shadow()
    b.clip(palm, () => {
      b.stroke(palm, b.linear(0, -8, 0, 8, '#ffe0aa85', '#fff6db07', '#49101d61'), 1.73)
      for (const at of [-5, 3]) {
        b.within(at, 0, 0, 1, 1, () => {
          b.path('M-4 -2Q1 0 0 8L4 10Q4 2 -4 -2', b.linear(0, -2, 0, 8, '#57141609', '#49142083'))
          b.stroke('M-2 0Q1 3 0 8', shade(coat, 0.65) + 'b4', 0.56)
          b.stroke('M-3 -0.5Q-0.7 2 -1.12 5', '#ffe8c050', 0.87)
        })
      }
    })
  })
}

const faces = cached(5, (key) =>
  stamp(384, (b) => {
    const id = key as Painted
    if (id === 'squirrel') tail(b)
    outfit(b, id)
    for (const side of [-1, 1]) paw(b, id, side)
    b.within(50, 43, poses[id].angle, 1, 1, () => {
      b.c.translate(-50, -43)
      ears(b, id)
      face(b, id)
      eyes(b, id)
      if (id === 'duck') bill(b)
      else smile(b, id)
      if (id === 'mei' || id === 'flora' || id === 'duck') {
        b.shadow(1.43, 1.32, 0.45)
        if (id === 'flora') head(b, 'daisy.white', 22, 21, 17.4, -12, true)
        else if (id === 'mei') head(b, 'camellia.pink', 23, 18, 19.8, -9, true)
        else head(b, 'forgetmenot.sky', 24, 21, 17.6, 8, true)
        b.shadow()
      }
    })
  }),
)

// The groom’s expression belongs to the wedding vignette only.
function groomFeatures(b: Brush) {
  for (const side of [-1, 1])
    b.within(53 + 15.5 * side, 40.5, -4, side, 1, () => {
      b.shadow(1.7, -0.8, 0.37)
      b.oval(0, 0, 8.35, 8.65, b.linear(0, -8, 0, 8, '#ce9e7a', '#fff3cd', '#fffdf8'), '#4b2316', 0.63, -6)
      b.shadow()
      b.oval(
        -0.48,
        0,
        6.6,
        7.44,
        b.linear(0, -6, 0, 7, '#210f0e', '#301613', '#a64402', '#fb9d23'),
        '#351515',
        0.48,
      )
      b.oval(-0.48, -0.4, 5.25, 5.92, '#200f18')
      b.oval(-0.55 - side * 2.35, -3.18, 2.52, 2.15, '#fffdf9', undefined, 0, -18)
      b.oval(-0.8 + side * 2.8, 2.4, 0.94, 0.91, '#fff9e4')
      b.stroke('M-7.8 1.4 C-8.3 -9.1 3 -12.8 8 -4.6', '#43191a', 1.33)
      const eyebrow = '#793719'
      b.stroke('M-3.4 -11.2Q2 -16 6.6 -12', eyebrow, 1.66)
      b.stroke('M-3.4 -12Q2 -16.9 6.6 -13', '#fffbcc4a', 0.56)
    })
  b.path(
    'M43 56Q51 59 64 54Q62 65 54 65Q48 65 43 56',
    b.linear(53, 56, 52, 65, '#311113', '#9b2218'),
    '#77240d',
    0.5,
  )
  b.path('M49 63Q53 59 60 61Q55 67 49 63', b.linear(50, 59, 48, 64, '#ff4a52', '#ff8876'))
  b.path('M45 56Q51 59 62 55Q59 60 52 59Q49 59 45 56', '#fffdf3')
  const snow = '#fff1d0'
  for (const s of [-1, 1]) {
    b.oval(
      53 + s * 6.92,
      53.35 - s * 0.58,
      8.5,
      4.2,
      b.radial(53 + s * 7, 51, 10, shine(snow, 0.6), snow, shade(snow, 0.23)),
    )
  }
  b.stroke('M54 52Q52 58 45 56Q50 58 54 55Q57 57 63 54', '#5e2a19', 0.55)
  b.shadow(1.47, 1.2, 0.39)
  b.path(
    'M47 48Q48 44 55 44Q63 44 61 49Q58 54 54 53Q48 52 47 48',
    b.radial(53, 45, 9, '#895846', '#3b201b', '#130c13'),
    '#5c240e',
    0.38,
  )
  b.shadow()
  b.oval(52, 46.6, 2.74, 0.94, '#fffbeacc', undefined, 0, -13)
  b.stroke('M58 46Q60 46.5 60 48', '#fffce69a', 0.69)
}

// The wedding portrait wears a dark morning coat and a silk top hat.
export function groomPortrait(b: Brush) {
  const dark = '#581f0e',
    cream = '#ffca83',
    chestnut = '#a84d1d'
  const fur = (x: number, y: number, d: number) => b.radial(x, y, d, '#ffb35b', '#d66a20', chestnut, dark)
  const metallic = (x: number, y: number, r: number) => b.radial(x, y, r, '#ffffe4', '#ffcb50', '#bc5809')
  b.shadow(1.7, 1.8, 0.46)
  b.path(
    'M9 99Q5 79 30 68H73Q93 78 92 99Z',
    b.linear(9, 90, 90, 87, '#0e1331', '#41537b', '#192742', '#475683', '#11193c'),
    '#15162c',
    0.67,
  )
  b.shadow()
  b.path('M31 70L50 98L68 70', b.linear(47, 73, 55, 92, '#bf987f', '#fffceb', '#fff1bb'))
  for (const side of [-1, 1])
    b.within(50, 76, 0, side, 1, () => {
      b.path(
        'M0 22L15 -6L27 1L18 3L22 7Z',
        b.linear(6, 5, 21, 17, '#17192a', '#516086', '#1a1731'),
        '#231428',
        0.57,
      )
      b.stroke('M0 22L21 7L17 4', '#91a5bd', 0.36)
      b.shadow(1.15, 0.88, 0.4)
      b.oval(28, 16, 15.8, 7.63, fur(24, 12, 17), dark, 0.38, 7)
      b.shadow()
      b.oval(27, 12, 6, 1.85, '#ffc0794a')
      for (const at of [17, 22, 28]) b.stroke(`M${at} 16q-2 2 -1.6 6`, dark + '95', 0.5)
    })
  b.oval(50, 92, 1.9, 1.9, metallic(49, 91, 3))
  b.within(50, 81, 1, 0.62, 0.47, () => bow(b, '#9b1740'))
  b.within(50, 48, 3, -0.972, 0.942, () => {
    b.c.translate(-50, -43)
    for (const side of [-1, 1])
      b.within(50 + side * 30, 26, side * 27, 1, 1, () => {
        b.oval(0, 0, 14.4, 14.3, fur(-5, -6, 26), dark, 0.72)
        b.oval(0, 1.3, 9.3, 10, b.linear(0, -9, 0, 12, '#611f14', '#ea7450', '#ffcb9c'), dark, 0.72)
        b.stroke('M-7 -11Q2 -17 10 -9', '#ffeeab92', 1.18)
      })
    b.shadow(2.4, 2.52, 0.47)
    const face = b.path(
      'M9 44C10 17 28 11 48 11Q87 12 91 45C99 67 72 77 50 77S0 69 9 44',
      fur(55, 17, 70),
      dark,
      0.72,
    )
    b.shadow()
    b.clip(face, () => {
      b.stroke(face, b.linear(18, 21, 8, 66, '#fff6b8bf', '#ffeaa650', '#94340b44'), 2.57)
      const k = random(53)
      for (let i = 0; i < 1010; i++) {
        const x = 5 + k() * 92,
          y = 10 + k() * 64
        b.stroke(
          `M${x} ${y}q${(x - 51) * 0.05} 1 ${(x - 50) * 0.069} 2`,
          i % 2 ? '#ffebaf25' : '#681d0f18',
          0.24,
        )
      }
      for (const side of [-1, 1])
        b.oval(
          54 + side * 28,
          50,
          12,
          7,
          b.radial(54 + side * 28, 50, 10, '#fb6348a5', '#f1943135', '#ff8b1400'),
        )
      b.oval(
        54,
        58,
        22,
        17,
        b.radial(54, 49, 22, '#fff1c5', cream, '#d58437'),
        shade(chestnut, 0.21),
        0.34,
        -3,
      )
    })
    groomFeatures(b)
  })
  b.within(56, 15, 12, 1, 1, () => {
    b.shadow(0.85, 1.3, 0.51)
    b.oval(0, 4, 25.9, 4.7, b.linear(0, 0, 0, 10, '#54617d', '#191629', '#151228'), '#362333', 0.39)
    b.shadow()
    b.path(
      'M-16 4L-18 -9Q0 -13 18 -9L16 4Q0 9 -16 4',
      b.linear(-18, 1, 18, 1, '#111831', '#343a5f', '#727998', '#353955', '#0c1128', '#393d59'),
      '#18132b',
      0.43,
    )
    b.oval(0, -9, 18, 2, b.linear(0, -12, 1, -7, '#959cc3', '#252d53'), '#25233e', 0.36)
    b.path(
      'M-16 4L-16.5 .4Q0 4 16.4 .3L16 4Q0 7.8 -16 4',
      b.linear(-19, 0, 18, 0, '#651032', '#ca2953', '#ff95a8', '#bd2148', '#751433'),
      '#551b2b',
      0.37,
    )
    head(b, 'daisy.white', 13, 1, 10, 12, true)
  })
  head(b, 'daisy.pink', 67, 83, 10, 15, true)
}
