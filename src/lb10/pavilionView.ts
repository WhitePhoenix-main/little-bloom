import { tr } from '../i18n'
import { rankName, rankDescription, reputationBadge } from './rankLabels'
import { btn, icon, img, cash, panel, title, close, wallet, type UI } from './ui'
import { studio, rules, tier, economy } from './catalog'
import {
  buyPavilion,
  pavilionOffer,
  pavilionOpen,
  pavilionStock,
  pavilionUpgrades,
  renamePavilion,
  reputationRewards,
  type PavilionUpgrade,
} from './pavilion'
import { bloomArt, bouquetArt, escapeText, materialArt } from './art/draw'
import { storefront, paintDayArt } from './art/freeArt'
import { rankArt, paintRanks } from './art/rankArt'
import { dayLabel } from './freeView'
import type { Bloom } from './profile'
import './pavilionView.css'

const caption = () => tr('Моя лавка', 'My shop')
const nameLabel = () => tr('Название лавки', 'Shop name')
const upgrades = () => tr('Улучшения лавки', 'Shop upgrades')
const ranks = () => tr('Репутация', 'Reputation')
function levelBar(p: Bloom) {
  const n = tier(p.reputation),
    goal = economy.reputation[n],
    start = economy.reputation[n - 1]
  const progress = goal ? ((p.reputation - start) * 100) / (goal - start) : 100
  return `<span class="repute-scope">${reputationBadge()}<b>${tr('Ранг', 'Rank')} ${n}</b></span><span class="repute-bar"><i style="width:${progress}%"></i><b>${p.reputation}${goal ? ' / ' + goal : ''}</b></span>`
}
const label = (key: PavilionUpgrade) =>
  ({
    sets: tr('Книга наборов', 'Set book'),
    display: tr('Витрина', 'Showcase'),
    decor: tr('Оформление', 'Style'),
  })[key]
const step = (key: PavilionUpgrade, n: number) => {
  switch (key) {
    case 'display':
      return tr('Мест', 'Slots') + ' ' + studio.display[n] + ' · ' + studio.chance[n] + '%'
    case 'sets':
      return tr('Наборов', 'Sets') + ' · ' + studio.sets[n]
    case 'decor':
      return tr(
        ['Классика', 'Стили глав', 'Свободный стиль'][n],
        ['Classic', 'Chapter styles', 'Mix and match'][n],
      )
  }
}
function picture(p: Bloom, key: PavilionUpgrade) {
  if (key === 'sets') return rankArt('album')
  if (key === 'decor') return rankArt('canopy')
  const item = p.display.entries.find((e) => e.bouquet.id === p.display.featured) ?? p.display.entries[0]
  return item ? bouquetArt(item.bouquet) : img('bouquet')
}
function upgradeCard(p: Bloom, key: PavilionUpgrade, focused: boolean) {
  const { rank, cost, available } = pavilionOffer(p, key)
  const next = cost ? step(key, rank + 1) : tr('Открыто всё', 'All unlocked')
  const grant = cost
    ? btn(
        'invest-buy',
        tr('Купить', 'Buy') + cash(cost),
        key,
        'pill lime',
        label(key) + ' · ' + cost,
        !available,
      )
    : '<span class="done-sign">' + icon('check') + tr('Готово', 'Done') + '</span>'
  return `<section class="tile invest-card${focused ? ' chosen' : ''}"><h2>${label(key)}</h2><i>${picture(p, key)}</i><span>${step(key, rank)}</span><b>${cost ? icon('next') : ''} ${next}</b>${grant}</section>`
}
function shopMenu(p: Bloom) {
  const b = p.pavilion
  const count = `<span class="price">${wallet(p, 'coins')} ${wallet(p, 'sun')}</span>`
  const current = pavilionStock(p)
    .map((id) => bloomArt(id))
    .join('')
  const card = (action: string, image: string, text: string, sub: string) =>
    btn(action, `<i>${image}</i><b>${text}</b><span>${sub}</span>`, '', 'tile boutique-tile')
  const left = `<div class="my-framing">
   <div class="my-picture">${storefront('own') + btn('rename-shop', '<span>' + escapeText(b.name) + '</span>' + icon('pencil'), '', 'shop-name-tag', nameLabel())}</div>
   ${btn('reputation', levelBar(p), '', 'tile reputation-meter', ranks())}
 </div>`
  return `<article class="frame boutique">${title(caption())}${close()}
   <div class="my-work">${left}<div class="my-choices">
    ${card('stock', '<i class="my-flowers">' + current + '</i>', tr('Ассортимент', 'Assortment'), tr('Сменить цветы', 'Change flowers'))}
    ${card('display', picture(p, 'display'), label('display'), p.display.entries.length + ' / ' + studio.display[p.display.rank] + ' · ' + studio.chance[p.display.rank] + '%')}
    ${card('sets', picture(p, 'sets'), label('sets'), b.sets.length + ' / ' + studio.sets[b.setsRank])}
    ${card('shop-decor', picture(p, 'decor'), label('decor'), step('decor', b.decor))}
   </div></div>
   <div class="my-controls">${count}${btn('invest', img('upgrades') + tr('Улучшения', 'Upgrades'), '', 'pill teal')}${btn('free', icon('next') + dayLabel(), 'own', 'pill lime')}</div>
 </article>`
}
function prizeArt(id: (typeof reputationRewards)[number]) {
  if (id === 'signature') return materialArt('paper', 'signature')
  if (id === 'gold') return materialArt('ribbon', 'gold')
  if (id === 'emblem') return materialArt('charm', 'emblem')
  return rankArt(id)
}
function describe(p: Bloom, i: number) {
  const rank = i + 2,
    earned = tier(p.reputation) >= rank
  const info = tr('Ранг', 'Rank') + ' ' + rank + ' · ' + economy.reputation[rank - 1]
  return panel(
    ranks(),
    `<div class="prize-hero">
 ${btn('rank-info', icon('left'), i - 1, 'round teal', tr('Назад', 'Previous'), i === 0)}
 <i>${prizeArt(reputationRewards[i])}</i>
 ${btn('rank-info', icon('right'), i + 1, 'round teal', tr('Дальше', 'Next'), i === reputationRewards.length - 1)}
 </div><h2>${rankName(i)}</h2>
 <span class="line prize-hint">${earned ? icon('check') : img('lock')}${info} ${reputationBadge()}</span>
 <p>${rankDescription(i)}</p>
 ${btn('back', icon('check') + tr('Понятно', 'Got it'), '', 'pill lime')}`,
    'small prize-sheet',
  )
}
function openRankBook(p: Bloom) {
  const at = tier(p.reputation)
  const cards = reputationRewards
    .map((id, i) => {
      const level = i + 2,
        available = at >= level
      const caption = `<i>${prizeArt(id)}</i><b>${rankName(i)}</b><span>${available ? icon('check') : img('lock')}${level} · ${economy.reputation[level - 1]}</span>`
      return btn(
        'rank-info',
        caption,
        i,
        'tile rank-card' + (available ? ' got' : '') + (level === at + 1 ? ' chosen' : ''),
        rankName(i) + ' · ' + level,
      )
    })
    .join('')
  return `<article class="frame career">${title(ranks())}${close()}<div class="reputation-meter">${levelBar(p)}</div><div class="list-of-ranks">${cards}</div><p>${tr('Репутацию приносят успешные смены в своей лавке.', 'Gain reputation with productive shifts at your own shop.')}</p></article>`
}
export function installPavilion(ui: UI) {
  const unlocked = () => pavilionOpen(ui.p) && !ui.p.run
  ui.actions.pavilion = () => {
    if (unlocked()) ui.open('pavilion')
  }
  ui.views.pavilion = {
    label: caption,
    modal: true,
    html: () => shopMenu(ui.p),
    mounted(host) {
      paintDayArt(host)
      paintRanks(host)
    },
  }
  ui.actions.display = () => {
    if (unlocked()) ui.open('display')
  }
  ui.actions.reputation = () => ui.open('reputation')
  ui.views.reputation = { modal: true, label: ranks, html: () => openRankBook(ui.p), mounted: paintRanks }
  ui.actions['rank-info'] = (id) => {
    if (!reputationRewards[Number(id)] || !unlocked()) return
    ui.open('rank-info', id, '', ui.top.page === 'rank-info' ? 'replace' : 'push')
  }
  ui.views['rank-info'] = {
    modal: true,
    label: ranks,
    html: (f) => describe(ui.p, Number(f.id)),
    mounted: paintRanks,
  }
  ui.actions.invest = (id) => {
    if (unlocked()) ui.open('invest', id)
  }
  ui.views.invest = {
    modal: true,
    label: upgrades,
    html: (f) => `<article class="frame investments">${title(upgrades())}${close()}
   <div class="invest-head"><p>${tr('Монеты общие для всех лавок', 'All shops share one wallet')}</p><span class="price">${wallet(ui.p, 'coins')}</span></div>
   <div class="invest-offers">${pavilionUpgrades.map((k) => upgradeCard(ui.p, k, f.id === k)).join('')}</div>
   ${btn('back', icon('check') + tr('Готово', 'Done'), '', 'pill teal')}</article>`,
    mounted: paintRanks,
  }
  ui.actions['invest-buy'] = (id) => {
    const key = id as PavilionUpgrade
    if (ui.top.page !== 'invest' || !pavilionUpgrades.includes(key) || !buyPavilion(ui.p, key)) return
    ui.top.id = key
    ui.play('star')
    ui.change()
  }
  ui.actions['rename-shop'] = () => {
    if (unlocked()) ui.open('rename-shop', '', ui.p.pavilion.name)
  }
  // A soft keyboard can cover the bottom half without changing the layout
  // viewport. Keep the name and its confirmation in the visible area.
  let clearSign = () => {}
  ui.views['rename-shop'] = {
    label: nameLabel,
    modal: true,
    html: (f) =>
      panel(
        nameLabel(),
        `<label class="paper-sign"><input type="text" enterkeyhint="done" aria-label="${nameLabel()}" maxlength="${rules.maxName}" autocomplete="off" value="${escapeText(f.pick)}" /></label>
    <div class="choices">${btn('back', tr('Отмена', 'Cancel'), '', 'pill teal')}${btn('save-sign', icon('check') + tr('Сохранить', 'Save'), '', 'pill lime')}</div>`,
        'small',
      ),
    input: (el) => {
      ui.top.pick = el.value
    },
    mounted(host) {
      host.querySelector('input')!.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault()
          ui.act('save-sign')
        }
      })
      const viewport = window.visualViewport
      if (!viewport) return
      const update = () => {
        const { top, bottom } = host.getBoundingClientRect()
        host.style.paddingTop = Math.max(0, viewport.offsetTop - top) + 'px'
        host.style.paddingBottom = Math.max(0, bottom - viewport.offsetTop - viewport.height) + 'px'
      }
      update()
      viewport.addEventListener('resize', update)
      viewport.addEventListener('scroll', update)
      clearSign = () => {
        viewport.removeEventListener('resize', update)
        viewport.removeEventListener('scroll', update)
      }
    },
    unmount() {
      clearSign()
      clearSign = () => {}
    },
  }
  ui.actions['save-sign'] = () => {
    if (ui.top.page !== 'rename-shop') return
    if (!renamePavilion(ui.p, ui.top.pick))
      return ui.notify(tr('Введите название лавки', 'Enter a shop name'))
    if (ui.save() || !ui.protected) ui.back()
  }
}
