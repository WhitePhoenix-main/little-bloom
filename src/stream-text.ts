import { tr } from './i18n'
import type { Weather } from './stream-types'
import { svg } from './ui'
import { streamRules } from './stream'

const locations = [
  ['Медовый исток', 'Honey Spring'],
  ['Яблочный склон', 'Apple Hill'],
  ['Камышовая заводь', 'Reed Cove'],
  ['Сосновый бор', 'Pine Grove'],
  ['Кленовый перекат', 'Maple Rapids'],
  ['Лунный ключ', 'Moon Spring'],
]
const titles = [
  ['Три ручейка', 'Three streams'],
  ['Сквозь листья', 'Through the leaves'],
  ['Летний дождик', 'Summer rain'],
  ['Тихий омут', 'Still pool'],
  ['Про запас', 'Saving up'],
  ['Первый желоб', 'First chute'],
  ['Каменный порог', 'Stone ledge'],
  ['Яблочная лесенка', 'Apple steps'],
  ['Развилка', 'Fork in the brook'],
  ['Полная корзина', 'Full basket'],
  ['Два истока', 'Two springs'],
  ['Час полудня', 'High noon'],
  ['Танец стрекоз', 'Dragonfly dance'],
  ['Между кувшинками', 'Between the lilies'],
  ['Водяная мельница', 'Watermill'],
  ['Лесная дымка', 'Forest haze'],
  ['Дождевые струны', 'Rain strings'],
  ['Под соснами', 'Under the pines'],
  ['Грибная тропка', 'Mushroom trail'],
  ['Поющий водопад', 'Singing falls'],
  ['Запруда', 'Beaver dam'],
  ['Ветер в ветвях', 'Wind in the trees'],
  ['Янтарный поток', 'Amber stream'],
  ['Пёстрый лист', 'Painted leaf'],
  ['До листопада', 'Before the leaves fall'],
  ['Лунная роса', 'Moon dew'],
  ['Россыпь звёзд', 'Stardust'],
  ['Эхо пещеры', 'Cavern echoes'],
  ['Сад кристаллов', 'Crystal garden'],
  ['Сердце ручья', 'Heart of the brook'],
]
export const regionName = (i: number) => tr(locations[i][0], locations[i][1])
export const fieldName = (i: number) => tr(titles[i][0], titles[i][1])
export const streamName = () => tr('Террасы ручья', 'Stream Terraces')
export const skyName = (w: Weather) =>
  ({
    sun: tr('Солнце', 'Sun'),
    cloud: tr('Облака', 'Clouds'),
    rain: tr('Дождь', 'Rain'),
    heat: tr('Жара', 'Heat'),
    fog: tr('Туман', 'Fog'),
  })[w]
export const effect = (w: Weather) =>
  ({
    sun: tr('Пьют солнечные цветы', 'Sun flowers drink'),
    cloud: tr('Пьют теневые цветы', 'Shade flowers drink'),
    rain: tr('Пьют все, приток +', 'All drink, inflow +') + streamRules.rain,
    heat: tr('Пьют солнечные, приток −', 'Sun flowers, inflow −') + Math.abs(streamRules.heat),
    fog: tr('Пьют теневые, нижним хватит росы', 'Shade flowers, free dew on bottom row'),
  })[w]
const mist =
  '<path fill="none" stroke="#7186bd" stroke-width="4" stroke-linecap="round" d="M4 13h26m-16 8h29M4 29h32m-19 8h21"/>'
const rays = Array.from(
  { length: 8 },
  (_, i) => `<path d="M24 3V7" transform="rotate(${i * 45} 24 24)"/>`,
).join('')
const sun = `<g stroke="#f8a124" stroke-width="4" stroke-linecap="round">${rays}<circle fill="#ffda46" cx="24" cy="24" r="11"/></g><ellipse cx="20" cy="19" rx="4" ry="3" fill="#fffaab"/>`
const cloud =
  '<path d="M12 37a9 9 0 0 1-1-18a13 13 0 0 1 25 0a9 9 0 0 1-1 18Z" stroke="#748bbf" stroke-width="3" fill="#c7ddff"/><path d="M15 20Q20 9 30 16" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>'
export const sky = {
  sun: svg(sun),
  cloud: svg(cloud),
  rain: svg(
    `<g transform="translate(0,-5) scale(1,.9)">${cloud}</g><path stroke="#198acf" stroke-width="5" stroke-linecap="round" d="m13 34-3 6m14-5-3 7m14-8-3 6"/>`,
  ),
  heat: svg(
    sun.replaceAll('#f8a124', '#ef6041').replace('#ffda46', '#ff983e') +
      '<path d="M10 38q6 -5 14 0t14 0" fill="none" stroke="#eb533b" stroke-width="4" stroke-linecap="round"/>',
  ),
  fog: svg(mist),
}
export const shadow = svg(
  '<path d="M27 5a19 19 0 1 0 15 26Q19 37 27 5Z" fill="#8d8bed" stroke="#5d62b5" stroke-width="2"/><path d="m36 8 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#7072d8"/>',
)
export const drop = svg(
  '<path d="M24 3C20 11 8 23 8 30a16 16 0 1 0 32 0C40 22 28 11 24 3" fill="#43c9f9" stroke="#1489cd" stroke-width="3"/><path d="M19 21q-5 5-4 10" stroke="#e0ffff" stroke-width="5" fill="none" stroke-linecap="round"/>',
)
export const lumber = svg(
  '<g transform="rotate(-32 24 24)"><rect x="3" y="15" width="42" height="19" rx="4" fill="#e69a4a" stroke="#965124" stroke-width="3"/><path d="M5 22h38" stroke="#ffda88" stroke-width="8"/><path d="M9 22h8m15 2h6" stroke="#ae6226" stroke-width="2" stroke-linecap="round"/></g>',
)
export const streamIcon = svg(
  '<path d="M4 12Q12 6 20 12T44 12V39Q35 45 26 40T4 40Z" fill="#49bde6"/><path d="M3 14Q12 8 20 14T45 14M5 25Q14 19 22 25T43 25" stroke="#dcffff" stroke-width="4" fill="none"/><path d="M31 19Q20 2 45 3Q44 19 31 19Z" fill="#83bb46"/>',
)
