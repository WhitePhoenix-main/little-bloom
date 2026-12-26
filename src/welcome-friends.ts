import { balance } from './shop'
import { animateGuest, guestLayers } from './scene/guest-layers'
import { guestHeight, type GazeTarget } from './scene/guest-motion'
import { guestPaint, move, n, portraits, zoom } from './scene/guest-paint'
import { playerGlances, welcomeMotion } from './welcome-motion'
import chest from './art/gift.webp?inline'
import flowers from './art/bouquet.webp?inline'

const { welcome, counter } = balance
const motion = welcome.friends

// Preserve the corners and scale of the original portraits. Counter coordinates
// have the origin at the centre of the frame and the waist at guestHeight.
function portrait(kind: number, prop = '') {
  const { x, y, w, h, cx, cy } = portraits[kind]
  const box = [(x - cx) * zoom, guestHeight + (y - cy) * zoom, w * zoom, h * zoom]
  const { figure, fingers } = guestLayers(kind)
  // The bear grips the sides of the chest. The flowers fan out in front of the raccoon's paws.
  const art = guestPaint(kind) + figure + (kind === 1 ? fingers + prop : prop + fingers)
  const parts = art.replace(/url\(#|id="|href="#/g, (token) => token + 'welcome-' + kind + '-')
  return `<svg class="friend-${prop ? 'front' : 'back'}" data-friend="${kind}" viewBox="${box.map(n).join(' ')}">${parts}</svg>`
}

export function friends() {
  const box = `<image class="friend-gift" href="${chest}" x="-61" y="-71" width="123" height="123"/>`
  const bouquet = `<image class="friend-gift" href="${flowers}" x="-103" y="-66" width="116" height="116"/>`
  return `<div class="welcome-friends left" aria-hidden="true">${portrait(0)}${portrait(2, box)}</div>
    <div class="welcome-friends right" aria-hidden="true">${portrait(3)}${portrait(1, bouquet)}</div>`
}

function friend(actor: SVGElement) {
  const kind = Number(actor.dataset.friend)
  const lane = kind % 2
  const animate = animateGuest(
    { kind, lane },
    (name) => Array.from(actor.querySelectorAll<SVGElement>('[data-' + name + ']')),
    motion.shoulderFollow,
  )
  const gift = actor.querySelector('.friend-gift')
  return (
    elapsed: number,
    reduced: boolean,
    target: GazeTarget | undefined,
    look?: { kind: number; contact: number },
  ) => {
    const pose = welcomeMotion(kind, elapsed, reduced)
    const gaze = target && look?.contact && look.kind === kind ? { ...target, contact: look.contact } : target
    const { far, near } = animate(pose, true, gaze)
    if (gift) {
      const a = far.wrist
      const b = near.wrist
      const roll = Math.atan2(b.y - a.y, b.x - a.x) * (180 / Math.PI)
      const tilt = motion.offerTilt ? motion.offerTilt * Math.tanh(roll / motion.offerTilt) : 0
      gift.setAttribute('transform', move((a.x + b.x) / 2, (a.y + b.y) / 2, (lane ? -13 : -9) + tilt))
    }
  }
}

// A reload can reopen an unclaimed gift. Remember only who went first in this tab.
function greetingGlances() {
  const key = 'little-bloom:welcome-first'
  try {
    const glances = playerGlances(Math.random, Number(sessionStorage.getItem(key) ?? -1))
    sessionStorage.setItem(key, String(glances(0).kind))
    return glances
  } catch {
    return playerGlances()
  }
}

export function greet(dialog: HTMLDialogElement, reduced: MediaQueryList) {
  const button = dialog.querySelector<HTMLElement>('#welcome-claim')!
  const portraits = Array.from(dialog.querySelectorAll<SVGSVGElement>('[data-friend]'))
  const actors = portraits.map(friend)
  const glances = greetingGlances()
  // Read layout together, only while the pairs slide in or the layout changes.
  // The SVG matrix accounts for the crop, tilt and scale of each portrait.
  function targets() {
    const box = button.getBoundingClientRect()
    const center = new DOMPoint(box.left + box.width / 2, box.top + box.height / 2)
    return portraits.map((portrait) => {
      const matrix = portrait.getScreenCTM()
      if (!matrix || !matrix.a) return
      const { x, y } = center.matrixTransform(matrix.inverse())
      return { x, y, ...motion.gaze }
    })
  }
  let focus: ReturnType<typeof targets> | undefined
  const start = performance.now() + welcome.mapMs
  const maxStep = 1000 / counter.guests.walk.minMotionFps
  const resting = Math.max(...motion.helloDelayMs.map((ms, i) => ms + 1000 * counter.guests.settle[i]))
  let previous = start
  let elapsed = 0
  let frame = 0
  function paint(now: number) {
    if (!dialog.open) return
    if (now >= start || reduced.matches) {
      // Re-enabling motion resumes idle poses without a second entrance.
      if (reduced.matches) {
        dialog.classList.add('friends-in-place')
        elapsed = Math.max(elapsed, resting)
      } else elapsed += Math.min(maxStep, Math.max(0, now - previous))
      previous = Math.max(now, start)
      const points = focus ?? targets()
      if (elapsed >= welcome.entranceMs) focus = points
      const look = reduced.matches ? undefined : glances(elapsed)
      actors.forEach((update, i) => update(elapsed, reduced.matches, points[i], look))
    }
    if (!reduced.matches) frame = requestAnimationFrame(paint)
  }
  function change() {
    cancelAnimationFrame(frame)
    focus = undefined
    paint(performance.now())
  }
  const resize = new ResizeObserver(change)
  resize.observe(dialog)
  reduced.addEventListener('change', change)
  dialog.addEventListener(
    'close',
    () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      reduced.removeEventListener('change', change)
    },
    { once: true },
  )
  paint(start)
}
