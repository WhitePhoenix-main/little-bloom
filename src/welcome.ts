import { balance } from './shop'
import type { Profile } from './profile'
import { tr } from './i18n'
import { welcomeRibbon } from './welcome-art'
import { friends, greet } from './welcome-friends'
import coin from './art/coin.webp?inline'
import sun from './art/sun.webp?inline'
import daisy from './art/welcome-daisy.svg?inline'
import dew from './art/golden-dew.svg?inline'
import './welcome.css'

const timing = balance.welcome

function rewards(gift: NonNullable<Profile['welcomeGift']>) {
  const items = [
    { src: coin, count: gift.coins, name: tr('Монеты', 'Coins'), target: '#wallet .coin' },
    { src: dew, count: gift.dew, name: tr('Золотая роса', 'Golden dew'), target: '#prepare-garden' },
    { src: daisy, count: gift.daisies, name: tr('Ромашки', 'Daisies'), target: '#forest-stock-open' },
    { src: sun, count: gift.sun, name: tr('Заряды солнца', 'Sunshine'), target: '#forest-power img' },
  ]
  return items
    .filter((item) => item.count > 0)
    .map(
      ({ src, count, name, target }, i) =>
        `<li style="--slot:${i}" title="${name}" aria-label="${name} +${count}" data-target="${target}">
      <span class="welcome-icon"><img src="${src}" alt="" draggable="false"></span><b>+${count}</b>
    </li>`,
    )
    .join('')
}

// Two small showers from the corners. The arcs scale with the viewport, including mid-flight rotation.
function confetti() {
  const colors = ['#ff436c', '#ffc728', '#47ebc5', '#fc77dd', '#5bcaff', '#fff884']
  return Array.from({ length: timing.confettiCount }, (_, i) => {
    const side = i % 2 ? 1 : -1
    const dx = ((i * 13) % 47) - 13
    const lift = 21 + ((i * 19) % 51)
    return `<i style="left:${50 - side * 27}%;--dx:${side * dx}vw;--lift:${lift}dvh;
      --turn:${side * (2 + (i % 3))}turn;--offset:${((i * 7) % 17) / 65};color:${colors[i % colors.length]}"></i>`
  }).join('')
}

function collect(dialog: HTMLDialogElement) {
  const duration = timing.collectMs
  for (const cell of dialog.querySelectorAll<HTMLElement>('[data-target]')) {
    const icon = cell.querySelector('img')!
    const target = document.querySelector(cell.dataset.target!)!.getBoundingClientRect()
    const from = icon.getBoundingClientRect()
    const x = target.x + target.width / 2 - from.x - from.width / 2
    const y = target.y + target.height / 2 - from.y - from.height / 2
    icon.animate(
      [
        { transform: 'scale(1)' },
        {
          transform: `translate(${x * 0.32}px, ${y * 0.32 - innerHeight * 0.08}px) scale(1.12)`,
          offset: 0.38,
        },
        { transform: `translate(${x}px, ${y}px) scale(.38)` },
      ],
      { duration, easing: 'ease-in-out', fill: 'forwards' },
    )
  }
  return dialog.animate([{ opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration }).finished
}

export function welcomeScreen(profile: Profile, save: () => void, resume: () => void) {
  let gift = profile.welcomeGift
  if (!gift) return
  const dialog = document.createElement('dialog')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const title = tr('Добро пожаловать!', 'Welcome!')
  dialog.id = 'welcome'
  dialog.setAttribute('aria-label', title)
  dialog.setAttribute('aria-describedby', 'welcome-items')
  dialog.style.cssText = `--map:${timing.mapMs}ms;--enter:${timing.entranceMs}ms;--step:${timing.giftStepMs}ms;
    --shower:${timing.confettiMs}ms;--gleam:${timing.gleamMs}ms;--collect:${timing.collectMs}ms`
  dialog.innerHTML = `<div class="welcome-shade"></div>
    <div class="welcome-confetti" aria-hidden="true">${confetti()}</div>
    ${friends()}
    <div class="welcome-heading">${welcomeRibbon(title)}
      <p>${tr('Подарок от друзей', 'A gift from your friends')}</p>
    </div>
    <ul id="welcome-items">${rewards(gift)}</ul>
    <button id="welcome-claim" type="button" autofocus>${tr('Нажми, чтобы получить', 'Tap to collect')}</button>`
  const list = dialog.querySelector('#welcome-items')!
  const button = dialog.querySelector<HTMLButtonElement>('#welcome-claim')!
  const map = document.querySelector('main')!
  map.style.setProperty('--welcome-delay', timing.mapMs + 'ms')
  map.style.setProperty('--welcome-fade', timing.entranceMs * 0.63 + 'ms')
  document.body.append(dialog)
  const started = performance.now()
  dialog.showModal()
  greet(dialog, reduced)
  dialog.oncancel = (event) => {
    if (button.disabled) event.preventDefault()
  }
  // An idle harvest while the tab was away can fill the last space in the basket.
  function refresh() {
    const updated = profile.welcomeGift
    if (!document.hidden && updated && gift?.daisies !== updated.daisies) {
      gift = updated
      list.innerHTML = rewards(updated)
    }
  }
  document.addEventListener('visibilitychange', refresh)
  dialog.onclose = () => {
    document.removeEventListener('visibilitychange', refresh)
    map.style.removeProperty('--welcome-delay')
    map.style.removeProperty('--welcome-fade')
    dialog.remove()
    resume()
  }
  dialog.onkeydown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!event.repeat) button.click()
    }
  }
  dialog.onclick = async () => {
    if (dialog.inert || button.disabled || !dialog.open || document.hidden) return
    // Don't turn a tap on the last loading frame into an invisible claim.
    if (!reduced.matches && performance.now() - started < timing.mapMs + timing.entranceMs) return
    if (!profile.claimWelcome()) return
    button.disabled = true
    save()
    try {
      if (!reduced.matches) {
        dialog.classList.add('collecting')
        await collect(dialog)
      }
    } finally {
      dialog.close()
    }
  }
  return dialog
}
