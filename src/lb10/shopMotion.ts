import { Brush } from './art/brush'
import { geometry, paintBouquet, type Pose, type Phase } from './art/arrangement'
import { bloomArt, bouquetArt, materialArt, paint } from './art/draw'
import type { Bouquet } from './bouquet'
import { config, studio } from './catalog'
import { preview } from './counter'
import type { Guest, Outcome, Run } from './order'
import { cash, sun, type UI } from './ui'
import { friendArt, paintFriends } from './shopFriends'
import { exitMs, flyMs, holdMs, seatStyle } from './shopView'

const motionPreference = () => matchMedia('(prefers-reduced-motion: reduce)')
const reduced = () => motionPreference().matches
const worktop = config.shopView.worktop
const bouquetPose = (scale: number, angle: number, tilt = 0) => ({
  // Orthographic tilt of the table plane. Keep a single scale for all stems,
  // the wrap and the bow as the guest lifts the bouquet upright.
  rotate: `x ${tilt}deg`,
  transform: `rotate(${angle}deg) scale(${scale})`,
})
const phase = (run: Run): Phase =>
  run.tray.job === 'ribbon' ? 'bow' : run.tray.ribbon ? 'finished' : run.tray.paper ? 'paper' : 'stems'

// The tray never owns a selection. Interpolate each remaining stem into the new
// pose when the last ambiguous material resolves, including repeated varieties.
export class Worktop {
  private spec: Bouquet | null = null
  private initial = true
  private origin: Pose[] = []
  private target: Pose[] = []
  private poses: Pose[] = []
  private since = 0
  private previous = ''
  private readonly brush: Brush
  constructor(readonly node: HTMLCanvasElement) {
    this.brush = new Brush(node.getContext('2d')!)
    Object.assign(node.style, bouquetPose(worktop.scale, worktop.angle, worktop.tilt))
  }
  refresh(run: Run) {
    // The first render of an occupied tray follows a reload or a pause.
    // Keep wrapping progress from the run without collecting its stems again.
    const restored = this.initial
    this.initial = false
    const spec = preview(run)
    this.previous = ''
    if (!spec) {
      this.poses = []
      this.spec = null
      this.brush.c.clearRect(0, 0, this.node.width, this.node.height)
      return
    }
    const before = this.poses.slice()
    if (this.spec?.shape !== spec.shape || this.spec.bySlot.join() !== spec.bySlot.join()) {
      this.target = geometry(spec).positions
      this.origin = this.target.map((p) => {
        const i = before.findIndex((q) => q.id === p.id)
        return i < 0 ? { ...p, size: p.size * 0.55, y: p.y + 12 } : before.splice(i, 1)[0]
      })
      this.since = restored ? -studio.morphMs : performance.now()
    }
    this.spec = spec
  }
  paint(run: Run) {
    if (!this.spec) return
    const { tray } = run
    const t = reduced() ? 1 : Math.min(1, (performance.now() - this.since) / studio.morphMs)
    const progress = !tray.job || reduced() ? 1 : Math.max(0.01, 1 - tray.left / tray.duration)
    const key = Math.floor(t * 22) + '/' + Math.floor(progress * 36)
    if (key === this.previous) return
    this.previous = key
    const k = 1 - (1 - t) ** 3
    this.poses = this.target.map((p, i) => {
      const start = this.origin[i]
      const lerp = (a: number, end: number) => a + (end - a) * k
      return {
        ...p,
        x: lerp(start.x, p.x),
        y: lerp(start.y, p.y) - Math.sin(Math.PI * k) * 2,
        size: lerp(start.size, p.size),
        angle: lerp(start.angle, p.angle),
      }
    })
    const { brush: b, node, spec } = this
    b.c.clearRect(0, 0, node.width, node.height)
    b.within(0, 0, 0, node.width / 100, node.height / 100, () => {
      paintBouquet(b, spec, phase(run), this.poses, progress)
    })
  }
}
type Point = { x: number; y: number; width?: number }
type Delivery = {
  run: Run
  motion: Animation
  earned: HTMLElement
  departing?: HTMLElement
  still: boolean
  waiting?: HTMLElement
  duration: number
  stopWatching?: () => void
}

function hideReplacement(seat: HTMLElement) {
  // The replacement must stay hidden even if motion is enabled again before
  // the current hold ends. Never replay an entrance for this particular seat.
  seat.style.animationName = 'none'
  seat.style.visibility = 'hidden'
}

export class Handoffs {
  private flying = new Map<HTMLElement, Delivery>()
  private paused = false
  private resume = 0
  private forget(flight: HTMLElement) {
    // A hidden or discarded scene may not receive the WAAPI cancel event
    // until the next visible frame. Detach the media listener right away.
    this.flying.get(flight)?.stopWatching?.()
    this.flying.delete(flight)
  }
  clear() {
    if (!this.flying.size) return
    cancelAnimationFrame(this.resume)
    for (const [flight, { motion }] of this.flying) {
      this.forget(flight)
      motion.cancel()
    }
  }
  delivering() {
    for (const [el, { motion }] of this.flying)
      if (!el.isConnected || motion.playState === 'finished' || motion.playState === 'idle') this.forget(el)
    return this.flying.size > 0
  }
  pause(value: boolean) {
    if (value === this.paused) return
    this.paused = value
    cancelAnimationFrame(this.resume)
    if (value) {
      for (const { motion } of this.flying.values()) {
        if (motion.playState === 'finished') continue
        // pause() alone is asynchronous. Hiding a tab can suspend frames
        // until after the animation would already have finished.
        const at = Number(motion.currentTime ?? 0)
        motion.pause()
        motion.currentTime = at
      }
    } else if (this.flying.size) {
      // Rebase playback on the first *visible* document timeline tick.
      this.resume = requestAnimationFrame(() => {
        for (const { motion } of this.flying.values()) {
          if (motion.playState !== 'paused') continue
          const at = motion.currentTime
          motion.play()
          motion.currentTime = at
        }
      })
    }
  }
  // Opening a modal rebuilds the scene. Keep a single live Web Animation and
  // move its overlay across hosts. A resumed flight never triggers a sale.
  remount(board: HTMLElement, run: Run) {
    for (const [flight, { motion, earned, departing, duration, run: source }] of this.flying) {
      if (source !== run) {
        this.forget(flight)
        motion.cancel()
        continue
      }
      const elapsed = Number(motion.currentTime ?? 0)
      board.append(flight, earned)
      earned.style.animationDelay = -elapsed + 'ms'
      if (departing) {
        board.append(departing)
        departing.style.setProperty('--until', Math.max(0, duration - exitMs) - elapsed + 'ms')
        const next = board.querySelector<HTMLElement>(`[data-seat][data-lane="${departing.dataset.lane}"]`)
        if (next) this.stagger(next, elapsed)
      }
    }
  }
  hand(board: HTMLElement, run: Run, g: Guest, result: Outcome, earnedCoins: number, origin?: Point) {
    const leaving = !run.guests.some((guest) => guest.id === g.id)
    const portrait = board.querySelector<HTMLElement>(`[data-seat="${g.id}"] .lb-friend`)
    if (!portrait || !result.bouquet) return
    const tray = board.querySelector<HTMLElement>('.sb-bundle')!
    const area = board.getBoundingClientRect()
    const source = tray.getBoundingClientRect(),
      to = portrait.getBoundingClientRect()
    const x = (origin?.x ?? source.left + source.width / 2) - area.left
    const y = (origin?.y ?? source.top + source.height / 2) - area.top
    const u = to.left + to.width * 0.515 - area.left
    const v = to.top + to.height * (g.friend === 'lea' ? 0.83 : 0.79) - area.top
    const size = tray.offsetWidth,
      scale = Math.min(0.65, (to.width * 0.52) / size)
    const flight = document.createElement('div')
    flight.className = 'sb-flight'
    flight.setAttribute('aria-hidden', 'true')
    flight.innerHTML = bouquetArt(result.bouquet)
    board.append(flight)
    paint(flight)
    const ghost = document.createElement('div')
    const preference = motionPreference()
    const still = preference.matches
    const duration = still ? holdMs : flyMs + holdMs + exitMs
    if (leaving) {
      ghost.className = 'sb-seat sb-farewell'
      ghost.dataset.lane = String(g.lane)
      ghost.style.cssText = seatStyle(run, g)
      // Reduced motion removes CSS delays. Keep the original customer
      // alongside the stationary bouquet until its hold ends.
      if (still) ghost.style.animationName = 'none'
      ghost.innerHTML = `<span class="sb-person">${friendArt(g.friend)}</span>`
      board.append(ghost)
      paintFriends(ghost)
      ghost.style.setProperty('--until', Math.max(0, duration - exitMs) + 'ms')
    } else {
      portrait.classList.remove('sb-thanks')
      void portrait.offsetWidth
      portrait.classList.add('sb-thanks')
      const done = (e: AnimationEvent) => {
        if (e.target !== portrait || e.animationName !== 'sb-happy') return
        portrait.classList.remove('sb-thanks')
        portrait.removeEventListener('animationend', done)
      }
      if (!still) portrait.addEventListener('animationend', done)
    }
    const earned = document.createElement('span')
    earned.className = 'sb-earned'
    earned.innerHTML = materialArt('charm', 'heart') + '+' + (result.sale ? cash(earnedCoins) : sun(1))
    earned.style.cssText = `left:${(100 * u) / area.width}%;top:${(100 * (to.top - area.top + to.height * 0.075)) / area.height}%;--span:${duration}ms`
    if (still) earned.style.animationName = 'none'
    board.append(earned)
    paint(earned)
    const at = (p: number, s: number, angle: number, raise = 0, tilt = 0) => ({
      left: (100 * (x + (u - x) * p)) / area.width + '%',
      top: (100 * (y + (v - y) * p - raise)) / area.height + '%',
      ...bouquetPose(s, angle, tilt),
    })
    const target = at(1, scale, -9)
    const keys: Keyframe[] = still
      ? [target, target]
      : [
          {
            offset: 0,
            ...(origin
              ? at(0, (origin.width ?? size) / size, 0)
              : at(0, worktop.scale, worktop.angle, 0, worktop.tilt)),
            easing: 'ease-out',
          },
          {
            offset: (0.57 * flyMs) / duration,
            ...at(0.65, 0.78, -21, origin ? 0 : area.height * 0.065),
            easing: 'ease-in-out',
          },
          { offset: flyMs / duration, ...target, easing: 'ease-out' },
          {
            offset: (flyMs + holdMs) / duration,
            ...at(1, scale, -6, area.height * 0.005),
            opacity: 1,
          },
          { offset: 1, ...at(1, scale, -7, leaving ? -area.height * 0.076 : 0), opacity: 0 },
        ]
    const animation = flight.animate(keys, { duration, fill: 'both' })
    const delivery: Delivery = {
      run,
      motion: animation,
      earned,
      departing: leaving ? ghost : undefined,
      still,
      duration,
    }
    this.flying.set(flight, delivery)
    const settle = () => {
      if (!preference.matches || !this.flying.has(flight)) return
      // Changing the keyframes keeps the original playback position, pause
      // state and finish callback. Switching back only affects future flights.
      delivery.still = true
      const effect = animation.effect as KeyframeEffect
      effect.setKeyframes([target, target])
      earned.style.animationName = 'none'
      ghost.style.animationName = 'none'
      if (delivery.waiting) hideReplacement(delivery.waiting)
    }
    if (!still) {
      preference.addEventListener('change', settle, { once: true })
      delivery.stopWatching = () => preference.removeEventListener('change', settle)
    }
    const dispose = () => {
      this.forget(flight)
      flight.remove()
      earned.remove()
      ghost.remove()
      delivery.waiting?.classList.remove('sb-waiting')
      delivery.waiting?.style.removeProperty('visibility')
    }
    animation.onfinish = dispose
    animation.oncancel = dispose
    if (this.paused) animation.pause()
  }
  stagger(seat: HTMLElement, elapsed = 0) {
    if (!this.flying.size) return
    const board = seat.closest('.sb-board')
    const current = [...this.flying.values()].find(
      ({ departing }) => departing?.parentElement === board && departing.dataset.lane === seat.dataset.lane,
    )
    if (!current) return
    current.waiting = seat
    seat.classList.add('sb-waiting')
    if (current.still) hideReplacement(seat)
    else seat.style.animationDelay = holdMs + flyMs - elapsed + 'ms'
  }
}

type Drag = {
  id: number
  x: number
  y: number
  source: HTMLElement
  draggable: boolean
  ghost?: HTMLElement
  hover?: HTMLElement
}
// A touch release can open a ticket or pause the game. The browser then
// hit-tests its compatibility click against the new dialog, a sibling of
// the counter. Keep this guard on the stable root, without retaining a host.
export function guardShopPress(root: HTMLElement) {
  let claimed = false
  root.addEventListener(
    'pointerdown',
    (event) => {
      if (event.isPrimary && event.button === 0) claimed = false
    },
    true,
  )
  root.addEventListener(
    'click',
    (event) => {
      // WebKit can deliver a MouseEvent or a different pointer id. Keyboard
      // and assistive activation have detail 0 and need no physical press.
      if (!claimed || !event.detail) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    true,
  )
  return () => {
    claimed = true
  }
}
export function attachDrag(
  host: HTMLElement,
  ui: UI,
  claimPress: () => void,
  drop: (target: HTMLElement, point?: Point) => void,
) {
  let drag: Drag | undefined
  function release() {
    const active = drag
    drag = undefined
    active?.hover?.classList.remove('sb-over')
    active?.ghost?.remove()
    host.classList.remove('sb-dragging')
    try {
      if (active?.source.hasPointerCapture?.(active.id)) active.source.releasePointerCapture(active.id)
    } catch {
      // A platform dialog may have cancelled the pointer during release.
    }
  }
  function cancel() {
    // The browser can still deliver a click after rotation, focus loss or a
    // pause, even if pointer capture was released seconds ago. Only the next
    // physical press re-arms this pointer. Keyboard clicks have no pointer.
    if (drag) claimPress()
    release()
  }
  function over(e: PointerEvent) {
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-act]')
    return hit && host.contains(hit) ? hit : undefined
  }
  host.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || ui.locked) return
    release()
    const source = (e.target as Element).closest<HTMLElement>('[data-act]')
    if (!source || source.matches(':disabled')) return
    const draggable =
      ['stem', 'paper', 'ribbon', 'charm'].includes(source.dataset.act!) ||
      (source.dataset.act === 'tray' && !!ui.p.run?.tray.stems.length)
    drag = { source, id: e.pointerId, x: e.clientX, y: e.clientY, draggable }
    if (draggable || e.pointerType === 'touch') {
      try {
        source.setPointerCapture(e.pointerId)
      } catch {
        // Without capture let the browser handle a normal button click.
        release()
      }
    }
  })
  host.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return
    if (ui.locked || !ui.p.run || host.inert) return cancel()
    if (!drag.draggable) return
    const { act, id } = drag.source.dataset
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < Math.max(6, host.clientHeight * 0.018)) return
      const ghost = document.createElement('div')
      ghost.className = 'sb-finger'
      if (act === 'tray') {
        const spec = preview(ui.p.run)
        if (!spec) return cancel()
        ghost.innerHTML = bouquetArt(spec, phase(ui.p.run))
        ghost.classList.add('sb-carry')
      } else ghost.innerHTML = act === 'stem' ? bloomArt(id!) : materialArt(act!, id!)
      host.append(ghost)
      host.classList.add('sb-dragging')
      paint(ghost)
      drag.ghost = ghost
    }
    const rect = host.getBoundingClientRect()
    drag.ghost.style.left = e.clientX - rect.left + 'px'
    drag.ghost.style.top = e.clientY - rect.top + 'px'
    const hit = over(e)
    const valid = act === 'tray' ? ['order', 'guest', 'discard'] : ['tray']
    const next = hit && valid.includes(hit.dataset.act!) ? hit : undefined
    if (next !== drag.hover) {
      drag.hover?.classList.remove('sb-over')
      next?.classList.add('sb-over')
      drag.hover = next
    }
  })
  host.addEventListener('pointerup', (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const { source, ghost, x, y } = drag
    const type = source.dataset.act!
    const hit = over(e)
    if (ui.locked || host.inert) return cancel()
    if (!ghost && e.pointerType !== 'touch') return release()
    const width = ghost?.getBoundingClientRect().width
    e.preventDefault()
    cancel()
    if (!ghost) {
      // Chrome may suppress a tap's synthetic click immediately after a finger
      // drag. Commit on the primary release, ignoring its compatibility click.
      if (hit === source && Math.hypot(e.clientX - x, e.clientY - y) < Math.max(9, host.clientHeight * 0.025))
        ui.act(type, source.dataset.id ?? '', source)
      return
    }
    if (type === 'tray') {
      if (hit && ['order', 'guest', 'discard'].includes(hit.dataset.act!))
        drop(hit, { x: e.clientX, y: e.clientY, width })
    } else if (hit?.dataset.act === 'tray') {
      drop(source)
    } else if (['paper', 'ribbon', 'charm'].includes(type)) {
      const dx = e.clientX - x,
        dy = e.clientY - y
      if (Math.abs(dx) > Math.max(host.clientWidth * 0.055, 1.66 * Math.abs(dy)) && hit?.dataset.act === type)
        ui.act(dx < 0 ? 'nextMaterial' : 'prevMaterial', type)
    }
  })
  const interrupted = (e: PointerEvent) => {
    if (e.pointerId === drag?.id) cancel()
  }
  host.addEventListener('pointercancel', interrupted)
  host.addEventListener('lostpointercapture', interrupted)
  return cancel
}
