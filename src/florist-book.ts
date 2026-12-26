import { localName, shopCount, shopName } from './campaign'
import { flowerIcon, shops } from './catalogue'
import { charmStation, charms, shopCharms } from './florist-tools'
import { album, cup, equipment, padlock, star, sun } from './home-icons'
import { flowerName, tr } from './i18n'
import { albumRare } from './forest-ui'
import { gate } from './forest'
import { levelDialog } from './level-dialog'
import type { Milestone, Profile } from './profile'
import { balance } from './shop'
import { toolArt } from './tool-art'
import { blooms, get } from './ui'
import './florist-book.css'

const descriptions: Record<Milestone, [string, string, string]> = {
  bouquets: ['Отдайте первый букет', 'Serve your first bouquet', blooms[0]],
  levels: ['Пройдите уровни', 'Clear levels', star],
  basket: ['Увеличьте корзину', 'Expand a basket', equipment],
  tools: ['Откройте инструменты', 'Unlock tools', toolArt('bunch')],
  decor: ['Откройте украшения в лавках', 'Unlock charms in shops', toolArt('shell')],
  stars: ['Заработайте звёзды', 'Earn level stars', star],
  shops: ['Завершите лавки', 'Complete shops', cup],
  finale: ['Пройдите всю карту', 'Complete the whole map', album],
}
function tasks(p: Profile) {
  const list = p.milestones()
  const rank = (a: (typeof list)[number]) => (a.collected ? 2 : a.ready ? 0 : 1)
  const rows = list
    .sort((a, b) => rank(a) - rank(b))
    .map(({ id, goal, value, ready, collected, sun: reward }) => {
      const [ru, en, icon] = descriptions[id]
      const label = tr(ru, en)
      const n = Math.min(value, goal)
      return `<div class="goal-card ${collected ? 'paid' : ready ? 'claimable' : ''}">
      <i>${icon}</i><div><strong>${label}</strong>
      <div class="book-meter"><i style="width:${(n * 100) / goal}%"></i><b>${n}/${goal}</b></div></div>
      ${
        collected
          ? `<b class="prize-taken" aria-label="${tr('Получено', 'Claimed')}">✓</b>`
          : `<button data-award="${id}" aria-label="${label} · ${tr('Заряды солнца', 'Sunshine charges')} +${reward}" ${ready ? '' : 'disabled'}><span>${sun}+${reward}</span>${ready ? `<small>${tr('Забрать', 'Claim')}</small>` : ''}</button>`
      }
    </div>`
    })
    .join('')
  return `<div class="book-intro">${tr('Выполнено', 'Completed')} · ${list.filter((a) => a.ready).length}/${list.length}
  <button data-book="sun">${sun}${p.sunshine} ›</button></div><div class="quest-scroll">${rows}</div>`
}

function collection(p: Profile, index: number) {
  const spec = shops[index - 2]
  const game = p.gameAt(index)
  const open = p.unlocked(index)
  const { tool, choices } = shopCharms(index)
  const owned = !!game && !!charmStation(game)
  const flowers = spec
    ? spec.flowers.map((f) => ({
        icon: flowerIcon(f),
        label: localName(f.name),
        visible: open,
      }))
    : blooms.map((icon, i) => ({
        icon,
        label: flowerName(i),
        visible: open && (index !== 0 || !!p.forest.beds[i].level),
      }))
  const seals = choices.map((key) => ({
    icon: toolArt(key),
    label: localName(charms[key]),
    visible:
      owned &&
      (index !== 0 ||
        !p.shifts.forest.state.chapter ||
        p.cleared(0) >= gate(key === 'leaf' ? 'leaf' : 'set') ||
        p.shifts.forest.state.chapter.legacyDecor),
  }))
  const unlock =
    index === 0 ? tr('Тюльпаны', 'Tulips') : index === 1 ? tr('Урожай', 'Harvest') : localName(tool.name)
  const hint = !open
    ? tr('Завершите предыдущую лавку', 'Finish the previous shop')
    : index === 0 && !owned && p.shifts.forest.state.chapter
      ? tr('Броши появятся после уровня ', 'Brooches open after level ') + gate('leaf')
      : owned
        ? tr('Украшения доступны за прилавком', 'These charms are ready at the counter')
        : tr('Откройте украшения в улучшениях', 'Unlock charms in Upgrades') + ' · ' + unlock
  function detail(flower: boolean, i: number, visible: boolean) {
    if (!open) return hint
    if (!flower)
      return visible
        ? tr(
            `По образцу в заказе · +${balance.counter.charmCoins} за букет`,
            `Match the order · +${balance.counter.charmCoins} per bouquet`,
          )
        : hint
    if (!visible && index === 0 && p.shifts.forest.state.chapter)
      return (
        tr('Откроется после уровня ', 'Opens after level ') +
        balance.campaign.forest.flowers[i].availableAfterClear
      )
    if (!visible) return tr('Откройте грядку в улучшениях', 'Unlock the bed in Upgrades')
    const seconds = game?.growSeconds(i) ?? spec?.flowers[i].seconds ?? balance.beds[i].seconds
    const time = String(+seconds.toFixed(2)).replace('.', tr(',', '.'))
    const price = game?.price(i) ?? spec?.flowers[i].price
    const value =
      index === 1
        ? tr('цена по рецепту', 'price by recipe')
        : tr(`${price} монет за стебель`, `${price} coins per stem`)
    return tr(`Рост за ${time} с`, `Grows in ${time}s`) + ' · ' + value
  }
  function stamps(title: string, items: typeof flowers, flower: boolean) {
    const count = items.filter((a) => a.visible).length
    return `<div class="stamp-title">${title} <span>${count}/${items.length}</span></div>
    <div class="book-stamps">${items
      .map(
        ({ label, icon, visible }, i) =>
          `<button class="book-stamp ${visible ? '' : 'unseen'}" data-hint="${detail(flower, i, visible)}" aria-pressed="false"><i>${icon}</i>${visible ? '' : `<span aria-label="${tr('Закрыто', 'Locked')}">${padlock}</span>`}${label}</button>`,
      )
      .join('')}</div>`
  }
  const here = index === p.location
  return `<div class="album-pages">
    <div class="book-turn"><button id="album-prev" data-page="${index - 1}" aria-label="${tr('Предыдущая лавка', 'Previous shop')}" ${index === 0 ? 'disabled' : ''}>‹</button>
    <div><small>${tr('Лавка', 'Shop')} ${index + 1}/${shopCount}</small><strong>${shopName(index)}</strong></div>
    <button id="album-next" data-page="${index + 1}" aria-label="${tr('Следующая лавка', 'Next shop')}" ${index === shopCount - 1 ? 'disabled' : ''}>›</button></div>
    ${stamps(tr('Цветы', 'Flowers'), flowers, true)}
    ${stamps(tr('Украшения', 'Charms'), seals, false)}
    ${index === 0 && p.shifts.forest.state.chapter ? albumRare(p.shifts.forest.state.chapter) : ''}
    <p id="album-hint" aria-live="polite">${hint}</p>
    <button class="book-ok" data-action="${here ? 'shop' : open ? 'visit' : 'map'}">${here ? tr('Улучшения', 'Upgrades') : open ? tr('В лавку', 'Visit shop') : tr('Карта лавок', 'Shop map')} ›</button>
  </div>`
}

function boost(p: Profile) {
  const { seconds, multiplier } = balance.sunshine
  const active = p.sunLeft > 0
  const factor = '×' + String(multiplier).replace('.', tr(',', '.'))
  return `<div class="sun-medal">${sun}</div>
    <strong class="boost-label">${tr('Солнечный рост', 'Sunshine boost')} ${factor}</strong>
    <p>${tr(`На ${seconds} с ускорьте рост цветов и работу мишки в текущей лавке. Время на чаевые не изменится.`, `Speed up your garden and Bear for ${seconds}s in this shop. Tip timers stay the same.`)}</p>
    <div class="book-bonus">${tr('В запасе', 'Available')} ${sun} ${p.sunshine}</div>
    <p>${tr(`Получайте заряды за задания и каждые ${balance.shifts.starsPerSunshine} звезды.`, `Earn charges from tasks and every ${balance.shifts.starsPerSunshine} stars.`)}</p>
    <button class="book-ok" data-action="${active ? 'close' : p.sunshine ? 'use' : 'tasks'}">${active ? tr('Осталось ', 'Remaining ') + Math.ceil(p.sunLeft) + tr(' с', 's') : p.sunshine ? tr('Ускорить · 1 заряд', 'Use 1 charge') : tr('К заданиям', 'Go to tasks')}</button>`
}

type Page = 'tasks' | 'album' | 'level' | 'sun'
export function floristBook(
  current: () => Profile,
  pause: () => void,
  refresh: () => void,
  go: (i: number) => void,
  sound: () => void,
) {
  const dialog = document.createElement('dialog')
  dialog.id = 'florist-book'
  dialog.setAttribute('aria-labelledby', 'book-title')
  document.querySelector('main')!.append(dialog)
  let index = 0
  let page: Page = 'level'
  let fromLevel: Exclude<Page, 'level'> | undefined
  const close = () => {
    fromLevel = undefined
    dialog.close()
    pause()
  }
  dialog.oncancel = (event) => {
    event.preventDefault()
    if (dialog.querySelector('#level-help[aria-expanded=true]')) return get('level-help').click()
    if (fromLevel) return backToLevel()
    close()
  }
  function render(next: Page, subIndex?: number) {
    const p = current()
    page = next
    index = subIndex ?? (page === 'level' ? p.shift.state.day : p.location)
    dialog.dataset.section = page
    if (page === 'level') {
      dialog.innerHTML = levelDialog(p, index)
    } else {
      const [icon, title, content] =
        page === 'tasks'
          ? [cup, tr('Задания', 'Tasks'), tasks(p)]
          : page === 'album'
            ? [album, tr('Альбом флориста', 'Florist album'), collection(p, index)]
            : [sun, tr('Солнце', 'Sunshine'), boost(p)]
      const start = fromLevel
        ? `<button id="level-back" aria-label="${tr('К уровню', 'Back to level')}">‹</button>`
        : icon
      dialog.innerHTML = `<div class="book-heading">${start}<h2 id="book-title">${title}</h2><button id="book-close" aria-label="${tr('Закрыть', 'Close')}">×</button></div><div class="book-content">${content}</div>`
    }
    if (!dialog.open) {
      dialog.showModal()
      pause()
    } else get('book-close').focus({ preventScroll: true })
  }
  function backToLevel() {
    const origin = fromLevel
    fromLevel = undefined
    render('level')
    dialog.querySelector<HTMLButtonElement>(`[data-book="${origin}"]`)?.focus({ preventScroll: true })
  }
  dialog.onclick = (event) => {
    const button = (event.target as Element).closest('button')
    if (!button || button.disabled) return
    const { action, award, page: leaf, book, hint } = button.dataset
    if (button.id === 'level-back') return backToLevel()
    if (button.id === 'level-help') {
      const tips = get('level-tips')
      tips.hidden = !tips.hidden
      dialog.querySelector<HTMLElement>('.level-middle > :first-child')!.hidden = !tips.hidden
      button.setAttribute('aria-expanded', String(!tips.hidden))
      button.setAttribute(
        'aria-label',
        tips.hidden ? tr('Как получить звёзды', 'How to earn stars') : tr('Назад', 'Back'),
      )
      return
    }
    if (hint) {
      dialog.querySelector('.book-stamp[aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
      button.setAttribute('aria-pressed', 'true')
      get('album-hint').textContent = hint
      return
    }
    if (leaf !== undefined) {
      render('album', Number(leaf))
      if (!get(button.id).hasAttribute('disabled')) get(button.id).focus({ preventScroll: true })
      return
    }
    if (award) {
      if (current().collectAward(award)) {
        sound()
        refresh()
        render('tasks')
        dialog.querySelector('.book-intro')?.classList.add('paid-out')
      }
      return
    }
    if (book === 'sun' || book === 'album' || book === 'tasks') {
      if (page === 'level') fromLevel = book
      return render(book)
    }
    if (action === 'resume-route') {
      const { shift } = current()
      if (shift.selectForest(shift.completed)) {
        close()
        refresh()
      }
      return
    }
    if (action === 'replay') {
      const { shift } = current()
      if (!shift.selectForest(index)) return
      refresh()
      render('level', index)
      return
    }
    if (action === 'current') return render('level')
    if (action === 'tasks') return render('tasks')
    if (action === 'use') {
      if (current().reward()) {
        sound()
        refresh()
      }
      if (fromLevel) return backToLevel()
    }
    if (action === 'close' && fromLevel) return backToLevel()
    close()
    if (action === 'garden') get('prepare-garden').click()
    if (action === 'stock') {
      if (current().location === 0) get('forest-stock-open').click()
      else {
        const stock = document.querySelector<HTMLElement>('#preparation .plan-list')!
        stock.tabIndex = -1
        stock.focus()
      }
    }
    if (action === 'shop') {
      get('improve').click()
      get('close').focus({ preventScroll: true })
    }
    if (action === 'visit') go(index)
    if (action === 'map') get('open-map').click()
    if (action === 'play' && index === current().shift.state.day) get('start-shift').click()
  }
  get('preparation').addEventListener('click', (e) => {
    const button = (e.target as Element).closest('button')
    if (!button || current().game.paused) return
    if (button.dataset.stage !== undefined) render('level', Number(button.dataset.stage))
    if (button.id === 'plan-goals') render('level')
    if (button.id === 'home-tasks') render('tasks')
    if (button.id === 'home-album') render('album')
    if (button.id === 'home-sun') render('sun')
  })
  return {
    paused: () => dialog.open,
    open: (section: Exclude<Page, 'level'>) => render(section),
  }
}
