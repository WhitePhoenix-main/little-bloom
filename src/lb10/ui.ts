import type { Journal } from '../journal'
import { tr } from '../i18n'
import type { Sound } from '../audio'
import { escapeText, leaves, paint } from './art/draw'
import { config } from './catalog'
import type { Bloom } from './profile'

export const icon = (name: string) => `<i class="icon i-${name}" aria-hidden="true"></i>`
export const img = (name: string) => `<i class="pic pic-${name}" aria-hidden="true"></i>`
export const cash = (n: number) => `<span class="currency">${img('coin')}${n}</span>`
export const sun = (n: number) => `<span class="currency">${img('sun')}${n}</span>`
type Currency = 'coins' | 'sun'
export const wallet = (p: Bloom, key: Currency) =>
  `<span class="currency" data-wallet="${key}">${img(key === 'coins' ? 'coin' : key)}${p[key]}</span>`
export const btn = (
  act: string,
  content: string,
  id: string | number = '',
  cls = 'pill',
  label = '',
  disabled = false,
  pressed?: boolean,
) =>
  `<button type="button" class="${cls}" data-act="${act}" data-id="${escapeText(String(id))}"${disabled ? ' disabled' : ''}${pressed === undefined ? '' : ' aria-pressed="' + pressed + '"'}${label ? ' aria-label="' + escapeText(label) + '" title="' + escapeText(label) + '"' : ''}>${content}</button>`
export const close = (action = 'back') =>
  btn(action, icon('cross'), '', 'round close', tr('Закрыть', 'Close'))
export const title = (label: string) => `<h1 class="plaque">${leaves()}<span>${label}</span>${leaves()}</h1>`
export const panel = (name: string, body: string, cls = '', exit = 'back') =>
  `<article class="frame panel ${cls}">${title(name)}${exit ? close(exit) : ''}<div class="panel-body" data-scroll="panel">${body}</div></article>`
export const tick = () => `<i class="mark">${icon('check')}</i>`
export const lock = () => `<i class="lock">${img('lock')}</i>`
export const shopRoom =
  '<div class="atelier" aria-hidden="true"><div class="interior"></div><div class="woodtop"></div></div>'

export type Frame = {
  page: string
  parents?: string[]
  id: string
  pick: string
  scroll: Record<string, [number, number]>
  focus?: [string, string, number]
}
export type Action = (id: string, el: HTMLElement) => unknown
export type View = {
  modal?: boolean
  label?: () => string
  html: (frame: Frame) => string
  mounted?: (host: HTMLElement, frame: Frame) => void
  unmount?: (host: HTMLElement) => void
  back?: () => void
  input?: (el: HTMLInputElement) => void
  tabOrder?: (nodes: HTMLElement[]) => HTMLElement[]
}

// Keep the event filter and the property in sync even in an embedded view
// without native reflection of the initial <main inert> attribute.
function setInert(node: HTMLElement, value: boolean) {
  node.inert = value
  if (node.hasAttribute('inert') !== value) node.toggleAttribute('inert', value)
}

// Chrome can deliver a click when a press began before the page lost focus
// or turned portrait. Track only primary pointers, one per device type.
// Keyboard and assistive activation have detail 0 and need no physical press.
function guardPress(root: HTMLElement, activate: (button: HTMLButtonElement) => void) {
  const held = new Map<string, number>()
  const cancelled = new Set<string>()
  let lastType = ''
  let tap: { button: HTMLButtonElement; id: number; x: number; y: number } | undefined
  const moved = (event: PointerEvent) =>
    tap && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) >= config.world.drag
  function cancelTap() {
    if (!tap) return
    cancelled.add('touch')
    tap = undefined
  }
  function interrupt() {
    cancelTap()
    for (const type of held.keys()) cancelled.add(type)
    held.clear()
    root.dispatchEvent(new Event('bloom:interrupt'))
  }
  root.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType === 'touch') cancelTap()
      if (!event.isPrimary || event.button !== 0) return
      lastType = event.pointerType
      cancelled.delete(event.pointerType)
      held.set(event.pointerType, event.pointerId)
      if (event.pointerType !== 'touch') return
      const button = (event.target as Element).closest<HTMLButtonElement>('button[data-act]')
      // The counter owns its own touch and drag lifecycle, including tickets.
      if (!button || button.disabled || button.closest('[inert], .screen.counter')) return
      tap = { button, id: event.pointerId, x: event.clientX, y: event.clientY }
    },
    true,
  )
  const release = (event: PointerEvent) => {
    if (event.isPrimary && event.button === 0) lastType = event.pointerType
    if (held.get(event.pointerType) === event.pointerId) held.delete(event.pointerType)
    if (
      tap?.id === event.pointerId &&
      (event.type === 'pointercancel' || !event.composedPath().includes(root))
    )
      cancelTap()
  }
  root.addEventListener(
    'pointermove',
    (event) => {
      if (tap?.id === event.pointerId && moved(event)) cancelTap()
    },
    true,
  )
  // Mobile Chrome can omit the compatibility click immediately after a pan.
  // Wait for the local gesture handlers and audio unlock, then commit once.
  root.addEventListener('pointerup', (event) => {
    if (tap?.id !== event.pointerId) return
    const { button } = tap
    const valid = event.isPrimary && !event.defaultPrevented && !moved(event)
    cancelTap()
    if (!valid || !root.contains(button) || button.disabled || button.closest('[inert]')) return
    if (document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-act]') === button)
      activate(button)
  })
  root.addEventListener('contextmenu', cancelTap)
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
  window.addEventListener('blur', interrupt)
  window.addEventListener('pagehide', interrupt)
  root.addEventListener(
    'click',
    (event) => {
      if (!event.detail || !cancelled.size) return
      // The compatibility click may be a MouseEvent, or claim a mouse
      // pointer even when the last primary release came from a finger.
      if (!cancelled.has(lastType)) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    true,
  )
  return interrupt
}

export class UI {
  views: Record<string, View> = {}
  actions: Record<string, Action> = {}
  stack: Frame[] = []
  protected = false
  busy = false
  private onResume?: () => void
  private noticeTimer = 0
  private mounted = new WeakMap<HTMLElement, Frame>()
  private suspended?: Frame
  private locale = ''
  private notice = document.querySelector<HTMLElement>('#notice')!
  root = document.querySelector<HTMLElement>('#bloom')!
  private interruptPress = guardPress(this.root, (el) => this.act(el.dataset.act!, el.dataset.id ?? '', el))
  onChange = () => {}
  play: (s: Sound) => void = () => {}
  get top() {
    return this.stack.at(-1)!
  }
  get view() {
    return this.views[this.top.page]
  }
  get screen() {
    return this.root.lastElementChild as HTMLElement
  }
  get locked() {
    return this.busy || this.root.inert || document.hidden
  }
  suspend(paused: boolean) {
    if (paused === this.root.inert && paused === this.root.hasAttribute('inert')) return
    // When the page or a platform dialog pauses the game, remember the control
    // before inert makes the browser move focus away from the screen.
    const active = document.activeElement
    if (paused && this.screen?.contains(active) && active?.matches(':focus-visible')) {
      this.remember()
      this.suspended = this.top
    }
    setInert(this.root, paused)
    if (!paused && this.suspended && this.screen) {
      this.restoreFocus(this.suspended === this.top)
      this.suspended = undefined
    }
  }
  // Only one ad request can run. When its terminal callback arrives in the
  // background keep the receipt until its navigation can actually run.
  whenInteractive(action: () => void) {
    if (this.locked) this.onResume = action
    else action()
  }
  resumeNavigation() {
    // sync() also runs for a portal pause with no blur or visibility event.
    if (this.locked) return this.interruptPress()
    if (!this.onResume) return
    const action = this.onResume
    this.onResume = undefined
    action()
  }
  constructor(
    public p: Bloom,
    public journal: Journal,
  ) {
    this.actions.back = () => this.back()
    this.root.addEventListener('click', (event) => {
      const el = (event.target as Element).closest<HTMLElement>('[data-act]')
      if (!el || this.locked || el.closest('[inert]') || el.matches(':disabled')) return
      this.act(el.dataset.act!, el.dataset.id ?? '', el)
    })
    this.root.addEventListener('input', (event) => {
      const el = event.target
      if (el instanceof HTMLInputElement && !this.locked) this.view.input?.(el)
    })
    window.addEventListener('keydown', (e) => {
      if (!this.top || this.locked || e.isComposing || e.defaultPrevented) return
      if (
        e.repeat &&
        (e.key === 'Escape' ||
          ((e.key === 'Enter' || e.key === ' ') && document.activeElement instanceof HTMLButtonElement))
      ) {
        e.preventDefault()
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        if (document.activeElement instanceof HTMLInputElement) {
          // Finish editing a name without closing the dialog or sending Tab back to its start.
          const save = this.screen.querySelector<HTMLElement>(
            '[data-act="commit"]:enabled, [data-act="save-sign"]:enabled',
          )
          const nodes = this.tabStops()
          const i = nodes.indexOf(document.activeElement)
          const next = save ?? nodes[i + 1] ?? this.screen
          next.focus()
        } else this.back()
      } else if (e.key === 'Tab' && this.stack.length) {
        const nodes = this.tabStops()
        const i = nodes.indexOf(document.activeElement as HTMLElement)
        if (this.view.tabOrder || !nodes.length || i < 0 || (e.shiftKey ? i === 0 : i === nodes.length - 1)) {
          e.preventDefault()
          if (nodes.length) {
            const next =
              i < 0
                ? e.shiftKey
                  ? nodes.length - 1
                  : 0
                : (i + (e.shiftKey ? -1 : 1) + nodes.length) % nodes.length
            nodes[next].focus({ preventScroll: !!this.view.tabOrder })
          }
        }
      }
    })
  }
  act(action: string, id = '', el = this.screen) {
    if (this.locked) return
    const handle = this.actions[action]
    if (!handle) throw Error('Missing action ' + action)
    this.play('tap')
    handle(id, el)
  }
  open(
    page: string,
    id: string | number = '',
    pick = '',
    mode: 'push' | 'replace' | 'root' = 'push',
    parents?: string[],
  ) {
    this.notice.hidden = true
    this.remember()
    if (mode === 'root') this.stack = []
    if (mode === 'replace') this.stack.pop()
    this.stack.push({ page, id: String(id), pick, scroll: {}, ...(parents ? { parents } : {}) })
    this.draw(false)
  }
  back() {
    if (this.view.back) {
      this.view.back()
      return
    }
    if (this.stack.length > 1) {
      this.stack.pop()
      this.draw(false)
    }
  }
  until(page: string) {
    const i = this.stack.map((f) => f.page).lastIndexOf(page)
    if (i === -1) this.open(page, '', '', 'root')
    else {
      this.stack.length = i + 1
      this.draw(false)
    }
  }
  save() {
    if (this.protected || this.journal.status === 'temporary') return false
    const saved = this.journal.autosave(this.p)
    if (!saved && ['conflict', 'newer', 'corrupt'].includes(this.journal.status)) {
      this.protected = true
      if (this.views.recovery) this.open('recovery')
    } else if (!saved && this.journal.status === 'unavailable') {
      this.notify(
        tr('В этом окне прогресс хранится только до закрытия', 'Progress lasts until you close this tab'),
      )
    }
    return saved
  }
  change() {
    if (this.save() || !this.protected) this.draw()
  }
  notify(message: string) {
    this.notice.textContent = message
    this.notice.hidden = false
    clearTimeout(this.noticeTimer)
    this.noticeTimer = window.setTimeout(() => (this.notice.hidden = true), 3200)
  }
  private tabStops() {
    const nodes = [
      ...this.screen.querySelectorAll<HTMLElement>('button:enabled,input:enabled,[tabindex="0"]'),
    ].filter(
      (el) =>
        el.tabIndex >= 0 &&
        el.offsetWidth &&
        !el.closest('[inert]') &&
        getComputedStyle(el).visibility === 'visible',
    )
    return this.view.tabOrder?.(nodes) ?? nodes
  }
  private matching(action: string, id: string) {
    return [...this.screen.querySelectorAll<HTMLElement>('[data-act]')].filter(
      (el) => el.dataset.act === action && (el.dataset.id ?? '') === id,
    )
  }
  private remember() {
    if (!this.top || !this.screen || this.mounted.get(this.screen) !== this.top) return
    const active = document.activeElement as HTMLElement
    if (active?.dataset.act && this.screen.contains(active)) {
      const action = active.dataset.act,
        id = active.dataset.id ?? ''
      // Empty stem positions and "All flowers" open the same catalogue.
      this.top.focus = [action, id, this.matching(action, id).indexOf(active)]
    }
    for (const el of this.screen.querySelectorAll<HTMLElement>('[data-scroll]'))
      this.top.scroll[el.dataset.scroll!] = [el.scrollLeft, el.scrollTop]
  }
  draw(remember = true) {
    const keyboard = document.activeElement?.matches(':focus-visible')
    if (remember) this.remember()
    let start = this.stack.length - 1
    while (start > 0 && this.views[this.stack[start].page].modal) start--
    // Keep an unchanged backdrop while a child dialog is active, including
    // the camera, portraits and in-flight bouquet. Redraw it on return.
    const oldHosts = [...this.root.children] as HTMLElement[]
    const lang = document.documentElement.lang
    let keep = 0
    if (lang === this.locale)
      while (
        keep < oldHosts.length &&
        start + keep < this.stack.length - 1 &&
        this.mounted.get(oldHosts[keep]) === this.stack[start + keep]
      ) {
        setInert(oldHosts[keep], true)
        // A purchase or reward inside a dialog also changes the balance on
        // its backdrop. Keep prices, receipt totals and save previews intact.
        for (const el of oldHosts[keep].querySelectorAll('[data-wallet]')) {
          const value = el.lastChild
          const amount = String(this.p[el.getAttribute('data-wallet') as Currency])
          if (value?.nodeType === Node.TEXT_NODE && value.nodeValue !== amount) value.nodeValue = amount
        }
        keep++
      }
    this.locale = lang
    const fragment = document.createDocumentFragment()
    for (let i = start + keep; i < this.stack.length; i++) {
      const frame = this.stack[i],
        v = this.views[frame.page],
        host = document.createElement('section')
      const last = i === this.stack.length - 1
      host.className = 'screen ' + frame.page + (v.modal ? ' dim' : '')
      host.dataset.page = frame.page
      setInert(host, !last)
      host.tabIndex = -1
      if (v.modal) {
        host.setAttribute('role', 'dialog')
        host.setAttribute('aria-modal', 'true')
      }
      if (v.label) host.setAttribute('aria-label', v.label())
      host.innerHTML = v.html(frame)
      this.mounted.set(host, frame)
      fragment.append(host)
    }
    for (const old of oldHosts.slice(keep)) {
      this.views[old.dataset.page!]?.unmount?.(old)
      old.remove()
      // These actual DOM nodes live in the map sprite cache. A canvas whose
      // parent is still the old screen would pin the entire discarded tree.
      for (const canvas of old.querySelectorAll('canvas[data-pooled]')) canvas.remove()
    }
    this.root.append(fragment)
    for (const [i, child] of [...this.root.children].entries()) {
      if (i < keep) continue
      const frame = this.stack[i + start],
        host = child as HTMLElement
      paint(host)
      this.views[frame.page].mounted?.(host, frame)
      for (const el of host.querySelectorAll<HTMLElement>('[data-scroll]')) {
        const pos = frame.scroll[el.dataset.scroll!]
        if (pos) el.scrollTo(...pos)
      }
    }
    this.restoreFocus(!!keyboard)
    this.onChange()
  }
  private restoreFocus(keyboard: boolean) {
    const focus = this.top.focus
    const button = keyboard && focus ? this.matching(focus[0], focus[1])[focus[2]] : undefined
    const available =
      button &&
      !button.matches(':disabled') &&
      button.offsetWidth &&
      !button.closest('[inert]') &&
      (!this.view.tabOrder || this.view.tabOrder([button]).length)
    const target = available ? button : this.screen
    target.focus({ preventScroll: true })
  }
}
