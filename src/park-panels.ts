import type { SeasonPark } from './park'
import { festivalRules } from './festival-acts'
import { parkRules, parks, seasonOf, unlockedTool, type Metric } from './park-levels'
import { required } from './park-rules'
import { icon, seasonIcon, star } from './park-art'
import {
  district,
  quest,
  seasonName,
  seasons,
  visitors,
  wish,
  label,
  feature,
  toolsFor,
  explain,
} from './park-text'
import { tr } from './i18n'
export const route = () => tr('Маршрут', 'Route')
export const show = () => tr('Показать', 'Show')
export const help = () => tr('Как играть', 'How to play')
export const menu = () => tr('Проекты', 'Designs')
export const budget = () => tr('Смета', 'Budget')
export const openPark = () => tr('Открыть', 'Open')
export const peek = () => tr('Прогулка', 'Walk')
export const goBack = () => tr('‹ На улицу', '‹ Shops')
export const closeName = () => tr('Закрыть', 'Close')
export const clear = () => tr('Очистить', 'Clear')
export const remember = () => tr('Вернуть рекорд', 'Restore best')
export const copyName = () => tr('Скопировать соседний проект', 'Copy the other design')
export const showRules = () =>
  tr(
    'К дорожке или воротам нужен доступ по стороне. Для соседства подходят и диагонали. Вода — река, пруд или фонтан.',
    'Access is along an edge of a path or gate. Nearby objects can also be diagonal. Water includes rivers, ponds and fountains.',
  )
export function library(g: SeasonPark, s: number) {
  const rows = parks.flatMap((p, i) => {
    if (seasonOf(i) !== s) return []
    const open = g.available(i)
    const cell = (b: number) =>
      `<button data-plot="${i}" data-brief="${b}" ${open ? '' : 'disabled'} aria-pressed="${g.index === i && g.brief === b}">${quest(b)}<strong>${star(g.best(i, b))}</strong></button>`
    return [`<div class="park-plot"><span>${i + 1} · ${tr(...p.title)}</span>${cell(0)}${cell(1)}</div>`]
  })
  return `<div class="park-seasons">${[0, 1, 2, 3].map((n) => `<button data-season="${n}" aria-pressed="${s === n}">${seasonIcon(n)}${seasons(n)}<small>${g.wins(n)}/${parkRules.seasonSize}</small></button>`).join('')}</div>
 <p>${tr('Для открытия следующего сезона сдайте по одному проекту на каждом участке. Проекты A и B хранятся отдельно.', 'Open one design on each plot to unlock the next season. A and B have separate layouts.')}</p>
 ${g.completed >= festivalRules.requiredSeasons ? `<button id="park-festival" class="park-primary">${tr('Фестиваль цветения ›', 'Bloom Festival ›')}</button>` : ''}
 ${rows.join('')}
 <p>${tr('Участки', 'Plots')} · ${g.solved}/${parks.length}　${menu()} · ${g.designs}/${parks.length * 2}</p>
 <button data-leave="1">${goBack()}</button>`
}
export function drafts(g: SeasonPark) {
  return `<b>${district(g.index)} · ${seasonName(g.index)}</b>
 ${[0, 1].map((b) => `<button class="park-idea" data-plot="${g.index}" data-brief="${b}" aria-pressed="${b === g.brief}"><span>${visitors(g.index, b)}</span><span>${quest(b)} · ${star(g.best(g.index, b))}<small>${wish(g.index, b)}</small></span></button>`).join('')}
 <p>${tr('У каждого проекта свой эскиз. Можно скопировать соседний, а потом передумать и нажать отмену.', 'Each design has its own draft. Copy the other layout and undo if you change your mind.')}</p>
 <button id="park-copy" ${g.canCopy ? '' : 'disabled'}>${copyName()}</button><button id="park-restore" ${g.canRecall ? '' : 'disabled'}>${remember()}</button><button id="park-clear" ${g.hasWork ? '' : 'disabled'}>${clear()} · ${quest(g.brief)}</button>`
}
export function routeDetail(g: SeasonPark) {
  const q = g.score
  return `<p>${tr('Соедините мятный вход со всеми коралловыми выходами. Ведите пальцем по свободным клеткам, чтобы проложить дорожку. На воде появится мост. Диагонали не соединяются.', 'Join the mint entrance to all coral exits. Drag over empty tiles to lay paths. Water tiles become bridges. Diagonals do not connect.')}</p>
 <p>${tr('Не должно оставаться отрезанных дорожек. Скамейки и чайные поверните ковриком к пути. У моста соедините оба конца с дорогой или воротами.', 'Leave no isolated paths. Face benches and tea rooms towards a path. Connect both bridge ends to paths or gates.')}</p>
 <p>${tr('Осталось выходов', 'Exits left')} · ${q.missing.length}<br>${tr('Отрезанные пути и мосты', 'Paths or bridges to fix')} · ${q.detached.length}<br>${tr('Без подхода', 'Missing access')} · ${q.vacant.length}</p>
 <button data-highlight="route" class="park-primary">${tr('Показать путь', 'Show route')}</button>`
}
export function advice(g: SeasonPark, k: Metric) {
  const tools = toolsFor[k].filter((kind) => unlockedTool(g.index, kind))
  return `<div class="park-symbols">${tools.map(icon).join('')}</div>
 <p>${explain(k)}</p><p>${showRules()}</p>
 <button data-highlight="${k}" class="park-primary">${tr('Подсветить на плане', 'Highlight on map')}</button>
 <p>${tr('Зелёный контур отмечает вклад в цель. Плюс показывает, где выбранный предмет улучшит счёт. Смените цвет или инструмент, чтобы проверить другой вариант.', 'A green outline marks a contribution. A plus shows where the selected item helps. Change colour or tool to try another option.')}</p>
 <div class="park-line">${tools.map((t) => `<button data-brush="${t}">${icon(t)} ${feature(t)}</button>`).join('')}</div>`
}
export function summary(g: SeasonPark) {
  const q = g.score,
    b = g.request
  const activity = (good: boolean, text: string) =>
    `<div class="park-result ${good ? 'met' : ''}">${good ? '✓' : '○'} ${text}</div>`
  const features = parkRules.cost.flatMap((cost, k) => {
    if (!k) return []
    const n = g.frame.cells.filter((v) => v.kind === k).length
    if (!n) return []
    return [`<span>${icon(k)} ${n} × ${cost} = ${cost * n}</span>`]
  })
  return `<div class="park-round">${star(q.stars)} · ${q.cost}/${b.budget}</div>
 ${activity(q.ready, tr('Соедините выходы и исполните просьбу', 'Connect exits and fulfil the request'))}
 ${activity(
   q.special,
   required(b.special)
     .map(([k, n]) => label(k) + ' ' + q.marks[k].length + '/' + n)
     .join(' · '),
 )}
 ${activity(q.efficient, budget() + ' · ' + q.cost + '/' + b.budget)}
 <p>${tr('Смета учитывает то, что стоит сейчас. Перенос и перекраска бесплатны. Удаление полностью возвращает стоимость. Перерасход влияет только на одну звезду.', 'The budget counts only the current layout. Move and recolour freely. Removal refunds the full cost. Overspending affects one star only.')}</p>
 <div class="park-bill">${features.join('')}</div><button id="park-drafts">${menu()} ›</button>`
}
export function guide() {
  return `<p>${tr('Соедините флажки дорожкой. Выберите предмет и коснитесь травы. Дорожку, цветы или деревья можно рисовать пальцем по пустым клеткам.', 'Join the flags with a path. Pick an object and tap the grass. Paint paths, beds or trees by dragging over empty squares.')}</p>
 <p>${tr('Коснитесь предмета, затем нового места или сразу перетащите. Два предмета можно поменять местами. Для переноса дорожки выберите инструмент со стрелками.', 'Tap an object and its destination or drag it directly. Two objects can switch places. Select Move to move a path.')}</p>
 <p>${tr('Поворот и цвет меняют выбранный предмет. Без выделения они задают стиль следующего. У скамейки и чайной коврик показывает вход.', 'Rotate and recolour the selected item or set the style for the next one. A mat marks the front of a bench or tea room.')}</p>
 <p>${tr('Коснитесь условия, чтобы увидеть его правило. Золотые цели и смета дают по дополнительной звезде. Можно продолжать украшать открытый участок и вернуть лучший вариант в проектах.', 'Tap a goal to read its rule. Gold goals and the budget award a star each. Keep decorating after opening or restore the best layout from Designs.')}</p>
 <p>${tr('Стрелки и Enter выбирают клетку. R поворачивает, Delete стирает, Ctrl+Z и Ctrl+Y отменяют и возвращают ход.', 'Use arrows and Enter to choose a tile. R rotates, Delete removes, Ctrl+Z and Ctrl+Y undo and redo.')}</p>
 <button id="park-more">${menu()} ›</button><button data-leave="1">${goBack()}</button>`
}
