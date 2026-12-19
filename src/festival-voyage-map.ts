import type { Shipment } from './festival-types'
import { tr } from './i18n'
import { complete, fare, fares, goal, hop, type voyage, WAIT, workshop } from './festival-voyage-rules'

type Progress = ReturnType<typeof voyage>
export const locationName = (id: number) =>
  tr(
    'Старт|Ленты|Фонари|Венки|Сад|Пасека|Роща|Мельница|Маяк|Дорога|Причал',
    'Start|Ribbons|Lamps|Wreaths|Garden|Hives|Grove|Mill|Light|Road|Dock',
  ).split('|')[id]

// The graph lives in one coordinate system. HTML hit targets share the
// viewBox positions instead of depending on SVG pointer support.
const W = 360,
  H = 322
const points = [
  [180, 282],
  [52, 201],
  [180, 201],
  [308, 201],
  [52, 282],
  [308, 282],
  [52, 120],
  [180, 120],
  [308, 120],
  [116, 39],
  [244, 39],
]
const circle = (x: number, y: number, r: number, c: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#${c}"/>`
const path = (d: string, c: string) => `<path d="${d}" fill="#${c}"/>`
const stroke = (d: string, c: string, w: number) =>
  `<path d="${d}" fill="none" stroke="#${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const rect = (x: number, y: number, w: number, h: number, r: number, c: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#${c}"/>`
const group = (x: number, y: number, s: number, body: string) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`
const loop = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join('')
const flower = (x: number, y: number, c = 'fffde0') =>
  group(
    x,
    y,
    1,
    loop(5, (i) => circle(Math.cos(i * 1.257) * 5, Math.sin(i * 1.257) * 5, 3.8, c)) +
      circle(0, 0, 3.5, 'ffb526'),
  )
const wood = 'b86034',
  coral = 'ef6351',
  cream = 'ffffd8',
  apricot = 'ffba55',
  leaf = '66ac35'
const farm =
  rect(8, 21, 32, 21, 4, '85dbc8') +
  stroke('M7 21L24 6L41 21M10 21V42H38V21M6 22H42M24 7V42', wood, 4) +
  flower(24, 30)
const bow =
  path('M18 21L6 42L15 40L20 46L25 25L29 46L35 40L42 42L30 20', coral) +
  path('M23 15Q3 0 2 14Q0 32 22 24L27 24Q49 32 46 14Q45 0 25 15', 'fc8069') +
  stroke('M9 17L21 20M28 20L40 17', 'dd4841', 3) +
  circle(24, 20, 7, 'e9423f') +
  circle(24, 18, 6, apricot)
const lamp =
  stroke('M15 14Q24 -7 33 14M24 37V46', wood, 4) +
  rect(8, 10, 32, 30, 10, 'f06d3a') +
  rect(14, 12, 20, 26, 8, 'ffb627') +
  rect(19, 13, 10, 24, 5, 'ffe670') +
  rect(12, 7, 24, 6, 3, wood) +
  rect(12, 35, 24, 6, 3, wood) +
  circle(18, 18, 3, cream)
const wreath =
  loop(12, (i) =>
    circle(24 + 15 * Math.cos(i * 0.524), 24 + 15 * Math.sin(i * 0.524), 6, i % 2 ? leaf : '4e9a43'),
  ) +
  flower(11, 14) +
  flower(36, 17, 'ff8c77') +
  group(13, 25, 0.5, bow)
const garden =
  path('M6 27H41L37 43H12Z', wood) +
  rect(4, 24, 40, 7, 3, 'f3a053') +
  circle(14, 23, 9, leaf) +
  circle(32, 21, 10, leaf) +
  flower(13, 15) +
  flower(32, 15, 'ff7660') +
  flower(23, 22, 'ffe157')
const hive =
  rect(5, 35, 38, 7, 3, wood) +
  [0, 1, 2, 3]
    .map((i) => rect(5 + 3 * i, 28 - 7 * i, 38 - 6 * i, 10, 5, i % 2 ? 'f6a33e' : 'ffca4b'))
    .join('') +
  circle(24, 30, 6, '914625')
const tree =
  rect(20, 21, 8, 24, 3, wood) +
  circle(13, 26, 10, '409c48') +
  circle(35, 26, 10, '439642') +
  circle(24, 18, 15, '7fc849') +
  circle(21, 13, 8, 'a3dc50')
const mill =
  path('M15 13H33L39 44H9Z', apricot) +
  path('M8 16L24 1L40 16', coral) +
  rect(20, 32, 8, 12, 3, wood) +
  stroke('M8 5L40 33M40 5L8 33', wood, 6) +
  stroke('M8 4L40 32M40 4L8 32', cream, 4) +
  circle(24, 18, 6, wood)
const light =
  path('M16 12H32L38 44H10Z', coral) +
  rect(13, 24, 22, 10, 1, cream) +
  rect(15, 9, 18, 10, 2, apricot) +
  rect(11, 17, 26, 5, 2, wood) +
  path('M9 10L24 1L39 10', '586395') +
  circle(24, 13, 4, cream)
const cart =
  stroke('M6 26L2 15M4 23H43', wood, 5) +
  circle(15, 19, 10, leaf) +
  circle(31, 18, 11, leaf) +
  flower(14, 15) +
  flower(32, 12, 'ff8471') +
  rect(6, 23, 38, 12, 4, 'e48d42') +
  circle(14, 36, 7, wood) +
  circle(36, 36, 7, wood) +
  circle(14, 36, 3, apricot) +
  circle(36, 36, 3, apricot)
const boat =
  path('M23 3V29H4Z', coral) +
  path('M28 6V28H44Z', 'fff9cd') +
  stroke('M25 4V34', wood, 3) +
  path('M2 32H46L39 41H10Z', 'c16331') +
  stroke('M5 43Q16 39 24 43T43 42', '4db8ee', 4)
const icons = [farm, bow, lamp, wreath, garden, hive, tree, mill, light, cart, boat]

// Keep the station's name on the pin while the courier hops between icons.
function animal(raccoon: boolean) {
  const ink = '442d2d',
    fur = raccoon ? '8296ac' : 'c27946'
  const ears = raccoon
    ? path('M7 25Q-1 -8 19 10L24 15L33 8Q50 -6 41 25Z', fur)
    : circle(10, 12, 9, fur) + circle(38, 12, 9, fur)
  return (
    ears +
    circle(10, 12, 5, 'ffc699') +
    circle(38, 12, 5, 'ffc699') +
    rect(3, 8, 42, 37, 17, fur) +
    (raccoon ? path('M4 23Q12 15 24 22Q37 15 44 23L42 34Q30 32 24 37Q14 32 5 34Z', '404356') : '') +
    [15, 33].map((x) => circle(x, 26, 4.2, ink) + circle(x + 1, 25, 1.5, 'ffffff')).join('') +
    circle(10, 32, 3, 'fda08c') +
    circle(38, 32, 3, 'fda08c') +
    rect(15, 29, 18, 14, 7, 'fff0cd') +
    rect(20, 30, 8, 5, 3, ink) +
    stroke('M21 37Q24 40 27 37', ink, 2)
  )
}
const faces = [animal(false), animal(true)]

function courierIcon(t: Shipment, index: number, moves: number[]) {
  const trace = moves.filter((id) => id < WAIT)
  const prev = (moves.at(-1) ?? WAIT) < WAIT ? (trace.at(-2) ?? 0) : index
  const [x, y] = points[index]
  const [a, b] = points[prev]
  return `<svg aria-hidden="true" class="fv-courier" viewBox="0 0 48 48" style="--fv-dx:${((a - x) * 100) / W}cqw;--fv-dy:${((b - y) * 100) / W}cqw">${faces[t.courier]}</svg>`
}

const star = path('M13 0L17 8L26 10L20 16L21 25L13 21L5 25L6 16L0 10L9 8Z', 'ffd049')
const badges = [
  stroke('M6 4V23', '9a4921', 3) + path('M7 3H25L19 10L25 17H7Z', 'ee5447') + circle(6, 3, 3, 'ffbc30'),
  path('M12 24Q-7 12 4 5L12 3L22 5Q32 12 14 24Z', 'f08191') +
    circle(13, 12, 8, 'fffdde') +
    circle(10, 9, 3, 'ffe6e3'),
  star,
]

function scenery(program: number) {
  const planes =
    program === 0 ? ['a7df75', '72c864'] : program === 1 ? ['5bc9da', '348cc0'] : ['8773c5', '493b88']
  const waterway = program === 0 ? stroke('M260 -8Q407 45 331 171T375 339', '83dcd8', 102) : ''
  const patches = loop(38, (n) => {
    const x = (n * 43 + 11) % W,
      y = (n * 97 + 4) % H
    return program === 0
      ? group(x, y, 0.4, n % 3 ? circle(0, 0, 5, '479353') : flower(0, 0))
      : program === 1
        ? stroke(`M${x} ${y}q5 3 10 0t10 0`, 'c1fbff', 2)
        : group(x, y, n % 3 ? 0.16 : 0.35, star)
  })
  const sky =
    program === 0
      ? group(13, 8, 0.95, tree) + group(38, 19, 0.68, tree) + group(18, 27, 0.56, garden)
      : program === 1
        ? circle(40, 25, 19, cream) + circle(48, 17, 18, '5bc9da') + group(38, 8, 0.38, star)
        : group(18, 9, 1, star) + group(48, 32, 0.5, star) + group(52, 10, 0.28, star)
  return `<defs><linearGradient id="fv-water" x1="0%" y1="0%" x2="53%" y2="100%"><stop stop-color="#${planes[0]}"/><stop offset="1" stop-color="#${planes[1]}"/></linearGradient></defs>
 <rect width="360" height="322" rx="20" fill="url(#fv-water)"/>${waterway}
 <g opacity=".43">${patches}</g>${sky}
 ${group(309, 13, 0.85, program === 0 ? boat : program === 1 ? light : star)}`
}

function laneLines(t: Shipment, s: Progress, moves: number[]) {
  const travelled = new Set<string>()
  let at = 0
  for (const next of moves)
    if (next < WAIT) {
      travelled.add([at, next].sort().join())
      at = next
    }
  let lines = '',
    labels = ''
  for (const e of s.map.edges) {
    const [a, b] = [points[e.a], points[e.b]],
      x = (a[0] + b[0]) / 2,
      y = (a[1] + b[1]) / 2
    const path = `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`
    const { amount, open } = fare(t, s.map, s, e)
    const here = e.a === s.at || e.b === s.at
    const taken = travelled.has([e.a, e.b].sort().join())
    const active = open && here && !s.done
    const tint = !open ? 'cc7265' : active ? 'fffad8' : taken ? 'ffcc46' : 'daf5e6'
    lines += stroke(path, t.program === 0 ? '70b85d' : t.program === 1 ? '377ab2' : '564595', 9)
    lines += `<path d="${path}" stroke="#${tint}" fill="none" stroke-width="${active ? 6 : 4}" stroke-linecap="round" stroke-dasharray="${open ? '' : '4 7'}"/>`
    const token = (e.gate === 0 ? '↓' : e.gate === 1 ? '↑' : '') + amount
    const text = !open ? '953a2b' : active ? '5a331a' : '345b61'
    const width = e.gate < 0 ? 21 : 34
    labels += `<g transform="translate(${x} ${y})">
    ${rect(-width / 2, -10, width, 20, 9, !open ? 'ffd1b6' : active ? 'ffdf80' : 'ffffe9')}
    <text text-anchor="middle" y="5" font-size="15" fill="#${text}">${token}</text></g>`
  }
  return lines + labels
}

function pin(t: Shipment, s: Progress, index: number, moves: number[]) {
  const here = s.at === index
  const legal = moves.length < fares.history && hop(t, s.map, s, index)
  const [x, y] = points[index]
  const stop = s.map.stops.indexOf(index)
  const name = locationName(index)
  const found = stop >= 0 && !!(s.stamps & (1 << stop))
  const badge =
    stop < 0
      ? ''
      : found
        ? '✓'
        : t.program === 0
          ? ''
          : t.program === 1
            ? s.map.pearls[stop]
              ? '↑'
              : '↓'
            : String(stop + 1)
  const mission =
    stop >= 0
      ? `<span class="fv-badge ${found ? 'fv-pass' : ''}"><svg viewBox="0 0 26 26" aria-hidden="true">${found ? '' : badges[t.program]}</svg>${badge}</span>`
      : ''
  const mark =
    stop < 0
      ? ''
      : found
        ? tr('Готово', 'Collected')
        : t.program === 0
          ? tr('Флажок', 'Flag')
          : t.program === 1
            ? s.map.pearls[stop]
              ? tr('Жемчуг в прилив', 'Pearl at high tide')
              : tr('Жемчуг в отлив', 'Pearl at low tide')
            : tr('Звезда ', 'Star ') + badge
  const label = [name, mark, legal ? tr('Цена ', 'Fare ') + (legal.cost - s.cost) : '']
    .filter(Boolean)
    .join(', ')
  const icon = here
    ? courierIcon(t, index, moves)
    : `<svg viewBox="0 0 48 48" aria-hidden="true">${icons[index]}</svg>`
  const lock = goal(index) && (!complete(s.map, s) || s.cargo === -1)
  const css = [
    'fv-pin',
    legal ? 'fv-open' : '',
    here ? 'fv-here' : '',
    lock ? 'fv-lock' : '',
    workshop(index) ? 'fv-shop' : '',
    goal(index) ? 'fv-gate' : '',
  ].join(' ')
  return `<button class="${css}" style="left:${(x / W) * 100}%;top:${(y / H) * 100}%" data-fv-to="${index}" ${legal ? '' : 'disabled'} aria-label="${label}" ${here ? 'aria-current="location"' : ''}>${icon}<span class="fv-name">${name}</span>${mission}</button>`
}

export function voyageMap(t: Shipment, s: Progress, moves: number[]) {
  return `<div class="fv-map"><svg aria-hidden="true" class="fv-chart" preserveAspectRatio="none" viewBox="0 0 ${W} ${H}">${scenery(t.program)}${laneLines(t, s, moves)}</svg>
 ${points.map((_, i) => pin(t, s, i, moves)).join('')}</div>`
}
