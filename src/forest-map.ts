import { forestBear } from './forest-bear'
import { balance } from './shop'
import wide from './art/forest.webp?inline'
import tall from './art/forest-tall.webp?inline'

// The SVG road and its button positions share the same parabola. The two
// short tails follow the bend towards the bridge and the pier.
const roadEdge = 773
const drop = 60
export const forestRoute = `<svg class="forest-route" aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs><linearGradient id="forest-thread">
    <stop stop-color="#fffdf4" stop-opacity="0"/>
    <stop offset=".12" stop-color="#fffdf4"/>
  </linearGradient></defs>
  <path d="M-366 597 C-266 678 -147 738 0 ${roadEdge} Q500 ${roadEdge + 2 * drop} 1000 ${roadEdge} C1230 723 1550 779 1940 564"
    fill="none" stroke="url(#forest-thread)" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
</svg>`

export function forestPosition(i: number, count: number) {
  const x = i / Math.max(1, count - 1)
  const y = roadEdge + 4 * drop * x * (1 - x)
  return `style="left:${100 * x}%;top:${y / 10}%"`
}

const glints = [
  [9.5, 39],
  [16, 36],
  [3, 69],
  [8, 76],
  [13, 32],
]
  .map(
    ([x, y], i) => `<i class="forest-glint" style="left:${x}%;top:${y}%;animation-delay:-${i * 0.77}s"></i>`,
  )
  .join('')

// Both paintings use the same 16:9 play area. The portrait one extends
// above and below it so the bear, lantern and interactive path stay aligned.
const laurel = Array.from(
  { length: 26 },
  (_, i) =>
    `<g transform="rotate(${i * 13 - 162.5} 50 50)"><path d="M50 95Q30 99 37 83Q47 82 50 95" fill="#ffcd27" stroke="#ad5a1b" stroke-width="1"/><path d="M48 93L39 85" stroke="#fff4af" stroke-width="2"/></g>`,
).join('')
export const forestScene = `<svg class="gold-laurel" viewBox="0 0 100 100" aria-hidden="true">${laurel}<path d="M50 93Q29 75 29 94Q29 107 50 96Q70 108 70 94Q70 75 50 93" fill="#e94a29" stroke="#ab3725" stroke-width="2"/><circle cx="50" cy="94" r="5" fill="#ffe146"/></svg><picture aria-hidden="true">
  <source media="(max-aspect-ratio: 3/2)" srcset="${tall}">
  <img draggable="false" alt="" class="forest-picture" src="${wide}">
</picture>
<div class="forest-host" aria-hidden="true">${forestBear}</div>
<div class="forest-light" aria-hidden="true"></div>${glints}`

// Drag the illustrated layer, leaving the shortcut buttons and the HUD fixed.
// Capture only after a real drag so a tap on a level still reaches that button.
export function forestPan(
  panel: HTMLElement,
  world: HTMLElement,
  sign: HTMLElement,
  turn: (delta: number) => void,
) {
  let x = 0
  let pointer: number | null = null
  let start = 0,
    onPath = false
  let origin = 0
  let limit = 0
  let edge = 0
  function move(to: number) {
    x = Math.max(-limit, Math.min(to, limit))
    world.style.setProperty('--pan', x + 'px')
    sign.hidden = x > edge
  }
  function center() {
    pointer = null
    panel.classList.remove('dragging')
    if (!panel.classList.contains('forest')) return
    const width = world.offsetWidth
    limit = Math.max(0, (width - panel.clientWidth) / 2)
    edge = panel.clientWidth / 2 - width * 0.48
    panel.classList.toggle('pannable', limit > 0)
    move(0)
  }
  new ResizeObserver(center).observe(world)
  window.addEventListener('resize', center)
  panel.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !panel.classList.contains('forest')) return
    if ((e.target as Element).closest('.home-shortcuts, .forest-dock, .forest-sides, .forest-pages, dialog'))
      return
    onPath = !!(e.target as Element).closest('.bloom-journey')
    start = e.clientX
    origin = x
    pointer = e.pointerId
  })
  panel.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return
    if (!panel.hasPointerCapture(pointer)) {
      if (Math.abs(e.clientX - start) < balance.forestMap.dragThresholdPx) return
      panel.setPointerCapture(pointer)
      panel.classList.add('dragging')
    }
    move(origin + e.clientX - start)
  })
  // Keep the browser from treating the next tap as a stop for inertial
  // scrolling. Only consume gestures already captured by the map.
  panel.addEventListener(
    'touchmove',
    (e) => {
      if (e.cancelable && pointer !== null && panel.hasPointerCapture(pointer)) e.preventDefault()
    },
    { passive: false },
  )
  const end = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return
    if (
      e.type === 'pointerup' &&
      Math.abs(e.clientX - start) >= balance.forestMap.swipePx &&
      (onPath || !limit)
    ) {
      const delta = e.clientX < start ? 1 : -1
      turn(delta)
    }
    pointer = null
    panel.classList.remove('dragging')
  }
  panel.addEventListener('pointerup', end)
  panel.addEventListener('pointercancel', end)
  world.addEventListener('focusin', (e) => {
    if (!x || !panel.classList.contains('forest')) return
    const rect = (e.target as HTMLElement).getBoundingClientRect()
    if (rect.left < 0 || rect.right > panel.clientWidth) move(0)
  })
  return center
}
