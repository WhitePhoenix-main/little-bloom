import type { Profile } from './profile'
import { balance } from './shop'
import { get } from './ui'
import css from './forest-header-study.css?inline'

// The optional animation shares the live header and its original controls.
export function headerStudy(panel: HTMLElement) {
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)

  let previous: Profile['forest'] | undefined
  let day = -1
  return (p: Profile) => {
    if (p.forest === previous && p.shift.state.day === day + 1) {
      celebrate(panel)
    }
    previous = p.forest
    day = p.shift.state.day
  }
}

// Coins have already been credited at the counter. This never changes the
// wallet, the purchase price or the state that is written to a save.
function celebrate(panel: HTMLElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const destination = get('wallet').querySelector<HTMLElement>('.coin')!
  const target = destination.getBoundingClientRect()
  const origin = panel.querySelector<HTMLElement>('.forest-light')!.getBoundingClientRect()
  const x = origin.x + origin.width / 2 - target.x - target.width / 2
  const y = origin.y + origin.height / 2 - target.y - target.height / 2
  const flight = balance.shifts.flightMs
  const scatter = [0, -0.75, 0.6, -0.42, 0.34, 0]
  for (const [i, offset] of scatter.entries()) {
    const coin = document.createElement('i')
    coin.className = 'coin forest-prize'
    coin.setAttribute('aria-hidden', 'true')
    coin.style.left = target.x + 'px'
    coin.style.top = target.y + 'px'
    coin.style.fontSize = target.width + 'px'
    panel.append(coin)
    const tween = coin.animate(
      [
        { transform: `translate(${x}px,${y}px) scale(.5)`, opacity: 0 },
        {
          transform: `translate(${x + offset * target.width}px,${y * 0.93}px) scale(1.05)`,
          opacity: 1,
          offset: 0.22,
        },
        {
          transform: `translate(${x * 0.5 + offset * target.width}px,${y * 0.52}px) rotateY(90deg)`,
          opacity: 1,
          offset: 0.65,
        },
        { transform: 'translate(0,0) rotateY(180deg)', opacity: 1 },
      ],
      { duration: flight * 1.55, delay: flight * 0.22 * i, fill: 'backwards' },
    )
    tween.onfinish = tween.oncancel = () => coin.remove()
  }
  destination.animate(
    [
      { filter: 'brightness(1)' },
      { filter: 'brightness(1.65) drop-shadow(0 0 .11em #ffec46)' },
      { filter: 'brightness(1)' },
    ],
    { duration: flight * 1.4, delay: flight * 1.36 },
  )
}
