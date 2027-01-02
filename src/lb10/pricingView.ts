import { tr } from '../i18n'
import { bouquetArt, materialArt } from './art/draw'
import { harmonyRate, ownBase, signaturePrice, total, type Bouquet } from './bouquet'
import { studio } from './catalog'
import { friendBonuses } from './friends'
import { btn, cash, icon, panel, type UI } from './ui'

const heading = () => tr('Цена в своей лавке', 'Your shop price')

export function priceLabel(b: Bouquet, sale = signaturePrice(b)) {
  return tr('Как рассчитана цена', 'Price breakdown') + ' · ' + sale + (b.name ? ' · ' + b.name : '')
}

export function priceTag(b: Bouquet, editing = false) {
  const name = tr('Цена', 'Price')
  if (!total(b)) return `<div class="price">${name} ${cash(0)}</div>`
  const sale = signaturePrice(b)
  return btn(
    'pricing',
    (editing ? name + ' ' : '') + cash(sale) + '<i class="price-help" aria-hidden="true">?</i>',
    editing ? '' : b.id,
    editing ? 'price ask-price' : 'tag-sale price ask-price',
    priceLabel(b, sale),
  )
}

export function installPricing(ui: UI) {
  const recipe = (id: string) =>
    id ? ui.p.display.entries.find((item) => item.bouquet.id === id)?.bouquet : ui.p.display.draft?.value

  ui.actions.pricing = (id) => {
    const b = recipe(id)
    if (ui.top.page === (id ? 'display' : 'editor') && b && total(b)) ui.open('pricing', id)
  }
  ui.views.pricing = {
    label: heading,
    modal: true,
    html: (frame) => {
      const b = recipe(frame.id)!
      const friends = friendBonuses(ui.p, true).bonus
      const { flat, stem, charm, signature, festival } = studio.price
      const add = (n: number) => '+' + n + '%'
      const item = (id: string, text: string, note: string, coins: number) =>
        `<div class="quote-row" data-price="${id}"><b>${text}</b><span>${note}</span>${cash(coins)}</div>`
      const pin = b.charm ? ` + ${charm} ${materialArt('charm', b.charm)}` : ''
      const base = `${flat} + ${total(b)} × ${stem}${pin}`
      const design = tr('Фирменный', 'Signature') + ' ' + add(signature)
      const match = tr('Гармония', 'Harmony') + ' ' + add(harmonyRate(b))
      return panel(
        heading(),
        `<div class="quote-slip">
          <div class="quote-flower">${bouquetArt(b)}</div>
          <div class="quote-values">
            ${item('base', tr('Основа', 'Base'), base, ownBase(b))}
            <div class="quote-design">${design} · ${match}</div>
            ${item('list', tr('На витрине', 'On display'), '', signaturePrice(b))}
            ${item('regular', tr('Обычный день', 'Regular day'), tr('Дружба ', 'Friends ') + add(friends), signaturePrice(b, friends))}
            ${item('festival', tr('В праздник', 'Festival day'), tr('ещё ', 'extra ') + add(festival), signaturePrice(b, friends + festival))}
          </div>
        </div>
        <p>${tr('Без усилителей. Проценты складываются, цену округляем один раз.', 'Without boosters. Bonuses add up before we round the price.')}</p>
        ${btn('back', icon('check') + tr('Понятно', 'Got it'), '', 'pill lime')}`,
        'quote-card',
      )
    },
  }
}
