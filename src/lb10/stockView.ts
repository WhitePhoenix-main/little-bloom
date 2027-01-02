import { tr } from '../i18n'
import { btn, icon, img, title, close, panel, tick, type UI, type Frame } from './ui'
import { bloomArt, escapeText, materialArt } from './art/draw'
import { gardenTask } from './gardenTasks'
import { gearFor, home } from './equipment'
import { kind, natural, rules, studio, varietyName } from './catalog'
import { fits } from './bouquet'
import { pavilionStock, pavilionOpen, removeSet, saveSet, setStock, stockProposal, useSet } from './pavilion'
import type { Bloom } from './profile'
import './stockView.css'

const label = () => tr('Ассортимент', 'Assortment')
const bookName = () => tr('Книга наборов', 'Set book')
const applyName = () => tr('Использовать этот ассортимент', 'Use this assortment')
const saved = () => tr('Набор сохранён', 'Set saved')
const stocked = () => tr('Вёдра и клумбы обновлены', 'Buckets and flower beds updated')
const removeLabel = () => tr('Удалить набор?', 'Remove this set?')
const replaceLabel = () => tr('Заменить набор?', 'Replace this set?')
const gearLabel = () => tr('Оборудование', 'Equipment')
const tag = (ids: string[]) => ids.join('|')
const row = (ids: string[]) => `<span class="stock-row">${ids.map((id) => bloomArt(id)).join('')}</span>`
const seconds = (s: number) => String(s).replace('.', tr(',', '.')) + tr(' с', ' s')
const reserved = (p: Bloom, f: Frame) => p.display.entries.find((e) => e.bouquet.id === f.id)?.bouquet
function choice(p: Bloom, f: Frame) {
  const b = reserved(p, f)
  const ids = f.pick.split('|')
  const gear = gearFor(p, 'own', ids)
  const current = pavilionStock(p)
  const info = b ? stockProposal(p, b) : undefined
  const missing = info?.missing.map(varietyName).join(' · ')
  const lead = missing
    ? tr('В вёдрах не хватает', 'Missing from buckets') + ' · ' + missing
    : b
      ? tr('Цветы для букета уже в вёдрах', 'The flowers for this bouquet are already in your buckets')
      : tr(
          'Выберите три разных вида. Цвета рабочих клумб тоже изменятся.',
          'Choose three different species. Your shop flower beds will use these colors too.',
        )
  const titleText = b ? escapeText(b.name) : label()
  const cards = gear.buckets
    .map(({ id, capacity, seconds: delay }, i) => {
      const fixed = b?.stems.some((s) => s.id === id)
      const match = current.includes(id)
      const note = fixed
        ? tr('В букете', 'In bouquet')
        : b
          ? tr('Дополнить', 'Extra flower')
          : tr('Заменить', 'Change')
      const pick = fixed
        ? `<span class="stock-fixed">${icon('check')} ${note}</span>`
        : `<span class="pill teal">${icon('pencil')}${note}</span>`
      const action = `<i>${bloomArt(id)}</i><b>${varietyName(id)}</b>${pick}`
      const stamp = `<span>${img('basket')} ×${capacity}</span><span>${img('garden')} ${seconds(delay)}</span>`
      return `<section class="tile stock-card${match ? '' : ' chosen'}">
    ${fixed ? '<div class="from-recipe">' + action + '</div>' : btn('stock-slot', action, i, 'stock-swap', varietyName(id) + ' · ' + note)}
    ${btn('upgrades', stamp, home(kind(id)), 'stock-level', gearLabel() + ' · ' + varietyName(id))}
    </section>`
    })
    .join('')
  const stations = `<div class="station-times">${materialArt('paper', 'cream')}${seconds(gear.paperSeconds)}${materialArt('ribbon', 'red')}${seconds(gear.bowSeconds)}</div>`
  return `<article class="frame stock-sheet">
  ${title(label())}${close()}
  <div class="stock-explain">${b ? '<b>' + titleText + '</b>' : ''}<p>${lead}</p></div>
  <div class="stock-cards">${cards}</div>
  <div class="stock-controls">${b ? btn('back', tr('Отмена', 'Cancel'), '', 'pill teal') : stations}
   ${btn('apply-stock', icon('check') + (b ? applyName() : tr('Применить', 'Apply')), '', 'pill lime')}</div>
 </article>`
}
const matches = (p: Bloom) => p.pavilion.sets.findIndex((ids) => tag(ids) === tag(pavilionStock(p)))
function book(p: Bloom) {
  const b = p.pavilion,
    capacity = studio.sets[b.setsRank]
  const full = b.sets.length >= capacity
  const current = matches(p)
  const slots = Array.from({ length: capacity }, (_, index) => {
    const ids = b.sets[index]
    const label = tr('Набор ', 'Set ') + (index + 1)
    if (!ids)
      return index === b.sets.length && current < 0
        ? btn(
            'keep-set',
            icon('plus') + '<b>' + label + '</b>',
            index,
            'tile blank-set',
            tr('Записать текущий набор', 'Save current set'),
          )
        : `<span class="tile blank-set waiting">${label}</span>`
    const picked = index === current
    const iconTray = `<span>${label}</span>${row(ids)}${picked ? tick() : ''}`
    return `<div class="tile book-set${picked ? ' chosen' : ''}">
    ${picked ? '<span class="set-thumb">' + iconTray + '</span>' : btn('use-set', iconTray, index, 'set-thumb', ids.map(varietyName).join(' · '))}
    <div>${btn('replace-set', icon('pencil'), index, 'round teal', replaceLabel(), current >= 0)}
    ${btn('remove-set', icon('cross'), index, 'round amber', removeLabel())}</div></div>`
  }).join('')
  const action =
    current >= 0
      ? '<b class="stock-fixed">' + icon('check') + tr('В книге', 'In book') + ' · ' + (current + 1) + '</b>'
      : full
        ? '<b>' + tr('Выберите набор для замены', 'Choose a set to replace') + '</b>'
        : btn('keep-set', icon('plus') + tr('Записать', 'Save'), b.sets.length, 'pill lime')
  const more =
    b.setsRank < studio.sets.length - 1
      ? btn('invest', img('upgrades') + tr('Расширить', 'Expand'), 'sets', 'pill teal')
      : btn('back', icon('check') + tr('Готово', 'Done'), '', 'pill lime')
  return `<article class="frame set-book">${title(bookName())}${close()}
    <div class="set-top">${tr('Сейчас', 'Now')}${row(pavilionStock(p))}${action}</div>
    <div class="set-slots" data-slots="${capacity}">${slots}</div>
    <div class="set-bottom"><span>${tr('Наборы', 'Sets')} ${b.sets.length} / ${capacity}</span>${more}</div>
 </article>`
}
export function installStock(ui: UI) {
  const allowed = () => pavilionOpen(ui.p) && !ui.p.run
  const editing = new WeakMap<Frame, number>()
  const commit = (success: boolean, message: string, working = false) => {
    if (!success) return
    const task = working ? gardenTask(ui, 'working') : ''
    if (!ui.save() && ui.protected) return
    ui.play('star')
    ui.back()
    ui.notify(task || message)
  }
  ui.actions.stock = () => {
    if (allowed()) ui.open('stock', '', tag(pavilionStock(ui.p)))
  }
  ui.actions.assortment = (id) => {
    if (!allowed()) return
    const b = ui.p.display.entries.find((e) => e.bouquet.id === id)?.bouquet
    if (!b) return
    const proposal = stockProposal(ui.p, b)
    if (proposal.ids.length === rules.maxTypes)
      ui.open('stock', id, tag(proposal.fits ? pavilionStock(ui.p) : proposal.ids))
  }
  ui.views.stock = { modal: true, label, html: (f) => choice(ui.p, f) }
  ui.actions['stock-slot'] = (id) => {
    const f = ui.top,
      i = Number(id)
    if (f.page !== 'stock' || !natural(i, rules.maxTypes - 1)) return
    const current = f.pick.split('|')[i]
    if (reserved(ui.p, f)?.stems.some((s) => s.id === current)) return
    editing.set(f, i)
    ui.open('colors', 'stock:' + kind(current), current)
  }
  ui.actions['choose-stock'] = (id) => {
    const f = ui.stack.at(-2)
    if (!f || f.page !== 'stock' || !ui.p.garden.known.includes(id)) return
    const at = editing.get(f)
    if (at === undefined) return
    const ids = f.pick.split('|')
    const other = ids.findIndex((s) => kind(s) === kind(id))
    if (other >= 0 && other !== at) {
      if (reserved(ui.p, f)?.stems.some((s) => s.id === ids[other]))
        return ui.notify(tr('Этот вид нужен для букета', 'This species is part of the bouquet'))
      ids[other] = ids[at]
    }
    ids[at] = id
    f.pick = tag(ids)
    ui.back()
  }
  ui.actions['apply-stock'] = () => {
    if (ui.top.page !== 'stock') return
    const ids = ui.top.pick.split('|')
    const b = reserved(ui.p, ui.top)
    if (b && !fits(b, ids)) return
    const changed = ids.some((id) => ui.p.garden.active[kind(id)] !== id)
    commit(setStock(ui.p, ids), stocked(), changed)
  }
  ui.views.sets = { modal: true, label: bookName, html: () => book(ui.p) }
  ui.actions.sets = () => {
    if (allowed()) ui.open('sets')
  }
  ui.actions['keep-set'] = () => {
    if (ui.top.page !== 'sets' || !saveSet(ui.p)) return
    ui.change()
    ui.play('star')
    ui.notify(saved())
  }
  for (const op of ['replace', 'use', 'remove'] as const) {
    const action = op + '-set'
    ui.actions[action] = (id) => {
      if (ui.top.page === 'sets' && natural(Number(id), ui.p.pavilion.sets.length - 1))
        ui.open('confirm-set', id, op)
    }
  }
  ui.views['confirm-set'] = {
    modal: true,
    label: bookName,
    html: (f) => {
      const ids = ui.p.pavilion.sets[Number(f.id)]
      const next = f.pick === 'replace' ? pavilionStock(ui.p) : f.pick === 'use' ? ids : undefined
      const previous = f.pick === 'use' ? pavilionStock(ui.p) : ids
      const prompt =
        f.pick === 'replace'
          ? replaceLabel()
          : f.pick === 'remove'
            ? removeLabel()
            : tr('Использовать набор?', 'Use set?')
      return panel(
        prompt,
        `<div class="compare-set">${row(previous)}${next ? icon('next') + row(next) : ''}</div><p>${(next ?? previous).map(varietyName).join(' · ')}</p>
         ${f.pick === 'use' ? '<p>' + tr('Изменятся вёдра и рабочие клумбы.', 'This updates buckets and working beds.') + '</p>' : ''}
         <div class="choices">${btn('back', tr('Отмена', 'Cancel'), '', 'pill teal')}
         ${btn('commit-set', icon('check') + (f.pick === 'remove' ? tr('Удалить', 'Remove') : tr('Подтвердить', 'Confirm')), '', 'pill ' + (f.pick === 'remove' ? 'amber' : 'lime'))}</div>`,
        'small',
      )
    },
  }
  ui.actions['commit-set'] = () => {
    const f = ui.top,
      slot = Number(f.id)
    if (f.page !== 'confirm-set' || !allowed()) return
    if (f.pick === 'use') {
      const changed = ui.p.pavilion.sets[slot].some((id) => ui.p.garden.active[kind(id)] !== id)
      commit(useSet(ui.p, slot), stocked(), changed)
    }
    if (f.pick === 'remove') commit(removeSet(ui.p, slot), tr('Набор удалён', 'Set removed'))
    if (f.pick === 'replace') commit(saveSet(ui.p, slot), saved())
  }
}
