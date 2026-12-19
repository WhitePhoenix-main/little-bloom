import type { Sound } from './audio'
import { mailRules } from './mail-rules'
import { get } from './ui'
import { tr } from './i18n'
import { variety } from './varieties'
import {
  regionName,
  fieldName,
  skyName,
  streamName,
  sky,
  shadow,
  drop,
  lumber,
  effect,
  streamIcon,
} from './stream-text'
import {
  type Terraces,
  regionOf,
  streamRules,
  regions,
  fields,
  initial,
  release,
  total,
  spent,
  planks,
  shut,
  channel,
  supply,
  refill,
  matchesWeather,
  emptyPlan,
  risk,
  goal,
} from './stream'
import type { Plan } from './stream-types'
import type { Watering } from './stream-view'
import './stream.css'

const { chapterSize, gateLimit } = streamRules
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)
const label = (i: number) => tr('День ', 'Day ') + (i + 1)
const back = () => tr('Назад', 'Back')
const help = () => tr('Подсказка', 'Hint')
const rules = () => tr('Как поливать', 'How to water')
const again = () => tr('Заново', 'Retry')
const water = () => tr('Полить', 'Water')
const cancel = () => tr('Отмена', 'Undo')
const name = (id: number) =>
  id === -1 ? tr('Проток', 'Channel') : id === -2 ? tr('Камень', 'Stone') : variety(id)
const control = (id: string, text: string, disabled = false) =>
  `<button id="${id}" ${disabled ? 'disabled' : ''}>${text}</button>`
const dayAt = (s: Terraces) => Math.min(s.cursor, s.level.weather.length - 1)
const turnChoices = (s: Terraces, i: number) =>
  i < 6 && s.level.boards ? [0, -1, 1].filter((dx) => channel(s.level, i, dx)) : [0]
function tips(s: Terraces) {
  const t = s.level
  if (s.offset)
    return tr(
      'План на будущее. До этого дня учтены все выставленные потоки.',
      'Planning ahead. Earlier flows are included.',
    )
  if (s.index === 0) {
    if (s.day === 0)
      return tr(
        'Нажмите трижды на левую каплю над грядками.',
        'Tap the left water drop above the beds three times.',
      )
    if (s.day === 1)
      return tr('Облака! Три капли для средней колонки.', 'Clouds! Send three drops down the middle.')
    return tr('Направьте воду к оставшимся цветам.', 'Water the remaining flowers.')
  }
  if (s.index === 1) return tr('Мимо спящих цветов вода течёт вниз.', 'Water flows past sleeping flowers.')
  if (s.index === 2 && s.day === 0)
    return tr(
      'Завтра дождь. Коснитесь дня, чтобы спланировать полив.',
      'Rain tomorrow. Tap a day to plan ahead.',
    )
  if (s.index === 4 && s.day < 2)
    return tr(
      'Копите воду на завтра. Можно закрыть все истоки.',
      'Save water for tomorrow. You can close all springs.',
    )
  if (!s.day) {
    switch (s.index) {
      case 6:
        return tr(
          'Камень преградил путь. Обойдите его по желобу.',
          'Stones stop water. Route a chute around them.',
        )
      case 7:
        return tr(
          'Сколько дней подходит верхнему цветку в центре?',
          'Count the days that suit the top middle bed.',
        )
      case 10:
        return tr(
          'Откройте два истока. Их потоки можно объединить.',
          'Open two springs. Their flows can merge.',
        )
      case 11:
        return tr(
          'Теперь можно повернуть поток дважды за день.',
          'Now you can divert the flow twice in a day.',
        )
      case 12:
        return tr(
          'Завтра жара. Проверьте приток в плане полива.',
          'Heat tomorrow. Check the inflow in the watering plan.',
        )
      case 15:
        return tr(
          'Завтра туман. Росы хватит теневым цветам внизу.',
          'Fog tomorrow. Dew waters the bottom shade beds.',
        )
      case 17:
        return tr(
          'Верхний ярус пьёт всего три дня. Нужны все три истока.',
          'Only three days suit the top row. Use all three springs.',
        )
      case 20:
        return tr(
          'Истоки закрываются по очереди. Сверьтесь с планом полива.',
          'Springs close in turns. Check the watering plan.',
        )
      case 29:
        return tr('В последний дождь откроются все три истока.', 'All three springs open in the final rain.')
    }
  }
  if (t.boards && !s.day && s.index === 5)
    return tr(
      'Нажмите на грядку со стрелкой, чтобы поставить желоб.',
      'Tap a bed with an arrow to place a chute.',
    )
  if (t.boards && !s.day)
    return tr(
      'Стрелки меняют сток. Доски вернутся после полива.',
      'Tap arrows to divert water. Boards return each day.',
    )
  return tr(
    'Воду можно оставить на завтра. Выберите день для планирования.',
    'Keep water for tomorrow. Tap a day to plan.',
  )
}

export function streamUI(
  current: () => Terraces,
  commit: (event?: Watering) => void,
  pause: () => void,
  leave: () => void,
  play: (sound: Sound) => void,
  blocked: () => boolean,
  islands: () => void,
) {
  const root = get('terraces'),
    panel = get('flow-panel'),
    targets = get('water-targets')
  const dialog = get('stream-dialog') as HTMLDialogElement
  let message = '',
    timer = 0,
    chime = 0
  function notify(text: string) {
    message = text
    const node = get('flow-tip')
    if (node) node.textContent = text
  }
  function top(s: Terraces) {
    const t = s.level,
      d = dayAt(s),
      r = regionOf(s.index)
    get('money').textContent = String(total(fields.map((_, i) => s.best(i))))
    get('stream-map').innerHTML =
      `${streamIcon}<span>${fieldName(s.index)}<small>${tr('Карта', 'Map')} · ${r + 1}–${1 + (s.index % chapterSize)} ›</small></span>`
    const days = t.weather
      .map((w, i) => {
        const past = i < s.day,
          plan = s.queue[i - s.day]
        const planned = plan && (spent(plan) || planks(plan))
        const aria = label(i) + ' · ' + skyName(w) + ' · ' + effect(w) + ' · +' + refill(t, i)
        return `<button data-day="${i}" class="${planned ? 'scheduled' : ''} ${i === s.day ? 'today' : ''}" aria-label="${aria}" title="${aria}" aria-pressed="${i === d}" ${past || s.ended ? 'disabled' : ''}>${sky[w]}<small>${past ? '✓' : '+' + refill(t, i)}</small></button>`
      })
      .join('')
    get('forecast').innerHTML = `<div class="stream-days">${days}</div>`
  }
  function grid(s: Terraces) {
    const t = s.level,
      p = s.plan,
      ended = s.ended
    const { grown, hits } = s.frame()
    const remaining = ended ? 0 : supply(t, s.forecast) - spent(p)
    const sources = [0, 1, 2]
      .map((c) => {
        const closed = shut(t, dayAt(s), c)
        const aria =
          tr('Исток ', 'Spring ') +
          (c + 1) +
          ' · ' +
          (closed ? tr('закрыт', 'closed') : p.pour[c] + '/' + gateLimit)
        const sign = p.pour[c] && (!remaining || p.pour[c] === gateLimit) ? '↺' : '+'
        return `<button style="--col:${c - 1}" data-gate="${c}" ${ended || closed ? 'disabled' : ''} class="source" aria-pressed="${p.pour[c] > 0}" title="${aria}" aria-label="${aria}">${drop}<strong>${closed ? '×' : p.pour[c]}</strong>${closed || ended ? '' : '<b>' + sign + '</b>'}</button>`
      })
      .join('')
    const rows = t.flowers
      .map((id, i) => {
        if (id === -2) return ''
        const complete = id >= 0 && grown[i] === t.needs[i]
        const turnable = !ended && turnChoices(s, i).length > 1
        const dir = p.turns[i] || 0
        const text = id < 0 ? '' : complete ? '✓' : grown[i] + hits[i] + '/' + t.needs[i]
        const mark = id < 0 ? '' : id % 2 ? shadow : sky.sun
        const aria = name(id) + ' ' + text + (turnable ? tr(' · изменить сток', ' · divert flow') : '')
        const arrow = turnable ? `<b class="direction">${['↙', '↓', '↘'][1 + dir]}</b>` : ''
        return `<button data-bed="${i}" style="--col:${(i % 3) - 1};--row:${Math.floor(i / 3) - 1}" title="${aria}" aria-label="${aria}" class="stream-bed ${hits[i] ? 'drinks' : ''} ${complete ? 'blooming' : ''} ${dir ? 'diverted' : ''}" ${ended ? 'disabled' : ''}>
       <span>${mark}${text || (!turnable ? '↓' : '')}${arrow}</span></button>`
      })
      .join('')
    targets.innerHTML = sources + rows
  }
  function actions(s: Terraces) {
    return `<div class="flow-actions">
   ${control('stream-back', '‹ ' + tr('Оранжерея', 'Greenhouse'))}
   ${s.won && s.completed >= mailRules.requiredChapters ? control('to-mail', tr('Почта ›', 'Mail ›')) : control('flow-undo', '↶ ' + cancel(), !s.day || s.won)}
   ${control('flow-hint', help(), s.won)}
   <button id="stream-help" aria-label="${rules()}">?</button></div>`
  }
  function render() {
    const s = current(),
      t = s.level
    top(s)
    grid(s)
    if (s.ended) {
      const next = s.next(),
        complete = s.won
      const all = s.solved === fields.length
      const perfect = s.wins(regionOf(s.index)) === chapterSize
      const headline = complete
        ? all
          ? tr('Все террасы цветут!', 'All terraces in bloom!')
          : perfect
            ? regionName(regionOf(s.index)) + ' · 5/5 ☀'
            : tr('Терраса цветёт!', 'In bloom!')
        : tr('Прогноз закончился', 'No days left')
      const detail = complete
        ? tr('Расход ', 'Used ') +
          s.state.spent +
          '/' +
          goal(t) +
          tr(' · рекорд ', ' · best ') +
          s.best(s.index) +
          '/3'
        : tr('Не хватило поливов · ', 'Waterings missing · ') + (total(t.needs) - total(s.state.grown))
      panel.innerHTML = `<div class="stream-paper flow-win"><strong>${complete ? '<em>' + stars(s.stars) + '</em> ' : ''}${headline}</strong><span id="flow-tip">${detail}</span>
       <div class="flow-buttons">${control('flow-retry', again())}
       ${complete ? control('flow-next', next < 0 ? tr('Карта', 'Map') : tr('Дальше ›', 'Next ›')) : control('flow-recover', '↶ ' + cancel())}</div></div>${actions(s)}`
      return
    }
    const p = s.plan,
      d = s.cursor,
      w = t.weather[d],
      before = s.forecast,
      r = s.preview
    const cost = spent(p),
      cap = supply(t, before)
    const issue = risk(t, r.state)
    if ((cost || r.mist) && issue >= 0 && issue < 9) {
      const tile = targets.querySelector<HTMLButtonElement>('[data-bed="' + issue + '"]')!
      tile.classList.add('at-risk')
      tile.title += tr(' · не успеет расцвести', ' · will miss a watering')
      tile.setAttribute('aria-label', tile.title)
    }
    const warning =
      issue === 9
        ? tr('Воды не хватит до конца прогноза.', 'Too little water left for the forecast.')
        : issue >= 0
          ? name(t.flowers[issue]) + tr(' не успеет расцвести.', ' will miss a watering.')
          : r.lost
            ? tr('Уйдёт в ручей · ', 'Spill · ') + r.lost
            : ''
    const tip =
      message ||
      (!cost && !r.mist
        ? tips(s)
        : warning ||
          tr('Получат воду · ', 'Beds watered · ') +
            total(r.hits) +
            tr('   Запас · ', '   Stored · ') +
            r.state.left)
    const line = `<div class="sky-line">${sky[w]}<span>${label(d)} · ${skyName(w)}<small>${effect(w)}</small></span></div>`
    const budget = `<button id="ledger" class="flow-stock" title="${tr('План полива', 'Watering plan')}" aria-haspopup="dialog">${drop}<span>${tr('Вода', 'Tank')} <b>${cap - cost}/${t.capacity}</b></span><span>${tr('Истоки', 'Gates')} <b>${p.pour.filter(Boolean).length}/${t.gates}</b></span>${t.boards ? `<span>${lumber}${t.boards - planks(p)}/${t.boards}</span>` : ''}<b>ⓘ</b></button>`
    const verb = s.offset ? tr('К поливу', 'Today') : cost ? water() + ' · ' + cost : tr('Копить', 'Store')
    panel.innerHTML = `<div class="stream-paper">
      <div class="flow-head">${line}${budget}</div>
      <div id="flow-tip" role="status" class="${!message && warning && cost ? 'flow-warning' : ''}">${tip}</div>
      <div class="flow-buttons">${control('flow-clear', tr('Сброс', 'Clear'), !planks(p) && !cost)}
      <button id="flow" class="${cost ? 'pouring' : ''}">${verb} ›</button></div></div>${actions(s)}`
  }
  function setup() {
    message = ''
    timer = chime = 0
    render()
  }
  function refresh(text = '') {
    timer = chime = 0
    message = text
    render()
    commit()
  }
  function open(title: string, html: string) {
    dialog.innerHTML = `<div class="heading"><h2 id="stream-title">${title}</h2><button id="stream-close" aria-label="${tr('Закрыть', 'Close')}">×</button></div><div class="flow-body">${html}</div>`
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
  function ledger() {
    const s = current(),
      t = s.level
    const closures = t.blocked.some(Boolean)
    let before = initial(t),
      rows = '',
      spill = 0,
      dew = 0
    for (const [d, p] of [...s.run.moves, ...s.queue].entries()) {
      const fill = refill(t, d)
      const extra = before.left + fill - supply(t, before)
      const next = release(t, before, p)
      const lost = next.lost + extra
      spill += lost
      dew += next.mist
      const springs = closures
        ? '<small>' + [0, 1, 2].map((c) => (shut(t, d, c) ? '×' : '●')).join(' ') + '</small>'
        : ''
      rows += `<button data-day="${d}" ${d < s.day ? 'disabled' : ''} aria-pressed="${d === s.cursor}">
         <div><span>${sky[t.weather[d]]}${d + 1}</span>${springs}</div><span>+${fill}</span><span>${spent(p)}</span><span>${next.state.left}</span><span class="${lost ? 'flow-warning' : ''}">${lost}</span>
       </button>`
      before = next.state
      if (next.won) break
    }
    open(
      tr('План полива', 'Watering plan'),
      `<p>${tr('Выберите день, чтобы настроить потоки. Неиспользованная вода остаётся в баке до следующего утра. В потери входят перелив бака и сток мимо грядок.', 'Pick a day to set its flow. Unused water stays in the tank overnight. Spill includes tank overflow and runoff.')}</p>
    ${closures ? '<p>' + tr('Истоки слева направо · ● открыт · × закрыт', 'Springs from left to right · ● open · × closed') + '</p>' : ''}
    <div class="ledger-days"><div><span>${tr('День', 'Day')}</span><span>${tr('Приток', 'Inflow')}</span><span>${tr('Полив', 'Used')}</span><span>${tr('Запас', 'Stored')}</span><span>${tr('Потери', 'Spill')}</span></div>${rows}</div>
    <p>${tr('По плану расцветёт', 'Expected blooms')} · ${before.grown.filter((v, i) => v && v === t.needs[i]).length}/${t.needs.filter(Boolean).length} · ${tr('Роса', 'Dew')} ${dew} · ${tr('Потери', 'Spill')} ${spill}</p>
    <strong>${tr('Расход из бака', 'Tank water used')} · ${before.spent} / ${goal(t)} ★</strong>`,
    )
  }
  function map(r = regionOf(current().index)) {
    const s = current()
    const tabs = Array.from(
      { length: regions },
      (_, j) =>
        `<button data-region="${j}" aria-pressed="${r === j}" title="${regionName(j)}">${j + 1}<small>${s.unlocked(j * chapterSize) ? s.wins(j) + '/' + chapterSize : '·'}</small></button>`,
    ).join('')
    const rows = Array.from({ length: chapterSize }, (_, j) => {
      const i = r * chapterSize + j,
        t = fields[i]
      if (!t) return ''
      const done = s.best(i)
      return `<button data-terrace="${i}" ${!s.unlocked(i) ? 'disabled' : ''}><span>${i + 1}. ${fieldName(i)}<small>${tr('Дней', 'Days')} · ${t.weather.length} &nbsp; ${tr('Расход', 'Target')} ≤ ${goal(t)}</small></span><b>${done ? stars(done) : s.tried(i) ? tr('Продолжить', 'Resume') : s.unlocked(i) ? '›' : '·'}</b></button>`
    }).join('')
    open(
      streamName() + ' · ' + s.solved + '/' + fields.length,
      `<div class="region-tabs">${tabs}</div><h3>${regionName(r)}</h3>
   <div class="terrace-list">${rows}</div><p>${!s.unlocked(r * chapterSize) ? tr('Завершите предыдущую главу.', 'Finish the previous chapter.') : tr('За каждую террасу в заводи распускается лилия. Пять побед откроют следующую главу и дадут заряд солнца для лавок.', 'Each win opens a lily. Five wins unlock the next chapter and earn sunshine for your shops.')}</p>
   <div class="flow-buttons">${control('map-mail', tr('Почта островов', 'Island Post') + (s.completed >= mailRules.requiredChapters ? ' ›' : tr(' · завершите главу', ' · finish a chapter')), s.completed < mailRules.requiredChapters)}</div>
   <div class="flow-buttons">${control('map-retry', again())}${control('water-rules', rules())}</div>`,
    )
  }
  function guide() {
    const s = current(),
      t = s.level
    const weather = (['sun', 'cloud', 'rain', 'heat', 'fog'] as const)
      .map(
        (w) => `<div class="weather-rule">${sky[w]} <span><b>${skyName(w)}</b> · ${effect(w)}</span></div>`,
      )
      .join('')
    open(
      rules(),
      `<p>${tr('Напоите все цветы за дни прогноза. Солнечные отмечены солнцем, теневые — луной. Дробь показывает поливы и цель. Бирюзовая метка учитывает вашу пробу.', 'Water every flower within the forecast. Sun and moon mark sun and shade plants. The counter shows waterings and goal. Turquoise labels include your preview.')}</p>
   <p>${tr('Нажимайте на каплю над колонкой, чтобы дать от нуля до трёх капель. Грядка пьёт одну каплю в подходящий день, остальные текут вниз. Камни останавливают воду. Пустая площадка всё пропускает.', 'Tap the drops above the columns to allocate up to three each. A matching bed takes one drop per day. Overflow runs downhill. Stones stop water. Empty plots pass it through.')}</p>
   <p>${tr('Нажмите на грядку со стрелкой для поворота желоба. На каждом ярусе возможен один поворот. При перестановке, сбросе и после полива доски возвращаются. Потоки складываются.', 'Tap a bed with an arrow to turn a chute. One diversion per tier. Boards return when moved, cleared or used. Streams merge.')}</p>
   <div class="weather-list">${weather}</div>
   <p>${tr('Число под погодой показывает приток в начале дня. Остаток переходит на завтра в пределах бака. Выберите будущий день, чтобы составить план. Дни без плана копят воду. При нехватке воды несовместимый план сбросится.', 'Forecast numbers show morning inflow. Store spare water up to the tank limit. Tap a future day to plan ahead. Empty days save water. Plans that no longer fit are cleared.')}</p>
   <p>${tr('Звёзды за цветение, экономию и решение без подсказки. Отмена бесплатна.', 'Earn stars for blooming, saving water and solving without hints. Undo is free.')}</p>
   <strong>${tr('Расход', 'Water spent')} · ${s.state.spent} / ${goal(t)}</strong>
   <div class="flow-buttons">${control('map-retry', again())}${control('flow-map', tr('Карта', 'Map'))}</div>`,
    )
  }
  function choose(p: Plan) {
    const s = current()
    const future = s.queue.slice(s.offset + 1).filter((p) => spent(p) || planks(p)).length
    if (!s.choose(p)) return
    const lost = s.queue.slice(s.offset + 1).filter((p) => spent(p) || planks(p)).length < future
    refresh(
      lost
        ? tr(
            'Проверьте прогноз. Недоступные планы сброшены.',
            'Check the forecast. Infeasible plans were cleared.',
          )
        : '',
    )
  }
  function gate(c: number) {
    const s = current(),
      t = s.level,
      p = structuredClone(s.plan)
    if (s.ended || shut(t, s.cursor, c)) return
    if (!p.pour[c] && p.pour.filter(Boolean).length >= t.gates) {
      if (t.gates === 1) p.pour.fill(0)
      else {
        notify(tr('Закройте один из открытых истоков.', 'Close one open gate first.'))
        return
      }
    }
    const available = supply(t, s.forecast) - spent(p)
    if (!available && !p.pour[c]) {
      notify(tr('Вся вода распределена. Уменьшите другой поток.', 'No spare water. Reduce another flow.'))
      return
    }
    p.pour[c] = available && p.pour[c] < gateLimit ? p.pour[c] + 1 : 0
    choose(p)
  }
  function bed(i: number) {
    const s = current()
    if (s.ended) return
    const t = s.level,
      dirs = turnChoices(s, i)
    if (dirs.length === 1) {
      const id = t.flowers[i]
      const remaining = t.weather.filter((w, d) => d >= s.cursor && matchesWeather(id, w)).length
      notify(
        id < 0
          ? tr('Площадка пропускает всю воду.', 'All water passes through.')
          : name(id) +
              tr(' · подходящих дней ', ' · suitable days ') +
              remaining +
              tr(' · нужно ', ' · needed ') +
              (t.needs[i] - s.forecast.grown[i]),
      )
      return
    }
    const p = structuredClone(s.plan)
    const dx = dirs[(dirs.indexOf(p.turns[i]) + 1) % dirs.length]
    const start = i < 3 ? 0 : 3
    p.turns.fill(0, start, start + 3)
    if (dx && planks(p) === t.boards) p.turns.fill(0)
    p.turns[i] = dx
    choose(p)
  }
  function flow(force = false) {
    const s = current()
    if (s.ended) return
    if (s.offset) {
      s.visit(s.day)
      refresh()
      return
    }
    const r = s.preview,
      issue = risk(s.level, r.state)
    if (!force && issue >= 0) {
      const why =
        issue === 9
          ? tr('Воды до конца прогноза не хватит.', 'There will not be enough water.')
          : name(s.level.flowers[issue]) +
            tr(' уже не успеет расцвести. Ряд ', ' will miss its chance to bloom. Row ') +
            (1 + Math.floor(issue / 3)) +
            tr(', столбец ', ', column ') +
            (1 + (issue % 3)) +
            '.'
      open(
        tr('Проверить план', 'Check your plan'),
        `<p>${why} ${tr('Можно изменить подачу или отменить день.', 'You can change the flow or undo a day.')}</p><div class="flow-buttons">${control('change-flow', back())}${control('force-flow', tr('Всё равно', 'Proceed'))}</div>`,
      )
      return
    }
    const frame = s.frame(),
      weather = s.level.weather[s.day]
    if (!s.pour()) return
    message = ''
    if (s.ended) {
      render()
      timer = 2.06
    } else {
      timer = 1.6
      get('flow').textContent = tr('Дальше ›', 'Continue ›')
      get('flow-tip').textContent =
        tr('Полито · ', 'Watered · ') + total(r.hits) + tr('   В запасе · ', '   Stored · ') + r.state.left
    }
    chime = 1.16
    play(total(r.hits) ? 'water' : 'store')
    commit({ frame, weather })
  }
  function hint() {
    const s = current()
    const tip = s.suggest()
    if (!tip) return
    const rewind = s.day - tip.keep
    if (!s.run.helped || rewind || s.offset) {
      open(
        help(),
        `<p>${tr('Буся выставит потоки и желоба на один день. За эту попытку можно получить до двух звёзд.', 'Busya will set the gates and chutes for one day. This attempt can earn up to two stars.')}</p>
      ${rewind ? `<p>${tr('Дней к отмене · ', 'Days to undo · ')}${rewind}</p>` : ''}
      <div class="flow-buttons">${control('cancel-flow-tip', back())}${control('accept-flow-tip', tr('Показать', 'Show me'))}</div>`,
      )
    } else applyHint()
  }
  function applyHint() {
    if (!current().acceptHint()) return
    const p = current().plan
    refresh(
      spent(p)
        ? tr('Сравните подсвеченные грядки с прогнозом.', 'Compare the highlighted beds with the forecast.')
        : tr('Сохраните воду для следующего дня.', 'Store water for the next day.'),
    )
  }
  root.onclick = (e) => {
    const b = (e.target as Element).closest('button')
    if (!b || b.disabled || (!dialog.open && blocked())) return
    const { id, dataset: d } = b,
      s = current()
    if (timer > 0) {
      refresh()
      if (id === 'flow' || id === 'flow-clear') return
    }
    if (id === 'ledger') {
      ledger()
      return
    }
    if (id === 'stream-map' || id === 'flow-map') {
      map()
      return
    }
    if (id === 'stream-help' || id === 'water-rules') {
      guide()
      return
    }
    if (d.region !== undefined) {
      map(+d.region)
      return
    }
    if (id === 'flow-hint') {
      hint()
      return
    }
    close()
    if (id === 'to-mail' || id === 'map-mail') {
      islands()
      return
    }
    if (id === 'stream-back') {
      leave()
      return
    }
    if (d.gate !== undefined) gate(+d.gate)
    if (d.bed !== undefined) bed(+d.bed)
    if (d.terrace !== undefined && s.select(+d.terrace)) refresh()
    if (d.day !== undefined && !s.ended) {
      const day = +d.day
      if (s.visit(day)) refresh()
      else notify(tr('По плану все цветы распустятся раньше.', 'Your current plan finishes earlier.'))
    }
    if (id === 'flow-clear') choose(emptyPlan())
    if (id === 'flow' || id === 'force-flow') flow(id === 'force-flow')
    if (id === 'flow-retry' || id === 'map-retry') {
      s.restart()
      refresh()
    }
    if (id === 'flow-next') {
      const next = s.next()
      if (next < 0) map()
      else if (s.select(next)) refresh()
    }
    if ((id === 'flow-undo' || id === 'flow-recover') && s.undo()) refresh()
    if (id === 'accept-flow-tip') applyHint()
  }
  function key(e: KeyboardEvent) {
    if (blocked() || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape') get('stream-map').click()
    if (e.key === 'Backspace') {
      e.preventDefault()
      get('flow-undo')?.click()
    }
    if (['1', '2', '3'].includes(e.key))
      targets.querySelector<HTMLButtonElement>('[data-gate="' + (Number(e.key) - 1) + '"]')?.click()
    if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      get('flow')?.click()
    }
  }
  function update(dt: number) {
    if (chime > 0) {
      chime -= dt
      if (chime <= 0) play(current().won ? 'star' : 'pick')
    }
    if (timer <= 0) return false
    timer -= dt
    if (timer > 0) return false
    message = ''
    render()
    return true
  }
  return { setup, notify, update, key, paused: () => dialog.open }
}
