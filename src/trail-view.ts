import { Group } from 'three'
import { glade } from './scene/glade'
import { pollination } from './scene/pollination'
import { incline as angle } from './scene/pollination-models'
import type { studio } from './scene/lighting'
import type { Trails } from './trails'

const slope = Math.sin(angle)
const aimHeight = 0.11 * Math.cos(angle)

export function trailView(stage: ReturnType<typeof studio>) {
  const root = new Group()
  const setting = glade(root)
  const board = pollination(root)
  stage.scene.add(root)
  let owner: Trails | undefined
  let index = -1,
    size = 0,
    scale = 1,
    x = 0,
    y = 0,
    time = 0
  function resize() {
    const w = innerWidth,
      h = innerHeight
    const rails = matchMedia('(max-height: 540px) and (min-aspect-ratio: 4/3)').matches
    const atlas = document.getElementById('atlas')!.getBoundingClientRect()
    const stats = document.getElementById('flight-stats')!.getBoundingClientRect()
    const footer = document.getElementById('flight-footer')!.getBoundingClientRect()
    const top = rails ? 8 : Math.max(atlas.bottom, stats.bottom) + 8
    const bottom = rails ? h - 8 : footer.top - 6
    const left = rails ? Math.max(stats.right, atlas.right) + 6 : 0
    const right = rails ? footer.left - 6 : w
    scale = Math.max(1, Math.min((right - left) / (size + 0.54), (bottom - top) / (size * slope + 0.85)))
    x = (left + right) / 2
    y = (top + bottom) / 2 + scale * 0.05
    stage.resize(w / scale, h / scale, angle, (x - w / 2) / scale, (y - h / 2) / scale)
  }
  function show(trail: Trails) {
    if (owner !== trail || index !== trail.index || !root.visible) {
      owner = trail
      index = trail.index
      size = trail.level.size
      setting.show(size, trail.chapter)
      board.show(trail.level, trail.chapter)
    }
    root.visible = true
    board.decorate(trail.pin, trail.gold(trail.pin))
  }
  function point(i: number) {
    return {
      x: x + ((i % size) - (size - 1) / 2) * scale,
      y: y + ((Math.floor(i / size) - (size - 1) / 2) * slope - aimHeight) * scale,
    }
  }
  function hit(px: number, py: number) {
    const col = Math.floor((px - x) / scale + size / 2)
    const row = Math.floor(((py - y) / scale + aimHeight) / slope + size / 2)
    return col >= 0 && col < size && row >= 0 && row < size ? row * size + col : -1
  }
  function draw(trail: Trails, hint: number, dt: number) {
    time += dt
    setting.update(time, dt)
    board.update(trail.path, hint, time, dt)
    stage.draw()
  }
  return {
    show,
    hide: () => {
      root.visible = false
    },
    hit,
    point,
    draw,
    resize,
  }
}
