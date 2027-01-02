import { tr } from '../i18n'
import { catalog, config, garden, harmony, harmonyKeys, kind, rules, varietyName } from './catalog'
import {
  arrangeBed,
  bedValue,
  harmonyName,
  harmonyHint,
  openBeds,
  placeFlower,
  production,
  removeFlower,
  tradeBeds,
  type BedChange,
} from './beds'
import { gardenTask } from './gardenTasks'
import { harmonyExample, isTrio } from './horticulture'
import { bloomArt } from './art/draw'
import { btn, icon, img, lock, panel, sun, tick, type Frame, type UI } from './ui'
import { paintMap, stamp } from './world'
import type { Bloom } from './profile'

const beds = () => tr('Цветники', 'Flower beds')
const bookName = () => tr('Гармонии', 'Harmonies')
const label = (i: number) => tr('Цветник ', 'Flower bed ') + (i + 1)
const group = (key: string) => harmonyKeys.indexOf(key)
const halo = (ids: string[]) => stamp(['decor', ...ids].join(':'))
const sample = (ids: string[]) =>
  `<div class="harmony-flowers">${ids.map((id) => bloomArt(id)).join('')}</div>`
const pageSize = config.world.harmonyPage
const pages = Math.ceil(harmonyKeys.length / pageSize)

function row(p: Bloom, selected: number, act = 'see-bed') {
  return `<nav class="bed-index">${garden.bedsAfter
    .map((at, i) => {
      const locked = i >= openBeds(p)
      const taken = p.garden.beds[i].length
      const detail = locked
        ? img('lock') + ' ' + at
        : taken === rules.maxTypes
          ? img('star') + bedValue(p.garden.beds[i]).total
          : taken + '/' + rules.maxTypes
      return btn(
        locked ? 'locked' : act,
        `<b>${i + 1}</b><span>${detail}</span>`,
        locked ? at : i,
        'tile bed-tab' + (selected === i ? ' picked' : ''),
        label(i),
      )
    })
    .join('')}</nav>`
}
function bedDisplay(p: Bloom, f: Frame) {
  const i = Number(f.id),
    g = p.garden
  const ids = g.beds[i]
  const result = bedValue(ids)
  const name = result.key
    ? harmonyName(result.key) + ' +' + result.bonus
    : ids.length < rules.maxTypes
      ? tr('Выбрано сортов', 'Varieties chosen') + ' · ' + ids.length + '/' + rules.maxTypes
      : tr('Без гармонии', 'No harmony')
  const slots = Array.from({ length: rules.maxTypes }, (_, k) => {
    const flower = ids[k]
    const text = flower ? varietyName(flower) : tr('Добавить цветок', 'Add flower')
    const body = flower
      ? bloomArt(flower) + `<strong>${text}</strong><b>${img('star')}${catalog.get(flower)!.rarityDraft}</b>`
      : icon('plus') + '<strong>' + text + '</strong>'
    return `<div class="bed-slot">${btn('pick-bed', body, k, 'tile grow-slot' + (flower ? '' : ' unplanted'), text)}
       ${flower ? btn('clear-bed', icon('minus'), k, 'round', tr('Убрать сорт «' + text + '»', 'Remove ' + text)) : ''}</div>`
  }).join('')
  const first = !g.filled.includes(i)
  return panel(
    beds(),
    `${row(p, i)}
  <div class="bed-main"><div class="bed-picture">
    <strong>${name}</strong>${halo(ids)}<span>${tr('Энергия', 'Energy')} +${result.total}</span>
  </div><div class="bed-plants">${slots}</div></div>
  <div class="bed-summary">${first ? tr('Первое заполнение', 'First fill') + ' +' + sun(rules.sunPerBed) : tr('Сад', 'Garden') + ' ' + production(p) + ' · ' + tr('Рекорд ', 'Best ') + g.record}</div>
  <div class="choices">${btn('harmonies', img('album') + bookName(), i, 'pill teal')}
   ${openBeds(p) > 1 ? btn('trade', tr('Переставить', 'Swap beds'), i, 'pill amber') : ''}
   ${btn('fountain', img('sun') + tr('Фонтан', 'Fountain'), '', 'pill teal')}</div>`,
    'bed-book garden-menu',
  )
}

function book(p: Bloom, f: Frame) {
  const page = Number(f.pick)
  const items = harmonyKeys
    .slice(page * pageSize, (page + 1) * pageSize)
    .map((key) => {
      const ids = harmonyExample(p, key, Number(f.id))
      const available = isTrio(p, ids)
      const done = p.garden.harmonies.includes(key)
      return btn(
        'harmony-entry',
        `${sample(ids)}<b>${harmonyName(key)}</b><small>${harmonyHint(key)}</small>
     <i>+${harmony(ids).points}</i>${done ? tick() : available ? '<span class="ready-dot"></span>' : lock()}`,
        group(key),
        'tile harmony-card' + (done ? ' logged' : ''),
        harmonyName(key),
      )
    })
    .join('')
  return panel(
    bookName(),
    `<div class="harmony-title"><span>${img('album')}${p.garden.harmonies.length}/${harmonyKeys.length}</span>
  <p>${tr('В каждом цветнике действует один лучший бонус.', 'Each flower bed uses its best bonus.')}</p></div>
  <div class="harmony-list">${items}</div><div class="choices">${btn('leaf-through', icon('left'), -1, 'round teal', tr('Назад', 'Back'))}
    <span>${page + 1} / ${pages}</span>
    ${btn('leaf-through', icon('right'), 1, 'round teal', tr('Дальше', 'Next'))}</div>`,
    'garden-menu harmony-menu',
  )
}

function entry(p: Bloom, f: Frame) {
  const i = Number(f.pick),
    key = harmonyKeys[Number(f.id)]
  const ids = harmonyExample(p, key, i)
  const available = isTrio(p, ids)
  const current = p.garden.beds[i]
  const same = current.join() === ids.join()
  const planted = ids.map((id) => p.garden.beds.findIndex((row) => row.includes(id)))
  const moves = planted.some((k) => k !== -1 && k !== i)
  const note = !available
    ? tr(
        'Откройте недостающие сорта. Нажмите на цветок, чтобы увидеть рецепт.',
        'Unlock the missing varieties. Tap a flower for its recipe.',
      )
    : same
      ? tr('Эта композиция уже в цветнике.', 'This combination is already planted.')
      : moves
        ? tr(
            'Уже посаженные цветы переместятся с других клумб. Сорта останутся в альбоме.',
            'Planted flowers will move from other beds. All varieties stay in your album.',
          )
        : tr(
            'Эти цветы заменят текущие. Сорта останутся в альбоме.',
            'These replace the current flowers. All varieties stay in your album.',
          )
  const picks = ids
    .map((id, j) => {
      const known = p.garden.known.includes(id)
      const place = planted[j]
      return btn(
        'parent',
        bloomArt(id) +
          `<b>${varietyName(id)}</b>${known ? tick() : lock()}
    <small>${place === -1 ? (known ? tr('В альбоме', 'In album') : tr('Рецепт', 'Recipe')) : label(place)}</small>`,
        id,
        'tile harmony-choice',
        varietyName(id),
      )
    })
    .join('')
  return panel(
    harmonyName(key),
    `<p>${harmonyHint(key)} · +${harmony(ids).points}</p>
   <div class="harmony-samples">${picks}</div>
   ${row(p, i, 'aim')}
   <p class="bed-caption">${note}</p>
   <div class="choices">${btn('back', bookName(), '', 'pill teal')}
      ${btn('arrange', icon('check') + label(i), '', 'pill lime', '', !available || same)}</div>`,
    'garden-menu harmony-sheet',
  )
}
export function installBeds(ui: UI) {
  const from = () => [...ui.stack].reverse().find((s) => s.page === 'decor')
  const open = (i: number) => {
    if (i < 0 || i >= openBeds(ui.p)) return
    const to = from()
    if (to) {
      to.id = String(i)
      ui.until('decor')
    } else ui.open('decor', i)
  }
  const commit = (i: number, apply: () => BedChange | null, closeOnCancel = false) => {
    const before = ui.p.garden.beds.map((row) => row.slice())
    const change = apply()
    if (!change) {
      if (closeOnCancel) ui.back()
      return
    }
    const reward = gardenTask(ui, { type: 'bed', before })
    if (!ui.save() && ui.protected) return
    ui.play(change.sun || change.newHarmony ? 'star' : 'plant')
    if (!from() && ui.stack.some((x) => x.page === 'harmonies'))
      ui.stack.length = ui.stack.findIndex((x) => x.page === 'harmonies')
    open(i)
    const hints = [
      change.newHarmony ? tr('Новая гармония · ', 'New harmony · ') + harmonyName(change.key) : '',
      change.sun
        ? tr('Первое заполнение · +', 'First fill · +') + change.sun + tr(' солнышко', ' sunshine')
        : '',
      reward,
    ].filter(Boolean)
    if (hints.length) ui.notify(hints.join(' · '))
  }
  ui.views.decor = { modal: true, label: beds, html: (f) => bedDisplay(ui.p, f), mounted: paintMap }
  ui.views.trade = {
    modal: true,
    label: beds,
    html: (f) =>
      panel(
        tr('Переставить цветник', 'Swap flower beds'),
        `<p>${label(Number(f.id))} · ${tr('Выберите второй цветник. Оба сохранят свой состав.', 'Choose another bed. Both arrangements will stay intact.')}</p>
   <div class="trade-cards">${ui.p.garden.beds
     .slice(0, openBeds(ui.p))
     .map((row, i) => btn('swap-beds', halo(row) + label(i), i, 'tile trade-card', '', i === Number(f.id)))
     .join('')}</div>`,
        'garden-menu',
      ),
    mounted: paintMap,
  }
  ui.views.harmonies = { modal: true, label: bookName, html: (f) => book(ui.p, f) }
  ui.views.harmonyDetail = { modal: true, label: bookName, html: (f) => entry(ui.p, f) }
  ui.actions.decor = (id) => open(Number(id))
  ui.actions['see-bed'] = (id) => {
    ui.top.id = id
    ui.draw()
  }
  ui.actions['pick-bed'] = (id) => {
    const f = ui.top,
      i = Number(f.id)
    const assigned = ui.p.garden.beds.flat()
    const first =
      ui.p.garden.beds[i][Number(id)] ??
      ui.p.garden.known.find((x) => !assigned.includes(x)) ??
      ui.p.garden.known[0]
    f.pick = id
    ui.open('colors', 'bed:' + kind(first), first)
  }
  ui.actions['choose-bed'] = (id) => {
    const f = from()
    if (!f) return
    const i = Number(f.id)
    const at = ui.p.garden.beds.findIndex((x) => x.includes(id))
    if (at >= 0 && at !== i) {
      ui.open('relocate', id, at.toString())
      return
    }
    commit(i, () => placeFlower(ui.p, i, id, Number(f.pick)), true)
  }
  ui.views.relocate = {
    modal: true,
    label: beds,
    html: (f) => {
      const origin = from()!
      const i = Number(origin.id)
      const dest = ui.p.garden.beds[i][Number(origin.pick)]
      return panel(
        tr('Переместить цветок?', 'Move this flower?'),
        `<div class="line bed-relocate">${bloomArt(f.id)} ${label(Number(f.pick))} ${icon('next')} ${label(i)}</div>
   <p>${dest ? tr('Обменять с сортом «', 'Exchange with “') + varietyName(dest) + tr('»?', '”?') : tr('На прежнем месте освободится ячейка.', 'The original slot will be freed.')}</p>
   <div class="choices">${btn('back', tr('Отмена', 'Cancel'), '', 'pill amber')}${btn('relocate', icon('check') + tr('Переместить', 'Move'), f.id, 'pill lime')}</div>`,
        'small',
      )
    },
  }
  ui.actions.relocate = (id) => {
    const f = from()!,
      i = Number(f.id)
    commit(i, () => placeFlower(ui.p, i, id, Number(f.pick)))
  }
  ui.actions['clear-bed'] = (id) => {
    const i = Number(ui.top.id)
    const change = removeFlower(ui.p, i, Number(id))
    if (!change) return
    ui.change()
  }
  ui.actions.trade = (id) => ui.open('trade', id)
  ui.actions['swap-beds'] = (id) => {
    commit(Number(id), () => tradeBeds(ui.p, Number(ui.top.id), Number(id)), true)
  }
  ui.actions.harmonies = (id) => {
    if (ui.stack.some((s) => s.page === 'harmonies')) ui.until('harmonies')
    else ui.open('harmonies', id || from()?.id || '0', '0')
  }
  ui.actions['leaf-through'] = (d) => {
    ui.top.pick = String((Number(ui.top.pick) + Number(d) + pages) % pages)
    ui.draw()
  }
  ui.actions['harmony-entry'] = (id) => ui.open('harmonyDetail', id, ui.top.id)
  ui.actions.aim = (id) => {
    ui.top.pick = id
    ui.draw()
  }
  ui.actions.arrange = () => {
    const i = Number(ui.top.pick),
      key = harmonyKeys[Number(ui.top.id)]
    commit(i, () => arrangeBed(ui.p, i, harmonyExample(ui.p, key, i)))
  }
}
