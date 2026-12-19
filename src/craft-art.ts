import { tr } from './i18n'
export const title = () => tr('Улица мастерских', 'Workshop Lane')
export function item(i: number) {
  return tr(
    'Цветы|Травы|Букет|Венок|Краска|Духи|Открытка|Ткань|Лента|Флаг|Горшок|Ваза|Изразец|Свеча|Аромасвеча|Фонарь|Доски|Вывеска|Ширма|Театр',
    'Flowers|Herbs|Bouquet|Wreath|Dye|Perfume|Postcard|Cloth|Ribbon|Flag|Plant pot|Vase|Tile|Candle|Scented wax|Lantern|Planks|Sign|Screen|Theatre',
  ).split('|')[i]
}
export const shop = (i: number) =>
  tr(
    'Цветочная|Красильня|Ткацкая|Гончарная|Свечная|Столярная',
    'Florist|Dye shop|Weaver|Pottery|Candles|Woodshop',
  ).split('|')[i]
export const event = (i: number) =>
  tr(
    'Тихое утро|Цветение|Дождь|Ветер|Жара|Сумерки|Ярмарка',
    'Quiet morning|In bloom|Rain|Wind|Heat|Dusk|Fair',
  ).split('|')[i]
export const weather = ['☀', '✿', '☂', '≋', '☀', '☾', '⚑']
const svg = (body: string) => '<svg viewBox="0 0 48 48" aria-hidden="true">' + body + '</svg>'
const dot = (x: number, y: number, r: number, col: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#${col}"/>`
const path = (d: string, c: string) => `<path d="${d}" fill="#${c}"/>`
const line = (d: string, c: string, w = 4) =>
  `<path d="${d}" stroke="#${c}" stroke-linecap="round" fill="none" stroke-width="${w}"/>`
const red = 'ec6251',
  gold = 'ffb32a',
  pink = 'fc94a0',
  green = '63b35b',
  deep = '327c63',
  cream = 'fff4cb',
  purple = '9363c6',
  blue = '308ab0',
  mint = '56c5b7',
  wood = 'b86c39',
  brown = '914228',
  yellow = 'ffdf6e'
function daisy(x: number, y: number, col: string, r = 5) {
  return (
    [0, 1.256, 2.513, 3.77, 5.026]
      .map((a) => dot(x + Math.sin(a) * r * 1.35, y - Math.cos(a) * r * 1.35, r, col))
      .join('') + dot(x, y, r, gold)
  )
}
const flame = path('M25 0Q11 14 24 16Q35 13 25 0', gold) + dot(24, 12, 3, yellow)
const tulip =
  path('M8 6Q14 5 18 11Q23 -3 30 10L39 5Q44 30 24 30Q6 29 8 6', red) +
  path('M9 7Q28 10 26 29Q7 30 9 7', 'ff9473')
const stem = line('M24 43V18', deep) + path('M24 44Q5 43 4 25Q20 24 24 40Q29 23 45 26Q42 45 24 44', green)
const post = path('M4 13L38 8L43 34L8 40Z', cream)
const knot =
  path('M25 20Q-2 -5 5 23Q8 38 22 26L12 42L24 36L25 29L34 44L38 35L29 26Q45 33 44 14Q41 4 25 20', red) +
  dot(25, 23, 6, gold)
const plank = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><rect rx="3" width="38" height="10" fill="#db9149"/>${line('M6 4H24M30 6h2', wood, 2)}</g>`
const stripe = (x: number, color: string) => path('M' + x + ' 7l12 -3v35l-12 5Z', color)
const art = [
  stem + tulip,
  line('M16 43L32 10', deep) +
    path('M27 21Q19 3 39 2Q44 16 27 21M21 33Q4 29 8 11Q23 10 21 33M19 38Q24 20 44 23Q36 43 19 38', green) +
    line('M10 40L23 22', deep, 2),
  path('M9 19L23 47L41 17', gold) +
    path('M8 20L25 46L31 20', yellow) +
    daisy(12, 17, red, 4.6) +
    daisy(26, 11, purple, 4.6) +
    daisy(36, 20, pink, 4.4) +
    line('M18 34L29 32', red),
  `<circle cx="24" cy="24" r="16" stroke="#${green}" fill="none" stroke-width="8"/>` +
    daisy(12, 14, red, 4) +
    daisy(37, 13, pink, 4) +
    daisy(30, 39, red, 3) +
    daisy(10, 34, yellow, 3),
  line('M24 29L41 3', wood, 5) +
    path('M5 18L9 39Q22 50 39 39L43 18', purple) +
    `<ellipse cx="24" cy="19" rx="19" ry="7" fill="#632b95"/>` +
    path('M6 18Q28 12 41 18Q36 23 32 22V31Q27 36 24 30V23Q7 23 6 18', pink),
  path('M15 5L24 0L34 5L28 12V17H19V12', purple) +
    dot(24, 30, 16, pink) +
    line('M18 15H30', gold) +
    line('M15 29Q15 25 19 23', cream, 3) +
    daisy(30, 32, red, 3),
  path('M0 10L40 4L47 37L6 44', wood) +
    post +
    line('M24 17L26 33M29 22L36 21M30 28L37 27', wood, 2) +
    daisy(16, 25, red, 3.4),
  path('M10 5Q2 7 3 19L12 42Q17 49 24 43L46 32L32 4L11 5', purple) +
    path('M11 5L36 4L45 31L23 41', pink) +
    line('M13 16L35 11M18 24L39 19M21 32L42 26', cream, 2),
  knot,
  line('M9 5V44', wood, 5) +
    path('M10 9Q16 2 28 7Q37 11 44 4L43 26Q35 33 26 28Q19 24 10 29', red) +
    dot(9, 5, 4, gold) +
    daisy(26, 17, yellow, 3),
  path('M7 15L12 41Q24 46 36 41L41 15', wood) +
    path('M4 11Q5 6 23 6Q44 6 44 11L43 20H5', 'f38f55') +
    `<ellipse cx="24" cy="12" rx="16" ry="4" fill="#${brown}"/>` +
    line('M15 26L17 36', 'f7aa6b'),
  path('M12 5Q25 1 36 5L31 14Q52 32 33 44H15Q-3 32 17 14', blue) +
    line('M15 7H33M11 29Q25 38 37 29', mint, 6) +
    daisy(24, 25, yellow, 3.6),
  path('M24 1L47 24L24 47L1 24', blue) + path('M24 6L42 24L24 42L6 24', cream) + daisy(24, 24, mint, 5),
  flame + path('M12 17H36V42Q24 48 12 42', gold) + line('M16 20H32V29', yellow, 7),
  flame + path('M6 17H42L38 41Q24 49 10 41', purple) + line('M9 20H39', pink, 6) + daisy(24, 32, yellow, 4),
  line('M16 14Q14 1 24 3Q34 2 32 14', brown) +
    path('M6 16L23 8L42 16L37 36L42 43H6L11 36', red) +
    path('M13 18H35L32 35H16', yellow) +
    line('M24 17V36M8 16H40M11 37H37', brown, 3),
  `<g transform="rotate(-16 24 24)">${plank(6, 5) + plank(2, 18) + plank(6, 31)}</g>`,
  line('M24 7V45', brown, 7) + path('M2 9L34 7L47 19L35 32L3 34', 'dc8d3c') + daisy(21, 20, cream, 4.4),
  stripe(5, mint) + path('M17 4l13 5v35l-13 -5', deep) + stripe(30, mint) + daisy(23, 23, yellow, 4.5),
  path('M3 9L24 1L45 9V44H3', brown) +
    path('M8 13H40V38H8', purple) +
    path('M4 9H44L40 35Q30 24 31 16Q24 20 16 16Q16 27 7 36', red) +
    line('M5 11H43M5 39H43', gold) +
    daisy(24, 29, cream, 3.4),
]
const images = art.map(svg)
export const icon = (i: number) => images[i]
export function goodsIcon(i: number, n?: number) {
  return `<i title="${item(i)}">${icon(i)}${n !== undefined ? '<b>' + n + '</b>' : ''}</i>`
}
