import { tr } from './i18n'
import { type IslandPost, archipelagos, archipelagoOf, voyages, passage, preview } from './mail'
import {
  weight,
  fragile,
  mailRules,
  capacity,
  tide,
  waiting,
  target,
  aboard,
  finished,
  next,
  load,
} from './mail-rules'
import {
  port,
  archipelago,
  jobName,
  captain,
  captainNote,
  tideName,
  parcels,
  kindName,
  faces,
  clock,
  fuel,
  anchor,
} from './mail-text'
import type { Leg, Sailing } from './mail-types'

export const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)
export function timetable(m: IslandPost) {
  const s = m.forecast,
    v = m.level
  const exits = v.lanes.filter((l) => l.a === s.at || l.b === s.at).map((l) => (l.a === s.at ? l.b : l.a))
  let html = `<p>${tr('Сравните выходы с выбранным грузом. Цена включает стоянки. Красным отмечены повреждения. Нажмите на ячейку, чтобы добавить ожидание и переход в план.', 'Compare departures for the selected load. Cost includes waits. Red marks damage. Tap a cell to plan waiting and sailing.')}</p>`
  const paths: Leg[][] = []
  const delays: Leg[] = []
  let from = s
  html +=
    '<div class="tide-grid" style="--phases:' +
    v.tides.length +
    '"><span>' +
    tr('Ход', 'Turn') +
    '</span>' +
    v.tides
      .map((_, j) => '<b>' + (s.turn + j + 1) + '<br>' + (tide(v, s.turn + j) ? '↑' : '↓') + '</b>')
      .join('')
  const rows = exits.map((to) => '<span>' + port(to) + '</span>')
  for (let d = 0; d < v.tides.length; d++) {
    exits.forEach((to, i) => {
      const leg = { to, take: m.take }
      const result = next(v, from, m.crew, leg)
      if (!result || m.plan.length + d >= mailRules.draftSize) {
        rows[i] += '<button disabled>–</button>'
        return
      }
      const loss = result.damage - s.damage
      rows[i] +=
        `<button data-path="${paths.length}" class="${loss ? 'risk' : ''}">${result.cost - s.cost}${loss ? '<small>✕' + loss + '</small>' : ''}</button>`
      paths.push([...delays, leg])
    })
    const wait = { to: s.at, take: 0 }
    delays.push(wait)
    from = next(v, from, m.crew, wait)!
  }
  html +=
    rows.join('') +
    '</div><p>' +
    tr('↑ Прилив · ↓ Отлив · – Нет прохода', '↑ High tide · ↓ Low tide · – Unavailable') +
    '</p>'
  return { paths, html: html + btn('mail-guide', help()) }
}
export function receipt(m: IslandPost) {
  const v = m.level,
    s = m.forecast
  return `<div class="post-results">${tr('Сейчас', 'Now')} ${stat(m.state)}</div>
  <div class="post-results">${tr('По плану', 'Projected')} ${stat(s)}</div>
  <p>★ ${tr('Доставить всё', 'Deliver all')} · ${s.status.filter((x) => x === 4).length}/${v.cargo.length}</p>
  <p>★ ${tr('Ходы до срока', 'Turn target')} · ${s.turn}/${v.limit}</p>
  <p>★ ${tr('Уложиться в смету без повреждений', 'Stay within budget without damage')} · ${s.cost}/${v.budget} · ✕ ${s.damage}</p>
  <p>${tr('После срока и при перерасходе можно продолжать рейс. Монеты лавок не тратятся.', 'Even over target you can finish. Shop coins are never spent.')}</p>
  <p>${tr('Вес', 'Weight')} · ${load(v, s, m.take)}/${capacity(v, m.crew)}. ${tr('Сверх', 'Above')} ${mailRules.heavyAbove} · +${mailRules.heavyFee} ${tr('за каждый переход. За стоянку доплаты нет.', 'per crossing. No extra charge for waiting.')}</p>
  ${btn('mail-guide', help())}`
}
export const stat = (s: Sailing) =>
  `<span>${clock}${s.turn}</span><span>${fuel}${s.cost}</span><span>✕ ${s.damage}</span>`
export const btn = (id: string, label: string, disabled = false) =>
  `<button id="${id}" ${disabled ? 'disabled' : ''}>${label}</button>`
export const retry = () => btn('mail-retry', tr('Заново', 'Retry'))
export const forecast = (p: number) => (p ? '↑ ' : '↓ ') + tideName(p)
export const planTitle = () => tr('Маршрут', 'Itinerary')
export const help = () => tr('Как играть', 'How to play')
export const team = () => tr('Экипаж', 'Crew')
export const wait = () => tr('Стоянка', 'Wait')
export const send = () => tr('В путь', 'Sail')
export function manifest(m: IslandPost) {
  const s = m.forecast,
    v = m.level
  return v.cargo
    .map((p, i) => {
      const a = waiting(v, s, i),
        b = target(v, s, i),
        done = s.status[i] === 4,
        loaded = aboard(s.status[i]),
        taking = !!(m.take & (1 << i))
      const path =
        (loaded ? tr('На борту', 'On board') : port(done ? p.from : a)) +
        ' → ' +
        (p.via && s.status[i] < 2 ? port(6) + ' → ' : '') +
        port(p.to)
      const info =
        kindName(p.kind) +
        ' · ' +
        tr('вес ', 'weight ') +
        weight(p.kind) +
        (fragile(p.kind) ? tr(' · хрупкий груз', ' · fragile') : '')
      const label = done
        ? '✓'
        : taking
          ? tr('Снять', 'Remove')
          : a === s.at
            ? tr('Взять', 'Load')
            : tr('Курс', 'Plot')
      const action = a === s.at ? 'parcel' : 'course'
      return `<button ${done || finished(s) ? 'disabled' : ''} data-${action}="${a === s.at ? i : loaded ? b : a}" class="post-card ${taking ? 'placed' : ''}">${parcels[p.kind]}<span>${path}<small>${info}</small></span><b>${label}</b></button>`
    })
    .join('')
}
export function chart(m: IslandPost, r = archipelagoOf(m.index)) {
  const k = mailRules.chapterSize
  const tabs = Array.from(
    { length: archipelagos },
    (_, i) =>
      `<button data-sea="${i}" aria-pressed="${i === r}">${i + 1}<small>${m.wins(i)}/${k}</small></button>`,
  ).join('')
  const list = voyages
    .slice(r * k, (r + 1) * k)
    .map((v, j) => {
      const i = r * k + j,
        record = m.record(i)
      const result = record
        ? stat(record)
        : tr('Грузов ', 'Parcels ') +
          v.cargo.length +
          ' · ' +
          tr('Через порт ', 'Via hub ') +
          v.cargo.filter((p) => p.via).length
      return `<button data-job="${i}" class="post-card" ${m.unlocked(i) ? '' : 'disabled'}><span>${i + 1}. ${jobName(i)}<small class="post-results">${result}</small></span><b>${record ? stars(m.best(i)) : m.unlocked(i) ? '›' : '·'}</b></button>`
    })
    .join('')
  return `<div class="post-row">${tabs}</div><h3>${archipelago(r)}</h3>${list}
 <p>${tr('Завершите шесть рейсов, чтобы открыть новый архипелаг и получить заряд солнца для лавок. Звёзды за скорость и бережливость необязательны.', 'Complete six voyages to open a new island group and earn sunshine for the shops. Speed and thrift stars are optional.')}</p>
 <div class="post-row">${retry()}${btn('mail-guide', help())}</div>`
}
export function crewPanel(m: IslandPost) {
  const v = m.level
  const rows = v.crews
    .map((c) => {
      const alt = m.compare(c)
      const result =
        !alt || !m.plan.length
          ? ''
          : alt.keep < m.plan.length
            ? tr('Сохранятся переходы · ', 'Kept crossings · ') + alt.keep + '/' + m.plan.length
            : stat(alt.state)
      return `<button data-captain="${c}" class="post-card" ${alt ? '' : 'disabled'} aria-pressed="${m.crew === c}">${faces[c]}<span>${captain(c)} · ${tr('Трюм ', 'Hold ')}${capacity(v, c)}<small>${captainNote(c)}</small><small class="post-results">${result}</small></span>${m.crew === c ? '✓' : ''}</button>`
    })
    .join('')
  return `<p>${m.state.turn ? tr('Катер уже вышел. Для смены экипажа вернитесь к старту.', 'Already underway. Restart to change the crew.') : tr('Сравните команды до отплытия. Затраты, ходы и потери пересчитаются для вашего плана.', 'Compare crews before departure. Your current plan is priced for each crew.')}</p>${rows}
 <p>${tr('Волны мнут упаковку букета или вазы. За каждую помятую упаковку теряется одна печать качества. Груз всё равно примут.', 'Rough water dents the wrapping on bouquets and vases. Each dent costs a quality seal. Deliveries still count.')}</p>${m.state.turn ? retry() : ''}`
}
export function logbook(m: IslandPost) {
  const steps = m.steps
  const rows = m.plan
    .map((leg, i) => {
      const prev = steps[i],
        s = steps[i + 1]
      const icons = m.level.cargo.map((p, j) => (leg.take & (1 << j) ? parcels[p.kind] : '')).join('')
      const arrivals = s.status.filter((x, j) => x !== prev.status[j] && (x === 2 || x === 4)).length
      return `<button class="post-card" data-edit="${i}"><span>${s.turn}. ${port(prev.at)} → ${leg.to === prev.at ? wait() : port(s.at)}<small>${forecast(tide(m.level, prev.turn))} · +${s.cost - prev.cost}${s.damage > prev.damage ? ' · ✕' + (s.damage - prev.damage) : ''}</small></span><b class="post-results">${icons}${arrivals ? ' ⇩' + arrivals : ''} ↶</b></button>`
    })
    .join('')
  const projected = steps.at(-1)!
  return `<div class="post-results">${tr('Сейчас', 'Now')} · ${port(m.state.at)} ${stat(m.state)}</div>
 ${rows ? `<p>${tr('Нажмите на переход, чтобы вернуться к его погрузке. Более поздние переходы плана удалятся. ⇩ означает выгрузку.', 'Tap a leg to edit its cargo and remove the following legs. ⇩ marks unloading.')}</p>${rows}<div class="post-results">${tr('Итог', 'Plan')} · ${port(projected.at)} ${stat(projected)}</div>` : `<p>${tr('Пока нет переходов. Выберите получателя на карте. Нажмите на дальний остров для сравнения путей.', 'No legs planned. Pick a port on the map. Tap a distant island to compare routes.')}</p>`}
 <div class="post-row">${btn('mail-clear', tr('Сброс плана', 'Clear plan'), !m.take && !m.plan.length)}${btn('mail-all', tr('Весь путь', 'Sail plan'), !m.plan.length)}</div>
 <div class="post-row">${btn('mail-tip', tr('Подсказка', 'Hint'), m.won)}${retry()}</div>`
}
export function courses(m: IslandPost, to: number) {
  const s = m.forecast
  const paths: Leg[][] = []
  let html = ''
  for (const gentle of [false, true]) {
    const route = passage(m.level, s, m.crew, m.take, to, gentle)
    if (!route || !route.length || JSON.stringify(paths[0]) === JSON.stringify(route)) continue
    const end = preview(m.level, s, m.crew, route).at(-1)!
    const trail = [
      port(s.at),
      ...route.map((leg, i) => (leg.to === (route[i - 1]?.to ?? s.at) ? wait() : port(leg.to))),
    ].join(' → ')
    html += `<button data-path="${paths.length}" class="post-card" ${route.length + m.plan.length > mailRules.draftSize ? 'disabled' : ''}><span>${gentle ? tr('Бережно', 'Gentle') : tr('Быстро', 'Fast')} · ${trail}<small class="post-results">+${stat({ ...end, turn: end.turn - s.turn, cost: end.cost - s.cost, damage: end.damage - s.damage })}</small></span>＋</button>`
    paths.push(route)
  }
  return {
    paths,
    html: `<p>${tr('Добавьте переходы в план. В пути выгрузка автоматическая. Новый груз на промежуточных островах не берём.', 'Add legs to your plan. Cargo unloads automatically. No new parcels are picked up along the way.')}</p>${html}
 <p>${tr('Слева направо — ходы, затраты и повреждения. Бережный вариант появится, если можно снизить потери или расходы.', 'Read turns, cost and damage from left to right. A gentle option appears if it reduces damage or cost.')}</p>`,
  }
}
export function guide() {
  return `<p>${tr('Доставьте все посылки. Зелёная карточка ждёт в выбранном порту. Нажмите на неё, затем на соседний остров. Нажмите «В путь» для одного перехода или продолжайте строить план. Катер стоит у настоящего причала, золотая линия показывает ваш план.', 'Deliver all parcels. Tap a green card to load at the selected port, then tap a neighboring island. Sail one leg or keep planning. The boat stays at the actual dock and gold dots mark your plan.')}</p>
 <p>${tr('Нажмите на дальний остров, чтобы сравнить пути. В «Маршруте» можно изменить план или пройти его целиком. В трюме видны все адреса. Букеты и вазы хрупкие. Сортировочный порт в центре принимает транзитный груз. Там его нужно взять повторно для следующего получателя.', 'Tap a distant island to compare routes. Open Itinerary to edit or sail a whole plan. The hold lists all addresses. Bouquets and vases are fragile. The central hub unloads transfers. Pick them up again for the final delivery.')}</p>
 <p>${tr('За переход или стоянку меняется фаза прилива. Полоска показывает воду перед каждым выходом. На линиях ↑ нужен прилив, ↓ нужен отлив. Красный проход закрыт. Зайка пройдёт с доплатой. На волнах ≋ в отлив портится упаковка, если с вами нет енота.', 'Each crossing or wait advances the tide strip. Read the water level at departure. ↑ needs high tide, ↓ needs low tide. Red lanes are closed. Bunny can pay to pass. On ≋ lanes at low tide fragile parcels suffer damage unless Raccoon is on board.')}</p>
 <p>${anchor} ${tr('Стоянка стоит один. На линии без числа переход стоит один, на линии с двойкой — два. При весе больше ', 'Waiting costs one. Lanes cost one unless marked with a two. Loads over ')}${mailRules.heavyAbove}${tr(' платим за переход ещё ', ' add ')}${mailRules.heavyFee}${tr('. Один ход не зависит от реального времени.', ' per crossing. There is no real-time clock.')}</p>
 <p>${tr('★ За все доставки. ★ За срок по часам. ★ За рейс без повреждений в пределах сметы. Стоимость списывается только со счёта рейса. Оба лимита нужны для премий. Отмена и подсказки бесплатны.', '★ Deliver everything. ★ Meet the turn target. ★ Stay within budget with no damage. Expenses only affect this trip. Both limits are optional. Undo and hints are free.')}</p>`
}
