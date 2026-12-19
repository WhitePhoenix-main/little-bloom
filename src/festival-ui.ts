import type { Sound } from './audio'
import type { Festival } from './festival'
import { tr } from './i18n'
import { growAction, growMarkup } from './festival-grow'
import { focus } from './festival-grow-logic'
import { voyageAction, voyageMarkup } from './festival-voyage'
import * as t from './festival-text'
import { finale, tiles } from './festival-board'
import { star } from './park-art'
import { variety, blossom } from './varieties'
import { festivalRules } from './festival-acts'
import './festival.css'
import './festival-grow.css'
import './festival-voyage.css'

const get = (id: string) => document.getElementById(id)!
const btn = (id: string, html: string, cls = '', disabled = false, label = '') =>
  `<button class="fs-btn ${cls}" id="fest-${id}" ${t.off(disabled)} ${label ? `aria-label="${label}" title="${label}"` : ''}>${html}</button>`
const go = (id: string, label: string, disabled = false) => btn(id, label, 'fs-go', disabled)
const again = () => tr('Сначала', 'Restart')
const hint = () => tr('Совет', 'Hint')
const back = () => tr('Назад', 'Back')
const crew = () => tr('Команда', 'Crew')
const exhibits = () => tr('Коллекция', 'Collection')
const design = () => tr('Сцена', 'Stage')
const workshop = () => tr('Реквизит', 'Props')
const cancel = () => tr('Отложить', 'Save for later')
const rewind = (disabled: boolean) => btn('rewind', '↶', 'fs-square', disabled, tr('Отменить ход', 'Undo'))
const reset = () => btn('reset', '⟳', 'fs-square', false, again())
const help = () => btn('help', '?', 'fs-square', false, tr('Правила и награды', 'Rules and rewards'))
const book = (g: Festival) =>
  btn('book', `${t.emblem(g.program)}<span>${t.name(g.program)}<small>${t.title()} ▾</small></span>`)
function primary(g: Festival) {
  if (g.ready) return tr('Премьера', 'Premiere') + ' ' + star(g.rating.stars)
  if (g.making) return workshop() + ' ›'
  if (g.delivery?.done) return tr('Разместить', 'Place flower')
  if (g.work) return g.shipment ? tr('Доставка', 'Deliver') + ' ›' : tr('В оранжерею', 'Grow') + ' ›'
  return (
    (g.count
      ? tr('Вырастить', 'Grow') + ' · ' + (g.count + 1) + '/9'
      : tr('Собрать команду', 'Pick your crew')) + ' ›'
  )
}
function prepare(g: Festival) {
  const {
    program: p,
    play: { grower, courier },
    count,
  } = g
  const { matches, medals } = g.rating
  const stage = g.rehearsing
    ? tr('Репетиция', 'Rehearsal')
    : g.making
      ? workshop()
      : g.ready
        ? tr('Всё готово!', 'Showtime!')
        : tr('Выставка', 'Exhibition')
  const act = g.rehearsing || g.making ? g.act : Math.min(2, Math.floor(count / 3))
  const lead = `${book(g)}<div class="fs-tabs">${[0, 1, 2].map((n) => `<button class="fs-btn" data-program="${n}" ${t.active(n === p)}>${t.emblem(n)}${t.shortName(n)}</button>`).join('')}</div>
 <div class="fs-panel fs-story"><strong>${stage} · ${t.actName(act)}</strong><span>${t.introduction(g)}</span><div class="fs-meter">${Array.from({ length: 9 }, (_, i) => `<i class="${i < count ? 'filled' : ''}"></i>`).join('')} ${count}/9</div></div>`
  const home = btn('back', '‹ ' + tr('Парк', 'Park'))
  const progress = (value: number, goal: number) => (value >= goal ? value + ' ✓' : value + '/' + goal)
  const report = btn(
    'report',
    `<span>✦ ${progress(medals, festivalRules.medals)}　♥ ${progress(matches.length, festivalRules.arrangement[p])}　${star(g.rating.stars)}</span>`,
    '',
    false,
    tr('Мастерство и композиция', 'Mastery and composition'),
  )
  const options = `<div class="fs-options">${btn('crew', `<span>${t.teamIcon(0, grower)}${t.teamIcon(1, courier)}</span><span>${crew()}</span>`, '', false, crew())}${btn('collection', t.emblem(0) + '<span>' + exhibits() + '</span>', '', false, exhibits())}${btn('design', '<b>✧</b><span>' + design() + '</span>', '', false, design())}</div>`
  const controls = `<div class="fs-actions">${home}${help()}${go('go', primary(g))}</div>`
  return [lead, `${report}${options}${controls}`]
}
function dress(g: Festival) {
  const other =
    g.ready && g.best(g.program)
      ? `<h3>${tr('Поставить заново', 'Restage an act')}</h3>
    <p>${tr('Выберите акт. В мастерскую поступят материалы от нынешних доставок. Новая версия заменит старую после репетиции.', 'Choose an act. Props use your current deliveries. The new version takes effect after rehearsal.')}</p>
    ${g.play.props.map((set, i) => `<button class="fs-card" data-revise="${i}">${t.actName(i)} · ${t.propName(i, set.choice)} ›</button>`).join('')}`
      : ''
  return `<div class="fs-paper"><h3>${tr('Цвет декораций', 'Stage colour')}</h3>
 <div class="fs-row">${[tr('Коралл', 'Coral'), tr('Мята', 'Mint'), tr('Сирень', 'Lilac')].map((c, i) => `<button class="fs-card" data-accent="${i}" ${t.active(g.play.accent === i)}><i style="background:${['#ff8569', '#66dfbb', '#ba96fb'][i]}"></i>${c}</button>`).join('')}</div>
 <h3>${tr('Для кого праздник?', 'Who is the show for?')}</h3>
 <p>${g.best(g.program) ? tr('Сыграйте ещё раз для другой публики. Изменятся финальная история и салют.', 'Try a different audience to change the ending and fireworks.') : tr('Последний выбор реквизита определит публику. После премьеры её можно сменить здесь.', 'Your final set decides the audience. Change it here after the premiere.')}</p>
 <div class="fs-pair">${[0, 1].map((n) => `<button class="fs-card" data-audience="${n}" ${t.active(n === g.play.signature)} ${t.off(!g.best(g.program))}>${t.propName(2, n)}</button>`).join('')}</div>
 <p>${tr('Поменять местами два экспоната можно касанием на сцене.', 'Tap two exhibits on stage to swap them.')}</p>${other}</div>`
}
type Panel =
  | 'crew'
  | 'book'
  | 'report'
  | 'collection'
  | 'record'
  | 'design'
  | 'grow'
  | 'voyage'
  | 'abandon'
  | 'studio'
  | 'alternative'
export function festivalUI(
  current: () => Festival,
  sync: (save?: boolean) => void,
  save: () => void,
  exit: () => void,
  sound: (s: Sound) => void,
  blocked: () => boolean,
) {
  const main = document.querySelector('main')!,
    root = get('festival'),
    left = get('fest-left'),
    right = get('fest-right'),
    grid = get('fest-grid'),
    notice = get('fest-notice'),
    dialog = get('fest-dialog') as HTMLDialogElement
  let selected = -1,
    tip = -1,
    inspect = -1,
    studioTip = -1,
    timer = 0
  let panel: Panel = 'book'
  function notify(msg: string) {
    notice.hidden = false
    notice.textContent = msg
    clearTimeout(timer)
    timer = window.setTimeout(() => {
      notice.hidden = true
    }, 2400)
  }
  function setup() {
    if (dialog.open) dialog.close()
    selected = tip = studioTip = inspect = -1
    notice.hidden = true
  }
  function render() {
    const g = current()
    get('money').textContent = String(g.total)
    root.dataset.fair = String(g.program)
    main.classList.toggle('fest-show', g.mode !== 'plan')
    main.classList.toggle('fest-credits', g.mode === 'credits')
    grid.innerHTML = tiles(g, selected, tip)
    grid.classList.toggle('fs-boats', g.rehearsing && g.program === 1)
    if (g.mode !== 'plan') {
      const [l, r] = finale(g)
      left.innerHTML = l
      right.innerHTML =
        r +
        (g.mode === 'show'
          ? go('credits', tr('Титры', 'Credits') + ' ›')
          : go('free', tr('Свободная игра', 'Free play') + ' ›'))
      return
    }
    const [l, r] = prepare(g)
    left.innerHTML = l
    if (g.rehearsing) {
      const q = g.rehearsal!
      right.innerHTML = `<div class="fs-panel fs-task">${q.back ? tr('Шагов назад', 'Steps back') + ' · ' + q.back : tr('Осталось ходов', 'Moves left') + ' · ' + q.moves}</div>
    <div class="fs-row fs-tools">${rewind(!g.canUndo)}${reset()}${go('tip', hint())}</div>
    <div class="fs-row fs-actions">${btn('back', '‹ ' + tr('Парк', 'Park'))}${help()}</div>`
    } else {
      const e = g.rating.cells[selected]
      const focused = e
        ? `<div class="fs-row fs-focus"><button class="fs-btn" data-exhibit="${g.play.layout[selected]}">${blossom(e.flower)} ${variety(e.flower)} ›</button>${btn('unselect', '×', 'fs-square', false, back())}</div>`
        : g.delivery?.done
          ? btn('voyage', blossom(g.garden!.flower) + variety(g.garden!.flower) + ' ›', 'fs-focus')
          : `<div class="fs-row fs-focus">${g.canUndo && !g.making ? rewind(false) : ''}</div>`
      right.innerHTML = focused + r
    }
  }
  function close() {
    dialog.close()
    studioTip = -1
    sync()
  }
  function open(next: Panel) {
    const g = current(),
      w = g.work
    const same = dialog.open && next === panel,
      scroll = same ? dialog.scrollTop : 0
    panel = next
    let title = '',
      body = '',
      foot = ''
    const discard = btn(
      'abandon',
      '<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" d="M5 8h22M12 8V5h8v3M8 11l1 16h14l1-16M13 13v10m6-10v10"/></svg>',
      'fs-square fs-discard',
      false,
      tr('Отказаться от заказа', 'Discard order'),
    )
    const done = go('close', tr('Готово', 'Done'))
    switch (next) {
      case 'book':
        title = t.title()
        body = t.catalogue(g)
        break
      case 'crew':
        title = crew()
        body = t.teamPanel(g)
        foot =
          !w && !g.making && !g.rehearsing && !g.ready
            ? go('start', tr('Выбрать сорт', 'Choose a flower') + ' ›')
            : done
        break
      case 'report':
        title = t.name(g.program)
        body = t.report(g)
        if (g.revising) foot = btn('cancel-revision', tr('Вернуть прежний акт', 'Restore previous act'))
        break
      case 'collection':
        title = exhibits()
        body = t.collection(g)
        break
      case 'design':
        title = design()
        body = dress(g)
        foot = done
        break
      case 'record':
        title = exhibits()
        body = t.record(g, inspect)
        foot = btn('collection', '‹ ' + back()) + go('locate', tr('На сцену', 'On stage'))
        break
      case 'grow': {
        title = tr('Оранжерея', 'Nursery') + ' · ' + (w!.task.round + 1) + '/9'
        body = growMarkup(w!.task, w!.sow)
        foot =
          discard +
          rewind(!w!.sow.length) +
          reset() +
          (g.shipment ? go('send', tr('К доставке', 'Deliver') + ' ›') : btn('close', cancel()))
        break
      }
      case 'voyage': {
        title = tr('Доставка', 'Delivery') + ' · ' + (w!.task.round + 1) + '/9'
        body = voyageMarkup(g.shipment!, w!.sail)
        foot =
          discard +
          rewind(!w!.sail.length) +
          reset() +
          (g.delivery?.done ? go('stage', tr('На сцену', 'On stage') + ' ›') : btn('close', cancel()))
        break
      }
      case 'abandon':
        title = tr('Отменить заказ?', 'Discard order?')
        body = `<div class="fs-paper">${tr('Пропадут только ходы текущего заказа. Цветы на сцене останутся.', 'Only the current order will be lost. Flowers on stage will stay.')}</div>`
        foot =
          btn('discard', tr('Отменить заказ', 'Discard order')) + go('continue', tr('Продолжить', 'Continue'))
        break
      case 'studio':
        title = workshop() + ' · ' + t.actName(g.act)
        body = t.studioPanel(g, studioTip)
        if (g.revising) body += btn('cancel-revision', tr('Вернуть прежний акт', 'Restore previous act'))
        if (g.commission.choice >= 0)
          foot =
            rewind(!g.canUndo) +
            reset() +
            (g.studio.done ? go('build', tr('Репетиция', 'Rehearse') + ' ›') : go('tip', hint()))
        break
      case 'alternative':
        title = workshop()
        body = `<div class="fs-paper">${tr('Начать этот набор реквизита заново с выбором другого оформления? Материалы вернутся.', 'Restart this set and choose another design? Supplies will be restored.')}</div>`
        foot = btn('studio', back()) + go('change', tr('Сменить', 'Change'))
        break
    }
    dialog.innerHTML = `<div class="fest-head"><h2 id="fest-title">${title}</h2>${btn('dismiss', '×', 'fs-square', false, tr('Закрыть', 'Close'))}</div><div class="fest-content">${body}</div>${foot ? `<div class="fest-foot">${foot}</div>` : ''}`
    if (!dialog.open) dialog.showModal()
    const target = dialog.querySelector<HTMLElement>('.fs-hinted')
    dialog.scrollTop = scroll
    if (target) target.scrollIntoView({ block: 'center' })
  }
  function refresh(next = panel) {
    save()
    open(next)
  }
  function advance() {
    const g = current()
    if (g.shipment) open('voyage')
    else if (g.work) open('grow')
    else if (g.making) open('studio')
    else if (g.ready && g.premiere()) {
      sound('star')
      selected = -1
      sync()
    } else if (!g.count) open('crew')
    else if (g.begin()) refresh('grow')
  }
  function slot(i: number) {
    const g = current()
    if (g.install(i)) {
      sound('pick')
      selected = -1
      sync()
      if (g.making) notify(tr('Материалы привезены!', 'Supplies delivered!'))
      return
    }
    if (selected >= 0) {
      if (i !== selected && g.swap(selected, i)) sound('store')
      selected = -1
      sync()
    } else if (g.play.layout[i] >= 0) {
      selected = i
      sync(false)
    }
  }
  function step(i: number) {
    const g = current()
    if (!g.step(i)) return
    tip = -1
    sound(g.rehearsing ? 'water' : 'star')
    sync()
    if (!g.rehearsing) notify(tr('Репетиция удалась!', 'Rehearsal complete!'))
  }
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button')
    if (!b || b.disabled || blocked()) return
    const g = current(),
      d = b.dataset,
      id = b.id.slice(5),
      w = g.work
    notice.hidden = true
    if (dialog.open && w) {
      if (panel === 'grow') {
        const a = growAction(w.task, w.sow, b)
        if (a && g.cultivate(a)) {
          sound(g.shipment ? 'star' : a.length > 1 && a.at(-1)! < focus ? 'water' : 'tap')
          refresh()
          return
        }
      }
      if (panel === 'voyage') {
        const a = voyageAction(g.shipment!, w.sail, b)
        if (a && g.transport(a)) {
          sound(g.delivery?.done ? 'ship' : 'tap')
          refresh()
          return
        }
      }
    }
    if (d.slot !== undefined) return slot(+d.slot)
    if (d.festStep !== undefined) return step(+d.festStep)
    sound('tap')
    if (d.program !== undefined || d.replay !== undefined) {
      g.choose(Number(d.program ?? d.replay))
      if (d.replay !== undefined) g.replay()
      selected = tip = -1
      close()
      return
    }
    if (d.member !== undefined) {
      const n = +d.member
      g.crew(n < 2 ? n : g.play.grower, n >= 2 ? n - 2 : g.play.courier)
      return refresh()
    }
    if (d.revise !== undefined && g.revise(+d.revise)) {
      selected = tip = studioTip = -1
      return refresh('studio')
    }
    if (d.accent !== undefined || d.audience !== undefined) {
      g.dress(Number(d.accent ?? g.play.accent), Number(d.audience ?? g.play.signature))
      sync()
      open('design')
      return
    }
    if (d.exhibit !== undefined) {
      inspect = +d.exhibit
      return open('record')
    }
    if (d.replant !== undefined || d.reroute !== undefined) {
      selected = -1
      if (g.begin(inspect, d.reroute !== undefined)) refresh(g.shipment ? 'voyage' : 'grow')
      return
    }
    if (d.blueprint !== undefined && g.blueprint(+d.blueprint)) return refresh()
    if (d.makeFest !== undefined && g.produce(+d.makeFest)) {
      studioTip = -1
      return refresh()
    }
    switch (id) {
      case 'back':
        exit()
        return
      case 'help':
        return open('report')
      case 'book':
      case 'report':
      case 'crew':
      case 'collection':
      case 'design':
      case 'studio':
      case 'voyage':
      case 'alternative':
      case 'abandon':
        return open(id)
      case 'change':
        g.commission.choice = -1
        g.commission.log = []
        studioTip = -1
        return refresh('studio')
      case 'continue':
        return advance()
      case 'cancel-revision':
        g.cancelRevision()
        tip = -1
        return close()
      case 'unselect':
        selected = -1
        sync(false)
        return
      case 'locate':
        selected = g.play.layout.indexOf(inspect)
        close()
        return
      case 'go':
        selected = -1
        if (g.delivery?.done) {
          const old = g.play.layout.indexOf(w!.task.round)
          return slot(old >= 0 ? old : g.play.layout.indexOf(-1))
        }
        return advance()
      case 'start':
        if (g.begin()) refresh('grow')
        return
      case 'send':
        return open('voyage')
      case 'stage':
      case 'dismiss':
      case 'close':
        selected = -1
        return close()
      case 'discard':
        g.abandon()
        return close()
      case 'build':
        if (g.build()) {
          sound('upgrade')
          selected = -1
          close()
        }
        return
      case 'tip':
        if (g.making) {
          const path = g.studio.next()
          studioTip = path.length + g.commission.log.length > festivalRules.history ? -2 : path[0]
          open('studio')
        } else if (g.rehearsing) {
          tip = g.rehearsal!.back ? -1 : g.rehearsal!.hint
          sync(false)
          if (tip < 0) get('fest-rewind').classList.add('fs-hinted')
        }
        return
      case 'reset':
      case 'rewind': {
        const restart = id === 'reset'
        tip = studioTip = -1
        if (dialog.open) {
          if (panel === 'grow') g.cultivate(restart ? [] : w!.sow.slice(0, g.garden!.cost))
          else if (panel === 'voyage') g.transport(restart ? [] : w!.sail.slice(0, -1))
          else if (restart) g.blueprint(g.commission.choice)
          else g.undo()
          refresh()
        } else {
          selected = -1
          if (restart) g.restart()
          else g.undo()
          sync()
        }
        return
      }
      case 'credits':
        g.credits()
        sync()
        return
      case 'free':
        g.free()
        sync()
        return
    }
  })
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  function key(e: KeyboardEvent) {
    if (blocked() || dialog.open || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape') {
      selected = -1
      sync(false)
    }
    if (e.key === '?' && current().mode === 'plan') open('report')
  }
  return { setup, render, notify, key, selection: () => selected, modal: () => dialog.open }
}
