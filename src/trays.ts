import type { Profile } from './profile'
import type { CounterQueue } from './counter'
import type { Ticket } from './shifts'
import {
  canPlace,
  canUseTool,
  compatible,
  discard,
  matches,
  place,
  previewTicket,
  tie,
  undo,
  useTool,
  wrap,
  type Tray,
} from './free-trays'
import { balance } from './shop'
import { isRibbon, type Supply } from './packaging'
import { rack, sampleArt, supplyButton, toolButton } from './rack'
import { bouquetArt, bowName, paperName } from './bouquet-art'
import { stationTask, type Task } from './service'
import { bouquetFlowers, orderArt } from './counter-flowers'
import { flowerFor, get } from './ui'
import { tr } from './i18n'
import { selectedTool, toolHint, toolLabels, isCharm, type ToolPick } from './florist-tools'
import { localName } from './campaign'
import { toolArt } from './tool-art'
import { lock } from './service-art'
import { draggable, holdToPlace } from './drag'
import './trays.css'

const reverse =
  '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M16 5 3 17l13 11v-7c11-1 16 5 14 14 11-11 5-23-14-23Z" fill="#91431f"/></svg>'
const bin =
  '<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="#d64c32" stroke="#923825" stroke-width="2" d="M8 13h24l-2 19q0 4-4 4H14q-4 0-4-4Z"/><path stroke="#ffdab3" stroke-width="3" stroke-linecap="round" d="m16 18 1 12m7-12-1 12"/><path fill="#ff8457" stroke="#923825" stroke-width="2" stroke-linejoin="round" d="M5 13V9h9l2-4h8l2 4h9v4Z"/></svg>'

const tied = (tray: Tray) => !!tray.arrangement && isRibbon(tray.arrangement.finish)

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
  let active = 0
  let owner: Profile['shift'] | undefined
  let day = -1
  const worktop = get('worktop')
  const trayAt = (index: number): Tray | undefined => current().shift.state.trays[index]
  const indexOf = (tray: Tray) => current().shift.state.trays.indexOf(tray)
  const card = (t: Ticket) => get('ticket-' + current().shift.state.tickets.indexOf(t))
  const pot = (i: number) => get('pot-' + i)
  const arrived = (t: Ticket) => current().shift.arrived(current().game, t)
  const previewFor = (tray: Tray) => previewTicket(tray, current().shift.state.tickets.filter(arrived))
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
  const tools = [0, 1].map((index) => {
    const pad = get('pad-' + index) as HTMLButtonElement
    const label = document.createElement('span')
    label.className = 'tray-label'
    const count = document.createElement('span')
    count.className = 'tray-count'
    const padlock = document.createElement('span')
    padlock.className = 'tray-lock'
    padlock.innerHTML = lock
    pad.append(label, count, padlock)
    const buttons = document.createElement('div')
    buttons.className = 'tray-tools'
    buttons.dataset.lane = String(index)
    worktop.append(buttons)
    const button = (name: string, icon: string) => {
      const b = document.createElement('button')
      b.id = name + '-' + index
      b.className = name
      b.innerHTML = icon
      b.hidden = true
      buttons.append(b)
      return b
    }
    const back = button('undo', reverse)
    const trash = button('discard', bin)
    back.onclick = () => {
      const tray = trayAt(index)
      const i = tray?.arrangement?.order.at(-1)
      if (!tray || i === undefined || !undo(current(), tray)) return
      fly(pad, pot(i), orderArt(current().shift.outlet)[i])
      changed(index)
    }
    trash.onclick = () => {
      const tray = trayAt(index)
      if (!tray || !discard(current(), tray)) return
      changed(index)
      notify(tr('Букет выброшен', 'Bouquet discarded'))
    }
    pad.onclick = () => {
      if (current().game.paused || worktop.hidden) return
      const tray = trayAt(index)
      if (!tray) {
        get('improve').click()
        get('upgrade-tray')?.scrollIntoView({ block: 'nearest' })
        return
      }
      active = index
      if (queue.tool !== undefined) {
        const pick = queue.tool
        selectSupply()
        return applyTool(tray, pick)
      }
      const item = queue.held
      if (item && item !== 'scissors') {
        selectSupply()
        return applySupply(tray, item, true)
      }
      if (selected >= 0) return add(tray, selected)
      updateSelection()
      const request = previewFor(tray)
      if (request && matches(tray, request))
        notify(tr('Нажмите на покупателя, чтобы отдать букет', 'Tap a guest to serve the bouquet'))
      else if (tray.arrangement && !request) mismatch()
      else if (tied(tray)) notify(tr('Добавьте украшение по образцу', 'Add the requested decoration'))
      else if (tray.arrangement?.paper) notify(tr('Выберите бант', 'Pick a bow'))
      else
        notify(
          tr('Выберите цветы или бумагу и нажмите на поднос', 'Pick flowers or paper, then tap the tray'),
        )
    }
    holdToPlace(pad, () => {
      const tray = trayAt(index)
      const i = selected
      if (!tray || i < 0 || !canPlace(current(), tray, i)) return
      return () => {
        if (worktop.hidden || selected !== i || tray !== trayAt(index) || !canPlace(current(), tray, i))
          return false
        add(tray, i)
        return selected === i
      }
    })
    cancelDrag.push(
      draggable(pad, () => {
        const tray = trayAt(index)
        if (!tray || !tied(tray)) return
        return {
          icon: bouquetArt(tray, bouquetFlowers(current().shift.outlet), 'tray'),
          target: '.ticket, #register',
          pickup: () => {
            active = index
            selectSupply()
            worktop.dataset.carry = String(index)
          },
          release: () => {
            delete worktop.dataset.carry
          },
          drop: (el) => {
            if (!el || worktop.hidden || current().game.paused || trayAt(index) !== tray) return
            const t =
              el.id === 'register'
                ? previewFor(tray)
                : current().shift.state.tickets.find((t) => card(t) === el)
            if (t && arrived(t) && matches(tray, t)) run({ kind: 'give', ticket: t, tray })
            else {
              if (t && arrived(t) && tied(tray)) {
                current().shift.mistake(current().game)
                change()
              }
              mismatch(t)
            }
          },
        }
      }),
    )
    return { pad, back, trash, label, count, padlock }
  })

  function selectSupply(item?: Supply | 'scissors' | ToolPick) {
    selected = -1
    const tool = typeof item === 'number' || (typeof item === 'string' && item !== 'scissors')
    queue.tool = tool ? item : undefined
    queue.held = tool ? undefined : item
    updateSelection()
  }

  function changed(index: number, keep = -1) {
    active = index
    selected = keep
    queue.tool = undefined
    queue.held = undefined
    sound()
    change()
  }

  function mismatch(t?: Ticket) {
    if (!t)
      return notify(
        tr(
          'Такого заказа пока нет. Оставьте букет или выбросьте его',
          'No matching order yet. Keep or discard this bouquet',
        ),
      )
    const tray = trayAt(active)
    const charm = tray?.arrangement?.charm
    if (t.design.charm && tray && tied(tray) && charm !== t.design.charm) {
      notify(
        charm
          ? tr('Не то украшение. Снять его уже нельзя', 'Wrong decoration. It cannot be removed')
          : tr('Добавьте украшение', 'Add a decoration') + ' · ' + localName(toolLabels[t.design.charm]),
      )
    } else {
      notify(
        tr('Заказ не совпадает. Сверьте цветы и упаковку', 'Wrong bouquet. Check the flowers and wrapping'),
      )
    }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      card(t)
        .querySelector('.slip')
        ?.animate(
          [
            { transform: 'none' },
            { transform: 'translateX(-7%)' },
            { transform: 'translateX(7%)' },
            { transform: 'none' },
          ],
          { duration: balance.shifts.flightMs },
        )
  }

  function applyTool(tray: Tray, pick: ToolPick) {
    const p = current()
    const action = selectedTool(p.game, pick)
    const index = indexOf(tray)
    if (!action || index < 0 || p.game.paused || worktop.hidden) return
    const before = tray.packed.slice()
    const errors = p.shift.state.run?.errors
    if (!useTool(p, tray, pick)) {
      if (errors !== p.shift.state.run?.errors) return wrong()
      if (!isCharm(action)) return notify(toolHint(action))
      return notify(
        tray.arrangement?.charm
          ? tr('Украшение уже на букете', 'Already decorated')
          : tr('Сначала заверните букет', 'Wrap the bouquet first'),
      )
    }
    const pad = tools[index].pad
    const source = toolButton(pick)
    if (tray.packed.some((n, i) => n !== before[i])) {
      tray.packed.forEach((n, i) => {
        if (n > before[i]) fly(pot(i), pad, orderArt(p.shift.outlet)[i])
      })
    } else fly(source, pad, toolArt(action))
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      pad.animate([{ backgroundColor: '#fff9ad99' }, { backgroundColor: 'transparent' }], {
        duration: balance.counter.toolSeconds * 1000,
      })
    changed(index)
  }

  function applySupply(tray: Tray, item: Supply, tapped = false) {
    const p = current()
    const index = indexOf(tray)
    if (index < 0 || p.game.paused || worktop.hidden) return
    const errors = p.shift.state.run?.errors
    const ok = item.phase === 'fold' ? wrap(p, tray, item.color) : tie(p, tray, item.color)
    if (!ok) {
      if (errors !== p.shift.state.run?.errors) return wrong()
      if (tray.wrapping) return notify(tr('Дождитесь упаковки', 'Wait for the paper to fold'))
      if (tied(tray)) return notify(tr('Букет уже готов', 'The bouquet is ready'))
      if (tray.arrangement?.paper) return notify(tr('Выберите бант', 'Pick a bow'))
      if (item.phase === 'tie') return notify(tr('Сначала заверните букет', 'Wrap the bouquet first'))
      return notify(tr('Сначала положите цветы на поднос', 'Place flowers on the tray first'))
    }
    if (tapped) fly(supplyButton(item), tools[index].pad, sampleArt(item))
    changed(index)
  }

  function wrong() {
    selectSupply()
    change()
    notify(tr('Промах. Сверьте букет с образцом', 'Mistake. Check the sample bouquet'))
  }
  function add(tray: Tray, i: number) {
    const p = current()
    const index = indexOf(tray)
    const errors = p.shift.state.run?.errors
    if (index < 0 || !place(p, tray, i)) {
      if (errors !== p.shift.state.run?.errors) return wrong()
      notify(tr('На этот поднос больше нельзя добавить цветы', 'No more flowers can be added to this tray'))
      return
    }
    fly(pot(i), tools[index].pad, orderArt(p.shift.outlet)[i])
    const repeat = p.shift.state.tickets.some(
      (t) => arrived(t) && compatible(tray, t) && t.need[i] > tray.packed[i],
    )
    changed(index, repeat && canPlace(p, tray, i) ? i : -1)
  }

  current().game.beds.forEach((_, i) =>
    cancelDrag.push(
      draggable(pot(i), () => {
        const p = current()
        if (p.game.paused || pot(i).dataset.action !== 'select') return
        const shift = p.shift
        return {
          icon: orderArt(shift.outlet)[i],
          pickup: () => selectSupply(),
          target: '.pad, .tray-tools',
          drop: (el) => {
            if (!el || worktop.hidden || shift !== current().shift || p.game.paused) return
            const tray = trayAt(Number(el.dataset.lane))
            if (tray) add(tray, i)
          },
        }
      }),
    ),
  )

  // Several orders can have a common first stem. A hint on a card is
  // a preview, never a reservation. Only a complete match enables service.
  function request(ticket: Ticket): { task: Task; tray?: Tray } {
    const { trays } = current().shift.state
    const chosen = trays[active]
    const ready = chosen && matches(chosen, ticket) ? chosen : trays.find((tray) => matches(tray, ticket))
    if (ready) return { task: { kind: 'give', ticket, tray: ready }, tray: ready }
    const partial = (tray: Tray) => tray.arrangement && compatible(tray, ticket)
    const tray = chosen && partial(chosen) ? chosen : trays.find(partial)
    const kind =
      !tray || !ticket.need.every((n, i) => tray.packed[i] === n)
        ? 'choose'
        : !tray.arrangement?.paper
          ? 'fold'
          : tray.wrapping
            ? 'wrap'
            : tied(tray)
              ? 'charm'
              : 'tie'
    return { task: { kind, ticket }, tray }
  }

  function action(task: Task) {
    if (task.kind === 'select') {
      queue.held = undefined
      queue.tool = undefined
      selected = selected === task.bed ? -1 : task.bed
      updateSelection()
      return
    }
    if (!('ticket' in task) || !arrived(task.ticket)) return
    const t = task.ticket
    const { tray } = request(t)
    if (!tray && current().shift.state.trays.some(tied)) {
      current().shift.mistake(current().game)
      change()
      return mismatch(t)
    }
    if (task.kind === 'tie' || task.kind === 'fold') {
      const item: Supply =
        task.kind === 'fold'
          ? { phase: 'fold', color: t.design.paper }
          : { phase: 'tie', color: t.design.ribbon }
      equipment.highlight(t, item)
      notify(task.kind === 'fold' ? paperName(t.design.paper) : bowName(t.design.ribbon))
      return
    }
    if (task.kind === 'charm' && t.design.charm)
      return notify(
        tr('Добавьте украшение', 'Add a decoration') + ' · ' + localName(toolLabels[t.design.charm]),
      )
    if (task.kind === 'wrap') return notify(tr('Дождитесь упаковки', 'Wait for the paper to fold'))
    if (trayAt(active)?.arrangement && !tray) return mismatch(t)
    const needed = t.need.map((n, i) => n - (tray?.packed[i] ?? 0))
    notify(
      needed.flatMap((n, i) => (n ? [flowerFor(i, current().shift.outlet) + ' × ' + n] : [])).join(' · '),
    )
  }

  function prepare(p: Profile, watering: boolean) {
    const changed = owner !== p.shift || day !== p.shift.state.day
    if (changed || !trayAt(active)) active = 0
    const reset = changed || watering || p.game.paused
    if (reset || (selected >= 0 && stationTask(p, selected).kind !== 'select')) selected = -1
    if (reset || worktop.hidden) equipment.reset()
    if (reset) cancelDrag.forEach((cancel) => cancel())
    owner = p.shift
    day = p.shift.state.day
    return selected
  }

  function trayAction(tray?: Tray, request?: Ticket) {
    if (!tray) return 'unlock'
    if (selected >= 0 && canPlace(current(), tray, selected)) return 'place'
    if (!tray.arrangement) return 'choose'
    if (!tray.arrangement.paper) return 'fold'
    if (tray.wrapping) return 'wrap'
    if (!tied(tray)) return 'tie'
    return request?.design.charm && !tray.arrangement.charm ? 'charm' : 'give'
  }

  function position() {
    const p = current()
    const { shift, game } = p
    equipment.update()
    const tool = queue.tool === undefined ? undefined : selectedTool(game, queue.tool)
    for (const [index, { pad, back, trash, label, count, padlock }] of tools.entries()) {
      const tray = trayAt(index)
      const arrangement = tray?.arrangement
      const amount = arrangement?.order.length ?? 0
      const onDuty = !shift.done && !shift.preparing
      const target = !!tray && queue.tool !== undefined && canUseTool(p, tray, queue.tool)
      const request = tray && amount ? previewFor(tray) : undefined
      const unmatched = !!amount && !request
      const action = trayAction(tray, request)
      pad.hidden = !onDuty
      pad.disabled = action === 'wrap' && !target
      padlock.hidden = !!tray
      pad.classList.toggle('locked', !tray)
      pad.classList.toggle('tool-target', target)
      pad.classList.toggle('unmatched', unmatched)
      const pressed = String(shift.state.trays.length > 1 && active === index)
      if (pad.getAttribute('aria-pressed') !== pressed) pad.setAttribute('aria-pressed', pressed)
      if (pad.dataset.action !== action) pad.dataset.action = action
      if (action === 'wrap' && tray)
        pad.style.setProperty('--wrap', (1 - tray.wrapping / shift.wrapTime(game)) * 100 + '%')
      const last = arrangement?.order.at(-1)
      back.hidden = !onDuty || arrangement?.finish !== 'loose' || last === undefined
      trash.hidden = !onDuty || !amount
      if (!back.hidden) {
        const hint = tr('Вернуть', 'Return') + ' · ' + flowerFor(last!, shift.outlet)
        if (back.title !== hint) {
          back.title = hint
          back.setAttribute('aria-label', hint)
        }
      }
      const discardTitle = tr('Выбросить букет', 'Discard bouquet') + ' · ' + (index + 1)
      if (trash.title !== discardTitle) {
        trash.title = discardTitle
        trash.setAttribute('aria-label', discardTitle)
      }
      const progress = amount ? String(amount) : ''
      if (count.textContent !== progress) count.textContent = progress
      const text =
        tool && target
          ? localName(toolLabels[tool])
          : unmatched
            ? tr('Нет заказа', 'No order')
            : action === 'charm' && request?.design.charm
              ? localName(toolLabels[request.design.charm])
              : ''
      if (label.textContent !== text) label.textContent = text
      const name = tray
        ? [
            tr('Поднос ', 'Tray ') + (index + 1),
            ...tray.packed.flatMap((n, i) => (n ? [flowerFor(i, shift.outlet) + ' × ' + n] : [])),
            arrangement?.paper && paperName(arrangement.paper),
            arrangement && isRibbon(arrangement.finish) && bowName(arrangement.finish),
            arrangement?.charm && localName(toolLabels[arrangement.charm]),
            text,
          ]
            .filter(Boolean)
            .join(' · ')
        : tr('Открыть второй поднос в улучшениях', 'Unlock the second tray in upgrades')
      if (pad.getAttribute('aria-label') !== name) pad.setAttribute('aria-label', name)
    }
  }

  function hint() {
    const p = current()
    const tray = trayAt(active)
    if (!tray) return null
    const { pad, back, trash } = tools[active]
    const t = previewFor(tray)
    if (!t) return p.shift.state.tickets.some(arrived) ? (back.hidden ? trash : back) : null
    const task = request(t).task
    if (task.kind === 'give') return card(t)
    if (task.kind === 'charm') return typeof queue.tool === 'string' ? pad : get('charms')
    if (task.kind === 'tie' || task.kind === 'fold') {
      const color = task.kind === 'tie' ? t.design.ribbon : t.design.paper
      const held = queue.held
      return held && held !== 'scissors' && held.color === color ? pad : get('rack-' + color)
    }
    if (task.kind !== 'choose') return null
    const i = t.need.findIndex((n, i) => n > tray.packed[i])
    if (i < 0) return null
    if (selected === i) return pad
    const station = stationTask(p, i)
    if (station.kind === 'cut') return get('scissors')
    return station.kind === 'wait' ? null : pot(i)
  }
  return { prepare, position, action, hint, request, previewFor }
}
