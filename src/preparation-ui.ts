import { basketButton } from './basket-ui'
import { dayText, levelCount, shopName } from './campaign'
import { sprout } from './garden-ui'
import { tr, language } from './i18n'
import { Lake } from './lake'
import type { Profile } from './profile'
import { expandBasket } from './purchases'
import { balance } from './shop'
import { album, cup, equipment, padlock, star, sun } from './home-icons'
import { landscape, storefront, wordmark } from './storefront'
import { forestScene, forestPosition, forestPan, forestRoute } from './forest-map'
import { forestIcons, forestKey, forestMedals } from './forest-icons'
import { forestHud } from './forest-hud'
import { artFor, flowerFor, get, coin } from './ui'
import './preparation.css'
import './home.css'
import './forest-map.css'

// A pair of flowering branches attached to the shop sign.
const branch = `<svg viewBox="0 0 86 74" aria-hidden="true">
  <path d="M56 58Q2 73 4 25Q29 24 40 40Q28 22 45 4Q68 18 56 58Z" fill="#438735"/>
  <path d="M53 54Q3 67 4 22Q35 21 53 54M54 50Q26 26 45 2Q68 13 54 50" fill="#a2d948"/>
  <path d="M54 55Q13 67 4 22Q31 53 54 55M55 49Q30 27 45 2Z" fill="#76b94a"/>
  <g fill="#fffdf2" stroke="#ffe0a2" stroke-width="1.5">
  ${Array.from({ length: 6 }, (_, i) => `<ellipse cx="57" cy="27" rx="8.5" ry="12" transform="rotate(${i * 60} 57 42)"/>`).join('')}
  </g><circle cx="57" cy="43" r="11" fill="#f38a20"/><circle cx="57" cy="40" r="10" fill="#ffc92d"/>
  <ellipse cx="54" cy="36" rx="4" ry="2.8" fill="#fff59d"/></svg>`

function trail(p: Profile) {
  const count = levelCount(p.location)
  const day = p.shift.state.day
  const length = count + Number(day >= count)
  return Array.from({ length }, (_, i) => {
    const level = i === count ? day : i
    const done = level < day
    const locked = level > day
    const state = done ? 'won' : locked ? 'later' : 'today'
    const status = done ? tr('Пройдено', 'Complete') : locked ? tr('Закрыто', 'Locked') : tr('Цели', 'Goals')
    const forest = p.location === 0
    const position = forest ? forestPosition(i, length) : ''
    const stars = done && forest ? p.shift.levelStars(i) : undefined
    const result = stars ? ' · ' + tr('Звёзды', 'Stars') + ' ' + stars + '/3' : ''
    const marker = forest ? forestKey : '<i></i>'
    const reward = forest ? forestMedals(stars) : '<b>✓</b>'
    return `<span class="bloom-node ${state}" ${position}><button data-stage="${level}" class="bloom-step ${state}" aria-haspopup="dialog"
      aria-label="${dayText(level + 1, count)} · ${status}${result}" aria-pressed="${level === day}">
      ${i === count ? '∞' : i + 1}${state === 'today' ? marker : ''}</button>${done ? reward : locked && !forest ? padlock : ''}</span>`
  }).join('')
}

export function preparationUI(garden: () => void, start: () => void, refresh: () => void) {
  const panel = document.createElement('section')
  panel.id = 'preparation'
  panel.setAttribute('aria-labelledby', 'plan-title')
  panel.innerHTML = `${landscape}
  <div class="bloom-world">
    ${wordmark}<div class="bloom-shop"></div>
    <button id="forest-pier" hidden aria-haspopup="dialog"><span></span></button>
    <div class="bloom-journey"><div class="bloom-road"></div></div>
  </div>
  <div class="forest-dock" hidden>
    <button id="forest-stock-open" aria-haspopup="dialog">${forestIcons.basket}<span></span><b></b></button>
  </div>
  <dialog id="forest-stock" aria-labelledby="plan-title">
    <button id="forest-close" type="button">×</button>
  </dialog>
  <div class="plan-board">
    <div class="plan-awning" aria-hidden="true">${'<i></i>'.repeat(11)}</div>
    <div class="plan-place">${branch}<span></span>${branch}</div>
    <div class="plan-head"><h1 id="plan-title"></h1><b></b></div>
    <div class="forest-objectives"></div>
    <button id="plan-goals" aria-haspopup="dialog"></button>
    <div class="plan-list" role="table" aria-live="polite"></div>
    <div class="plan-storage" aria-live="polite"></div>
    <div class="plan-actions">
      <button id="prepare-garden">${sprout}<span></span></button>
      <button id="start-shift"><span></span><i aria-hidden="true"></i></button>
    </div>
    <button id="plan-reserve" hidden></button>
  </div>
  <div class="home-shortcuts">
    <button id="home-tasks" aria-haspopup="dialog">${cup}<span></span><b hidden></b></button>
    <button id="home-album" aria-haspopup="dialog">${album}<span></span></button>
    <button id="home-upgrades">${equipment}<span></span></button>
    <button id="home-sun" aria-haspopup="dialog">${sun}<span></span><b hidden></b></button>
  </div>`
  get('plots').after(panel)
  const hud = forestHud(panel)
  const find = (selector: string) => panel.querySelector<HTMLElement>(selector)!
  const board = find('.plan-board')
  const actions = find('.plan-actions')
  const dock = find('.forest-dock')
  const shortcuts = find('.home-shortcuts')
  const supplies = get('forest-stock') as HTMLDialogElement
  const goals = get('plan-goals')
  const summary = get('forest-stock-open')
  const sign = get('forest-pier')
  const centerMap = forestPan(panel, find('.bloom-world'), sign)
  sign.onclick = () => get('open-map').click()
  summary.onclick = () => supplies.showModal()
  get('forest-close').onclick = () => supplies.close()
  supplies.onclick = (event) => {
    if (event.target === supplies) supplies.close()
  }
  // Keep the same stock table, basket and event handlers in every shop.
  // In the forest the detailed plan opens over the map, leaving the path clear.
  function showShop(forest: boolean, art: string[]) {
    supplies.close()
    panel.classList.toggle('forest', forest)
    dock.hidden = !forest
    sign.hidden = true
    find('.bloom-shop').innerHTML = forest ? forestScene : storefront(art)
    if (forest) {
      supplies.prepend(board)
      dock.prepend(actions)
      dock.append(shortcuts, get('start-shift'))
      find('.bloom-world').append(goals)
    } else {
      dock.before(board)
      actions.append(get('start-shift'))
      panel.append(shortcuts)
      get('plan-reserve').before(actions)
      find('.plan-list').before(goals)
    }
    const original = {
      tasks: cup,
      album,
      upgrades: equipment,
      sun,
      garden: sprout,
    }
    for (const key of ['tasks', 'album', 'upgrades', 'sun', 'garden'] as const) {
      const button = find(key === 'garden' ? '#prepare-garden' : '#home-' + key)
      button.firstElementChild!.outerHTML = forest ? forestIcons[key] : original[key]
    }
  }
  get('prepare-garden').onclick = garden
  get('start-shift').onclick = start
  get('plan-reserve').onclick = () => get('orders').click()
  get('home-upgrades').onclick = () => get('improve').click()
  let last = ''
  let lastGame: Profile['game'] | undefined
  let lastStorage = ''
  let world = ''
  let shop = -1
  let time = ''
  function update(p: Profile) {
    const { shift, game } = p
    const lake = game instanceof Lake ? game : null
    const seconds = Math.ceil(p.sunLeft)
    const timeKey = [language(), seconds, p.sunshine].join()
    if (timeKey !== time) {
      time = timeKey
      hud.sunshine(p.sunshine, seconds)
      find('#home-sun b').textContent = seconds ? seconds + tr('с', 's') : String(p.sunshine)
      find('#home-sun b').hidden = !seconds && !p.sunshine
    }
    const key = [
      language(),
      p.location,
      shift.state.day,
      game.capacity,
      game.coins,
      p.forest.order,
      p.forest.ordersDone.length,
      p.forest.rank,
      p.sunshine,
      lake?.stars,
      lake?.reserve,
      game.harvestExtra,
      ...game.beds.map((b, i) => [b.level, shift.available(game, i)]),
    ].join()
    if (key === last && lastGame === game) return
    last = key
    const rows = shift.preparation(game)
    const art = artFor(shift.outlet)
    if (shop !== p.location) {
      shop = p.location
      showShop(shop === 0, art)
    }
    const route = [language(), p.location, shift.state.day].join()
    if (world !== route || lastGame !== game) {
      world = route
      find('.bloom-journey').innerHTML = (shop ? '<div class="bloom-road"></div>' : forestRoute) + trail(p)
      centerMap()
    }
    const ready = rows.every((row) => row.have >= row.need)
    const need = Math.max(...rows.map((row) => row.need))
    panel.style.setProperty('--shop-color', shift.outlet?.spec.color ?? (lake ? '#2fc7ba' : '#ff805b'))
    find('.plan-place span').textContent = shopName(p.location)
    get('plan-title').textContent = dayText(shift.state.day + 1, levelCount(p.location))
    find('.plan-head b').innerHTML = '+' + shift.baseBonus + coin
    find('.plan-head b').title = tr('Премия за прохождение', 'Completion bonus')
    const goalIcon = shop === 0 ? forestIcons.star : star
    const objectives = [
      tr('Букеты', 'Bouquets') + ' ' + shift.goal,
      tr('Чаевые', 'Tips') + ' ' + Math.ceil(shift.goal * balance.shifts.starTippedRatio),
      tr('Серия', 'Combo') + ' ×' + balance.shifts.starCombo,
    ]
      .map((label) => `<span>${goalIcon}${label}</span>`)
      .join('')
    goals.title = tr('Как получить три звезды', 'How to earn three stars')
    if (shop === 0) {
      find('.forest-objectives').innerHTML = objectives
      find('#forest-pier span').textContent = tr('Причал', 'Pier')
      sign.title = shopName(1) + ' · ' + tr('Карта лавок', 'Shop map')
      goals.setAttribute('aria-label', shopName(0) + ' · ' + goals.title)
      goals.replaceChildren()
      get('forest-close').setAttribute('aria-label', tr('Закрыть', 'Close'))
      find('#forest-stock-open span').textContent = tr('Запасы', 'Supplies')
      const collected = rows.reduce((n, row) => n + Math.min(row.have, row.need), 0)
      const required = rows.reduce((n, row) => n + row.need, 0)
      find('#forest-stock-open b').textContent = ready ? '✓' : collected + '/' + required
      summary.title =
        tr('Запасы', 'Supplies') +
        ' · ' +
        rows.map(({ i, have, need }) => flowerFor(i, shift.outlet) + ' ' + have + '/' + need).join(' · ')
    } else {
      goals.removeAttribute('aria-label')
      goals.innerHTML = objectives
    }
    find('#home-tasks span').textContent = tr('Задания', 'Tasks')
    find('#home-album span').textContent = tr('Альбом', 'Album')
    find('#home-upgrades span').textContent = tr('Улучшения', 'Upgrades')
    find('#home-sun span').textContent = tr('Солнце', 'Sunshine')
    const milestones = p.milestones()
    const available = milestones.filter((a) => a.ready && !a.collected).length
    if (shop === 0) hud.update(p, available, milestones.find((m) => m.id === 'stars')!.value)
    find('#home-tasks b').textContent = String(available)
    find('#home-tasks b').hidden = !available
    const columns = [
      tr('Цветы', 'Flowers'),
      tr('Нужно', 'Need'),
      tr('Есть', 'Have'),
      tr('Запасти', 'To stock'),
    ]
    find('.plan-list').innerHTML =
      `<div class="plan-labels" role="row">${columns.map((c) => '<span role="columnheader">' + c + '</span>').join('')}</div>` +
      rows
        .map(({ i, need, have, missing, later }) => {
          const name = flowerFor(i, shift.outlet)
          const fill = Math.min(1, have / need)
          const rest = later
            ? `<small>${missing ? '+' + later + tr(' за смену', ' later') : tr('нет места', 'no room')}</small>`
            : ''
          return `<div role="row" class="plan-row${missing || later ? '' : ' stocked'}" data-flower="${i}">
          <div role="rowheader" class="plan-flower">${art[i]}<span>${name}<i><b style="width:${100 * fill}%"></b></i></span></div>
          <b role="cell" class="plan-need">${need}</b><b role="cell" class="plan-have">${have}</b>
          <div role="cell"><strong class="plan-missing">${missing || later || '✓'}</strong>${rest}</div></div>`
        })
        .join('')
    const storage = find('.plan-storage')
    const storageKey = [language(), game.capacity, game.coins, need, ready].join()
    if (storageKey !== lastStorage || lastGame !== game) {
      lastStorage = storageKey
      lastGame = game
      storage.innerHTML = basketButton(game, { need, ready })
      const buy = get('plan-basket')
      if (shop === 0) buy.querySelector('.icon')!.innerHTML = forestIcons.basket
      buy.onclick = () => {
        if (expandBasket(game, Number(buy.dataset.price))) refresh()
      }
    }
    find('#prepare-garden span').textContent = tr('В сад', 'Garden')
    for (const button of panel.querySelectorAll<HTMLButtonElement>(
      '.home-shortcuts button, #prepare-garden',
    )) {
      button.title = button.querySelector('span')!.textContent ?? ''
    }
    find('#start-shift span').textContent =
      shop === 0 ? get('plan-title').textContent : tr('Начать смену', 'Start shift')
    get('start-shift').title = tr('Начать смену', 'Start shift')
    get('plan-reserve').hidden = !lake?.levels.retail
    get('plan-reserve').textContent = tr('Выбрать букет в резерв', 'Set priority bouquet') + ' ›'
  }
  // Progress across all shops can change while this map is off screen.
  return {
    update,
    invalidate: () => {
      last = ''
    },
  }
}
