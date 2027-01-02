import { tr } from '../i18n'
import { btn, cash, close, icon, img, lock, tick, title, type Frame, type UI } from './ui'
import { economy, tier } from './catalog'
import type { Bloom } from './profile'
import type { Shop } from './order'
import {
  pavilionOffer,
  pavilionOpen,
  pieces,
  reputationRewards,
  stylePavilion,
  styles,
  type Piece,
} from './pavilion'
import { escapeText, materialArt } from './art/draw'
import { paintDayArt, storefront } from './art/freeArt'
import { paintRanks, rankArt } from './art/rankArt'
import { paintPreview, paintSamples, sample } from './art/decorPreview'
import './pavilionDecor.css'

type Look = Record<Piece, Shop>
const modes = ['all', ...pieces] as const
type Mode = (typeof modes)[number]
const label = (i: number) =>
  tr(['Стиль', 'Окно', 'Коврик', 'Отделка'][i], ['Style', 'View', 'Mat', 'Trim'][i])
const caption = () => tr('Оформление лавки', 'Shop style')
const zoom = () => tr('Посмотреть во весь экран', 'Full screen preview')
function styleName(mode: Mode, style: Shop) {
  const i = styles.indexOf(style)
  switch (mode) {
    case 'view':
      return tr(['Фонтан', 'Лес', 'Парусник', 'Мостик'][i], ['Fountain', 'Woods', 'Sailboat', 'Bridge'][i])
    case 'cloth':
      return tr(['Ромбы', 'Полоски', 'Волны', 'Цветы'][i], ['Diamonds', 'Stripes', 'Waves', 'Flowers'][i])
    case 'trim':
      return tr(
        ['Классика', 'Жёлуди', 'Флажки', 'Сакура'][i],
        ['Classic', 'Acorns', 'Bunting', 'Blossoms'][i],
      )
    default:
      return tr(
        ['Классика', 'Лесная лавка', 'Пристань', 'Восточный сад'][i],
        ['Classic', 'Forest shop', 'Lake pier', 'Eastern garden'][i],
      )
  }
}
function awards(p: Bloom) {
  const rank = tier(p.reputation),
    goal = economy.reputation[rank]
  const earned = reputationRewards
    .map((id, i) => {
      const image =
        id === 'signature'
          ? materialArt('paper', 'signature')
          : id === 'gold'
            ? materialArt('ribbon', 'gold')
            : id === 'emblem'
              ? materialArt('charm', 'emblem')
              : rankArt(id)
      return `<i class="${rank >= i + 2 ? 'won' : 'future'}">${image}</i>`
    })
    .join('')
  const score = tr('Ранг ', 'Rank ') + rank
  const progress = p.reputation + (goal ? ' / ' + goal : '')
  return btn(
    'reputation',
    `<b>${score}<small>${progress}</small></b><span>${earned}</span>${icon('next')}`,
    '',
    'tile look-awards',
    tr('Награды за репутацию', 'Reputation rewards') + ' · ' + score + ' · ' + progress,
  )
}
function changes(p: Bloom, look: Look) {
  const mixed = pieces.some((k) => look[k] !== look.view)
  const dirty = pieces.some((k) => look[k] !== p.pavilion.look[k])
  const need = mixed ? 2 : look.view === 'own' ? 0 : 1
  return { mixed, dirty, allowed: p.pavilion.decor >= need }
}
function action(p: Bloom, look: Look) {
  const { dirty, allowed } = changes(p, look)
  if (dirty && allowed) return btn('apply-look', icon('check') + tr('Применить', 'Apply'), '', 'pill lime')
  const { rank, cost } = pavilionOffer(p, 'decor')
  if (cost) {
    const text = rank ? tr('Сочетать материалы', 'Mix and match') : tr('Открыть стили', 'Unlock styles')
    return btn('invest', text + cash(cost), 'decor', 'pill teal', text + ' · ' + cost)
  }
  return btn('back', icon('check') + tr('Готово', 'Done'), '', 'pill lime')
}
function layout(p: Bloom, mode: Mode, look: Look) {
  const rank = tier(p.reputation)
  const b = p.pavilion
  const tabs = modes
    .map((k, i) =>
      btn(
        'pick-piece',
        label(i) + (i && b.decor < 2 ? img('lock') : ''),
        k,
        'look-tab' + (mode === k ? ' chosen' : ''),
        '',
        !!i && !b.decor,
        mode === k,
      ),
    )
    .join('')
  const match = (s: Look, style: Shop) =>
    mode === 'all' ? pieces.every((k) => s[k] === style) : s[mode] === style
  const tiles = styles
    .map((style) => {
      const chosen = match(look, style)
      const locked = mode === 'all' ? style !== 'own' && !b.decor : b.decor < 2
      const name = styleName(mode, style)
      const image = mode === 'all' ? storefront(style) : sample(mode, style, rank)
      return btn(
        'pick-style',
        `<i>${image}</i><b>${name}</b>${match(b.look, style) ? tick() : locked ? lock() : ''}`,
        style,
        'tile look-tile' + (chosen ? ' chosen' : ''),
        name + (locked ? tr(' · примерить', ' · preview') : ''),
        false,
        chosen,
      )
    })
    .join('')
  const name = btn(
    'rename-shop',
    `<span>${escapeText(b.name)}</span>${icon('pencil')}`,
    '',
    'name-field look-name',
    tr('Название лавки', 'Shop name') + ' · ' + b.name,
  )
  const enlarge = btn('show-look', '<i>' + icon('plus') + '</i>', '', 'look-enlarge', zoom())
  const reset = changes(p, look).dirty
    ? btn(
        'revert-look',
        icon('left') + tr('Вернуть', 'Revert'),
        '',
        'pill teal',
        tr('Вернуть сохранённый вид', 'Restore saved style'),
      )
    : ''
  return `<article class="frame look-layout">${title(caption())}${close()}
    <section class="look-left"><div class="look-heading">${name}${reset}</div>
      <div class="look-window"><div class="counter look-counter" aria-hidden="true" inert></div>${enlarge}</div>
      ${awards(p)}
    </section>
    <section class="look-right"><div class="look-tabs">${tabs}</div>
      <div class="look-tiles">${tiles}</div>
      <div class="look-actions">${action(p, look)}</div>
    </section>
  </article>`
}
export function installDecor(ui: UI) {
  // Drafts belong to their own page, so rename, upgrades and rewards can
  // open on top without committing, resetting or leaking a preview.
  const drafts = new WeakMap<Frame, Look>()
  const previews = new WeakMap<HTMLElement, ResizeObserver>()
  const draft = (frame: Frame) => {
    if (!drafts.has(frame)) drafts.set(frame, { ...ui.p.pavilion.look })
    return drafts.get(frame)!
  }
  const editing = () => ui.top.page === 'shop-decor' && pavilionOpen(ui.p) && !ui.p.run
  const mounted = (host: HTMLElement, frame: Frame) => {
    const page = frame.page === 'show-look' ? ui.stack.at(-2)! : frame
    const badge = paintPreview(host, ui.p, draft(page))
    const name = host.querySelector<HTMLElement>('.look-name span')
    const fitName = () => {
      if (!name) return
      name.classList.remove('wide-name')
      if (name.scrollWidth > name.clientWidth) name.classList.add('wide-name')
    }
    fitName()
    const observer = new ResizeObserver(() => {
      badge?.()
      fitName()
    })
    observer.observe(host.querySelector('.look-counter')!)
    if (name) observer.observe(name.parentElement!)
    previews.set(host, observer)
    paintDayArt(host)
    paintRanks(host)
    paintSamples(host)
  }
  const unmount = (host: HTMLElement) => previews.get(host)?.disconnect()
  ui.actions['shop-decor'] = () => {
    if (pavilionOpen(ui.p) && !ui.p.run) ui.open('shop-decor', '', 'all')
  }
  ui.views['shop-decor'] = {
    label: caption,
    modal: true,
    html: (f) => layout(ui.p, f.pick as Mode, draft(f)),
    mounted,
    unmount,
  }
  ui.actions['show-look'] = () => {
    if (editing()) ui.open('show-look')
  }
  ui.views['show-look'] = {
    label: zoom,
    html: () => `<div class="counter look-counter" aria-hidden="true" inert></div>${close()}`,
    mounted,
    unmount,
  }
  ui.actions['pick-piece'] = (id) => {
    if (!editing() || !modes.includes(id as Mode) || (id !== 'all' && !ui.p.pavilion.decor)) return
    ui.top.pick = id
    ui.draw()
  }
  ui.actions['pick-style'] = (id) => {
    if (!editing() || !styles.includes(id as Shop)) return
    const look = draft(ui.top)
    for (const k of pieces) if (ui.top.pick === 'all' || ui.top.pick === k) look[k] = id as Shop
    ui.draw()
  }
  ui.actions['revert-look'] = () => {
    if (!editing()) return
    drafts.delete(ui.top)
    ui.draw()
  }
  ui.actions['apply-look'] = () => {
    if (!editing()) return
    const look = draft(ui.top)
    const { dirty, mixed, allowed } = changes(ui.p, look)
    if (!allowed || !dirty) return
    if (mixed) {
      for (const k of pieces) stylePavilion(ui.p, look[k], k)
    } else stylePavilion(ui.p, look.view)
    ui.change()
    if (!ui.protected) ui.notify(tr('Оформление сохранено', 'Shop style saved'))
  }
}
