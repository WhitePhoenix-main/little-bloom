import { Group } from 'three'
import { craftCast } from './scene/craft-cast'
import { craftStreet } from './scene/craft-street'
import type { studio } from './scene/lighting'
import type { CraftStreet } from './craft'

const pitch = 0.79
export const craftDepth = Math.sin(pitch)
export type Activity = { product: number; deliver?: boolean }
export function craftView(stage: ReturnType<typeof studio>) {
  const root = new Group()
  const street = craftStreet(root)
  const cast = craftCast(root)
  const field = document.getElementById('craft-field')!
  stage.scene.add(root)
  let time = 0,
    last = ''
  function resize() {
    const { x, y, width, height } = field.getBoundingClientRect()
    const key = [x, y, width, height, innerWidth, innerHeight].join()
    if (key === last || !width || !height) return
    last = key
    const scale = Math.min(width / 11.6, height / 10.5)
    stage.resize(
      innerWidth / scale,
      innerHeight / scale,
      pitch,
      (x + width / 2 - innerWidth / 2) / scale,
      (y + height / 2 - innerHeight / 2) / scale,
    )
    field.style.setProperty('--craft-unit', scale + 'px')
  }
  function show(game: CraftStreet, station: number, action?: Activity) {
    root.visible = true
    const j = game.job
    street.show(j.unlocked, station, game.decor, j.event)
    cast.show(j.hero, station, game.decor[j.hero])
    if (!action) cast.clear()
    if (action?.deliver) cast.deliver(action.product)
    else if (action) {
      street.work(station)
      cast.work(station, action.product)
    }
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  return {
    show,
    resize,
    hide() {
      last = ''
      root.visible = false
    },
    draw(dt: number) {
      time += dt
      street.update(reduce.matches ? 0 : time, dt)
      cast.update(reduce.matches ? 0 : time, dt)
      stage.draw()
    },
  }
}
