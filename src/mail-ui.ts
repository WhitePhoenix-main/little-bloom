import type { Sound } from './audio'
import { tr } from './i18n'
import { get } from './ui'
import { type IslandPost, archipelagoOf, voyages, score } from './mail'
import { type Leg, type Sailing, ports } from './mail-types'
import {
  weight,
  waiting,
  target,
  aboard,
  capacity,
  finished,
  closed,
  rough,
  lane,
  load,
  mailRules,
  tide,
  next,
} from './mail-rules'
import {
  port,
  archipelago,
  jobName,
  captain,
  tideName,
  mailName,
  parcels,
  kindName,
  faces,
  clock,
  fuel,
  anchor,
  compass,
  wave,
} from './mail-text'
import { screenZ } from './mail-view'
import {
  chart,
  crewPanel,
  guide,
  logbook,
  courses,
  manifest,
  planTitle,
  timetable,
  receipt,
  team,
  send,
  wait,
  help,
  btn,
  stars,
  retry,
} from './mail-panels'
import './mail.css'
import { craftRules } from './craft-rules'

const back = () => tr('‹ Террасы', '‹ Terraces')
const routeFull = () => tr('В плане нет места. Пройдите первый переход.', 'Plan full. Sail the first leg.')
function advice(m: IslandPost) {
  const s = m.forecast,
    v = m.level
  if (finished(s))
    return tr('Все доставки в плане. Можно отплывать!', 'All deliveries planned. Ready to sail!')
  if (!m.canAdd) return routeFull()
  if (m.take) return tr('Выберите следующий остров на карте.', 'Choose the next island on the map.')
  if (m.index === 0 && m.plan.length === 1 && !m.state.turn)
    return tr(
      'Нажмите «В путь» или загрузите второе письмо в Саду.',
      'Sail now or load the next letter in the Garden.',
    )
  if (s.damage)
    return tr('Упаковка помята. Можно отменить переход.', 'Damaged wrapping. You can undo the crossing.')
  if (!s.turn) {
    switch (m.index) {
      case 0:
        return tr('Нажмите на письмо «Почта → Сад».', 'Tap the letter from Post to Garden.')
      case 1:
        return tr('В трюм помещаются сразу две посылки.', 'Try taking both parcels together.')
      case 2:
        return tr(
          'Тяжёлый трюм дороже. Сравните с двумя рейсами.',
          'Heavy loads cost more. Compare two trips.',
        )
      case 3:
        return tr(
          'Нажмите на приливы. Можно выбрать время выхода.',
          'Tap the tides to choose your departure.',
        )
      case 4:
        return tr('Волны мнут букеты. Выберите экипаж.', 'Waves damage bouquets. Pick your crew.')
      case 5:
        return tr('У мишки есть место для вазы и письма.', 'Bear can carry the vase and letter together.')
      case 6:
        return tr('Заберите посылку в Порту после сортировки.', 'Collect transfers at the central hub.')
      case 7:
        return tr('Зайка проходит даже по закрытым проливам.', 'Bunny sails through closed lanes for a fee.')
    }
  }
  if (s.status.some((x, i) => x === 2 && waiting(v, s, i) === s.at))
    return tr('Пересадка! Возьмите груз в порту ещё раз.', 'Transfer! Reload your parcel at the hub.')
  if (s.status.some((_, i) => waiting(v, s, i) === s.at))
    return tr('Здесь ждёт груз. Нажмите на зелёную карточку.', 'Cargo here. Tap a green card to load.')
  const i = s.status.findIndex(aboard)
  if (i >= 0)
    return (
      tr('Везём в пункт «', 'Heading to “') +
      port(target(v, s, i)) +
      tr('». Нажмите на остров.', '”. Tap the island.')
    )
  return tr('Выберите посылку, чтобы проложить путь к ней.', 'Tap a parcel to plan a pickup.')
}
const pos = (x: number, y: number) => `style="--px:${x};--py:${y}"`
function mapBoard(m: IslandPost, s: Sailing) {
  const v = m.level,
    phase = tide(v, s.turn),
    done = finished(s)
  const labels = ports
    .map(([x, z], i) => {
      const l = lane(v, s.at, i)
      const here = s.at === i,
        locked = l && closed(l, phase) && m.crew !== 2
      const to = s.status.some((st, j) => (aboard(st) || !!(m.take & (1 << j))) && target(v, s, j) === i)
      const ready = s.status.some((_, j) => !(m.take & (1 << j)) && waiting(v, s, j) === i)
      const title =
        port(i) +
        (here ? ' · ' + tr('Трюм', 'Hold') : locked ? ' · ' + tr('Проход закрыт', 'Closed lane') : '')
      return `<button data-port="${i}" class="mail-port ${here ? 'here' : l && !locked ? 'open' : ''}" ${pos(x, z * screenZ)} aria-label="${title}" title="${title}" ${done ? 'disabled' : ''}><span>${port(i)}${to || ready ? `<b class="${to ? 'target' : ''}">${to ? '⚑' : '+'}</b>` : ''}</span></button>`
    })
    .join('')
  const paths = v.lanes
    .map((l) => {
      const [x, z] = ports[l.a],
        [u, w] = ports[l.b]
      const locked = closed(l, phase)
      const marker = l.rule === 1 ? '↓' : l.rule === 2 ? '↑' : l.rule === 3 ? '≋' : ''
      const risk = rough(l, phase) && m.crew !== 1
      const c = l.cost + (locked && m.crew === 2 ? mailRules.pilotFee : 0)
      if (!marker && c === 1) return ''
      const gap = (l.a === 6 || l.b === 6) && [1, 5].includes(l.a === 6 ? l.b : l.a) ? 0.39 : 0.5
      const byPost = (l.a === 0 && l.b === 5) || (l.a === 5 && l.b === 0)
      return `<span class="mail-buoy ${locked ? (m.crew === 2 ? 'pilot' : 'closed') : risk ? 'swell' : ''}" ${pos((x + u) * gap + (byPost ? 0.16 : 0), (w + z) * screenZ * gap - (byPost ? 0.41 : 0))}>${marker}${c > 1 ? c : ''}</span>`
    })
    .join('')
  return paths + labels
}
function cargo(m: IslandPost, s: Sailing) {
  const v = m.level
  return v.cargo
    .map((p, i) => {
      const a = waiting(v, s, i),
        theirs = a === s.at,
        taking = !!(m.take & (1 << i)),
        done = s.status[i] === 4,
        on = aboard(s.status[i]),
        dest = target(v, s, i)
      const state = done ? '✓' : taking ? '✓' : theirs ? '+' : on ? '▶' : s.status[i] === 2 ? '⇄' : ''
      const from = done ? port(p.from) : on ? tr('Борт', 'Boat') : port(a)
      const route = from + ' → ' + port(done ? p.to : dest)
      const title =
        kindName(p.kind) +
        ' · ' +
        route +
        (dest !== p.to ? ' → ' + port(p.to) : '') +
        ' · ' +
        tr('вес ', 'weight ') +
        weight(p.kind)
      return `<button data-box="${i}" class="box-card ${done ? 'done' : taking ? 'taken' : theirs ? 'available' : on ? 'loaded' : ''}" title="${title}" aria-label="${title}" aria-pressed="${taking}" ${done ? 'disabled' : ''}>
      <i>${parcels[p.kind]}${weight(p.kind) > 1 ? '<em>2</em>' : ''}</i><span>${from} <b>→ ${port(done ? p.to : dest)}</b></span><strong>${state}</strong></button>`
    })
    .join('')
}
function summary(m: IslandPost, s: Sailing) {
  const v = m.level
  return `<button id="mail-cost" class="post-paper"><span class="${s.turn > v.limit ? 'over' : ''}">${clock}${s.turn}/${v.limit}</span><span class="${s.cost > v.budget ? 'over' : ''}">${fuel}${s.cost}/${v.budget}</span><span class="${s.damage ? 'over' : ''}">✕ ${s.damage}</span></button>`
}
function tides(m: IslandPost, s: Sailing) {
  const v = m.level
  return `<button id="mail-tide" class="post-paper">${wave}<b>${tideName(tide(v, s.turn))}</b><span>${Array.from({ length: 5 }, (_, i) => `<i class="${tide(v, s.turn + i) ? 'high' : 'low'}">${tide(v, s.turn + i) ? '↑' : '↓'}</i>`).join('')}</span></button>`
}
export function mailUI(
  current: () => IslandPost,
  commit: (before?: Sailing) => void,
  pause: () => void,
  leave: () => void,
  play: (sound: Sound) => void,
  blocked: () => boolean,
  street: () => void,
) {
  const root = get('mail'),
    left = get('mail-left'),
    right = get('mail-right'),
    board = get('islands'),
    dialog = get('mail-dialog') as HTMLDialogElement
  let message = '',
    timer = 0,
    auto = false,
    proposed: Leg[][] = []
  function notify(text: string) {
    message = text
    const node = get('mail-tip-line')
    if (node) node.textContent = text
  }
  function render() {
    board.classList.toggle('crossing', timer > 0)
    const m = current(),
      v = m.level,
      s = m.forecast,
      k = mailRules.chapterSize,
      done = m.won && timer <= 0
    get('money').textContent = String(m.total)
    const headline = `<button class="post-paper" id="mail-map">${compass}<span>${jobName(m.index)}<small>${tr('Рейсы', 'Voyages')} · ${archipelagoOf(m.index) + 1}–${(m.index % k) + 1} ›</small></span></button>`
    const teamBar = `<div id="mail-team">${btn('mail-crew', faces[m.crew] + `<span>${captain(m.crew)}<small>${team()} ›</small></span>`)}${btn('mail-hold', `<span>${tr('Трюм', 'Hold')} ${load(v, s, m.take)}/${capacity(v, m.crew)}<small>${tr('Грузы', 'Parcels')} ${s.status.filter((a) => a === 4).length}/${s.status.length} ›</small></span>`)}</div>`
    const bar = `<div id="mail-nav">${btn('mail-back', back())}<button id="mail-help" aria-label="${help()}">?</button></div>`
    left.innerHTML = headline + `<div id="mail-stats">${tides(m, s)}${summary(m, s)}</div>` + teamBar + bar
    board.innerHTML = mapBoard(m, s)
    const nextIndex = m.next()
    const victory =
      m.solved === voyages.length
        ? tr('Вся почта доставлена!', 'All mail delivered!')
        : m.wins(archipelagoOf(m.index)) === k
          ? archipelago(archipelagoOf(m.index)) + ' · 6/6 ☀'
          : tr('Доставка завершена!', 'Delivered!')
    const count = m.plan.length
    const line = message || advice(m)
    const b = finished(s) && !done ? stars(score(v, s)) : port(s.at)
    const header = `<button id="mail-log" class="post-paper"><span>${count ? tr('План', 'Plan') : planTitle()} · ${count} ›</span><b>${b}</b></button>`
    const actions = `<div id="mail-buttons">${btn('mail-undo', '↶', !m.canUndo)}${btn('mail-wait', anchor, !m.canAdd)}${btn('mail-sail', timer > 0 ? (auto ? tr('Стоп', 'Stop') : tr('Дальше', 'Skip')) + ' ›' : send() + ' ›', !count && !timer)}</div>`
    right.innerHTML = done
      ? `<div class="post-paper post-win"><em>${stars(m.stars)}</em><b>${victory}</b><small>${tr('Рекорд', 'Best')} · ${m.best(m.index)}/3</small><span>${m.state.turn <= v.limit ? '✓' : '–'} ${tr('В срок', 'On time')} · ${m.state.cost <= v.budget && !s.damage ? '✓' : '–'} ${tr('Бережно', 'Thrifty')}</span>${btn('mail-next', nextIndex < 0 ? tr('Рейсы', 'Voyages') : tr('Дальше ›', 'Next ›'))}${retry()}</div>`
      : `<div id="mail-cards">${cargo(m, s)}</div>${header}<div id="mail-tip-line" class="post-paper" role="status">${line}</div>${actions}`
    if (!done) {
      for (const [id, title] of [
        ['mail-wait', wait()],
        ['mail-undo', tr('Отмена', 'Undo')],
      ]) {
        get(id).title = title
        get(id).setAttribute('aria-label', title)
      }
    } else if (m.completed >= craftRules.requiredChapters) {
      get('mail-next').insertAdjacentHTML(
        'beforebegin',
        btn('mail-street', tr('Мастерские ›', 'Workshops ›')),
      )
    }
  }
  function setup() {
    timer = 0
    message = ''
    auto = false
    render()
  }
  function refresh(text = '') {
    timer = 0
    message = text
    auto = false
    render()
    commit()
  }
  function open(title: string, html: string) {
    dialog.innerHTML = `<div class="heading"><h2 id="mail-title">${title}</h2><button id="mail-close" aria-label="${tr('Закрыть', 'Close')}">×</button></div><div class="post-body">${html}</div>`
    if (!dialog.open) {
      dialog.showModal()
      pause()
    }
    dialog.scrollTop = 0
  }
  function close() {
    if (dialog.open) {
      dialog.close()
      pause()
    }
  }
  dialog.onclose = pause
  function sea(r = archipelagoOf(current().index)) {
    const streetLink =
      current().completed >= craftRules.requiredChapters
        ? btn('mail-craft', tr('Улица мастерских ›', 'Workshop Lane ›'))
        : ''
    open(mailName() + ' · ' + current().solved + '/' + voyages.length, streetLink + chart(current(), r))
  }
  function hold() {
    const m = current()
    open(
      port(m.forecast.at) + ' · ' + tr('Трюм', 'Hold'),
      manifest(m) +
        `<p>${tr('Через Порт — пересадка. На месте возьмите посылку повторно. Цифра 2 у картинки означает двойной вес.', 'Parcels via the Hub need to be reloaded there. A 2 marks double weight.')}</p>`,
    )
  }
  function route(to: number) {
    const m = current()
    if (to === m.forecast.at) {
      hold()
      return
    }
    const result = courses(m, to)
    if (!result.paths.length)
      return notify(
        tr(
          'По пути все посылки будут доставлены. Выберите получателя.',
          'The last delivery ends the voyage. Choose the recipient.',
        ),
      )
    proposed = result.paths
    open(port(m.forecast.at) + ' → ' + port(to), result.html)
  }
  function pick(i: number) {
    const m = current()
    if (!m.choose(i)) return notify(tr('Трюм полон. Снимите часть груза.', 'Hold full. Remove some cargo.'))
    play('pick')
    refresh()
  }
  function box(i: number) {
    const m = current(),
      s = m.forecast
    const a = waiting(m.level, s, i)
    if (a === s.at) pick(i)
    else route(a < 0 ? target(m.level, s, i) : a)
  }
  function add(legs: Leg[], confirmed = false) {
    const m = current(),
      s = m.forecast
    const end = legs.length === 1 ? next(m.level, s, m.crew, legs[0]) : null
    if (!confirmed && end && end.damage > s.damage) {
      proposed = [legs]
      open(
        tr('Волны в отлив', 'Rough water'),
        `<p>${tr('Помятых упаковок прибавится · ', 'More dents · ')}${end.damage - s.damage}. ${tr('Можно переждать или поискать обход.', 'Try waiting or sailing around.')}</p><div class="post-row">${btn('mail-cancel', tr('Назад', 'Back'))}<button data-path="0">${tr('Добавить', 'Add')}</button></div>`,
      )
      return
    }
    if (!m.append(legs)) return notify(routeFull())
    play('tap')
    refresh()
  }
  function plot(to: number) {
    const m = current(),
      s = m.forecast
    if (!m.canAdd) return
    if (to === s.at) return hold()
    if (!next(m.level, s, m.crew, { to, take: m.take })) return route(to)
    add([{ to, take: m.take }])
  }
  function sail(all: boolean) {
    const m = current(),
      before = m.state
    if (!m.sail()) return
    const f = m.frame(before)
    timer = 1.65
    auto = all && !m.won && m.plan.length > 0
    message =
      port(before.at) +
      (before.at === f.at ? ' · ' + wait() : ' → ' + port(f.at)) +
      (f.delivered.length ? ' · ⇩ ' + f.delivered.length : '')
    play(before.at === f.at ? 'water' : 'ship')
    render()
    commit(before)
  }

  function suggest() {
    const m = current(),
      v = m.level,
      s = m.forecast
    if (!m.canAdd) return
    const hint = m.example()
    if (hint) {
      const ids = v.cargo.map((p, i) => (hint.take & (1 << i) ? kindName(p.kind) : '')).filter(Boolean)
      proposed = [[hint]]
      open(
        tr('Совет Буси', 'Busya’s tip'),
        `<p>${ids.length ? tr('Возьмите в трюм · ', 'Load · ') + ids.join(', ') : tr('Оставьте груз как есть.', 'Keep the current cargo.')} · ${s.at === hint.to ? wait() : port(s.at) + ' → ' + port(hint.to)}</p><button data-path="0">${tr('Добавить переход', 'Add leg')}</button>`,
      )
      return
    }
    const cargo = s.status.findIndex((st, i) => aboard(st) || !!(m.take & (1 << i)))
    const pick = s.status.findIndex((_, i) => waiting(v, s, i) === s.at)
    if (cargo < 0 && pick >= 0) {
      open(
        tr('Совет Буси', 'Busya’s tip'),
        `<p>${tr('Здесь есть посылка. Возьмите её для отправки.', 'There is a parcel here. Pick it up for delivery.')}</p><button data-parcel="${pick}">${kindName(v.cargo[pick].kind)} → ${port(target(v, s, pick))}</button>`,
      )
      return
    }
    route(
      cargo < 0
        ? waiting(
            v,
            s,
            s.status.findIndex((x) => x !== 4),
          )
        : target(v, s, cargo),
    )
  }
  root.onclick = (e) => {
    const button = (e.target as Element).closest('button')
    if (!button || button.disabled || (!dialog.open && blocked())) return
    const { id, dataset: d } = button,
      m = current()
    if (timer > 0) {
      refresh()
      if (id === 'mail-sail') return
    }
    if (id === 'mail-map' || (id === 'mail-next' && m.next() < 0)) return sea()
    if (d.sea !== undefined) return sea(+d.sea)
    if (id === 'mail-log') return open(planTitle(), logbook(m))
    if (id === 'mail-crew') return open(team(), crewPanel(m))
    if (id === 'mail-hold') return hold()
    if (id === 'mail-cost') return open(tr('Расчёт рейса', 'Voyage report'), receipt(m))
    if (id === 'mail-tide' && m.canAdd) {
      const result = timetable(m)
      proposed = result.paths
      return open(port(m.forecast.at) + ' · ' + tr('Приливы', 'Tides'), result.html)
    }
    if (id === 'mail-help' || id === 'mail-guide' || id === 'mail-tide') return open(help(), guide())
    if (id === 'mail-tip') {
      close()
      suggest()
      return
    }
    if (d.course !== undefined) return route(+d.course)
    if (id === 'mail-retry' && !m.won) {
      open(
        tr('Начать заново?', 'Start again?'),
        `<p>${tr('Текущий рейс и его план начнутся заново. Рекорд сохранится.', 'This voyage and its plan will reset. You keep your best score.')}</p><div class="post-row">${btn('mail-cancel', tr('Назад', 'Back'))}${btn('mail-reset', tr('Начать', 'Start'))}</div>`,
      )
      return
    }
    if (d.captain !== undefined) {
      const alt = m.compare(+d.captain)
      if (!alt) return
      if (alt.keep !== m.plan.length || alt.take !== m.take) {
        return open(
          team(),
          `<p>${tr('Часть плана недоступна с этим экипажем. Переходов останется · ', 'Part of the route is unavailable. Legs retained · ')}${alt.keep}/${m.plan.length}</p><div class="post-row">${btn('mail-cancel', tr('Назад', 'Back'))}<button data-hire="${d.captain}">${tr('Принять', 'Accept')}</button></div>`,
        )
      }
    }
    close()
    if (id === 'mail-craft' || id === 'mail-street') return street()
    if (id === 'mail-back') {
      leave()
      return
    }
    if (id === 'mail-retry' || id === 'mail-reset') {
      m.restart()
      refresh()
      return
    }
    if (id === 'mail-clear') {
      m.clear()
      refresh()
      return
    }
    if (id === 'mail-next' && m.select(m.next())) return refresh()
    if (d.job !== undefined && m.select(+d.job)) return refresh()
    if (d.box !== undefined) return box(+d.box)
    if (d.port !== undefined) return plot(+d.port)
    if (d.parcel !== undefined) return pick(+d.parcel)
    if (d.path !== undefined && proposed[+d.path]) return add(proposed[+d.path], true)
    if (d.edit !== undefined && m.edit(+d.edit)) return refresh()
    const hire = d.hire ?? d.captain
    if (hire !== undefined && m.hire(+hire)) {
      play('store')
      refresh()
      return
    }
    if (id === 'mail-wait') return add([{ to: m.forecast.at, take: 0 }])
    if (id === 'mail-undo' && m.undo()) return refresh()
    if (id === 'mail-all' || id === 'mail-sail') sail(id === 'mail-all')
  }
  function key(e: KeyboardEvent) {
    if (blocked() || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
    if (e.key === 'Escape') get('mail-map').click()
    if (e.key === 'Backspace') {
      e.preventDefault()
      get('mail-undo')?.click()
    }
    if (/^[0-6]$/.test(e.key)) board.querySelector<HTMLButtonElement>('[data-port="' + e.key + '"]')?.click()
    if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      get('mail-sail')?.click()
    }
  }
  function update(dt: number) {
    if (timer <= 0) return false
    const prev = timer
    timer -= dt
    if (prev > 0.42 && timer <= 0.42) play(current().won ? 'star' : 'pick')
    if (timer > 0) return false
    if (auto) {
      sail(true)
      return false
    }
    message = ''
    render()
    return true
  }
  return { setup, notify, update, key, paused: () => dialog.open }
}
