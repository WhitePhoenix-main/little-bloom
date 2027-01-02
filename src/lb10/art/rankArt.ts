import { cached, stamp } from './brush'
import { feature } from './features'
import { head, foliage } from './petals'
import { plank } from './grove'
import { fitArt } from './draw'

export const rankArt = (id: string) => `<canvas data-rank-art="${id}" aria-hidden="true"></canvas>`
const prize = cached(9, (id) => {
  if (id === 'arch' || id === 'album') return feature(id)
  if (id === 'boxes') return feature('decor:daisy.coral:tulip.red:lavender.violet')
  return stamp(256, (b) => {
    const brass = b.linear(12, 0, 89, 0, '#a74b0c', '#fed94f', '#fff7af', '#d97505', '#fecb4f')
    if (id === 'sign') {
      b.stroke('M20 46L49 11L81 46', '#683309', 3)
      b.stroke('M20 45L49 10L81 45', '#f4ac52', 1.2)
      b.oval(49, 12, 4, 4, brass, '#954b12')
      b.shadow(3, 3)
      plank(b, 8, 36, 84, 38, '#a8521b', 10)
      b.shadow()
      b.stroke('M16 42H84M16 69H84', brass, 2)
      for (const s of [-1, 1]) foliage(b, 51, 54, s * 85, 33, 23)
      head(b, 'daisy.yellow', 50, 54, 34, 8, true)
      return
    }
    if (id === 'lanterns') {
      for (const x of [30, 70])
        b.within(x, x === 30 ? 43 : 53, x === 30 ? 6 : -7, 0.85, 0.85, () => {
          b.stroke('M0 0V-49', '#8b410c', 2)
          b.stroke('M0 24V43', '#ff942b', 6)
          b.shadow(4, 4)
          b.oval(0, 0, 24, 30, b.radial(-7, -3, 36, '#fff484', '#ff4e10', '#ae0810'), '#a03318', 1.3)
          b.shadow()
          for (let i = -1; i < 2; i++) b.stroke(`M0 -28 Q${i * 29} 0 0 28`, '#9b251998', 1.5)
          for (const y of [-27, 27]) plank(b, -12, y - 5, 24, 9, '#eb852b', 4)
          b.spark(-9, -7, 7)
        })
      return
    }
    if (id === 'canopy') {
      for (const x of [14, 82]) plank(b, x, 38, 5, 45, '#eb9728', 4)
      b.path('M5 45L21 12H79L95 45Z', b.linear(0, 13, 0, 45, '#ea4072', '#ff79b6', '#b61946'), '#af430b', 1.5)
      for (let i = 0; i < 5; i++) {
        const x = 5 + i * 18,
          u = 21 + i * 11.6
        const fill =
          i % 2
            ? b.linear(0, 10, 0, 60, '#ffecb6', '#fffffe', '#feca6f')
            : b.linear(0, 10, 0, 60, '#c60941', '#ff577a', '#a70b45')
        b.path(`M${u} 12h11.6L${x + 18} 45H${x}Z`, fill, '#91250766', 0.55)
        b.shadow(2, 2)
        b.path(`M${x} 45h18v6q-9 19 -18 0Z`, fill, '#b7410c', 0.75)
        b.shadow()
      }
      b.stroke('M6 45H94M22 13H78', brass, 2.4)
      for (const s of [-1, 1])
        head(b, s < 0 ? 'daisy.white' : 'daisy.coral', 50 + s * 27, 75, 29, s * 16, true)
      return
    }
    b.shadow(4, 2)
    plank(b, 13, 43, 74, 40, '#b45d24', 4)
    b.path('M14 30H83L96 52H4Z', b.linear(0, 30, 0, 52, '#d0772f', '#ffca62', '#e99536'), '#9c4016', 2)
    b.shadow()
    plank(b, 4, 47, 92, 9, '#fdb943', 4)
    b.stroke('M18 61H82M17 76H82', brass, 2.2)
    b.path(
      'M37 33H63V82L50 90L37 82Z',
      b.linear(37, 39, 65, 57, '#087367', '#21c7ac', '#007e6d'),
      '#ffec93',
      1.4,
    )
    head(b, 'daisy.yellow', 50, 66, 21, -4)
    head(b, 'tulip.red', 27, 28, 33, 9, true)
    head(b, 'lavender.violet', 75, 28, 33, 14, true)
  })
})
export const paintRanks = (host: HTMLElement) =>
  fitArt(host, '[data-rank-art]', (n) => prize(n.dataset.rankArt!))
