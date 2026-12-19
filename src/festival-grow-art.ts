import type { Weather } from './stream-types'
import { tr } from './i18n'
import { blossom, details, variety } from './varieties'
import { forecast, thirst } from './festival-grow-logic'

type Game = ReturnType<typeof forecast>
const coords = [
  [1, 1],
  [3, 1],
  [5, 1],
  [5, 3],
  [5, 5],
  [3, 5],
  [1, 5],
  [1, 3],
]
const svg = (body: string) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`
const sun = svg(
  `<g stroke="#ec8b19" stroke-width="4" stroke-linecap="round">${coords.map((_, n) => `<path d="M24 3V7" transform="rotate(${n * 45} 24 24)"/>`).join('')}<circle fill="#ffda46" cx="24" cy="24" r="11"/></g><ellipse cx="20" cy="20" rx="4" ry="3" fill="#ffffbf"/>`,
)
const cloud =
  '<path d="M11 33a9 9 0 0 1 0-18a13 13 0 0 1 25 0a9 9 0 0 1 1 18Z" stroke="#748bbf" stroke-width="3" fill="#c7ddff"/><path d="M16 16Q20 5 31 12" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>'
const rain = svg(
  cloud + '<path stroke="#198acf" stroke-width="5" stroke-linecap="round" d="m14 38-3 6m14-6-3 6m14-6-3 6"/>',
)
const drop = svg(
  '<path d="M24 3C20 11 8 23 8 30a16 16 0 0 0 32 0C40 22 28 11 24 3" fill="#43c9f9" stroke="#1489cd" stroke-width="3"/><path d="M19 21q-5 5-4 10" stroke="#e0ffff" stroke-width="5" fill="none" stroke-linecap="round"/>',
)
export const weatherGlyph = (w: Weather) => (w === 'rain' ? rain : w === 'cloud' ? svg(cloud) : sun)
const location = (i: number) => `grid-area:${(coords[i][1] + 1) / 2}/${(coords[i][0] + 1) / 2}`
function curves(s: Game) {
  if (s.selected < 0) return ''
  const stops = s.streams[s.selected]
  const lines = stops
    .slice(1)
    .map((b, n) => {
      const [x0, y0] = coords[stops[n]].map((v) => v * 50)
      const [x1, y1] = coords[b].map((v) => v * 50)
      const dx = x1 - x0,
        dy = y1 - y0,
        len = Math.hypot(dx, dy)
      const bend = len > 200 ? 34 : 0
      const p = `M${x0} ${y0}Q${(x0 + x1) / 2 + (dy * bend) / len} ${(y0 + y1) / 2 - (dx * bend) / len} ${x1} ${y1}`
      return `<path d="${p}" stroke="#136986" stroke-width="10"/><path d="${p}" stroke="#73eeff" stroke-width="6"/><path d="${p}" class="fg-flow" stroke="white" stroke-width="3" stroke-dasharray="4 14"/>`
    })
    .join('')
  return `<svg class="fg-streams" viewBox="0 0 300 300" aria-hidden="true"><g fill="none" stroke-linecap="round">${lines}</g></svg>`
}
export function garden(s: Game) {
  const { g, left, plant, day, selected } = s
  const pots = g.donors
    .map((id, i) => {
      const key = 1 << i
      const dry = thirst(left, i),
        need = thirst(g.needs, i)
      const donor = g.moves[plant].some((f) => f.plot === i)
      const marked = !!(g.required & key)
      const goal = marked ? tr('Нужен для выставки', 'Needed for the show') : ''
      const first = i === selected,
        link = selected >= 0 && s.streams[selected].includes(i)
      const ready = !!(key & g.drink[day])
      const label = [i + 1, variety(id), ...details(id), goal, need - dry + '/' + need].join(' · ')
      const count = Array.from(
        { length: need },
        (_, j) => `<i class="${j < need - dry ? 'fg-full' : ''}">${drop}</i>`,
      ).join('')
      const cls = [
        marked ? 'fg-required' : '',
        donor ? 'fg-donor' : '',
        link ? 'fg-linked' : '',
        link && ready && dry ? 'fg-hit' : '',
        dry ? '' : 'fg-bloom',
        s.fresh & key ? 'fg-sprout' : '',
      ].join(' ')
      return `<button data-fg-pot="${i}" aria-label="${label}" title="${label}" aria-pressed="${first}" style="${location(i)}" class="fg-plot ${cls}">
    <span class="fg-index">${i + 1}</span>
    <span class="fg-light">${id % 2 ? svg(cloud) : sun}</span>
    ${blossom(id)}
    ${marked ? '<span class="fg-flag">⚑</span>' : ''}
    ${donor ? '<span class="fg-dust">✦</span>' : ''}
    <span class="fg-level">${dry ? count : '✓'}</span>
   </button>`
    })
    .join('')
  return `<div class="fg-garden">${curves(s)}${pots}<div class="fg-centre" title="${variety(plant)}">${blossom(plant)}</div></div>`
}
export function learn(s: Game, method: string) {
  const light = `${sun} ${tr('Мёд', 'Honey')} · ${svg(cloud)}${tr('Мята', 'Mint')} · ${rain}${tr('Все', 'All')}`
  const rule = [
    tr(
      'Парад. Вода бежит по часовой стрелке к соседям.',
      'Parade. The stream circles clockwise through neighbouring pots.',
    ),
    tr(
      'Регата. В прилив (↑) вода прыгает на три места вперёд. В отлив (↓) течёт на одно назад.',
      'Regatta. At high tide (↑) water jumps three places ahead. At low tide (↓) it goes one place back.',
    ),
    tr(
      'Бал. Шаг луча задаёт форма центрального цветка. Круг даёт один шаг, чаша — два, звезда — три по часовой стрелке. Перенос формы меняет полив.',
      'Ball. The central flower conducts the rays. A disk means one step clockwise, a cup two, a star three. Transferring a shape changes the flow.',
    ),
  ][s.g.program]
  return `<div class="fg-learn">
 <b>${tr('Цветок и его свита', 'Flower and companions')}</b>
 <p>${tr('Выведите сорт в центре и добейтесь цветения всех горшков с флажками ⚑. Можно и в обратном порядке.', 'Breed the centre flower and bring all flagged pots ⚑ into bloom, in either order.')}</p>
 <div class="fg-key">${light}</div>
 <p>${tr('Коснитесь горшка, чтобы увидеть струю. Бирюзовые горшки получат по капле. Под солнцем пьют только медовые цветы, в облачность — мятные, в дождь — все.', 'Tap a pot to preview a stream. Aqua pots each get one drop. Honey flowers drink in sunshine, mint under clouds, all flowers in rain.')}</p>
 <p>${rule}</p>
 <p>${tr('Знак ✦ отмечает носителей нужных признаков. Когда горшок расцветёт, выберите признак для переноса в центр. Новый сорт должен отличаться от обоих родителей.', 'Look for ✦ to find donors. Once a pot blooms, choose the trait to pass to the centre. A cross cannot clone a parent.')}</p>
 <p>${method}</p>
 <p>${tr('Полив, скрещивание и ожидание занимают по дню. Погода повторяется каждые шесть дней. Ожидание доступно, пока впереди есть полезный день цикла. За экономию дней дают медаль.', 'Watering, crossing and waiting each take one day. The forecast repeats every six days. You can wait while another useful day remains in the cycle. Finish within the day target to earn a medal.')}</p>
 <button data-fg-back>${tr('К цветам', 'Back to flowers')}</button>
 </div>`
}
