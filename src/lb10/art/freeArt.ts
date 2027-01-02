import { Brush, cached, canvas, random, stamp } from './brush'
import { cottage } from './cottage'
import { bush, growTree } from './grove'
import { head } from './petals'
import { fitArt } from './draw'
import type { Shop } from '../order'

export const storefront = (shop: Shop) => `<canvas data-storefront="${shop}" aria-hidden="true"></canvas>`
export const dayArt = (id: 'rainbow' | 'pairs') => `<canvas data-day-art="${id}" aria-hidden="true"></canvas>`

const scene = cached(4, (shop) => {
  const out = canvas(560, 448)
  const b = new Brush(out.getContext('2d')!)
  const lake = shop === 'lake',
    east = shop === 'east'
  const rnd = random(820)
  b.c.scale(2, 2)
  const sky = east ? ['#ec85ac', '#ffebac', '#fff6c4'] : ['#41c3fc', '#b1f1ff', '#fff1b1']
  b.path('M-3 -3H283V226H-3Z', b.linear(0, 0, 0, 157, ...sky))
  b.oval(203, 48, 90, 90, b.radial(203, 48, 88, '#fffefdaa', '#fff8b911'))
  b.oval(203, 48, 26, 26, b.linear(183, 22, 207, 75, '#fffde5', '#fff593'))
  for (const x of [51, 100, 241]) {
    const y = 30 + rnd() * 40
    for (let j = 0; j < 3; j++) b.oval(x + j * 12, y - 2 * j, 20 - j * 4, 4 + j * 2, '#ffffe998')
  }
  for (let i = 0; i < 8; i++) {
    const x = i * 48 - 15,
      y = 115 + rnd() * 18
    b.oval(
      x,
      y,
      54,
      30 + rnd() * 26,
      b.linear(x, y - 48, x, y, east ? '#bf738a' : '#58ad94', east ? '#ffbf90' : '#c3d257'),
    )
  }
  b.path(
    'M-2 124H284V225H-2Z',
    lake
      ? b.linear(0, 124, 0, 213, '#28bcca', '#6eefe1', '#03849e')
      : b.linear(0, 124, 0, 224, '#bad840', '#95c72b', '#327519'),
  )
  if (lake) for (let i = 0; i < 90; i++) b.oval(rnd() * 280, 128 + rnd() * 90, rnd() * 16, 0.7, '#ffffcda9')
  else
    for (let i = 0; i < 90; i++)
      b.oval(rnd() * 280, 125 + rnd() * 90, 1 + rnd() * 2, 1 + rnd() * 1.5, i % 2 ? '#f1f851' : '#ffffe883')
  for (const side of [-1, 1]) {
    const x = 140 + side * 131
    growTree(b, x, 147, 91, east ? 3 : side + 1)
    bush(b, x, 161, 53, side + 5)
  }
  if (lake) {
    for (let i = 0; i < 5; i++) {
      const x = 32 - i * 6
      b.path(
        `M${x} ${161 + i * 13}h${280 - x * 2}l5 13H${x - 5}Z`,
        b.linear(0, 161 + i * 13, 0, 174 + i * 13, '#fff6bb', '#e59a3d', '#ab5521'),
        '#824212',
        1.25,
      )
    }
  } else b.path('M86 168Q139 182 68 230H234Q170 191 188 164Z', b.linear(0, 172, 0, 220, '#dfa04c', '#fff0a8'))
  b.oval(140, 179, 93, 15, b.radial(140, 179, 96, '#3b1b0970', '#3d350502'))
  b.c.drawImage(cottage(shop + ':1'), 48, 0, 184, 184)
  for (let j = 0; j < 12; j++) {
    const id = ['daisy.white', 'tulip.red', 'daisy.yellow', 'peony.pink'][j % 4]
    const x = (j % 2 ? 282 : -2) + (j % 2 ? -1 : 1) * rnd() * 50
    head(b, id, x, 181 + rnd() * 36, 21 + rnd() * 11, rnd() * 45 - 24, true)
  }
  return out
})
const eventIcon = cached(2, (key) =>
  stamp(176, (b) => {
    if (key === 'pairs') {
      for (const s of [-1, 1]) {
        b.within(50 + s * 19, s < 0 ? 35 : 59, s * 14, 0.58, 0.58, () => {
          b.c.translate(-50, -50)
          const hue = s < 0 ? '#e0482d' : '#009e8e'
          b.shadow(3, 3)
          b.path(
            'M12 30H88V88Q86 92 81 92H19Q12 92 12 86Z',
            b.linear(9, 0, 92, 0, '#fffa8a', '#f7a42a', '#d06104'),
            '#94320d',
            2,
          )
          b.path('M5 18H95V40H5Z', b.linear(0, 16, 0, 40, '#fffb9b', '#ffc42d', '#ff8a0b'), '#ad4200', 2)
          b.shadow()
          b.path('M41 19H59V92H41Z', b.linear(40, 0, 59, 0, hue, '#fff8df', hue))
          for (const d of [-1, 1]) b.oval(50 + d * 14, 12, 17, 8, hue, '#fff8bf', 2, d * -18)
          b.oval(50, 16, 8, 7, hue, '#fffce2', 2)
        })
      }
      return
    }
    const colors = ['#dd1763', '#f5700e', '#ffcc13', '#66b32d', '#0ca8dd', '#9555d4']
    b.shadow(2, 2, 0.34)
    for (const [i, tint] of colors.entries()) {
      const r = 42 - i * 5.2
      b.stroke(`M${50 - r} 70A${r} ${r} 0 0 1 ${50 + r} 70`, tint, 6.1)
      b.shadow()
    }
    for (const x of [18, 82])
      for (const [dx, y, r] of [
        [-8, 72, 9],
        [7, 72, 10],
        [0, 65, 11],
      ])
        b.oval(x + dx, y, r, r, b.radial(x + dx - 3, y - 3, r + 4, '#ffffff', '#fffce4', '#ade1f6'))
  }),
)
export function paintDayArt(host: HTMLElement) {
  fitArt(host, '[data-storefront]', (n) => scene(n.dataset.storefront!))
  fitArt(host, '[data-day-art]', (n) => eventIcon(n.dataset.dayArt!))
}
