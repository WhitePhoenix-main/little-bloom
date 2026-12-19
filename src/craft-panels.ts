import { tr } from './i18n'
import { item, goodsIcon as pic, shop, event, weather } from './craft-art'
import { heroName, taleName, forkName, farewell } from './craft-tales'
import {
  craftRules as c,
  episodeOf,
  orderCount,
  fairStart,
  amounts,
  unique,
  enough,
  type Recipe,
} from './craft-rules'
import type { CraftStreet } from './craft'

export const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)
export const products = (items: number[]) =>
  unique(items)
    .map((i) => pic(i, amounts(items)[i]))
    .join('')
export const needs = (r: Recipe, bag: number[]) =>
  unique(r.needs)
    .map((i) => {
      const n = amounts(r.needs)[i]
      return `<span class="${bag[i] < n ? 'missing' : 'have'}">${pic(i, n)}</span>`
    })
    .join('')
export const reset = () => tr('Начать заново', 'Start over')
export const help = () => tr('Как играть', 'How to play')
export const tools = () => tr('Склад', 'Stock')
export const deal = () => tr('Обмен', 'Barter')
export const planTitle = () => tr('План работы', 'Work plan')
export const fairName = () => tr('Общая ярмарка', 'The fair')
export const stories = () => tr('Истории', 'Stories')
export const receive = () => tr('Отдать', 'Give')
export const more = () => tr('Дальше', 'Next')
export const bonus = () => tr('Витрина', 'Display')
export function eventDescription(g: CraftStreet) {
  const j = g.job
  const boost = c.boosts[j.event]
  return `<p>${weather[j.event]} ${event(j.event)} · ${
    boost.length
      ? tr('Больше изделий за одну работу', 'More goods per action') + ' (+' + c.extra + ')'
      : tr('Обычный выход изделий', 'Normal batch sizes')
  }</p>
 ${boost.length ? '<div class="craft-strip">' + boost.map((i) => pic(i) + item(i)).join(' ') + '</div>' : ''}
 <p>${tr('На витрину сегодня просят ещё одно изделие. Сделайте его сверх заказа для дополнительной звезды.', 'Today’s display needs one extra item. Make it in addition to the order to earn a star.')}</p>
 <button data-item="${j.bonus[0]}">${pic(j.bonus[0]) + item(j.bonus[0])} ›</button>`
}
export function stash(g: CraftStreet) {
  const bag = g.bag
  const used = bag.flatMap((n, i) => (n ? [i] : []))
  const imports = c.shipments.slice(0, g.ports).flat()
  return `<div class="craft-shelf">${used.map((i) => `<button data-item="${i}">${pic(i, bag[i])} ${item(i)}</button>`).join('')}</div>
 ${used.length ? '' : '<p>' + tr('Пока пусто. Начните со сбора в Цветочной.', 'Empty for now. Start gathering at the Florist.') + '</p>'}
 <p>${tr('Материалы собраны для одной встречи. У каждого заказа своя корзина, к ней можно вернуться через истории.', 'Each meeting has its own basket. Reopen it from Stories at any time.')}</p>
 <b>${tr('Посылки с островов', 'Island supplies')} · ${g.ports}/${c.shipments.length}</b>
 <div class="craft-strip">${imports.length ? products(imports) : ''}${tr('За 2-й, 3-й и 4-й архипелаги в каждый заказ добавляются цветок, трава и краска.', 'The second, third and fourth archipelagos add flowers, herbs and dye to every order.')}</div>
 <button id="craft-reset">${reset()}</button>`
}
export function bargain(g: CraftStreet) {
  const bag = g.bag
  return (
    `<p>${tr('Выберите одну из двух сделок на весь заказ. Соседи работают бесплатно. Обмен можно отменить.', 'Pick one deal for this order. Trades cost no actions. You can undo a trade.')}</p>` +
    g.job.trades
      .map((r, k) => {
        const made = g.log.includes(r.id)
        return `<div class="craft-offer"><b>${heroName((g.job.hero + k + 1) % 6)}</b>
  <div class="craft-strip">${products(r.needs)} ${item(r.needs[0])} → ${pic(r.product, r.qty)} ${item(r.product)}</div>
  ${g.swapped ? (made ? '✓ ' + tr('Договорились', 'Deal struck') : '—') : enough(bag, r.needs) ? `<button class="craft-go" data-trade="${r.id}">${tr('Обменять', 'Trade')}</button>` : `<button data-item="${r.needs[0]}">${tr('Нужно · ', 'Need · ') + item(r.needs[0])} ›</button>`}</div>`
      })
      .join('')
  )
}
export function productPanel(g: CraftStreet, p: number) {
  const bag = g.bag,
    goal = amounts(g.job.order)[p],
    extra = amounts(g.job.bonus)[p]
  const rules = g.job.list.filter((r) => r.product === p)
  return (
    `<div class="craft-strip">${pic(p, bag[p])} ${tools()} · ${bag[p]} ${goal ? ' / ' + tr('Заказ ', 'Order ') + goal : ''} ${extra ? ' + ' + bonus() + ' ' + extra : ''}</div>` +
    rules
      .map(
        (
          r,
        ) => `<div class="craft-offer"><b>${shop(c.goods[p])} · ${r.id >= c.goods.length ? tr('Особый приём', 'Special technique') : tr('Обычный способ', 'Regular recipe')} ×${r.qty}</b>
 ${unique(r.needs)
   .map(
     (i) =>
       `<button data-item="${i}" class="${bag[i] >= amounts(r.needs)[i] ? 'craft-ready' : ''}">${pic(i)} ${item(i)} · ${bag[i]}/${amounts(r.needs)[i]} ›</button>`,
   )
   .join('')}
 <button class="craft-go" data-focus="${r.id}">${shop(c.goods[p])} ›</button></div>`,
      )
      .join('')
  )
}
export function lesson(g: CraftStreet, market: boolean) {
  const actions = g.hint(market)
  const bag = g.bag
  const r = [...g.job.list, ...g.job.trades].find((r) => r.id === actions[0])
  if (!r) return `<p>${tr('Всё готово для передачи!', 'Ready to hand over!')}</p>`
  const trade = r.id >= c.recipes.length
  const cnt = actions.filter((a) => a < c.recipes.length).length
  const cost = g.used + cnt
  return `<div class="craft-strip">
 <button data-lesson="0" aria-pressed="${!market}">${tr('Заказ', 'Order')}</button>
 <button data-lesson="1" aria-pressed="${market}">+ ${bonus()}</button></div>
 <p>${tr('Ещё работ', 'Actions left')} · ${cnt}　★ ${cost}/${g.limit}</p>
 ${cost > g.limit ? '<p>' + tr('Для звезды за экономию попробуйте отменить лишнюю работу. Заказ примут в любом случае.', 'Undo extra work to save actions. The customer will always accept a complete order.') + '</p>' : ''}
 <div class="craft-offer"><b>${trade ? deal() : shop(c.goods[r.product])} · ${item(r.product)}</b>
 <div class="craft-strip">${r.needs.length ? needs(r, bag) + ' → ' : ''}${pic(r.product, r.qty)}</div>
 <button class="craft-go" ${trade ? 'id="craft-deal"' : 'data-focus="' + r.id + '"'}>${trade ? deal() : shop(c.goods[r.product])} ›</button></div>
 <p>${tr('Совет учитывает корзину, погоду и доступные сделки. Нажмите изделие в заказе, чтобы изучить его состав.', 'The tip accounts for your stock, weather and trades. Tap an order item to explore its recipe.')}</p>
 <button id="craft-reset">${reset()}</button>`
}
export function book(g: CraftStreet, chapter: number) {
  const first = chapter === 6 ? fairStart : chapter * c.storySize
  return `<div class="craft-tabs">${Array.from({ length: 7 }, (_, i) => `<button data-story="${i}" aria-pressed="${chapter === i}">${i === 6 ? '⚑' : i + 1}</button>`).join('')}</div>
 <b>${chapter === 6 ? fairName() : heroName(chapter) + ' · ' + taleName(chapter)}</b>
 ${chapter < 6 && g.choices[chapter] >= 0 ? '<p>' + tr('Ваш выбор · ', 'Your choice · ') + forkName(chapter, g.choices[chapter]) + '</p>' : ''}
 ${Array.from({ length: 6 }, (_, k) => {
   const i = first + k,
     j = episodeOf(i)
   const name = heroName(j.hero)
   const side = g.choices[j.hero]
   const swap = j.branch && i < g.solved && side !== -1
   const tag =
     j.branch && side >= 0
       ? forkName(j.hero, side)
       : j.episode === 0
         ? tr('Встреча', 'Meeting')
         : j.episode === 1
           ? tr('Выбор', 'Choice')
           : tr('Событие', 'Event')
   return `<div class="craft-chapter"><button data-order="${i}" ${!g.available(i) ? 'disabled' : ''}><span>${i + 1} · ${name}<small>${tag}</small></span><strong>${stars(g.best(i, side))}</strong></button>
  ${swap ? `<button data-alt="${i}">↻ ${forkName(j.hero, 1 - side)}<small>${stars(g.best(i, 1 - side))}</small></button>` : ''}</div>`
 }).join('')}
 <p>${tr('↻ Откройте другую ветку пройденного заказа. Первый выбор героя и его последствия сохранятся.', '↻ Try another version of a finished order. The original choice and its consequences stay with the hero.')}</p>
 ${g.solved === orderCount ? `<button id="craft-end">${fairName()} ›</button>` : ''}`
}
export function ending(g: CraftStreet) {
  return (
    `<b>${titleEnd()} · ★ ${g.total}/${orderCount * 3}</b>` +
    g.choices
      .map(
        (side, h) =>
          `<div class="craft-offer"><div class="craft-strip">${pic(c.signature[h][side])} ${heroName(h)} · ${forkName(h, side)}</div><p>${farewell(h, side)}</p></div>`,
      )
      .join('') +
    `<button id="craft-open-book">${stories()} ›</button>`
  )
}
export const titleEnd = () => tr('Вся улица в сборе!', 'Everyone is here!')
export function guide() {
  return `<b>${tr('Как сделать букет', 'How to tie a bouquet')}</b>
 <p>${tr('В Цветочной соберите цветы и травы. Затем нажмите «Букет». Число у изделия показывает размер партии. Красный ингредиент нужно пополнить. Нажмите на карточку, чтобы узнать где.', 'Collect flowers and herbs at the Florist. Then tap Bouquet. The number by a product is the batch size. Red ingredients need replenishing. Tap the card to see where.')}</p>
 <p>${tr('Нажмите на вывеску, чтобы сменить дом. Количество материалов на складе общее для всех домов. Изделия для заказа тоже могут пойти в работу.', 'Tap a sign to switch shops. Shops share one basket. An item requested by a customer can also go into a recipe.')}</p>
 <b>${tr('Три звезды', 'Three stars')}</b>
 <p>${tr('★ Передайте заказ, чтобы открыть следующую встречу. Время на размышление не ограничено.', '★ Deliver the order to unlock the next meeting. Take as long as you like.')}</p>
 <p>${tr('★ Уложитесь в число работ. Одна партия стоит одну работу. Нажмите на погоду, чтобы увидеть прибавку. Одна сделка с соседями бесплатна.', '★ Meet the action target. Making one batch costs one action. Tap the weather to see yield bonuses. One barter per order is free.')}</p>
 <p>${tr('★ Подготовьте ещё одно изделие для витрины. Оно отмечено золотым.', '★ Add the extra item marked in gold for today’s display.')}</p>
 <p>${tr('Со второй истории можно выбрать ×2 или ×3 для следующего запуска. Несколько партий требуют столько же работ и материалов, как по отдельности. Отмена возвращает одну партию.', 'Starting with the second story, tap ×2 or ×3 to change the number of batches for your next action. Costs are the same as making them separately. Undo returns one batch.')}</p>
 <p>${tr('Листайте мастерские клавишами 1–6. Backspace отменяет действие, Esc открывает истории.', 'Keys 1–6 switch workshops. Backspace undoes an action. Esc opens Stories.')}</p>`
}
