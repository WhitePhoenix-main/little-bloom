import type { Festival } from './festival'
import { tr } from './i18n'
import { nine } from './festival-acts'
import { off, active, teamIcon, carrier, grower, propName, emblem, name } from './festival-text'
import { variety, blossom } from './varieties'
import { star } from './park-art'

const number = (n: number) => tr('Место ', 'Spot ') + (n + 1)
const symbol = (n: number) => `<i class="fs-boat fs-boat-${n}">${['●', '▲', '◆'][n]}</i>`
export function tiles(g: Festival, selected: number, tip: number) {
  if (g.mode !== 'plan') return ''
  if (!g.rehearsing) {
    const { cells, matches } = g.rating
    const set = new Set(matches.flat())
    const placing = g.delivery?.done
    return nine
      .map((i) => {
        const e = cells[i]
        const label = number(i) + (e ? ' · ' + variety(e.flower) : '')
        const match = set.has(i)
        const mark = !e && placing ? '+' : e || selected >= 0 ? i + 1 : ''
        return `<button data-slot="${i}" aria-label="${label}" title="${label}" ${active(i === selected)} ${off(!e && !placing && selected < 0)}>${mark ? `<span class="fs-number ${match ? 'fs-match' : ''}">${mark}</span>` : ''}</button>`
      })
      .join('')
  }
  const q = g.rehearsal!
  const cls = (i: number) => (i === tip ? 'fs-hinted' : '')
  if (g.program === 1) {
    const cells = nine.map(
      (i) =>
        `<div style="grid-area:${Math.floor(i / 3) + 1}/${(i % 3) + 1}" class="fs-buoy ${q.board[i] === q.goal[i] ? 'fs-match' : ''}">${symbol(q.board[i])}${symbol(q.goal[i])}</div>`,
    )
    const moves = q.available.map(
      (i) =>
        `<button data-fest-step="${i}" class="fs-shift ${i < 3 ? 'fs-right' : 'fs-down'} ${cls(i)}" aria-label="${i < 3 ? tr('Сдвинуть ряд ', 'Shift row ') : tr('Сдвинуть колонку ', 'Shift column ')}${(i % 3) + 1}" style="grid-area:${i < 3 ? i + 1 + '/3' : '3/' + (i - 2)}">${i < 3 ? '→' : '↓'}</button>`,
    )
    return cells.join('') + moves.join('')
  }
  return nine
    .map((i) => {
      const n = q.board[i],
        k = q.goal[i],
        lit = g.program === 2
      const sym = lit ? (n ? '★' : '☆') : n >= 0 ? '✓ ' + (n + 1) : k >= 0 ? '⚑' + (k + 1) : '·'
      return `<button data-fest-step="${i}" aria-label="${number(i)} · ${sym}" class="fs-token ${cls(i)} ${lit ? (n ? 'fs-lit' : 'fs-dark') : n >= 0 ? 'fs-match' : k >= 0 ? 'fs-flag' : ''}" ${off(!q.available.includes(i))}>${sym}</button>`
    })
    .join('')
}

export function finale(g: Festival) {
  const { cells, stars, medals, matches, order } = g.rating
  const { signature, props, grower: a, courier: b } = g.presentation
  const river = cells.filter((c) => c!.port === 1).length
  const sea = river > 4
  const lead = cells[order[0]]!
  const tale = [
    [
      tr(
        'На площади расстелили ковёр из лепестков. Теперь каждую весну соседи проходят по вашему маршруту.',
        'A petal carpet fills the square. Each spring the neighbours trace your parade route.',
      ),
      tr(
        'Флажки с вашей тропы уехали с гостями. В соседних городах готовят свой первый парад.',
        'Visitors took home the route flags. Their towns are planning their first parades.',
      ),
    ],
    [
      tr(
        'Лодки замкнули круг. Теперь у соседей есть плавучий сад, где встречаются под луной.',
        'The boats form a circle. Neighbours now meet in a floating garden under the moon.',
      ),
      tr(
        'Караван уходит в море. Ваши букеты расцветут в садах на дальних островах.',
        'A flotilla heads out to sea. Your flowers will bloom on distant islands.',
      ),
    ],
    [
      tr(
        'Дети назвали созвездие в честь Буси. Вечером в каждом окне зажигают по звезде.',
        'The children named a constellation after Busya. A star now shines in every window at dusk.',
      ),
      tr(
        'Карту звёзд забрали капитаны. Теперь ваш узор помогает кораблям найти дорогу домой.',
        'The captains take the star chart. Your pattern guides their ships home.',
      ),
    ],
  ][g.program][signature]
  const praise =
    stars === 3
      ? tr('Овации!', 'Standing ovation!')
      : stars === 2
        ? tr('Бис!', 'Encore!')
        : tr('С премьерой!', 'What a show!')
  const plaque = `<div class="fs-panel fs-plaque">${emblem(g.program)}<strong>${name(g.program)}<small>${star(stars)} · ${praise}</small></strong></div>`
  const story = `<div class="fs-panel fs-story"><strong>${grower(a)} + ${carrier(b)}</strong><span>${tale}</span></div>`
  const cast = `<div class="fs-panel fs-cast"><strong>Little Bloom</strong><small>${tr('В главных ролях', 'Starring')}</small><b>${teamIcon(0, a)} ${grower(a)}　${teamIcon(1, b)} ${carrier(b)}</b>
 <span>${blossom(lead.flower)} ${tr('Открытие', 'Opening flower')} · ${variety(lead.flower)}</span>
 <span>${sea ? tr('Речная флотилия', 'River flotilla') : tr('Дорожный караван', 'Road caravan')} · ${sea ? river : 9 - river}/9</span>
 <span>${props.map((pr, i) => propName(i, pr.choice)).join(' · ')}</span>
 <small>${tr('Знаки', 'Medals')} ${medals}/18 · ${tr('Связи', 'Matches')} ${matches.length}</small></div>`
  const letter =
    g.performed === 3
      ? tr(
          'От первой ромашки до трёх премьер! У лавки снова очередь. Ждём вас дома.',
          'From our first daisy to three premieres! The shop is busy again. See you back home.',
        )
      : sea
        ? tr(
            'У причала до сих пор пахнет цветами. Оставили вам лодку, если захотите снова в путь.',
            'The pier still smells of flowers. We saved you a boat for your next journey.',
          )
        : tr(
            'На пути домой мы собрали семена с повозок. Весной от лавки до парка вырастет аллея.',
            'We gathered seeds from the carts on our way home. Next spring flowers will line the path from the shop to the park.',
          )
  const thanks = `<div class="fs-panel fs-story"><strong>${tr('Спасибо за ваш сад!', 'Thank you for growing with us!')}</strong><span>${letter}</span>
 <small>${tr('Буся и друзья', 'Busya and friends')} · ☀ ${g.performed}/3 · ★ ${g.total}/9</small></div>`
  return g.mode === 'credits' ? [cast, thanks] : [plaque, story]
}
