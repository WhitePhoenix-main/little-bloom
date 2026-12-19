import { Group } from 'three'
import { cascade } from './scene/cascade'
import { streamBank } from './scene/stream-bank'
import type { studio } from './scene/lighting'
import { regionOf, type Terraces } from './stream'
import type { CascadeFrame, Weather } from './stream-types'

export type Watering = { frame: CascadeFrame; weather: Weather }
const angle = 0.79
const project = (y: number, z: number) => Math.sin(angle) * z - Math.cos(angle) * y
export function streamView(stage: ReturnType<typeof studio>) {
  const root = new Group()
  const bank = streamBank(root),
    beds = cascade(root)
  stage.scene.add(root)
  const area = document.getElementById('stream-field')!
  const overlay = document.getElementById('water-targets')!
  let last = '',
    time = 0
  function resize() {
    const rect = area.getBoundingClientRect()
    const key = [rect.width, rect.height, rect.left, rect.top, innerWidth, innerHeight].join()
    if (key === last) return
    last = key
    const scale = Math.min(rect.width / 8.45, rect.height / 8.45)
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2 + 0.5 * scale
    stage.resize(
      innerWidth / scale,
      innerHeight / scale,
      angle,
      (x - innerWidth / 2) / scale,
      (y - innerHeight / 2) / scale,
    )
    overlay.style.setProperty('--step', scale + 'px')
    overlay.style.setProperty('--gate-y', project(1.2, -4.15) * scale + 'px')
    overlay.style.setProperty('--row-y', project(-0.55, 2.58) * scale + 'px')
    overlay.style.top = y - rect.top + 'px'
  }
  function show(s: Terraces, event?: Watering) {
    root.visible = true
    const r = regionOf(s.index)
    const weather = event?.weather ?? s.level.weather[Math.min(s.cursor, s.level.weather.length - 1)]
    bank.show(r, weather, s.wins(r))
    const f = event?.frame ?? s.frame()
    beds.show(event ? f : { ...f, won: s.won }, !!event)
  }
  function draw(dt: number) {
    time += dt
    bank.update(time, dt)
    beds.update(time, dt)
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
