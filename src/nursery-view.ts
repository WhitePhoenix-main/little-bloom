import { Group } from 'three'
import { conservatory } from './scene/conservatory'
import { cultivars } from './scene/cultivars'
import type { studio } from './scene/lighting'
import type { Nursery } from './nursery'
import type { Trails } from './trails'

const angle = 0.36
export function nurseryView(stage: ReturnType<typeof studio>) {
  const root = new Group()
  const room = conservatory(root),
    flowers = cultivars(root)
  stage.scene.add(root)
  let time = 0,
    count = -1
  const area = document.getElementById('pot-zone')!
  const targets = document.getElementById('pot-targets')!
  let last = ''
  function resize() {
    const box = area.getBoundingClientRect()
    const label = Number.parseFloat(getComputedStyle(area).getPropertyValue('--label'))
    const key = [innerWidth, innerHeight, box.top, box.left, box.width, box.height, label].join()
    if (last === key) return
    last = key
    const available = Math.max(1, box.height - label - 14)
    const scale = Math.max(1, Math.min(box.width / 6.78, available / 4.18))
    const y = box.top + available / 2 + 0.87 * scale
    const x = box.left + box.width / 2
    stage.resize(
      innerWidth / scale,
      innerHeight / scale,
      angle,
      (x - innerWidth / 2) / scale,
      (y - innerHeight / 2) / scale,
    )
    targets.style.width = 6.6 * scale + 'px'
    targets.style.top = y - box.top - 2.67 * scale + 'px'
    targets.style.height = 3.91 * scale + label + 'px'
  }
  function show(n: Nursery, t: Trails, animate = false, inspect = -1) {
    root.visible = true
    if (count !== n.completed) {
      count = n.completed
      room.show(count)
    }
    flowers.decorate(t.pin, t.gold(t.pin))
    if (inspect >= 0) flowers.show(-1, -1, inspect, false)
    else flowers.show(n.pair[0], n.pair[1], n.result, animate)
  }
  function draw(dt: number) {
    time += dt
    room.update(time, dt)
    flowers.update(time, dt)
    stage.draw()
  }
  return {
    resize,
    show,
    draw,
    hide: () => {
      root.visible = false
      last = ''
    },
  }
}
