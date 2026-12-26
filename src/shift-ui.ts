import { artFor, flowerFor, coin, get, icons } from './ui'
import { bouquetFlowers, orderArt } from './counter-flowers'
import { shears, lock, pointer } from './service-art'
import { stationTask, type Task } from './service'
import { trays } from './trays'
import { bouquetArt, bowName, paperName } from './bouquet-art'
import { dayText, levelCount, localName, shopCount, shopName } from './campaign'
import { tr, bouquetName, language } from './i18n'
import { combine, gate } from './forest'
import { hintText, levelName, partPlan } from './forest-text'
import { resultDetail } from './forest-ui'
import { charmValue, type Ticket, type Delivery } from './shifts'
import { charms } from './florist-tools'
import { toolArt } from './tool-art'
import { balance } from './shop'
import { album, cup, star, sun } from './home-icons'
import type { Profile } from './profile'
import { Lake } from './lake'
import './shift.css'
import { guestKind, isRightLane, type CounterFrame, type CounterQueue } from './counter'

const rules = balance.shifts
const grade = (earned: boolean[]) =>
  `<span class="medals">${earned.map((lit) => `<i class="${lit ? 'lit' : ''}">${icons.star}</i>`).join('')}</span>`

function titleFor(p: Profile, t: Ticket, kind: number) {
  if (p.shift.part?.host === 'bear' && p.shift.goal === 1) return tr('Марта', 'Marta')
  if (t.recipe === null)
    return [tr('Зайка', 'Bunny'), tr('Енот', 'Raccoon'), tr('Мишка', 'Bear'), tr('Лея', 'Lea')][kind]
  const { outlet } = p.shift
  return outlet ? localName(outlet.spec.recipes[t.recipe].name) : bouquetName(t.recipe)
}

const caption = (task: Task) =>
  ({
    cut: tr('Срезать', 'Cut'),
    wrap: tr('Упаковка', 'Wrapping…'),
    give: tr('Отдать', 'Serve'),
    choose: tr('Цветы', 'Flowers'),
    select: tr('Взять', 'Pick'),
    place: tr('Положить', 'Place'),
    wrong: tr('Не тот', 'Other'),
    fold: tr('Бумага', 'Paper'),
    tie: tr('Бант', 'Bow'),
    charm: tr('Украсить', 'Decorate'),
    plant: tr('Посадить', 'Plant'),
    unlock: tr('Открыть', 'Unlock'),
    water: tr('Полить', 'Water'),
    wait: tr('Растёт', 'Growing'),
    stock: tr('Запас', 'Stock'),
  })[task.kind]

function fly(from: HTMLElement, to: HTMLElement, art: string) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const a = from.getBoundingClientRect(),
    b = to.getBoundingClientRect()
  const x = b.left + b.width / 2 - a.left - a.width / 2
  const y = b.top + b.height / 2 - a.top - a.height / 2
  const bloom = document.createElement('div')
  bloom.className = 'flying-bloom'
  bloom.innerHTML = art
  bloom.style.left = a.left + a.width / 2 + 'px'
  bloom.style.top = a.top + a.height / 2 + 'px'
  get('effects').append(bloom)
  const flight = bloom.animate(
    [
      { transform: 'scale(.6) rotate(-25deg)' },
      { transform: `translate(${x * 0.44 + 20}px, ${y * 0.6 - 30}px) scale(1.4) rotate(15deg)` },
      { transform: `translate(${x}px, ${y}px) scale(.7)`, opacity: 0 },
    ],
    { duration: rules.flightMs, easing: 'ease-in-out' },
  )
  flight.onfinish = () => bloom.remove()
}

function tipGauge(b: HTMLElement, t: Ticket, p: Profile) {
  const { shift } = p
  const fraction = (t.patience ?? shift.patience) / shift.patience
  b.style.setProperty('--tip-left', String(fraction))
}

function placeOrder(element: HTMLElement) {
  let previous: CounterFrame['seats'][number][number] | undefined
  return (frame: CounterFrame, lane: number, kind: number) => {
    const seat = frame.seats[lane][kind]
    if (previous === seat) return
    previous = seat
    element.dataset.kind = String(kind)
    element.dataset.lane = String(lane)
    element.classList.toggle('right-seat', isRightLane(lane))
    const unit = innerHeight / frame.h
    element.style.setProperty('--seat-x', seat.x * unit + 'px')
    element.style.setProperty('--order-offset', seat.orderOffset * unit + 'px')
    element.style.setProperty('--card-tip', seat.tip * unit + 'px')
    if (frame.sideOrders) element.style.setProperty('--card-width', seat.orderWidth * unit + 'px')
    else element.style.removeProperty('--card-width')
  }
}

const timer = '<span class="tip-track"><i></i></span>'
const check = '<span class="order-check"></span>'

// The ticket index may already belong to another guest during the handoff.
// Keep the confirmation on the departing guest's side and off the hit targets.
function confirmation(lane: number, queue: CounterQueue) {
  const receipt = document.createElement('span')
  receipt.className = 'order-bubble receipt'
  const place = placeOrder(receipt)
  receipt.setAttribute('aria-hidden', 'true')
  receipt.hidden = true
  receipt.innerHTML = `<span class="slip"><span class="sample">${check}</span>${timer}</span>`
  get('tickets').append(receipt)
  return (p: Profile, frame: CounterFrame) => {
    const departure = queue.leaving.find((v) => v.lane === lane)
    const left = departure ? 1 - (p.game.time - departure.paid) / balance.counter.handoff : 0
    if (!departure || left <= 0) {
      if (!receipt.hidden) receipt.hidden = true
      return
    }
    place(frame, lane, departure.kind)
    receipt.hidden = false
    receipt.style.opacity = String(Math.min(1, left * 5))
    tipGauge(receipt, departure.ticket, p)
  }
}

function customer(
  slot: number,
  run: (task: Task) => void,
  bench: ReturnType<typeof trays>,
  queue: CounterQueue,
) {
  const b = document.createElement('button')
  b.className = 'ticket order-bubble'
  b.id = 'ticket-' + slot
  const place = placeOrder(b)
  let ticket: Ticket | undefined
  let last = ''
  const slip = document.createElement('span')
  slip.className = 'slip'
  const hint = document.createElement('span')
  hint.className = 'order-hint'
  hint.setAttribute('role', 'status')
  b.append(slip, hint)
  get('tickets').append(b)

  // Keep the tick in the fulfilled item's place for one handoff. Use game
  // time so a pause freezes it, and don't replay old ticks on resume or reindex.
  const marks = new Map<'charm' | 'paper', number>()
  return (p: Profile, frame: CounterFrame, t?: Ticket) => {
    const { game, shift } = p
    b.hidden = !t
    if (!t) {
      ticket = undefined
      return
    }
    const visit = queue.visits.find((v) => v.ticket === t)
    const kind = visit?.kind ?? guestKind(shift.state.day, t)
    place(frame, visit?.lane ?? slot, kind)
    b.classList.toggle('approaching', !shift.arrived(game, t))
    if (t !== ticket) marks.clear()
    const flashing = (part: 'charm' | 'paper', done: boolean) => {
      if (!done) {
        marks.delete(part)
        return false
      }
      if (!marks.has(part)) marks.set(part, t === ticket ? game.time + balance.counter.handoff : 0)
      return game.time < marks.get(part)!
    }
    const { task, tray } = bench.request(t)
    const preview = tray && bench.previewFor(tray) === t
    const { paper, ribbon, charm } = t.design
    const decorated = !!preview && !!charm && tray?.arrangement?.charm === charm
    const paperTick = flashing('paper', !!preview && task.kind === 'wrap')
    const charmTick = flashing('charm', decorated)
    const tip = task.kind === 'give' && t.patience ? shift.tip(p.tipBoost) : 0
    const price = shift.price(game, t) + tip + charmValue(t)
    const key = [
      language(),
      task.kind,
      'bed' in task && task.bed,
      preview,
      visit?.kind,
      paper,
      ribbon,
      charm,
      tray?.arrangement?.charm,
      price,
      paperTick,
      charmTick,
    ].join()
    if (t !== ticket || key !== last) {
      last = key
      ticket = t
      hint.textContent = ''
      const items = t.need.flatMap((n, i) => (n ? [i] : []))
      const description = items.map((i) => flowerFor(i, shift.outlet) + ' × ' + t.need[i])
      const colors = [paperName(paper), bowName(ribbon)]
      let parts = ''
      if (task.kind === 'give') {
        parts = `<span class="serve-action">${caption(task)}</span>`
      } else if (items.length > 1 || t.need[items[0]] > 1) {
        // A free tray can change recipe or be sold to someone else. Keep
        // the complete quantities visible until this guest can take it.
        const blooms = orderArt(shift.outlet)
        const recipe = items.map((i) => `<i>${blooms[i]}<em>${t.need[i]}</em></i>`).join('')
        parts = `<span class="ingredients" data-size="${items.length}">${recipe}</span>`
      } else if (preview && (task.kind === 'fold' || task.kind === 'tie')) {
        const fold = task.kind === 'fold'
        parts = `<span class="serve-action" data-supply="${fold ? paper : ribbon}" title="${fold ? paperName(paper) : bowName(ribbon)}"></span>`
      } else if (paperTick) {
        parts = check
      }
      if (charm) {
        const name = localName(charms[charm])
        colors.push(
          name + (decorated ? tr(' · на букете', ' · attached') : tr(' · нужно добавить', ' · required')),
        )
        b.dataset.charm = charm
        if (!decorated || charmTick)
          parts += `<span class="charm-request${charmTick ? ' added' : ''}" title="${name}">${charmTick ? check : toolArt(charm)}</span>`
      } else {
        delete b.dataset.charm
      }
      b.title = [titleFor(p, t, kind), ...description, ...colors, caption(task), '+' + price].join(' · ')
      b.setAttribute('aria-label', b.title)
      b.dataset.paper = paper
      b.dataset.ribbon = ribbon
      b.dataset.action = task.kind
      slip.innerHTML = `<span class="sample">${bouquetArt(t, bouquetFlowers(shift.outlet))}</span>
        <span class="order-parts">${parts}</span>${timer}`
      b.onclick = () => {
        if (t === p.shift.state.tickets[slot] && shift.arrived(game, t)) run(bench.request(t).task)
      }
    }
    tipGauge(b, t, p)
  }
}

function pot(i: number, current: () => Profile, watering: () => boolean, run: (task: Task) => void) {
  const b = document.createElement('button')
  b.id = 'pot-' + i
  b.className = 'pot'
  b.onclick = () => run(stationTask(current(), i, watering()))
  get('bench').append(b)
  let last = ''
  return (p: Profile, selected: number) => {
    const { game, shift } = p
    const bed = game.beds[i]
    const task = stationTask(p, i, watering())
    const stock = shift.available(game, i)
    const picked = selected === i
    const key = [language(), p.location, task.kind, stock, picked].join()
    if (key !== last) {
      last = key
      const name = flowerFor(i, shift.outlet)
      const symbol =
        task.kind === 'water'
          ? icons.dew
          : task.kind === 'unlock'
            ? lock
            : task.kind === 'cut'
              ? shears
              : task.kind === 'plant'
                ? '+'
                : ''
      b.dataset.action = task.kind
      b.disabled = task.kind === 'wait' || task.kind === 'stock'
      if (task.kind === 'select') b.setAttribute('aria-pressed', String(picked))
      else b.removeAttribute('aria-pressed')
      const action = picked ? tr('В руке', 'Picked') : caption(task)
      b.title = name + ' · ' + action
      b.setAttribute('aria-label', [name, stock, action].join(' · '))
      b.innerHTML = `<span class="planter"><i class="stem">${artFor(shift.outlet)[i]}</i><i class="vase"></i>
        ${task.kind !== 'unlock' ? `<b class="quantity">${stock}</b>` : ''}
        ${symbol ? `<i class="tool">${symbol}</i>` : ''}</span>
        <span class="pot-label">${action}</span>`
    }
    if (task.kind === 'wait') b.style.setProperty('--grow', bed.progress * 100 + '%')
  }
}

export function shiftUI(
  current: () => Profile,
  plant: (i: number) => void,
  change: () => void,
  delivered: (result: Delivery) => void,
  pause: () => void,
  controls: () => { close(): void; watering(): boolean; notify(message: string): void },
  sound: () => void,
  go: (index: number) => void,
  openMap: () => void,
  openBook: (section: 'tasks' | 'album' | 'sun') => void,
  cancelForest: () => void,
  counter: { queue: CounterQueue; readonly view: CounterFrame },
) {
  const { queue } = counter
  const close = () => controls().close()
  const status = get('shift')
  const info = get('shift-info') as HTMLDialogElement
  status.style.setProperty('--segments', String(rules.maxCombo))
  const scissors = get('scissors') as HTMLButtonElement

  const result = get('celebration')
  const summary = result.querySelector<HTMLElement>('.shift-result')!
  const guide = document.createElement('span')
  guide.className = 'tap-guide'
  guide.innerHTML = pointer
  guide.setAttribute('aria-hidden', 'true')

  function run(task: Task) {
    const p = current()
    const { game, shift } = p
    if (game.paused) return
    if (get('worktop').hidden) return
    if (task.kind === 'water') return plant(task.bed)
    close()
    switch (task.kind) {
      case 'plant':
      case 'unlock':
        return plant(task.bed)
      case 'cut':
        if (!(game instanceof Lake)) return plant(task.bed)
        if (!shift.cut(game, task.bed)) return
        sound()
        break
      case 'give': {
        if (!task.tray) return
        const payout = shift.give(game, task.tray, task.ticket, p.tipBoost)
        if (!payout) return
        delivered(payout)
        break
      }
      default:
        return bench.action(task)
    }
    change()
  }
  scissors.onclick = () => {
    const { game, shift } = current()
    const cut = game.beds.findIndex((_, i) => shift.canCut(game, i))
    if (cut >= 0) run({ kind: 'cut', bed: cut })
  }
  const cash = get('register')
  const pots = current().game.beds.map((_, i) => pot(i, current, () => controls().watering(), run))
  const bench = trays(current, queue, run, change, update, sound, (text) => controls().notify(text), fly)
  const cards = Array.from({ length: rules.tickets }, (_, i) => customer(i, run, bench, queue))
  const receipts = cards.map((_, lane) => confirmation(lane, queue))
  let previous = ''
  let owner: Profile | undefined
  let active: Profile['shift'] | undefined
  let completed = false

  function update() {
    const p = current()
    const { game, shift } = p
    const s = shift.state
    const selected = bench.prepare(p, controls().watering())
    cards.forEach((card, i) => card(p, counter.view, s.tickets[i]))
    receipts.forEach((render) => render(p, counter.view))
    pots.forEach((render) => render(p, selected))
    bench.position()
    const cut = game.beds.findIndex((_, i) => shift.canCut(game, i))
    scissors.disabled = cut < 0
    const cashLabel = tr('Отдать', 'Serve')
    if (cash.dataset.label !== cashLabel) cash.dataset.label = cashLabel
    const name = tr('Ножницы', 'Scissors') + (cut < 0 ? '' : ' · ' + flowerFor(cut, shift.outlet))
    if (scissors.getAttribute('aria-label') !== name) scissors.setAttribute('aria-label', name)
    let hint: HTMLElement | null = null
    if (
      !p.location &&
      !s.day &&
      !s.served &&
      !get('worktop').hidden &&
      !controls().watering() &&
      s.tickets.length
    ) {
      hint = bench.hint()
    }
    if (!hint && guide.parentElement) guide.remove()
    else if (hint && hint !== guide.parentElement) hint.append(guide)
    const combo = shift.done || (shift.story && s.day < gate('mix')) ? 0 : shift.combo
    if (combo) status.style.setProperty('--time', String(s.comboLeft / rules.comboSeconds))
    const next =
      game instanceof Lake ? -1 : game.beds.findIndex((b, i) => !b.level && game.coins >= game.cost(i))
    const upgrade =
      shift.done &&
      shift.outlet?.spec.equipment.some((item, i) => !shift.outlet!.installed[i] && game.coins >= item.cost)
    const key = [
      language(),
      p.location,
      s.day,
      s.served,
      shift.combo,
      s.revenue,
      s.run?.phase,
      s.run?.part,
      next,
      upgrade,
      shift.done && p.sunshine,
    ].join()
    if (previous === key && owner === p) return
    if (shift.done && (!completed || active !== shift || owner !== p))
      result.classList.toggle('compact', !s.chapter && (active !== shift || owner !== p))
    if (active !== shift) {
      get('bench').style.setProperty(
        '--awning',
        shift.outlet?.spec.color ?? (game instanceof Lake ? '#48cdbb' : '#ff886b'),
      )
    }
    owner = p
    active = shift
    completed = shift.done
    previous = key
    const length = levelCount(p.location)
    const label = dayText(s.day + 1, length)
    const earned = s.chapter
      ? [1, 2, 3].map((n) => n <= shift.rating)
      : [shift.done, s.fast >= Math.ceil(shift.goal * rules.starTippedRatio), s.best >= rules.starCombo]
    status.innerHTML = `<span class="level-badge"><small>${s.day < length ? tr('Ур.', 'Lv.') : tr('См.', 'Sh.')}</small>${s.day < length ? s.day + 1 : s.day + 1 - length}</span>
      <span class="progress-score">${grade(earned)}
        <span class="day-track"><i style="width:${(100 * s.served) / shift.goal}%"></i><b>${s.served}/${shift.goal}</b></span>
        <span class="streak-track" aria-hidden="true" ${shift.story && s.day < gate('mix') ? 'hidden' : ''}>
          <i style="width:${(100 * Math.min(combo, rules.maxCombo)) / rules.maxCombo}%"></i>
          <span id="combo" ${combo ? '' : 'hidden'}>×${combo}</span>
        </span>
      </span>`
    status.setAttribute(
      'aria-label',
      [
        label,
        s.served + '/' + shift.goal,
        combo && tr('Серия ', 'Combo ') + combo,
        tr('Меню уровня', 'Level menu'),
      ]
        .filter(Boolean)
        .join(' · '),
    )
    result.hidden = !shift.done
    if (!shift.done) {
      if (summary.firstChild) summary.replaceChildren()
      return
    }
    const milestone = s.day + 1 === length
    const final = p.location + 1 === shopCount
    const unlock = !milestone && next >= 0
    const extra = milestone
      ? `<button id="free-shift">${tr('Играть ещё', 'Play more')}</button>`
      : unlock
        ? `<button id="new-bed">${artFor(shift.outlet)[next]}${flowerFor(next, shift.outlet)} →</button>`
        : upgrade
          ? `<button id="get-gear">${tr('Оснащение', 'Equipment')} →</button>`
          : ''
    const nextLabel =
      s.run && !milestone
        ? tr('К карте', 'Map')
        : milestone
          ? final
            ? tr('Итоги', 'Results')
            : shopName(p.location + 1)
          : dayText(s.day + 2, length)
    const outcome = milestone
      ? final
        ? tr('Фестиваль пройден!', 'Festival complete!')
        : tr('Лавка пройдена!', 'Shop complete!')
      : s.day >= length
        ? tr('Смена завершена!', 'Shift complete!')
        : tr('Уровень пройден!', 'Level complete!')
    const rewards = p.milestones().filter((a) => a.ready && !a.collected).length
    const stats = s.run ? combine(s.run.rounds) : null
    const served = shift.story ? shift.goalFor(s.day) : s.served
    summary.innerHTML = `<div class="victory">
      <strong>${outcome}</strong>
      <button id="collapse" aria-label="${tr('Свернуть', 'Collapse')}">×</button></div>
      <button class="prize" aria-label="${tr('Результат', 'Result')}">${s.chapter && !s.run ? '' : grade(earned.map((_, i) => i < shift.rating))}
      <span>${label} · +${s.revenue + shift.rareRevenue}${coin}</span></button>
      <div class="tally"><span>${tr('Букеты', 'Bouquets')} <b>${served}/${served}</b></span>
      <span>${tr('С чаевыми', 'With tips')} <b>${stats?.quick ?? s.fast}/${served}</b></span>
      <span>${tr('Серия', 'Combo')} <b>×${stats?.combo ?? s.best}</b></span></div>
      ${resultDetail(p)}
      <div class="result-loot"><span>${tr('Премия', 'Bonus')} +${shift.bonus}${coin}</span>
      ${rewards ? `<button id="result-tasks">${cup}${tr('Задания', 'Tasks')}<b>${rewards}</b></button>` : `<span>${star} ${s.stars}</span>`}</div>
      ${milestone && !final && (!s.run || s.run.result?.first) ? `<div class="discovery">${tr('Открыта новая лавка!', 'New shop unlocked!')}</div>` : ''}
      <div class="next-actions">${extra}<button id="next-shift">${nextLabel} →</button></div>`
    get('collapse').onclick = () => result.classList.add('compact')
    if (rewards)
      get('result-tasks').onclick = () => {
        if (!game.paused) openBook('tasks')
      }
    summary.querySelector('button.prize')!.addEventListener('click', () => result.classList.toggle('compact'))
    if (unlock)
      get('new-bed').onclick = () => {
        close()
        plant(next)
      }
    if (get('get-gear')) get('get-gear').onclick = () => get('improve').click()
    function nextLevel() {
      close()
      if (shift.next(game, true)) change()
    }
    if (milestone) get('free-shift').onclick = nextLevel
    get('next-shift').onclick = milestone ? (final ? openMap : () => go(p.location + 1)) : nextLevel
  }
  status.onclick = () => {
    const p = current(),
      { game, shift } = p
    if (game.paused) return
    close()
    const s = shift.state
    const fast = Math.ceil(shift.goal * rules.starTippedRatio)
    const length = levelCount(p.location)
    const progress = shopName(p.location) + ' · ' + p.cleared(p.location) + '/' + length
    const next = p.location + 1
    const route =
      next < shopCount
        ? (p.unlocked(next) ? tr('Открыто', 'Open') : tr('Дальше', 'Next')) + ' · ' + shopName(next)
        : tr('Финал маршрута', 'Last stop')
    const atCounter = !get('worktop').hidden
    const shortcuts: { id: string; target: string; label: string }[] = []
    if (atCounter) {
      shortcuts.push({
        id: 'shift-wallet',
        target: 'wallet',
        label: `${coin} ${game.coins} · ${tr('Сохранение', 'Save game')}`,
      })
      if (!shift.outlet)
        shortcuts.push({
          id: 'shift-rank',
          target: 'rank',
          label: game instanceof Lake ? tr('Причал', 'Pier') : tr('Ранг лавки', 'Shop rank'),
        })
      if (game instanceof Lake)
        shortcuts.push({ id: 'shift-forest', target: 'dew', label: tr('В лес', 'Forest') })
    }
    const links = shortcuts.map(({ id, label }) => `<button id="${id}">${label}</button>`).join('')
    info.innerHTML = `<div class="heading"><h2 id="shift-heading">${dayText(s.day + 1, length)} · ${s.served}/${shift.goal}</h2><button id="hide-shift" aria-label="${tr('Закрыть', 'Close')}">×</button></div>
    <div class="shift-goals">
    ${
      shift.story
        ? '<strong>' +
          levelName(shift.story) +
          '</strong><p>' +
          hintText(shift.story) +
          '</p>' +
          partPlan(shift) +
          '<p>' +
          tr('За текущую часть при успехе ', 'Pending until this part ends ') +
          shift.pending +
          coin +
          '</p>'
        : [
            [s.served, shift.goal, tr('Выдать букеты', 'Serve bouquets')],
            [s.fast, fast, tr('С чаевыми', 'With tips')],
            [
              s.best,
              rules.starCombo,
              tr(`Серия · интервал до ${rules.comboSeconds} с`, `Streak · within ${rules.comboSeconds}s`),
            ],
          ]
            .map(
              ([n, goal, title]) =>
                `<div>${grade([n >= goal])}${title}<b>${Math.min(+n, +goal)}/${goal}</b></div>`,
            )
            .join('')
    }
    </div>
    ${shift.attempting && !shift.visit ? '<button class="quit-attempt">' + tr('Прервать попытку', 'Abandon attempt') + '</button>' : ''}
    <button id="level-map"  title="${route}">${atCounter ? tr('Карта', 'Map') + ' · ' + progress : progress + ' · ' + route} →</button>
    ${links ? `<div class="shift-links shift-account">${links}</div>` : ''}
    <div class="shift-links">
      <button id="shift-tasks">${cup}${tr('Задания', 'Tasks')}</button>
      <button id="shift-album">${album}${tr('Альбом', 'Album')}</button>
      <button id="shift-sun">${sun}${tr('Солнце', 'Sunshine')}</button>
    </div>
    <details><summary>${tr('Как собрать букет', 'How to make a bouquet')}</summary>
    <p>${tr('На любом подносе можно собрать букет для любого гостя. В начале у вас один поднос. Нажмите на замок, чтобы купить второй в улучшениях.', 'Use any tray for any guest. You start with one tray. Tap the lock to buy a second one in Upgrades.')}</p>
    <p>${tr('Нажмите на ящик с плюсом, чтобы посадить цветы. Срежьте их ножницами. Сверьтесь с количеством в заказе и перенесите цветы на поднос. Удерживайте, чтобы добавить несколько стеблей. До упаковки стрелка возвращает последний стебель.', 'Tap a box marked with a plus to plant flowers. Cut them with the scissors. Check the quantities on the order and move the flowers to a tray. Hold to add several stems. Before wrapping, tap the arrow to return the last stem.')}</p>
    <p>${tr('Подберите бумагу и бант по образцу. Нажмите на предмет, затем на поднос. Чтобы отдать готовый букет, нажмите на нужного гостя или перетащите букет к нему либо на кассу. Зелёная полоска показывает, сколько времени осталось для чаевых.', 'Match the paper and bow to the sample. Tap an item, then the tray. Tap the guest or drag the finished bouquet to the guest or the register. The green bar shows how much time is left to earn a tip.')}</p>
    <p>${tr('Если букет никому не подходит, оставьте его на подносе до подходящего заказа или нажмите на мусорную корзину. Выброшенные цветы не вернутся в запас.', 'If nobody wants this bouquet, keep it on the tray for a later order or tap the trash can. Discarded flowers do not return to your stock.')}</p></details>
    <details><summary>${tr('Инструменты и украшения', 'Tools and charms')}</summary>
    <p>${tr('Нажмите на кассу, чтобы открыть улучшения. Купленные инструменты находятся под ящиками с цветами. Зелёная подпись означает, что инструмент уже можно перетащить на подходящий поднос. Коснитесь инструмента для подсказки.', 'Tap the register for upgrades. Purchased tools sit below the flower boxes. Green labels mark tools you can drag onto a tray now. Tap a tool for a hint.')}</p>
    <p>${tr('Сверьте украшение с образцом в облачке. Перетащите его на обёртку до или после банта. Снять или заменить украшение уже не получится.', 'Match the decoration to the sample in the bubble. Drag it onto the wrapper before or after tying the bow. Once attached, it cannot be removed or replaced.')}</p>
    </details><details><summary>${tr('Сад и премии лавки', 'Garden and rewards')}</summary>
    <p>${tr(
      `В саду мишка сеет и собирает цветы. Он приносит до ${rules.stemsAtHarvest + game.harvestExtra} стеблей за сбор, ножницами можно срезать до ${rules.stemsAtHarvest + rules.handCutExtra + game.harvestExtra}. В запасе помещается по ${game.capacity} каждого сорта. Заходите в сад, чтобы посадить цветы раньше и купить улучшения. Пока вы там, чаевые и серия сохраняются.`,
      `Bear plants and harvests flowers. He gathers up to ${rules.stemsAtHarvest + game.harvestExtra} stems per crop. Cut up to ${rules.stemsAtHarvest + rules.handCutExtra + game.harvestExtra} yourself. Store up to ${game.capacity} of each variety. Plant sooner and buy upgrades in the garden. Tips and streaks wait for you.`,
    )}</p>
    <p>${tr(`Премия от ${shift.baseBonus} монет. Чаевые растут с серией до ×${rules.maxCombo}. Первый уровень каждой лавки от сада до фестиваля даёт ещё +${rules.chapterTip} за быструю выдачу во всех лавках.`, `Earn at least ${shift.baseBonus} bonus coins. Streaks multiply tips up to ×${rules.maxCombo}. Finish the first level of each shop from the garden onwards to earn +${rules.chapterTip} per fast delivery everywhere.`)}</p>
    <div class="shift-goals">${tr('Бонус лавок', 'Shop bonus')} +${p.tipBoost}${coin} · ${tr('Звёзды смен', 'Shift stars')} ${s.stars} ★<br>${tr(`Каждые ${rules.starsPerSunshine} ★ дают ускорение в настройках.`, `Every ${rules.starsPerSunshine} ★ earn a boost in Settings.`)}</div>
    <p>${tr('Сады пополняют запас, пока вы в другой лавке или вне игры. Возьмите цветы на прилавке, соберите заказ и отдайте его гостю, чтобы получить монеты.', 'Gardens restock flowers while you visit another shop or are away. Arrange your flowers and serve a guest at the counter to earn coins.')}</p>
    </details><button class="continue" id="resume-shift">${tr('К заказам', 'Back to orders')}</button>`
    get('hide-shift').onclick = get('resume-shift').onclick = () => info.close()
    for (const { id, target } of shortcuts) {
      get(id).onclick = () => {
        info.close()
        pause()
        get(target).click()
      }
    }
    for (const section of ['tasks', 'album', 'sun'] as const) {
      get('shift-' + section).onclick = () => {
        info.close()
        openBook(section)
      }
    }
    get('level-map').onclick = () => {
      info.close()
      pause()
      openMap()
    }
    info.querySelector('.quit-attempt')?.addEventListener('click', () => {
      info.close()
      pause()
      cancelForest()
    })
    info.showModal()
    pause()
  }
  info.onclose = pause
  return { update, paused: () => info.open }
}
