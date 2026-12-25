import type { Profile } from './profile'
import type { CounterQueue } from './counter'
import { type Ticket, readyToGive } from './shifts'
import { balance } from './shop'
import type { Supply } from './packaging'
import { rack, sampleArt, supplyButton, toolButton } from './rack'
import { bouquetArt, bowName, paperName } from './bouquet-art'
import { orderTask, stationTask, type Task } from './service'
import { bouquetFlowers, orderArt } from './counter-flowers'
import { flowerFor, get } from './ui'
import { tr } from './i18n'
import { selectedTool, toolHint, toolLabels, isCharm, type ToolPick } from './florist-tools'
import { localName } from './campaign'
import { toolArt } from './tool-art'
import { draggable, holdToPlace } from './drag'
import './trays.css'

const reverse = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M16 5 3 17l13 11v-7c11-1 16 5 14 14 11-11 5-23-14-23Z" fill="#91431f"/></svg>`

export function trays(
  current: () => Profile,
  queue: CounterQueue,
  run: (task: Task) => void,
  change: () => void,
  updateSelection: () => void,
  sound: () => void,
  notify: (text: string) => void,
  fly: (from: HTMLElement, to: HTMLElement, art: string) => void,
) {
  let selected = -1
  let owner: Profile['shift'] | undefined
  let day = -1
  const worktop = get('worktop')
  const ticketAt = (lane: number) => queue.visits.find((v) => v.lane === lane)?.ticket
  const card = (t: Ticket) => get('ticket-' + current().shift.state.tickets.indexOf(t))
  const pot = (i: number) => get('pot-' + i)
  const taskFor = (t: Ticket) => orderTask(current(), t, selected)
  const equipment = rack(
    current,
    queue,
    selectSupply,
    applyTool,
    applySupply,
    (bed) => run({ kind: 'cut', bed }),
    notify,
  )
  const cancelDrag: Array<() => void> = []
  const tools = [0, 1].map((lane) => {
    const pad = get('pad-' + lane) as HTMLButtonElement
    const label = document.createElement('span')
    label.className = 'tray-label'
    const count = document.createElement('span')
    count.className = 'tray-count'
    pad.append(label, count)
    const buttons = document.createElement('div')
    buttons.className = 'tray-tools'
    buttons.dataset.lane = String(lane)
    worktop.append(buttons)
    const undo = document.createElement('button')
    undo.id = 'undo-' + lane
    undo.className = 'undo'
    undo.innerHTML = reverse
    buttons.append(undo)
    undo.onclick = () => {
      const t = ticketAt(lane),
        { game, shift } = current()
      const i = t?.arrangement?.order.at(-1)
      if (!t || i === undefined || !shift.undo(game, t)) return
      fly(pad, pot(i), orderArt(shift.outlet)[i])
      selected = -1
      queue.held = undefined
      queue.tool = undefined
      sound()
      change()
    }
    pad.onclick = () => {
      const t = ticketAt(lane)
      if (!t || !current().shift.arrived(current().game, t)) return
      if (queue.tool !== undefined) {
        const slot = queue.tool
        selectSupply()
        return applyTool(t, slot)
      }
      const item = queue.held
      if (item && item !== 'scissors') {
        queue.held = undefined
        applySupply(t, item, true)
        updateSelection()
      } else run(taskFor(t))
    }
    holdToPlace(pad, () => {
      const t = ticketAt(lane),
        i = selected
      if (!t || i < 0 || t.need[i] - t.packed[i] < 2 || !current().shift.canPlace(current().game, t, i))
        return
      return () => {
        const { game, shift } = current()
        if (
          game.paused ||
          worktop.hidden ||
          selected !== i ||
          t !== ticketAt(lane) ||
          !shift.canPlace(game, t, i)
        )
          return false
        place(t, i)
        return selected === i
      }
    })
    cancelDrag.push(
      draggable(pad, () => {
        const t = ticketAt(lane)
        if (!t || !readyToGive(t)) return
        return {
          icon: bouquetArt(t, bouquetFlowers(current().shift.outlet)),
          target: '.ticket, #register',
          pickup: () => {
            selectSupply()
            worktop.dataset.carry = String(lane)
          },
          release: () => {
            delete worktop.dataset.carry
          },
          drop: (el) => {
            if (!el || worktop.hidden || current().game.paused || ticketAt(lane) !== t) return
            if (el === card(t) || el.id === 'register') run({ kind: 'give', ticket: t })
            else notify(tr('Этот букет для другого гостя', 'This bouquet belongs to the other guest'))
          },
        }
      }),
    )
    return { pad, undo, label, count }
  })

  function selectSupply(item?: Supply | 'scissors' | ToolPick) {
    selected = -1
    const tool = typeof item === 'number' || (typeof item === 'string' && item !== 'scissors')
    queue.tool = tool ? item : undefined
    queue.held = tool ? undefined : item
    updateSelection()
  }
  function applyTool(t: Ticket, pick: ToolPick) {
    const { game, shift } = current()
    const action = selectedTool(game, pick)
    const lane = queue.visits.find((v) => v.ticket === t)?.lane
    if (!action || lane === undefined || game.paused || worktop.hidden) return
    const before = t.packed.slice()
    if (!shift.useTool(game, t, pick)) {
      if (!isCharm(action)) return notify(toolHint(action))
      if (t.arrangement?.charm) return notify(tr('Украшение уже на букете', 'Already decorated'))
      if (!t.arrangement?.paper) return notify(tr('Сначала заверните букет', 'Wrap the bouquet first'))
      return showCharm(t, true)
    }
    const pad = tools[lane].pad
    const source = toolButton(pick)
    if (t.packed.some((n, i) => n !== before[i])) {
      t.packed.forEach((n, i) => {
        if (n > before[i]) fly(pot(i), pad, orderArt(shift.outlet)[i])
      })
    } else fly(source, pad, toolArt(action))
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      pad.animate([{ backgroundColor: '#fff9ad99' }, { backgroundColor: 'transparent' }], {
        duration: balance.counter.toolSeconds * 1000,
      })
    if (isCharm(action)) notify(localName(toolLabels[action]) + tr(' · На букете', ' · Attached'))
    selected = -1
    sound()
    change()
  }
  function applySupply(t: Ticket, item: Supply, tapped = false) {
    const { game, shift } = current()
    if (game.paused || !shift.state.tickets.includes(t) || !shift.arrived(game, t)) return
    const { kind } = taskFor(t)
    if (kind === 'charm') return showCharm(t)
    if (kind !== 'fold' && kind !== 'tie') {
      notify(
        kind === 'wrap'
          ? tr('Подождите, бумага складывается', 'Wait for the paper to fold')
          : kind === 'give'
            ? tr('Букет уже готов', 'The bouquet is ready')
            : tr('Сначала соберите цветы на подносе', 'Arrange the flowers first'),
      )
      return
    }
    const ok = item.phase === 'fold' ? shift.wrap(game, t, item.color) : shift.tie(game, t, item.color)
    if (!ok) {
      showColor(t, kind)
      return
    }
    const lane = queue.visits.find((v) => v.ticket === t)?.lane
    if (tapped && lane !== undefined) fly(supplyButton(item), tools[lane].pad, sampleArt(item))
    selected = -1
    queue.held = undefined
    sound()
    change()
  }

  function place(t: Ticket, i: number) {
    const { game, shift } = current()
    const lane = queue.visits.find((v) => v.ticket === t)?.lane
    if (lane === undefined || !shift.place(game, t, i)) {
      notify(tr('Этот цветок здесь не нужен', 'This tray needs another flower'))
      return
    }
    queue.held = undefined
    queue.tool = undefined
    fly(pot(i), worktop.hidden ? card(t) : tools[lane].pad, orderArt(shift.outlet)[i])
    selected = shift.canPlace(game, t, i) ? i : -1
    sound()
    change()
  }
  current().game.beds.forEach((_, i) =>
    cancelDrag.push(
      draggable(pot(i), () => {
        const p = current()
        if (p.game.paused || pot(i).dataset.action !== 'select') return
        const shift = p.shift
        return {
          icon: orderArt(shift.outlet)[i],
          pickup: () => {
            if (queue.held || queue.tool !== undefined) selectSupply()
          },
          target: '.pad, .tray-tools, .ticket',
          drop: (el) => {
            if (!el || shift !== current().shift || p.game.paused) return
            const t = el.matches('.ticket')
              ? shift.state.tickets.find((t) => card(t) === el)
              : ticketAt(Number(el.dataset.lane ?? el.id.slice(-1)))
            if (t) place(t, i)
          },
        }
      }),
    ),
  )

  function showColor(t: Ticket, phase: 'fold' | 'tie') {
    if (worktop.hidden) get('camera').click()
    const item: Supply =
      phase === 'fold' ? { phase, color: t.design.paper } : { phase, color: t.design.ribbon }
    const target = supplyButton(item)
    const name = phase === 'fold' ? paperName(t.design.paper) : bowName(t.design.ribbon)
    card(t).querySelector<HTMLElement>('.order-hint')!.textContent = name
    equipment.highlight(t, item)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      target.animate([{ scale: 1 }, { scale: 1.22 }, { scale: 1 }], { duration: balance.shifts.flightMs })
  }
  function showCharm(t: Ticket, wrong = false) {
    if (worktop.hidden) get('camera').click()
    const sample = card(t).querySelector<HTMLElement>('.charm-request')
    if (!sample || !t.design.charm) return
    notify(
      wrong
        ? tr('Нужно другое украшение. Сверьтесь с образцом', 'Try again. Match the decoration in the bubble')
        : tr(
            'Выберите украшение по образцу и перенесите на букет',
            'Match the sample and drag the decoration onto the bouquet',
          ),
    )
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      sample
        .querySelector('svg')
        ?.animate(
          [{ transform: 'none' }, { transform: 'translateY(-18%) rotate(-12deg)' }, { transform: 'none' }],
          { duration: balance.shifts.flightMs },
        )
  }
  function action(task: Task) {
    switch (task.kind) {
      case 'select':
        queue.held = undefined
        queue.tool = undefined
        selected = selected === task.bed ? -1 : task.bed
        updateSelection()
        return
      case 'place':
        return place(task.ticket, task.bed)
      case 'wrong':
        notify(tr('Этот цветок здесь не нужен', 'This tray needs another flower'))
        return
      case 'choose':
        notify(tr('Выберите цветок внизу и нажмите на поднос', 'Pick a flower below, then tap the tray'))
        return
      case 'charm':
        return showCharm(task.ticket)
      case 'fold':
      case 'tie':
        showColor(task.ticket, task.kind)
    }
  }

  function prepare(p: Profile, watering: boolean) {
    const reset = owner !== p.shift || day !== p.shift.state.day || watering || p.game.paused
    if (reset || (selected >= 0 && stationTask(p, selected).kind !== 'select')) selected = -1
    if (reset || worktop.hidden) equipment.reset()
    if (reset) cancelDrag.forEach((cancel) => cancel())
    owner = p.shift
    day = p.shift.state.day
    return selected
  }
  function position() {
    const { shift, game } = current()
    equipment.update()
    for (const [lane, { pad, undo, label, count }] of tools.entries()) {
      const t = ticketAt(lane)
      pad.hidden = !t || !shift.arrived(game, t)
      if (t) {
        card(t).classList.toggle('approaching', pad.hidden)
        card(t).classList.toggle('right-seat', lane === 1)
      }
      if (!t || pad.hidden) {
        undo.hidden = true
        continue
      }
      const ticket = card(t) as HTMLButtonElement
      const action = ticket.dataset.action!
      const tool = queue.tool === undefined ? undefined : selectedTool(game, queue.tool)
      const target =
        tool && isCharm(tool)
          ? !!t.arrangement?.paper && !t.arrangement.charm
          : queue.tool !== undefined && shift.canUseTool(game, t, queue.tool)
      pad.classList.toggle('tool-target', target)
      pad.disabled = ticket.disabled && !tool
      const name = ticket.getAttribute('aria-label')!
      if (pad.getAttribute('aria-label') !== name) pad.setAttribute('aria-label', name)
      if (pad.dataset.action !== action) pad.dataset.action = action
      if (action === 'wrap') pad.style.setProperty('--wrap', ticket.style.getPropertyValue('--wrap'))
      const amount = t.arrangement?.order.length ?? 0
      const total = t.need.reduce((a, b) => a + b, 0)
      const progress = amount && amount < total ? amount + '/' + total : ''
      if (count.textContent !== progress) count.textContent = progress
      const last = t.arrangement?.order.at(-1)
      undo.hidden = t.arrangement?.finish !== 'loose' || last === undefined
      if (!undo.hidden) {
        const hint = tr('Вернуть', 'Return') + ' · ' + flowerFor(last!, shift.outlet)
        if (undo.title !== hint) {
          undo.title = hint
          undo.setAttribute('aria-label', hint)
        }
      }
      // A chosen tool or missing pin can be named on the tray. Material
      // instructions stay on the order card.
      const text =
        tool && target
          ? localName(toolLabels[tool])
          : action === 'charm' && t.design.charm
            ? localName(toolLabels[t.design.charm])
            : ''
      if (label.textContent !== text) label.textContent = text
    }
  }
  function hint(t: Ticket, task: Task) {
    const lane = queue.visits.find((v) => v.ticket === t)?.lane
    if (lane === undefined) return null
    if (task.kind === 'give') return card(t)
    if (task.kind === 'charm') {
      if (worktop.hidden) return get('camera')
      return typeof queue.tool === 'string' ? tools[lane].pad : get('charms')
    }
    if (task.kind === 'cut' && !worktop.hidden) return get('scissors')
    if (task.kind === 'choose' || task.kind === 'wrong') {
      const i = t.need.findIndex((_, i) => current().shift.canPlace(current().game, t, i))
      return i < 0 ? null : pot(i)
    }
    if (task.kind === 'tie' || task.kind === 'fold') {
      if (worktop.hidden) return get('camera')
      const color = task.kind === 'tie' ? t.design.ribbon : t.design.paper
      const held = queue.held
      return held && held !== 'scissors' && held.color === color ? tools[lane].pad : get('rack-' + color)
    }
    if (task.kind === 'place') return worktop.hidden ? card(t) : tools[lane].pad
    return 'bed' in task ? pot(task.bed) : null
  }
  return { prepare, position, action, hint, taskFor }
}
