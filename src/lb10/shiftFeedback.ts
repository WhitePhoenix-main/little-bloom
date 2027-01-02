import { tr } from '../i18n'
import { boosterArt } from './art/boostArt'
import { config } from './catalog'
import { outstanding } from './counter-orders'
import { locationLabel } from './freeView'
import { goalHint } from './goalHints'
import { actualScore, clockText, progressText, targetMet, withClock } from './goalProgress'
import type { Run, Target } from './order'
import { levelTitle, periodName } from './story'
import { icon, img } from './ui'

function stat(art: string, label: string, value: string | number, sub: string) {
  return `<div class="shift-stat">${art}<div><b>${label} · ${value}</b><small>${sub}</small></div></div>`
}

function stats(run: Run) {
  const { plan, score, elapsed, limit } = run
  const queue = outstanding(run)
  const bouquets = stat(
    img('bouquet'),
    tr('Выдано', 'Sold'),
    score.served,
    tr('Минимум', 'Minimum') + ' ' + plan.required,
  )
  const time = stat(
    boosterArt('clock'),
    limit === null ? tr('Прошло', 'Elapsed') : tr('Осталось', 'Time left'),
    clockText(limit === null ? elapsed : limit - elapsed),
    limit === null
      ? tr('Без лимита', 'No deadline')
      : tr('Вся смена', 'Full shift') + ' · ' + clockText(limit),
  )
  const other = plan.free
    ? stat(img('coin'), tr('Монеты', 'Coins'), score.revenue, tr('За продажи', 'From sales'))
    : stat(img('bear'), tr('Ушли', 'Guests lost'), score.lost, tr('Лимит', 'Limit') + ' ' + run.maxLost)
  const queued = tr('Букетов в очереди', 'Bouquets in queue') + ' · ' + queue
  return `<div class="shift-stats">${bouquets}${other}${time}</div><div class="shift-queue">${queued}</div>`
}

function goal(run: Run, raw: Target) {
  const target = withClock(raw, run.plan)
  const actual = actualScore(run, target.kind)
  const active = targetMet(target, actual)
  return `<div class="pause-goal${active ? ' on-track' : ''}"><b>${img('star')}${progressText(target, actual)}</b>
    <p>${goalHint(raw, run.plan)}</p></div>`
}

function freeGoals({ plan, receipts, score }: Run) {
  const { free } = config
  if (plan.shop !== 'own' || !plan.day) {
    return `<p>${tr('Монеты остаются за каждую продажу. Чтобы цветы в теплице росли, выполни минимум.', 'Keep the coins from each sale. Meet the minimum to grow flowers in your greenhouse.')}</p>`
  }
  const count = receipts.filter((s) => s.signature).length
  const canEarn = plan.guests.flatMap((g) => g.orders).filter((o) => o.signature).length >= free.signatures
  const base = free.points[plan.day.difficulty]
  const line = (label: string, met: boolean) =>
    `<span class="${met ? 'on-track' : ''}">${met ? icon('check') : ''}${label}</span>`
  const signatures =
    tr('Фирменные', 'Signatures') +
    ' · ' +
    count +
    (count > free.signatures
      ? ' (' + tr('цель', 'goal') + ' ' + free.signatures + ')'
      : ' / ' + free.signatures)
  return `<div class="pause-rank"><b>${tr('Репутация за минимум', 'Reputation at minimum')} +${base} · ${tr('За каждую цель', 'Per goal')} +${free.bonus}</b>
    <div>${line(progressText(plan.goals[0], score.served), score.served >= plan.goals[0].value)}
    ${line(progressText({ kind: 'errors', value: 0 }, score.errors), score.errors === 0)}
    ${canEarn ? line(signatures, count >= free.signatures) : ''}</div></div>`
}

export function pauseSummary(run: Run) {
  const { plan } = run
  const title = plan.free
    ? locationLabel(plan.shop) + ' · ' + tr('Свободная смена', 'Free shift')
    : `${plan.level} · ${levelTitle(plan.level)} · ${periodName(plan.level, plan.part)}`
  const goals = plan.free ? freeGoals(run) : plan.goals.map((t) => (t ? goal(run, t) : '')).join('')
  return `<h2>${title}</h2>${stats(run)}<div class="pause-goals">${goals}</div>`
}

export function failureSummary(run: Run, wins: number) {
  const { plan, score } = run
  const firstStep = plan.level === 1 && !plan.free
  const lostTip =
    plan.seats > 1
      ? tr(
          'Сначала обслужи гостя с самой короткой полоской терпения.',
          'Serve the guest with the shortest patience bar first.',
        )
      : firstStep
        ? tr(
            'Ромашка внизу, бумага справа, лента слева. Затем нажми на гостя.',
            'Pick a daisy below, paper on the right, then ribbon on the left. Tap the guest to deliver.',
          )
        : tr(
            'Нажми на заказ, чтобы рассмотреть его. Колокольчик подскажет следующий шаг.',
            'Tap the order for a closer look. The bell shows what to do next.',
          )
  const info = {
    time: [
      tr('Время вышло', 'Time’s up'),
      tr(
        'Пока стол пуст, нажми на заказ. Время остановится, и ты сможешь рассмотреть букет.',
        'Tap an order when the table is empty. The clock stops while you check the bouquet.',
      ),
    ],
    lost: [
      score.lost === 1
        ? tr('Гость не дождался', 'The guest ran out of patience')
        : tr('Гости не дождались', 'Guests ran out of patience'),
      lostTip,
    ],
    served: [
      tr('Не хватило заказов', 'Too few orders left'),
      tr(
        'Если гость уходит, все его оставшиеся заказы пропадают. Отдай ему все букеты вовремя.',
        'When a guest leaves, their remaining orders disappear. Give them all their bouquets in time.',
      ),
    ],
  }
  const [title, tip] = info[run.failure!]
  const reason =
    run.failure === 'time'
      ? tr('Время', 'Time') + ' · ' + clockText(run.elapsed)
      : tr('Ушли', 'Guests lost') + ' · ' + score.lost + ' (' + tr('лимит', 'limit') + ' ' + run.maxLost + ')'
  const delivered =
    tr('Выдано', 'Sold') + ' · ' + score.served + ' (' + tr('минимум', 'minimum') + ' ' + plan.required + ')'
  const retry = wins
    ? tr('Прошлые победы сохранены. Повтор бесплатный.', 'Previous wins are safe. Retry for free.')
    : tr('Можно пробовать сколько угодно. Повтор бесплатный.', 'Try as often as you like. Retries are free.')
  return `<h2>${title}</h2><div class="shortfall"><b>${img('bouquet')}${delivered}</b><b>${run.failure === 'time' ? boosterArt('clock') : img('bear')}${reason}</b></div>
    <p class="try-tip">${tip}</p><p>${retry}</p>`
}
