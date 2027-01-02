import { tr } from '../i18n'
import { kind, shiftsText, varietyName } from './catalog'
import { bloomArt } from './art/draw'
import { plantingBlock } from './garden'
import { reasonText, showGreenhouse } from './greenhouse'
import {
  initialPairMode,
  pairIdeas,
  pairRecipe,
  parentDefaults,
  type Pair,
  type PairMode,
} from './horticulture'
import { btn, icon, img, panel, sun, tick, wallet, type Frame, type UI } from './ui'

const name = () => tr('Мастерская селекции', 'Breeding workshop')
const mix = () => tr('Скрещивание', 'Breeding')
const copy = () => tr('Перенос оттенка', 'Color transfer')
const mode = (f: Frame): PairMode => (f.id === 'copy' ? 'copy' : 'mix')
const flowers = (f: Frame) => f.parents as Pair
const parentButton = (id: string, i: number, role: string) => `<div class="grow-sample">
  <small>${role}</small>${btn('pick-parent', bloomArt(id) + '<b>' + icon('pencil') + '</b>', i, 'tile', role + ' · ' + varietyName(id))}
  <strong>${varietyName(id)}</strong></div>`

export function installBreeding(ui: UI) {
  ui.views.breeding = {
    modal: true,
    label: name,
    html: (f) => {
      const p = ui.p
      const pair = flowers(f)
      const type = mode(f)
      const transfer = type === 'copy'
      const r = pairRecipe(p, pair, type)
      const suggestions = pairIdeas(p, type)
      const blocked = r && plantingBlock(p, r)
      const known = blocked === 'known'
      const existing = blocked === 'growing'
      const cheaper = !transfer && r?.type === 'transfer' && !known
      const explain = transfer
        ? tr(
            'Вид остаётся от первого цветка, оттенок берём у второго.',
            'Keep the first species and borrow the second color.',
          )
        : tr(
            'Первый цветок передаёт вид. Цвета смешиваются. Родители остаются у вас.',
            'The first flower sets the species. Colors mix. Both parents stay in your album.',
          )
      const mismatch = transfer
        ? tr(
            'Нужны разные виды. Легендарный оттенок переносить нельзя.',
            'Choose two species. Legendary colors cannot be transferred.',
          )
        : tr(
            'Эта пара не даёт нового сорта. Попробуйте другую.',
            'These two cannot be crossed. Try another pair.',
          )
      const cost =
        r && !known && !existing
          ? `<span class="pair-rate">${r.cost ? sun(r.cost) : tr('Бесплатно', 'Free')} · ${img('garden')} ${shiftsText(r.duration)}</span>`
          : ''
      let info = mismatch
      if (r) {
        if (blocked) info = reasonText(blocked, r)
        else if (!r.cost && r.type === 'transfer')
          info = tr('Первый перенос розового в подарок', 'First pink transfer is free')
        else if (!r.cost && r.type === 'mix')
          info = tr('Первый розовый сорт в подарок', 'First pink variety is free')
        else if (cheaper)
          info = tr('Оттенок уже открыт. Достаточно переноса.', 'You know this shade. A transfer is enough.')
        else if (r.type === 'mutation') info = tr('Легендарная мутация', 'Legendary mutation')
        else info = tr('Посадите в свободный горшок', 'Plant in an empty pot')
      }
      const result = `<div class="grow-sample solution"><small>${tr('Результат', 'Result')}</small>
      <div class="tile ${r ? 'chosen' : ''}">${r ? bloomArt(r.id) + (known ? tick() : '') : '<i>?</i>'}</div>
      <strong>${r ? varietyName(r.id) : tr('Нет рецепта', 'No recipe')}</strong></div>`
      return panel(
        name(),
        `<div class="pair-tabs">${btn('pair-mode', mix(), 'mix', 'pill ' + (transfer ? 'teal' : 'lime'))}${btn('pair-mode', copy(), 'copy', 'pill ' + (transfer ? 'lime' : 'teal'))}<span class="price">${wallet(p, 'sun')}</span></div>
        <p class="pair-rule">${explain}</p>
        <div class="pair-table">${parentButton(pair[0], 0, tr('Вид', 'Species'))}
         ${btn('reverse', icon('left') + icon('right'), '', 'round teal', tr('Поменять местами', 'Swap parents'))}
         ${parentButton(pair[1], 1, transfer ? tr('Оттенок', 'Color') : tr('Второй родитель', 'Second parent'))}
         ${icon('next')}${result}</div>
        <div class="pair-answer"><strong>${info}</strong>${cost}</div>
        <div class="choices">${btn('catalogue', img('album') + tr('Все цветы', 'All flowers'), '', 'pill teal')}
         ${suggestions.length ? btn('pair-idea', img('bouquet') + tr('Подсказка', 'Suggestion'), '', 'pill amber') : ''}
         ${btn('pair-house', img('greenhouse') + tr('В теплицу', 'Greenhouse'), '', 'pill lime', '', !r || known || blocked === 'story')}</div>`,
        'grow-house',
      )
    },
  }
  ui.actions.breeding = () => {
    const type = initialPairMode(ui.p)
    ui.open('breeding', type, '', 'push', parentDefaults(ui.p, type))
  }
  ui.actions['pair-mode'] = (id) => {
    if (ui.top.id === id) return
    ui.top.id = id
    ui.top.parents = parentDefaults(ui.p, mode(ui.top))
    ui.draw()
  }
  ui.actions['pair-idea'] = () => {
    const f = ui.top,
      list = pairIdeas(ui.p, mode(f))
    if (!list.length) return
    const i = list.findIndex((x) => x.pair.join() === flowers(f).join())
    f.parents = list[(i + 1) % list.length].pair
    ui.draw()
    if (list.length === 1 && i === 0)
      ui.notify(tr('Пока доступна одна новая пара', 'One new pair is available so far'))
  }
  ui.actions.reverse = () => {
    ui.top.parents!.reverse()
    ui.draw()
  }
  ui.actions['pick-parent'] = (id) => {
    const selected = flowers(ui.top)[Number(id)]
    ui.top.pick = id
    ui.open('colors', 'parent:' + kind(selected), selected)
  }
  ui.actions['choose-parent'] = (id) => {
    const origin = ui.stack.at(-2)
    if (!origin || origin.page !== 'breeding' || !ui.p.garden.known.includes(id)) return
    flowers(origin)[Number(origin.pick)] = id
    ui.back()
  }
  ui.actions['pair-house'] = () => {
    const r = pairRecipe(ui.p, flowers(ui.top), mode(ui.top))
    if (r) showGreenhouse(ui, r.id, r.parents)
  }
}
