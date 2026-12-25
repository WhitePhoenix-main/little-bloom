import { tr, language } from './i18n'
import { Lake } from './lake'
import type { Profile } from './profile'
import { balance } from './shop'
import { artFor, flowerFor, get } from './ui'
import { lock } from './service-art'
import './garden-ui.css'

export const sprout = `<svg viewBox="0 0 48 48" aria-hidden="true">
<path fill="#fff49c" d="M22 35q2-15 10-19l2 3q-7 6-7 16z"/>
<path fill="#518f36" d="M24 24Q22 6 45 4q2 21-21 20M24 29Q3 30 3 12q21-2 21 17"/>
<path fill="#b9ec55" d="M24 22Q22 5 45 2q2 20-21 20M24 26Q3 27 3 10q21-2 21 16"/>
<path fill="#eaff8c" d="M24 22Q22 5 45 2Q32 9 24 22M24 26Q3 27 3 10q13 6 21 16"/>
<path fill="#bc5036" d="M10 31h28l-3 12q-10 4-22 0z"/>
<path fill="#ff9851" d="M10 31h28l-3 9q-10 4-22 0z"/>
<rect fill="#ffdf91" x="7" y="27" width="34" height="8" rx="4"/>
</svg>`

const counterIcon = `<svg viewBox="0 0 48 48" aria-hidden="true">
<path d="M11 8Q5-3 3 6q-1 7 11 16zm19 6Q38 1 32 1q-6-2-9 13z" fill="#fff5da"/>
<path d="M12 17Q4 5 7 5l9 11m9-2 6-10q2 3-4 14" fill="#ffb5a1"/>
<ellipse cx="20" cy="23" rx="17" ry="13" fill="#fff5da"/>
<g fill="#673720"><circle cx="13" cy="22" r="2"/><circle cx="27" cy="22" r="2"/><path d="M17 25h6q-3 6-6 0"/></g>
<rect x="3" y="34" width="41" height="11" rx="3" fill="#dd8442"/>
<rect x="1" y="30" width="46" height="6" rx="3" fill="#ffce76"/>
<g fill="#ff607a"><circle cx="41" cy="19" r="5"/><circle cx="35" cy="22" r="5"/><circle cx="44" cy="25" r="4"/><circle cx="38" cy="28" r="4"/></g>
<circle cx="40" cy="24" r="3" fill="#ffeb73"/></svg>`

export function gardenUI(button: HTMLElement, use: (bed: number) => void) {
  const bar = document.createElement('div')
  bar.id = 'garden-stock'
  get('bench').after(bar)
  const note = document.createElement('button')
  note.type = 'button'
  note.onclick = () => button.click()
  note.id = 'garden-note'
  get('plots').after(note)
  const cards = balance.beds.map((_, i) => {
    const card = document.createElement('button')
    card.onclick = () => use(i)
    bar.append(card)
    return card
  })
  let last = ''
  function switchView(counter: boolean) {
    // The cash register IS the upgrade button on the counter. In the garden
    // the same button returns to the navigation bar, retaining the shop's handler.
    const upgrades = get('improve')
    if (counter) {
      get('register').append(upgrades)
      bar.after(button)
    } else {
      get('orders').before(button)
      bar.after(upgrades)
    }
    button.innerHTML = (counter ? sprout : counterIcon) + '<span></span>'
    upgrades.title = tr('Улучшения лавки', 'Shop upgrades')
    upgrades.setAttribute(
      'aria-label',
      counter
        ? tr(
            'Касса · перетащите готовый букет или нажмите для улучшений',
            'Register · drop a finished bouquet or tap for upgrades',
          )
        : upgrades.title,
    )
    last = ''
  }
  function update(p: Profile) {
    const { game, shift } = p
    const cap = game.capacity
    const available = game.beds.map((_, i) => shift.available(game, i))
    const key = [
      p.location,
      language(),
      shift.preparing,
      shift.state.day,
      game instanceof Lake && [game.stars, game.reserve],
      cap,
      game.hired,
      ...available,
      ...game.beds.map((b) => [b.level, b.phase, Math.ceil(b.remaining)]),
      ...shift.state.cut,
      ...shift.state.tickets.map((t) => [...t.need, ...t.packed]),
    ].join()
    if (last === key) return
    last = key
    note.disabled = !shift.preparing
    note.classList.toggle('for-shift', shift.preparing)
    const art = artFor(shift.outlet)
    const missing: string[] = []
    for (const [i, card] of cards.entries()) {
      const bed = game.beds[i]
      const open = !!bed.level
      card.classList.toggle('locked', !open)
      const full = open && !shift.hasRoom(game, i)
      const needed = shift.state.tickets.reduce((n, t) => n + t.need[i] - t.packed[i], 0) - available[i]
      if (needed > 0) missing.push(`<b>${art[i]}×${needed}</b>`)
      const cut = shift.canCut(game, i)
      const action = !open
        ? tr('Открыть', 'Unlock')
        : full
          ? tr('Полон', 'Full')
          : cut
            ? tr('Срезать', 'Cut')
            : bed.phase === 'empty'
              ? tr('Посадить', 'Plant')
              : bed.phase === 'growing'
                ? Math.ceil(bed.remaining) + tr(' с', ' s')
                : tr('Сбор', 'Picking')
      const name = flowerFor(i, shift.outlet)
      card.disabled = full || (open && !cut && bed.phase !== 'empty')
      card.title = name + ' · ' + action
      card.setAttribute('aria-label', [name, available[i], action].join(' · '))
      card.classList.toggle('ready', cut)
      card.innerHTML = `<i>${art[i]}${open ? '' : lock}</i><span>${open ? available[i] + '/' + cap : name}<small>${action}</small></span>`
    }
    if (shift.preparing) {
      const needs = shift.preparation(game)
      const ready = needs.every((row) => row.have >= row.need)
      const limited = needs.some((row) => row.later)
      const label = ready
        ? tr('Запас готов', 'Stock ready')
        : limited
          ? tr('Корзина ↑', 'Basket ↑')
          : tr('На смену', 'For the shift')
      const amounts = needs
        .map(
          ({ i, have, need }) =>
            `<b class="${have < need ? '' : 'met'}">${art[i]}${Math.min(have, need)}/${need}</b>`,
        )
        .join('')
      const hint = limited
        ? tr('Для полного запаса увеличьте корзину', 'Expand your basket to fit the whole shift')
        : ready
          ? tr('К началу смены', 'Return to the shift plan')
          : tr('Соберите цветы для всех букетов', 'Collect flowers for every bouquet')
      note.innerHTML = `<div>${label}${amounts}<span>›</span></div><small>${hint}</small>`
      note.setAttribute(
        'aria-label',
        [
          tr('План смены', 'Shift plan'),
          ...needs.map(
            ({ i, have, need }) => flowerFor(i, shift.outlet) + ' ' + Math.min(have, need) + '/' + need,
          ),
          hint,
        ].join(' · '),
      )
      return
    }
    note.removeAttribute('aria-label')
    const label = missing.length
      ? tr('Нужно для заказов', 'Still needed')
      : tr('Цветы для заказов собраны', 'Flowers ready for orders')
    const workers = !game.beds.some((_, i) => shift.hasRoom(game, i))
      ? tr('Запас полон · пора к прилавку', 'Stock full · back to the counter')
      : game.hired
        ? tr('Мишка и Буся пополняют запас', 'Bear and Busya restock the shop')
        : tr('Мишка пополняет запас', 'Bear restocks the shop')
    note.innerHTML = `<div>${label}${missing.join('')}</div><small>${workers}</small>`
  }
  return { switchView, update }
}
