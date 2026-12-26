import { dayText, levelCount, shopName } from './campaign'
import { forestLevels } from './forest'
import { forestOverview, levelName, hintText, starGoals } from './forest-text'
import { tr } from './i18n'
import type { Profile } from './profile'
import { balance } from './shop'
import bouquet from './art/bouquet.webp?inline'
import tip from './art/level-tip.webp?inline'
import streak from './art/level-combo.webp?inline'
import coin from './art/coin.webp?inline'
import garden from './art/garden.webp?inline'
import basket from './art/basket.webp?inline'
import sun from './art/sun.webp?inline'
import album from './art/album.webp?inline'
import gift from './art/gift.webp?inline'
import lock from './art/lock.webp?inline'
import cup from './art/tasks.webp?inline'
import star from './art/star.webp?inline'
import './level-dialog.css'

const image = (src: string, cls = '') => `<img class="${cls}" src="${src}" draggable="false" alt="">`

// Two sprays of leaves and stars frame a ribbon that grows with the shop's name.
const spray = `<span aria-hidden="true" class="level-spray">
  <svg viewBox="0 0 92 76">
    <path d="M88 72Q55 56 41 23Q66 17 75 29Q84 47 88 72" fill="#ff9541" stroke="#e68139" stroke-width="2"/>
    <path d="M79 72Q34 70 11 54L18 29Q55 38 79 72Z" fill="#a2ce48" stroke="#8eb73d" stroke-width="2"/>
    <path d="M76 70Q46 48 20 41" fill="none" stroke="#d4e66f" stroke-width="4"/>
  </svg>${image(star)}${image(star)}${image(star)}
</span>`

function quickActions(p: Profile) {
  const stock = p.shift.preparation(p.game)
  const need = stock.reduce((total, row) => total + row.need, 0)
  const have = stock.reduce((total, row) => total + Math.min(row.have, row.need), 0)
  const awards = p.milestones().filter((a) => a.ready && !a.collected).length
  const seconds = Math.ceil(p.sunLeft)
  const charge = seconds ? seconds + tr('с', 's') : p.sunshine
  const tools = [
    { action: 'garden', art: garden, label: tr('Сад', 'Garden') },
    {
      action: 'stock',
      art: basket,
      label: tr('Запасы', 'Stock'),
      count: have + '/' + need,
      ready: have >= need,
    },
    {
      book: 'sun',
      art: sun,
      label: tr('Солнце', 'Sunshine'),
      count: charge,
      ready: !!charge,
    },
    { book: 'album', art: album, label: tr('Альбом', 'Album') },
    {
      book: 'tasks',
      art: gift,
      label: tr('Награды', 'Rewards'),
      count: awards,
      ready: !!awards,
    },
  ]
  return `<div class="level-tools">${tools
    .map(
      ({ action, book, art, label, count, ready }, i) =>
        `<button class="level-tool${ready ? ' ready' : ''}" ${book ? 'data-book="' + book + '"' : 'data-action="' + action + '"'} style="--slot:${i}">
      ${image(art)}<span>${label}</span><b ${count ? '' : 'hidden'}>${count ?? ''}</b>
    </button>`,
    )
    .join('')}</div>`
}

function result(p: Profile, day: number, locked: boolean) {
  if (locked)
    return `<div class="level-result">${image(lock)}
    <strong>${tr(`Сначала пройдите уровень ${day}`, `Clear level ${day} first`)}</strong></div>`
  if (p.shift.state.chapter && day === p.shift.completed)
    return (
      '<div class="level-result">' +
      image(bouquet) +
      '<strong>' +
      tr('Следующий уровень', 'Next level') +
      '</strong></div>'
    )
  // Only the forest stores individual grades. A legacy save without a grade still gets its cup.
  const earned = p.shift.levelStars(day)
  const rating = earned
    ? `<div class="level-grade" role="img" aria-label="${tr('Звёзды', 'Stars')} ${earned}/3">
    ${[1, 2, 3].map((n) => image(star, n <= earned ? 'earned' : 'empty')).join('')}</div>`
    : image(cup)
  return `<div class="level-result">${rating}<strong>${tr('Уровень пройден', 'Level complete')}</strong></div>`
}

export function levelDialog(p: Profile, day: number) {
  const shift = p.shift
  const count = levelCount(p.location)
  const current = shift.preparing && day === shift.state.day
  const locked = day > (shift.state.chapter ? shift.completed : shift.state.day)
  const title = dayText(day + 1, count)
  const free = !!shift.state.chapter && day >= count
  const waiting =
    current && !!shift.part?.required.maxActiveSec && shift.preparation(p.game).some((row) => row.missing)
  const l = shift.state.chapter && forestLevels[day]
  const replay = !!l && !locked && !current && !shift.attempting
  const selectedReplay = current && l && day < shift.completed && !shift.attempting
  const backLabel =
    shift.completed === count ? tr('К сменам', 'Free play') : dayText(shift.completed + 1, count)
  const shop = l ? levelName(l) : shopName(p.location)
  const goal = shift.goalFor(day)
  const { starTippedRatio, starCombo, comboSeconds, extraStarCoins } = balance.shifts
  const stats = [
    [bouquet, tr('Букеты', 'Bouquets'), goal],
    [
      tip,
      l ? tr('Чаевые, с', 'Tips, s') : tr('Чаевые', 'Tips'),
      l ? l.phases[0].tipSec : Math.ceil(goal * starTippedRatio),
    ],
    [
      streak,
      l ? tr('Сложность', 'Difficulty') : tr('Серия', 'Combo'),
      l ? l.pressure + '/5' : '×' + starCombo,
    ],
    [coin, tr('Премия', 'Bonus'), '+' + shift.bonusFor(day)],
  ] as const
  const heading = selectedReplay
    ? tr('Повтор', 'Replay')
    : current
      ? tr('Подготовка', 'Preparation')
      : locked
        ? tr('Уровень закрыт', 'Level locked')
        : tr('Результат', 'Result')
  const tips = free
    ? [
        tr(
          'Готовьте букеты, чтобы заработать монеты и вырастить гибриды. Звёзды и премии за уровни доступны на тропе.',
          'Serve orders to earn coins and grow hybrids. Replay story levels for stars and bonuses.',
        ),
      ]
    : l
      ? [hintText(l), forestOverview(l), tr('Все цели действуют вместе.', 'Goals are cumulative.')]
      : [
          tr('Выдайте все букеты.', 'Serve all bouquets.'),
          tr(
            'Для чаевых отдайте букет, пока видна зелёная полоска.',
            'Serve while the bar is green to earn a tip.',
          ),
          tr(
            `Серия — чаевые подряд с паузой до ${comboSeconds} с.`,
            `Combo — consecutive tips within ${comboSeconds}s of each other.`,
          ),
        ]
  return `<div class="level-heading">
    <h2 id="book-title">${title}</h2>
    <button id="book-close" aria-label="${tr('Закрыть', 'Close')}">
      <svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke-linecap="round">
        <path d="M10 10L38 38M38 10L10 38" stroke="#b65c1c" stroke-width="15"/>
        <path d="M10 10L38 38M38 10L10 38" stroke="#fffae1" stroke-width="10"/>
      </svg>
    </button>
  </div>
  <div class="level-sheet">
    <div class="level-ribbon">${spray}<strong class="${shop.length > 16 ? 'long' : ''}">${shop}</strong>${spray}</div>
    <div class="level-stats">${stats
      .map(
        ([icon, label, value]) => `<div class="level-stat">
      <span>${label}</span><div class="${String(value).length > 3 ? 'wide' : ''}">${image(icon)}<b>${value}</b></div></div>`,
      )
      .join('')}
    </div>
    ${
      l
        ? '<div class="forest-goals">' +
          starGoals(l)
            .map((text, i) => '<div><b>' + '★'.repeat(i + 1) + '</b>' + text + '</div>')
            .join('') +
          '</div>'
        : ''
    }
    <button id="level-help" aria-label="${tr('Как получить звёзды', 'How to earn stars')}" aria-controls="level-tips" aria-expanded="false">
      <span>${heading}</span><span>${tr('Как получить звёзды', 'How to earn stars')}</span><i aria-hidden="true"></i>
    </button>
    <div class="level-middle">
      ${current ? quickActions(p) : result(p, day, locked)}
      <div id="level-tips" hidden>${tips.map((line) => `<div>${image(star)}${line}</div>`).join('')}
        <strong ${free ? 'hidden' : ''}>${tr(`За каждую дополнительную звезду +${extraStarCoins} монет`, `+${extraStarCoins} coins for each extra star`)}</strong>
      </div>
    </div>
    <div class="level-actions">
      <button data-action="${selectedReplay ? 'resume-route' : current ? 'shop' : 'close'}">${selectedReplay ? backLabel : current ? tr('Улучшения', 'Upgrades') : tr('К карте', 'Back')}</button>
      <button data-action="${waiting ? 'stock' : current ? 'play' : replay ? 'replay' : 'current'}">${waiting ? tr('Запасы', 'Stock') : current ? tr('Играть', 'Play') : replay ? (day === shift.completed ? tr('Выбрать', 'Select') : tr('Повторить', 'Replay')) : dayText(shift.state.day + 1, count)}</button>
    </div>
  </div>`
}
