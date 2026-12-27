import { balance } from './shop'

type Drag = {
  icon: string
  target: string
  drop: (target: HTMLElement | null) => void
  pickup?: () => void
  release?: () => void
  hoverTarget?: (element: HTMLElement) => HTMLElement | null
}

// Tapping and dragging share the same commands. Pick up on pointerdown,
// spend on drop only, and suppress the click browsers synthesize after a drag.
export function draggable(button: HTMLElement, start: () => Drag | undefined) {
  let dragged = false
  let pointer: number | undefined
  let x = 0,
    y = 0
  let ghost: HTMLElement | undefined
  let hover: HTMLElement | null = null
  let drag: Drag | undefined

  function clear() {
    const release = ghost && drag?.release
    pointer = undefined
    drag = undefined
    ghost?.remove()
    ghost = undefined
    hover?.classList.remove('drop-hover')
    hover = null
    release?.()
  }

  button.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return
    clear()
    dragged = false
    drag = start()
    if (!drag) return
    x = e.clientX
    y = e.clientY
    pointer = e.pointerId
    button.setPointerCapture(pointer)
  })
  function move(e: PointerEvent) {
    if (e.pointerId !== pointer || !drag) return
    if (!dragged && Math.hypot(e.clientX - x, e.clientY - y) < balance.counter.dragPixels) return
    if (!ghost) {
      dragged = true
      ghost = document.createElement('span')
      ghost.className = 'held-bloom'
      ghost.setAttribute('aria-hidden', 'true')
      ghost.innerHTML = drag.icon
      document.body.append(ghost)
      drag.pickup?.()
    }
    ghost.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px) translate(-50%,-85%)'
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(drag.target) ?? null
    const hit = under && drag.hoverTarget ? drag.hoverTarget(under) : under
    if (hit !== hover) {
      hover?.classList.remove('drop-hover')
      hover = hit
      hover?.classList.add('drop-hover')
    }
  }
  button.addEventListener('pointermove', move)
  // Keep a quick swipe from starting a browser fling and swallowing the next tap.
  button.addEventListener(
    'touchmove',
    (e) => {
      if (pointer !== undefined && e.cancelable) e.preventDefault()
    },
    { passive: false },
  )
  button.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pointer) return
    move(e)
    const drop = drag?.drop,
      destination = hover
    clear()
    if (dragged) drop?.(destination)
  })
  button.addEventListener('lostpointercapture', clear)
  button.addEventListener('pointercancel', clear)
  window.addEventListener('blur', clear)
  window.addEventListener('resize', clear)
  button.addEventListener(
    'click',
    (e) => {
      if (dragged && e.detail) {
        dragged = false
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    true,
  )
  return clear
}

// A long press repeats only the chosen variety on the original tray.
// Releasing after the last stem must not also press the new Wrap button.
export function holdToPlace(button: HTMLButtonElement, begin: () => (() => boolean) | undefined) {
  let timer = 0,
    suppressClick = false
  const stop = () => {
    window.clearTimeout(timer)
    timer = 0
  }
  button.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return
    stop()
    suppressClick = false
    const next = begin()
    if (!next) return
    const repeat = () => {
      suppressClick = true
      if (next()) timer = window.setTimeout(repeat, balance.counter.holdRepeatMs)
    }
    button.setPointerCapture(e.pointerId)
    timer = window.setTimeout(repeat, balance.counter.holdDelayMs)
  })
  button.addEventListener('pointermove', (e) => {
    if (!button.hasPointerCapture(e.pointerId) || !timer) return
    if (!button.contains(document.elementFromPoint(e.clientX, e.clientY))) {
      stop()
      suppressClick = true
    }
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, stop)
  window.addEventListener('blur', stop)
  window.addEventListener('resize', stop)
  button.addEventListener(
    'click',
    (e) => {
      if (suppressClick && e.detail) {
        suppressClick = false
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    true,
  )
}
