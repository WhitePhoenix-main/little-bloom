import type { Shipment } from './festival-types'
import { tr } from './i18n'
import { genes } from './nursery'
import { blossom, variety } from './varieties'
import { chart, complete, fares, goal, hop, route, start, SWAP, voyage, WAIT } from './festival-voyage-rules'
import { locationName, voyageMap } from './festival-voyage-map'

export { voyage, voyagePlan } from './festival-voyage-rules'

export function voyageStory(t: Shipment, moves: number[]) {
  const m = chart(t)
  let s = start(t)
  const names: string[] = []
  for (const id of moves) {
    const n = hop(t, m, s, id)
    if (!n) throw Error('Invalid festival crossing')
    if (n.stamps !== s.stamps || n.cargo !== s.cargo || goal(n.at)) names.push(locationName(n.at))
    s = n
  }
  return names.join(' → ') || locationName(s.at)
}

type Progress = ReturnType<typeof voyage>
const count = (s: Progress) => s.map.stops.filter((_, i) => s.stamps & (1 << i)).length
const destination = (p: number) => (p ? tr('По воде', 'By water') : tr('По суше', 'By road'))
const water = (phase: number) => (phase ? tr('↑ Прилив', '↑ High') : tr('↓ Отлив', '↓ Low'))
const title = (t: Shipment) =>
  [tr('Флажки', 'Flags'), tr('Жемчуг', 'Pearls'), tr('Звёзды', 'Stars')][t.program]

function guide(t: Shipment, s: Progress) {
  const target = [
    tr('Соберите флажки в любом порядке.', 'Collect the flags in any order.'),
    tr('У ракушки дождитесь воды по стрелке.', 'At a shell, match its tide arrow.'),
    tr('Зажигайте звёзды по номерам.', 'Light the stars in order.'),
  ][t.program]
  const courier =
    t.courier === 0
      ? tr('Мишка везёт в гору без доплаты.', 'Bear crosses hills for the base fare.')
      : tr('Енот везёт по волнам без доплаты.', 'Raccoon surfs waves for the base fare.')
  const startTide =
    genes(t.flower)[2] === 0
      ? tr('Медовый сорт стартует в прилив.', 'Honey flowers set off at high tide.')
      : tr('Мятный сорт стартует в отлив.', 'Mint flowers set off at low tide.')
  const bonus = Math.floor(t.shops / fares.shopsPerBonus) + (t.gardenGold ? fares.gardenBonus : 0)
  return `<details class="fv-rules"><summary>${tr('Правила', 'Rules')}</summary>
 <div>
 <p>${tr('Нажимайте на соседние острова. Заезжайте в любую мастерскую за украшением. В следующей его можно обменять.', 'Tap neighbouring islands. Visit any workshop for a decoration. You can trade it at another workshop.')} ${target}</p>
 <p>${tr('Выберите дорогу или причал наверху. Украшение и способ доставки останутся на выставке.', 'Finish at the road or dock at the top. Your choice of decoration and delivery stays in the show.')}</p>
 <p>${startTide} ${tr('Стрелка на пути указывает нужную воду при выходе. Каждый переход и ожидание двигают прогноз.', 'A lane arrow marks the tide needed at departure. Each crossing or wait advances the forecast.')}</p>
 <p>${courier} ${tr('На карте указаны цены с учётом курьера. Экономия даёт премию. Даже при перерасходе выставка примет цветок.', 'Prices include your courier’s perk. Meet the budget for a bonus. You can still deliver if you go over.')}</p>
 <p>${tr('Бонус сада и мастерских к смете', 'Garden and workshop budget bonus')} +${bonus} · ${tr('Бесплатные ожидания с Почты', 'Free waits from the Post')} ${s.free}</p>
 </div></details>`
}

function hint(t: Shipment, s: Progress, moves: number[]) {
  const plan = route(t, s.map, s, -1, -1)
  const note =
    plan.length + moves.length > fares.history
      ? tr('Отмените несколько ходов или начните рейс заново.', 'Undo a few moves or restart the trip.')
      : tr('Дешёвый путь', 'Low-cost route') +
        ' · ' +
        plan.map((id) => (id === WAIT ? tr('Пауза', 'Wait') : locationName(id))).join(' → ')
  return `<details class="fv-hint"><summary>${tr('Совет', 'Hint')}</summary><div>${note}</div></details>`
}

function instruction(t: Shipment, s: Progress, moves: number[]) {
  if (s.done)
    return (
      destination(s.port) +
      ' · ' +
      (s.gold ? tr('В смете!', 'Within budget!') : tr('Доставлено', 'Delivered'))
    )
  if (moves.length >= fares.history)
    return tr('Отмените ход или начните рейс заново.', 'Undo a move or restart the trip.')
  const j = s.map.stops.indexOf(s.at)
  if (t.program === 1 && j >= 0 && !(s.stamps & (1 << j)))
    return tr('Ожидайте здесь до нужной воды.', 'Wait here for the right tide.')
  if (!complete(s.map, s)) {
    const request = [
      tr('Соберите флажки в любом порядке.', 'Collect flags in any order.'),
      tr('У ракушки дождитесь воды по стрелке.', 'At each shell, match its tide arrow.'),
      tr('Зажгите звезду №', 'Light star #') + (count(s) + 1) + ' · ' + locationName(s.map.stops[count(s)]),
    ][t.program]
    return s.cargo < 0 ? tr('Зайдите за декором. ', 'Pick up décor. ') + request : request
  }
  if (s.cargo < 0) return tr('Возьмите ленты, фонари или венки.', 'Pick up ribbons, lamps or wreaths.')
  return tr('К выставке! Выберите дорогу или причал.', 'To the show! Choose the road or the dock.')
}

export function voyageMarkup(t: Shipment, moves: number[]) {
  const s = voyage(t, moves)
  const cargo = s.cargo < 0 ? tr('Декор', 'Décor') : locationName(s.cargo + 1)
  const swap = hop(t, s.map, s, SWAP)
  const forecast = Array.from({ length: 3 }, (_, j) => water(s.map.phase[(s.turn + j) % s.map.phase.length]))
  const change = swap ? `<button data-fv-to="${SWAP}">${cargo} ⇄ ${locationName(s.at)}</button>` : ''
  const controls = s.done
    ? `<div class="fv-end">${voyageStory(t, moves)}</div>`
    : `<div class="fv-weather"><span><strong>${forecast[0]}</strong> · ${forecast.slice(1).join(' · ')}</span>
    <button data-fv-to="${WAIT}" ${moves.length >= fares.history ? 'disabled' : ''}>${tr('Ждать', 'Wait')} · ${s.free > 0 ? 0 : fares.wait}</button></div>
    ${moves.length < fares.history ? change : ''}`
  return `<section class="fv-shell fv-s${t.program}">
 ${voyageMap(t, s, moves)}
 <div class="fv-side">
 <div class="fv-tray"><span>${blossom(t.flower)} ${variety(t.flower)}</span><b class="${s.cost > s.par ? 'fv-over' : ''}">★ ${s.cost}/${s.par}</b></div>
 <div class="fv-goals"><span class="${s.cargo >= 0 ? 'fv-pass' : ''}">${s.cargo >= 0 ? '✓ ' : ''}${cargo}</span><span class="${complete(s.map, s) ? 'fv-pass' : ''}">${title(t)} ${count(s)}/${s.map.stops.length}</span></div>
 <div class="fv-ask" role="status">${instruction(t, s, moves)}</div>
 ${controls}
 <div class="fv-help">${guide(t, s)}${s.done ? '' : hint(t, s, moves)}</div>
 </div></section>`
}
export function voyageAction(t: Shipment, moves: number[], button: HTMLElement): number[] | null {
  if (moves.length >= fares.history || !button.dataset.fvTo) return null
  const to = Number(button.dataset.fvTo)
  const s = voyage(t, moves)
  if (String(to) !== button.dataset.fvTo || !hop(t, s.map, s, to)) return null
  return [...moves, to]
}
