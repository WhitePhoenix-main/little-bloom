import type { CounterQueue } from './counter'
import { draggable } from './drag'
import { localName } from './campaign'
import { tr } from './i18n'
import {
  charmStation,
  isCharm,
  maxCharms,
  selectedTool,
  toolOffer,
  toolHint,
  toolLabels,
  type ToolPick,
} from './florist-tools'
import { toolArt } from './tool-art'
import { bowArt, bowName, paperArt, paperName } from './bouquet-art'
import { paperColors, ribbonColors, type Supply } from './packaging'
import type { Profile } from './profile'
import type { Ticket } from './shifts'
import { canUseTool, compatible, type Tray } from './free-trays'
import { get } from './ui'
import { shears } from './service-art'

export const toolButton = (pick: ToolPick) => get((typeof pick === 'number' ? 'fitting-' : 'charm-') + pick)
export const supplyButton = (item: Supply) => get('rack-' + item.color)
export const sampleArt = (item: Supply) => (item.phase === 'fold' ? paperArt(item.color) : bowArt(item.color))

function caption(item: Supply) {
  return item.phase === 'fold' ? paperName(item.color) : bowName(item.color)
}

// The rack, scissors and register share their positions with the worktop models.
// The tray under the pointer is independent of every customer position.
export function rack(
  current: () => Profile,
  queue: CounterQueue,
  select: (item?: Supply | 'scissors' | ToolPick) => void,
  applyTool: (tray: Tray, pick: ToolPick) => void,
  apply: (tray: Tray, item: Supply) => void,
  cut: (bed: number) => void,
  notify: (message: string) => void,
) {
  const worktop = get('worktop')
  const root = get('supply')
  const scissors = get('scissors')
  const cancel: Array<() => void> = []
  const active = () => !current().game.paused && !worktop.hidden
  const requested = new Map<Ticket, Supply>()
  const choices: Supply[] = [
    ...paperColors.map((color) => ({ phase: 'fold' as const, color })),
    ...ribbonColors.map((color) => ({ phase: 'tie' as const, color })),
  ]
  const trayTarget = {
    target: '.pad, .tray-tools',
    hoverTarget: (el: HTMLElement) => (el.matches('.pad') ? el : get('pad-' + el.dataset.lane)),
  }
  function trayAt(el: HTMLElement | null) {
    return current().shift.state.trays[Number(el?.dataset.lane)]
  }
  const buttons = choices.map((item) => {
    const button = document.createElement('button')
    button.id = 'rack-' + item.color
    button.className = 'supply-item'
    button.dataset.phase = item.phase
    root.append(button)
    button.onclick = () => {
      if (!active()) return
      select(queue.held === item ? undefined : item)
    }
    cancel.push(
      draggable(button, () => {
        if (!active()) return
        const { shift } = current()
        return {
          icon: sampleArt(item),
          ...trayTarget,
          pickup: () => select(item),
          release: () => select(),
          drop: (el) => {
            if (!el || !active() || shift !== current().shift) return
            const tray = trayAt(el)
            if (tray) apply(tray, item)
          },
        }
      }),
    )
    return { item, button }
  })
  cancel.push(
    draggable(scissors, () => {
      if (!active()) return
      const { shift } = current()
      return {
        icon: shears,
        target: '.pot',
        pickup: () => select('scissors'),
        release: () => select(),
        drop: (el) => {
          if (!el || !active() || shift !== current().shift) return
          const i = Number(el.id.slice(4))
          if (shift.canCut(current().game, i)) cut(i)
          else notify(tr('Этот цветок пока нельзя срезать', 'This flower cannot be cut yet'))
        },
      }
    }),
  )
  const shelf = get('fittings')
  const pins = document.createElement('div')
  pins.id = 'charms'
  pins.setAttribute('role', 'group')
  function fitting(parent: HTMLElement) {
    const button = document.createElement('button')
    parent.append(button)
    let pick: ToolPick | undefined
    button.hidden = true
    button.onclick = () => {
      if (!active() || pick === undefined) return
      if (queue.tool === pick) return select()
      select(pick)
      notify(button.title)
    }
    cancel.push(
      draggable(button, () => {
        if (!active() || pick === undefined) return
        const { game, shift } = current()
        const choice = pick
        const action = selectedTool(game, choice)
        if (!action) return
        return {
          ...trayTarget,
          icon: toolArt(action),
          pickup: () => {
            select(choice)
            if (!isCharm(action)) notify(toolHint(action))
          },
          release: () => select(),
          drop: (el) => {
            const tray = trayAt(el)
            if (tray && active() && current().shift === shift) applyTool(tray, choice)
          },
        }
      }),
    )
    return (choice?: ToolPick) => {
      const { game, shift } = current()
      const action = choice === undefined ? undefined : selectedTool(game, choice)
      pick = action ? choice : undefined
      if (button.hidden !== !action) button.hidden = !action
      if (!action || pick === undefined) return
      const title = typeof pick === 'number' ? toolOffer(game, pick) : toolHint(action)
      if (button.title !== title || button.dataset.tool !== action) {
        button.id = (typeof pick === 'number' ? 'fitting-' : 'charm-') + pick
        button.title = title
        button.setAttribute('aria-label', title)
        button.dataset.tool = action
        button.innerHTML =
          (isCharm(action) ? toolArt(action) : '') + '<span>' + localName(toolLabels[action]) + '</span>'
      }
      const pressed = String(queue.tool === pick)
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed)
      if (typeof choice === 'number')
        button.classList.toggle(
          'usable',
          shift.state.trays.some((tray) => canUseTool(current(), tray, choice)),
        )
    }
  }
  const fittings = [0, 1, 2, 3].map(() => fitting(shelf))
  shelf.append(pins)
  const pinButtons = Array.from({ length: maxCharms }, () => fitting(pins))
  function update() {
    const { shift, game } = current()
    const { held } = queue
    const carrying =
      queue.tool !== undefined ? 'tool' : !held ? '' : held === 'scissors' ? 'scissors' : held.phase
    if (worktop.dataset.held !== carrying) worktop.dataset.held = carrying
    for (const [t, item] of requested) {
      if (
        !shift.state.tickets.includes(t) ||
        get('ticket-' + shift.state.tickets.indexOf(t)).dataset.action !== item.phase
      )
        requested.delete(t)
    }
    for (const { item, button } of buttons) {
      button.disabled = !shift.allowedMaterial(item.color)
      const name = caption(item)
      if (button.title !== name) {
        button.title = name
        button.setAttribute('aria-label', name)
      }
      const pressed = String(held === item)
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed)
      button.classList.toggle(
        'requested',
        [...requested.values()].some((s) => s.color === item.color),
      )
    }
    game.beds.forEach((_, i) =>
      get('pot-' + i).classList.toggle('cut-target', held === 'scissors' && shift.canCut(game, i)),
    )
    fittings.forEach((render, slot) => render(slot))
    const station = shift.allowedMaterial('leaf') ? charmStation(game) : undefined
    if (pins.hidden !== !station) pins.hidden = !station
    if (station) {
      const title = tr('Украшения · выберите по образцу', 'Decorations · match the sample')
      if (pins.getAttribute('aria-label') !== title) pins.setAttribute('aria-label', title)
      pinButtons.forEach((render, index) => render(station.choices[index]))
      // Mark the whole tray, leaving the choice of pin to the player.
      pins.classList.toggle(
        'requested',
        shift.state.trays.some(
          (tray) =>
            tray.arrangement?.paper &&
            !tray.arrangement.charm &&
            shift.state.tickets.some((t) => t.design.charm && compatible(tray, t) && shift.arrived(game, t)),
        ),
      )
    }
  }
  function reset() {
    queue.held = undefined
    queue.tool = undefined
    requested.clear()
    cancel.forEach((stop) => stop())
  }
  return {
    update,
    reset,
    highlight(t: Ticket, item: Supply) {
      requested.set(t, item)
      supplyButton(item).classList.add('requested')
    },
  }
}
