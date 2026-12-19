import type { Sound } from './audio'
import { tr } from './i18n'
import { get } from './ui'
import type { SeasonPark } from './park'
import { parks, parkRules as rules, seasonOf, unlockedTool, type Metric } from './park-levels'
import { evaluate, fits, required, adjacent, isRoad } from './park-rules'
import {
  district,
  quest,
  seasonName,
  visitors,
  wish,
  label,
  feature,
  toolsFor,
  parkTitle,
  palette,
} from './park-text'
import { icon, seasonIcon, star } from './park-art'
import {
  library,
  guide,
  summary,
  drafts,
  routeDetail,
  advice,
  route,
  help,
  menu,
  budget,
  peek,
  goBack,
  openPark,
  closeName,
  clear,
} from './park-panels'
import './park.css'

type Mark = Metric | 'route'
const styleColors = ['#fc7b64', '#44bfab', '#af86dc']
const button = (id: string, name: string, label: string, off = false) =>
  `<button id="${id}" title="${name}" aria-label="${name}" ${off ? 'disabled' : ''}>${label}</button>`
const painted = new WeakMap<HTMLElement, string>()
function paint(el: HTMLElement, html: string) {
  if (painted.get(el) === html) return
  el.innerHTML = html
  painted.set(el, html)
}
function describe(g: SeasonPark, i: number) {
  const f = g.cell(i)
  if (f?.kind) return feature(f.kind) + ' · ' + palette(f.style)
  switch (g.level.terrain[i]) {
    case 'S':
      return tr('Вход', 'Entrance')
    case 'G':
      return tr('Выход', 'Exit')
    case '~':
      return tr('Река · место для моста', 'River · bridge site')
    case '#':
      return tr('Валуны', 'Boulders')
    case 'x':
      return tr('За границей участка', 'Outside plot')
    default:
      return tr('Газон', 'Grass')
  }
}
function instructions(g: SeasonPark) {
  const q = g.score
  if (q.detached.length)
    return tr(
      'Соедините отмеченные пути с входом. Мосту нужны оба берега.',
      'Connect marked paths to the entrance. A bridge needs both banks.',
    )
  if (q.vacant.length)
    return tr('Поверните отмеченные коврики к доступной дорожке.', 'Turn the marked mats towards the path.')
  if (q.missing.length)
    return tr(
      'Проведите дорожку от мятного флага к коралловым.',
      'Draw a path from the mint flag to each coral flag.',
    )
  if (q.ready) return tr('Можно открыть парк!', 'Your park is ready!')
  return tr('Нажмите незакрытую цель, чтобы увидеть условие.', 'Tap an unfinished goal to see its rule.')
}
export function parkUI(
  current: () => SeasonPark,
  commit: () => void,
  pause: () => void,
  leave: () => void,
  play: (sound: Sound) => void,
  blocked: () => boolean,
  celebrate: () => void,
) {
  const root = get('park'),
    board = get('park-grid'),
    left = get('park-brief'),
    right = get('park-tools'),
    message = get('park-message'),
    dialog = get('park-dialog') as HTMLDialogElement
  const main = document.querySelector('main')!
  let walk = false,
    win = false,
    brush = 1,
    selected = -1,
    from = -1,
    turn = 0,
    style = 0,
    tip = 0,
    last = -1,
    inspect: Mark | null = null,
    manual = false
  let drag: { pointer: number; start: number; indices: number[]; moving: boolean; end: number } | null = null
  const pos = (i: number) => board.children[i] as HTMLButtonElement | undefined
  function notify(t: string) {
    message.hidden = false
    message.textContent = t
    clearTimeout(tip)
    tip = window.setTimeout(() => (message.hidden = true), 3200)
  }
  function reset() {
    walk = win = manual = false
    selected = from = -1
    brush = 1
    style = turn = 0
    inspect = null
    last = current().id
    message.hidden = true
    cancel()
  }
  function placement(g: SeasonPark, i: number) {
    const kind = g.level.terrain[i] === '~' && brush === 1 ? 8 : brush
    const direction = manual && kind === brush ? turn : g.orient(i, kind, turn)
    return { kind, turn: direction, style }
  }
  // Evaluate the exact tap, including the selected palette and facing.
  function tips(g: SeasonPark, k: Metric) {
    const candidates = new Set<number>()
    if (from >= 0 || !toolsFor[k].includes(brush)) return candidates
    const board = g.frame.cells.slice()
    for (const [i, f] of board.entries()) {
      if (f.kind) continue
      const trial = placement(g, i)
      if (!fits(g.index, i, trial)) continue
      board[i] = trial
      const score = evaluate(g.index, g.brief, board)
      board[i] = f
      if (score.marks[k].length > g.score.marks[k].length) candidates.add(i)
    }
    return candidates
  }
  function field(g: SeasonPark) {
    const q = g.score,
      p = g.level
    if (board.children.length !== p.terrain.length)
      board.innerHTML = p.terrain.map((_, i) => `<button data-cell="${i}"></button>`).join('')
    const marks = inspect && inspect !== 'route' ? q.marks[inspect] : []
    const plus = inspect && inspect !== 'route' ? tips(g, inspect) : null
    p.terrain.forEach((v, i) => {
      const el = pos(i)!,
        f = g.cell(i)
      const issue = q.detached.includes(i) || q.vacant.includes(i)
      const active = selected === i
      const css = [
        issue ? 'warning' : '',
        active ? 'selected' : '',
        from === i ? 'carry' : '',
        marks.includes(i) ? 'contributes' : '',
        plus?.has(i) ? 'possible' : '',
        inspect === 'route' && q.connected[i] ? 'joined' : '',
        inspect === 'route' && q.missing.includes(i) ? 'missing' : '',
        v === 'x' ? 'void' : '',
      ].join(' ')
      if (el.className !== css) el.className = css
      if (el.disabled !== (v === 'x')) el.disabled = v === 'x'
      const name = describe(g, i) + ' · ' + (Math.floor(i / p.w) + 1) + ',' + ((i % p.w) + 1)
      if (el.getAttribute('aria-label') !== name) el.setAttribute('aria-label', name)
      const tag = issue
        ? '!'
        : from === i
          ? '✥'
          : plus?.has(i)
            ? '+'
            : active && [4, 7, 8].includes(f.kind)
              ? ['↓', '←', '↑', '→'][f.turn]
              : ''
      if (tag !== el.dataset.marker) {
        if (tag) el.dataset.marker = tag
        else if (el.hasAttribute('data-marker')) delete el.dataset.marker
      }
    })
  }
  function render() {
    const g = current(),
      q = g.score,
      p = g.level
    if (g.id !== last) reset()
    const b = g.request
    main.classList.toggle('park-tour', walk)
    if (get('money').textContent !== String(g.total)) get('money').textContent = String(g.total)
    if (walk) {
      paint(
        left,
        button('park-exit-walk', tr('Вернуться к плану', 'Return to layout'), tr('‹ К плану', '‹ Edit')),
      )
      const final = g.solved === parks.length
      const season = g.wins(seasonOf(g.index)) === rules.seasonSize
      const result = final
        ? tr('Все 16 участков открыты!', 'All 16 plots open!')
        : season
          ? seasonName(g.index) + ' · ' + rules.seasonSize + '/' + rules.seasonSize + ' ☀'
          : tr('Парк открыт!', 'Now open!')
      paint(
        right,
        win
          ? `<div id="park-win"><strong>${star(q.stars)}</strong><span>${result}<small>${budget()} · ${q.cost}/${b.budget}　${tr('Рекорд', 'Best')} · ${g.best(g.index, g.brief)}/3</small></span><button id="park-other">${quest(1 - g.brief)}</button><button id="park-next" class="park-primary">${final ? tr('Фестиваль ›', 'Festival ›') : tr('Дальше ›', 'Next ›')}</button></div>`
          : '',
      )
      return
    }
    const done = q.routes && !q.vacant.length
    const head = `<button id="park-book">${seasonIcon(seasonOf(g.index))}<span>${district(g.index)}<small>${seasonName(g.index)} · ${g.index + 1}/${parks.length} ›</small></span></button>`
    const guest = `<button id="park-client"><span>${visitors(g.index, g.brief)}${g.brief ? 'B' : 'A'} ⇄</span><span>${wish(g.index, g.brief)}</span></button>`
    const values = new Map<Mark, string>()
    const progress = (k: Mark, n: number, m: number, gold = false) => {
      values.set(
        k,
        (k === 'route' && !done && q.missing.length === 0 ? '!' : n >= m ? '✓ ' : '') + n + '/' + m,
      )
      return `<button class="park-goal ${gold ? 'extra' : ''}" data-goal="${k}">
     <span>${gold ? '★ ' : ''}${k === 'route' ? route() : label(k)}</span>
     <b></b></button>`
    }
    const goals =
      progress('route', p.exits.length - q.missing.length, p.exits.length) +
      required(b.goals)
        .map(([k, n]) => progress(k, q.marks[k].length, n))
        .join('') +
      required(b.special)
        .map(([k, n]) => progress(k, q.marks[k].length, n, true))
        .join('')
    const check = `<div id="park-goals">${goals}</div>`
    const nav = `<div id="park-nav"><button id="park-back">${goBack()}</button><button id="park-walk">${peek()}</button>${button('park-help', help(), '?')}</div>`
    paint(left, head + guest + check + nav)
    for (const node of get('park-goals').querySelectorAll('button')) {
      const k = node.dataset.goal as Mark
      const value = values.get(k)!,
        b = node.lastElementChild!
      if (b.textContent !== value) b.textContent = value
      node.classList.toggle('met', k === 'route' ? done : value.startsWith('✓'))
      const pressed = String(inspect === k)
      if (node.getAttribute('aria-pressed') !== pressed) node.setAttribute('aria-pressed', pressed)
    }
    const tools = rules.cost.flatMap((cost, i) => {
      if (!i || !unlockedTool(g.index, i)) return []
      return [
        `<button data-brush="${i}" aria-pressed="${brush === i}" aria-label="${feature(i)} · ${cost}">${icon(i)}<span>${feature(i)}</span><b>${cost}</b></button>`,
      ]
    })
    const chosen = selected >= 0 ? g.cell(selected)?.kind : brush
    const swatches = styleColors
      .map(
        (c, i) =>
          `<button data-style="${i}" aria-label="${palette(i)}" title="${palette(i)}" aria-pressed="${style === i}" style="--dye:${c}"></button>`,
      )
      .join('')
    const fun = [11, 0]
      .map(
        (t) =>
          `<button data-brush="${t}" title="${feature(t)}" aria-label="${feature(t)}" aria-pressed="${t === brush}">${icon(t)}</button>`,
      )
      .join('')
    const guide = inspect
      ? `<button id="park-inspect">${inspect === 'route' ? route() : label(inspect)} ×</button>`
      : `<button id="park-drawings">${quest(g.brief)} ›</button>`
    const paletteBar = `<div id="park-palette">${guide}<button id="park-budget" class="${q.efficient ? '' : 'over'}">★ ${q.cost}/${b.budget}</button></div>`
    const tweak = `<div id="park-tweak">${fun}${button('park-turn', tr('Повернуть', 'Rotate'), '⟳', !chosen || chosen === 11)}<div id="park-paints">${swatches}</div></div>`
    const actions = `<div id="park-actions">${button('park-undo', tr('Отменить', 'Undo'), '↶', !g.canUndo)}${button('park-redo', tr('Вернуть', 'Redo'), '↷', !g.canRedo)}
   <button id="park-open" class="${q.ready ? 'park-primary' : ''}">${q.ready ? openPark() + ' ›' : tr('Проверить', 'Check')}</button></div>`
    paint(right, '<div id="park-controls"></div><div id="park-tray"></div><div id="park-edits"></div>')
    paint(get('park-controls'), paletteBar)
    const tray = get('park-tray')
    tray.style.setProperty('--columns', String(Math.min(5, tools.length)))
    paint(tray, tools.join(''))
    paint(get('park-edits'), tweak + actions)
    field(g)
  }
  function setup() {
    reset()
    render()
  }
  function open(title: string, html: string) {
    cancel()
    dialog.innerHTML = `<div class="heading"><h2 id="park-title">${title}</h2><button id="park-close" aria-label="${closeName()}">×</button></div><div class="park-body">${html}</div>`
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
  function atlas(s = seasonOf(current().index)) {
    open(parkTitle(), library(current(), s))
  }
  function fix(k: Mark) {
    const g = current()
    if (k === 'route') return open(route(), routeDetail(g))
    open(label(k), advice(g, k))
  }
  function selectTool(n: number, keep = false) {
    brush = n
    if (!keep || !inspect || inspect === 'route' || !toolsFor[inspect].includes(n)) inspect = null
    selected = from = -1
    turn = 0
    manual = false
    message.hidden = true
    render()
  }
  function choose(i: number) {
    const f = current().cell(i)
    if (!f?.kind) return
    selected = i
    from = i
    style = f.style
    turn = f.turn
    manual = false
    if (brush !== 11) brush = f.kind
    render()
  }
  function edited(i = -1, sound: Sound = 'plant') {
    selected = i
    from = -1
    message.hidden = true
    play(sound)
    commit()
  }
  function move(a: number, b: number) {
    const g = current()
    if (a === b) {
      selected = from = -1
      render()
      return
    }
    if (g.move(a, b)) {
      style = g.cell(b).style
      turn = g.cell(b).turn
      return edited(b, 'store')
    }
    notify(
      tr('Сюда нельзя перенести. Мост ставится только на реку.', 'Cannot move here. Bridges need a river.'),
    )
  }
  function place(i: number) {
    const g = current(),
      t = g.level.terrain[i]
    if (brush === 0) {
      if (g.cell(i).kind && g.edit(i, 0)) edited(-1, 'pick')
      return
    }
    if (from >= 0) return move(from, i)
    if (g.cell(i).kind) return choose(i)
    if (t === 'G' || t === 'S') return notify(instructions(g))
    if (t !== '~' && t !== '.') return notify(describe(g, i))
    if (brush === 11) return notify(tr('Сначала выберите предмет.', 'Select an object first.'))
    const { kind, turn: d } = placement(g, i)
    if (!g.edit(i, kind, d, style))
      return notify(
        t === '~'
          ? tr('Через реку нужен мост.', 'Use a bridge over the river.')
          : tr('Мост ставится на воду.', 'Bridges need water.'),
      )
    turn = d
    edited(i, kind === 8 || kind === 9 ? 'water' : kind === 1 ? 'store' : 'plant')
  }
  function cancel() {
    if (drag && board.hasPointerCapture(drag.pointer)) board.releasePointerCapture(drag.pointer)
    drag = null
    board.querySelectorAll('.preview').forEach((el) => el.classList.remove('preview'))
  }
  function pointerCell(e: PointerEvent) {
    const rect = board.getBoundingClientRect(),
      p = current().level
    const x = Math.floor(((e.clientX - rect.x) * p.w) / rect.width),
      y = Math.floor(((e.clientY - rect.y) * p.h) / rect.height)
    return x < 0 || x >= p.w || y < 0 || y >= p.h ? -1 : y * p.w + x
  }
  function paintable(g: SeasonPark, i: number) {
    if (brush === 0) return !!g.cell(i).kind
    const terrain = g.level.terrain[i]
    return !g.cell(i).kind && (terrain === '.' || (brush === 1 && terrain === '~'))
  }
  function extend(i: number) {
    if (!drag || i < 0 || drag.end === i) return
    const g = current(),
      w = g.level.w
    if (drag.moving) {
      pos(drag.end)?.classList.remove('preview')
      pos(i)?.classList.add('preview')
    } else {
      let cur = drag.end
      while (cur !== i) {
        const x = (i % w) - (cur % w)
        const y = Math.floor(i / w) - Math.floor(cur / w)
        cur += Math.abs(x) >= Math.abs(y) ? Math.sign(x) : Math.sign(y) * w
        if (drag.indices.includes(cur)) continue
        if (paintable(g, cur)) {
          drag.indices.push(cur)
          pos(cur)?.classList.add('preview')
        }
      }
    }
    drag.end = i
  }
  board.onpointerdown = (e) => {
    if (blocked() || walk || !e.isPrimary || e.button !== 0) return
    const i = pointerCell(e)
    if (i < 0 || current().level.terrain[i] === 'x') return
    const f = current().cell(i)
    const moving = brush !== 0 && !!f.kind && (brush !== 1 || !isRoad(f.kind) || from === i)
    const add = paintable(current(), i)
    drag = { pointer: e.pointerId, start: i, end: i, moving, indices: add ? [i] : [] }
    board.setPointerCapture(e.pointerId)
    pos(i)?.classList.add('preview')
  }
  board.onpointermove = (e) => {
    if (drag?.pointer === e.pointerId) extend(pointerCell(e))
  }
  board.onpointercancel = cancel
  board.onlostpointercapture = (e) => {
    if (drag?.pointer === e.pointerId) cancel()
  }
  board.onpointerup = (e) => {
    if (!drag || drag.pointer !== e.pointerId) return
    const i = pointerCell(e)
    extend(i)
    const { start, moving, indices } = drag
    cancel()
    if (i < 0 || blocked() || walk) return
    if (start === i) return place(i)
    if (moving) return move(start, i)
    if (from >= 0) return move(from, i)
    if (brush === 11 || !indices.length) return
    if (brush === 0 || brush === 1 || brush === 2 || brush === 3 || brush === 6) {
      if (current().stroke(indices, brush, brush ? turn : 0, brush ? style : 0))
        edited(brush ? indices.at(-1)! : -1, brush ? 'store' : 'pick')
    } else place(i)
  }
  function rotate() {
    if (selected >= 0 && current().rotate(selected)) {
      turn = current().cell(selected).turn
      edited(selected, 'tap')
    } else {
      turn = (turn + 1) % 4
      manual = true
      if (inspect) render()
      notify(tr('Направление · ', 'Facing · ') + ['↓', '←', '↑', '→'][turn])
    }
  }
  function tour(value: boolean, award = false) {
    close()
    cancel()
    walk = value
    win = award
    inspect = null
    selected = from = -1
    message.hidden = true
    commit()
  }
  function visit(i: number, b = 0) {
    if (current().select(i, b)) {
      close()
      reset()
      play('upgrade')
      commit()
    }
  }
  root.onclick = (e) => {
    const el = (e.target as Element).closest('button')
    if (!el || el.disabled || (!dialog.open && blocked())) return
    const g = current(),
      { id, dataset: d } = el
    if (d.cell !== undefined) {
      if (e.detail === 0 && !walk) place(+d.cell)
      return
    }
    if (d.season !== undefined) return atlas(+d.season)
    if (d.plot !== undefined) return visit(+d.plot, Number(d.brief))
    if (d.goal !== undefined) {
      if (inspect === d.goal) {
        inspect = null
        render()
        return
      }
      return fix(d.goal as Mark)
    }
    if (id === 'park-client' || id === 'park-drawings' || id === 'park-drafts' || id === 'park-more')
      return open(menu(), drafts(g))
    if (id === 'park-book') return atlas()
    if (id === 'park-help') return open(help(), guide())
    if (id === 'park-budget') return open(budget(), summary(g))
    if (id === 'park-clear')
      return open(
        clear() + '?',
        `<p>${tr('Рекорд и второй проект останутся. Рабочий план можно вернуть отменой.', 'Your best and other design stay safe. Undo to bring back this layout.')}</p><button id="park-reset">${clear()}</button>`,
      )
    close()
    if (id === 'park-back' || d.leave !== undefined) return leave()
    if (id === 'park-festival') return celebrate()
    if (id === 'park-walk') return tour(true)
    if (id === 'park-exit-walk') return tour(false)
    if (id === 'park-next') return g.next() === -1 ? atlas() : visit(g.next())
    if (id === 'park-other') return visit(g.index, 1 - g.brief)
    if (id === 'park-open') {
      if (g.open()) {
        play('star')
        return tour(true, true)
      }
      const k = required(g.request.goals).find(([key, n]) => g.score.marks[key].length < n)
      if (g.score.routes && !g.score.vacant.length && k) return fix(k[0])
      inspect = 'route'
      render()
      notify(instructions(g))
      return
    }
    if (d.brush !== undefined) return selectTool(+d.brush, true)
    if (id === 'park-inspect') {
      message.hidden = true
      inspect = null
      render()
      return
    }
    if (d.highlight !== undefined) {
      inspect = d.highlight as Mark
      from = selected = -1
      brush = inspect === 'route' ? 1 : (toolsFor[inspect].find((k) => unlockedTool(g.index, k)) ?? 1)
      manual = false
      turn = 0
      render()
      const info =
        inspect === 'route'
          ? instructions(g)
          : board.querySelector('.possible')
            ? tr('Знак «+» показывает, где этот предмет поможет.', 'A plus shows where this item helps.')
            : tr('Попробуйте другой предмет, цвет или поворот.', 'Try another item, colour or angle.')
      notify(info)
      return
    }
    if (d.style !== undefined) {
      style = +d.style
      if (selected >= 0 && g.cell(selected).kind) {
        const f = g.cell(selected)
        if (g.edit(selected, f.kind, f.turn, style)) return edited(selected, 'tap')
      }
      render()
      return
    }
    if (id === 'park-turn') return rotate()
    if (
      (id === 'park-undo' && g.undo()) ||
      (id === 'park-redo' && g.redo()) ||
      (id === 'park-reset' && g.restart()) ||
      (id === 'park-copy' && g.copy()) ||
      (id === 'park-restore' && g.recall())
    )
      edited(-1, 'tap')
  }
  function key(e: KeyboardEvent) {
    if (blocked() || e.altKey) return
    if (walk) {
      if (e.key === 'Escape') tour(false)
      return
    }
    if (e.key === 'Escape') {
      if (from >= 0 || inspect) selectTool(brush)
      else atlas()
      return
    }
    const g = current(),
      s = e.key.toLowerCase(),
      el = e.target as HTMLElement
    if (e.ctrlKey || e.metaKey) {
      if (s === 'z' || s === 'y') {
        e.preventDefault()
        get(s === 'y' || e.shiftKey ? 'park-redo' : 'park-undo')?.click()
      }
      return
    }
    const d = ['ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight'].indexOf(e.key)
    const i = el.dataset?.cell == null ? -1 : Number(el.dataset.cell)
    if (d !== -1) {
      e.preventDefault()
      const next = i < 0 ? g.level.entry : adjacent(g.level, i, d)
      pos(next)?.focus()
    }
    if (e.repeat) return
    if (s === 'r') get('park-turn')?.click()
    if (s === 'delete' && i >= 0 && g.cell(i).kind && g.edit(i, 0)) edited(-1, 'pick')
  }
  return { setup, render, notify, key, walking: () => walk, paused: () => dialog.open }
}
