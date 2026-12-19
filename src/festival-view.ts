import { Group } from 'three'
import type { FestivalFrame } from './festival-types'
import type { studio } from './scene/lighting'
import { kit, pitch, spacing, depth } from './scene/festival-parts'
import { fairground } from './scene/festival-ground'
import { venue } from './scene/festival-venue'
import { displays } from './scene/festival-exhibits'
import { sparkle } from './scene/festival-fx'
import { troupe } from './scene/festival-cast'

export function festivalView(stage: ReturnType<typeof studio>) {
  const root = new Group()
  const ground = fairground(root),
    backdrop = kit(root, false),
    props = kit(root, true)
  const players = troupe(root),
    stands = displays(root, props)
  const field = document.getElementById('fest-field')!,
    grid = document.getElementById('fest-grid')!
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let frame: FestivalFrame | undefined
  let time = 0,
    elapsed = 0,
    last = '',
    scenery = ''
  stage.scene.add(root)
  function resize() {
    const { x, y, width, height } = field.getBoundingClientRect()
    if (!width || !height) return
    const key = [x, y, width, height, innerWidth, innerHeight].join()
    const quality = stage.stats()
    stands.quality(quality.mode === 'eco' || (quality.mobile && quality.mode === 'auto'))
    if (last === key) return
    last = key
    const scale = Math.min(width / 9.81, height / 10.36)
    const centre = y + height / 2 + 0.569 * scale
    grid.style.width = 3 * spacing * scale + 'px'
    grid.style.height = 3 * depth * Math.sin(pitch) * scale + 'px'
    grid.style.top = centre - y - 0.908 * scale + 'px'
    grid.style.setProperty('--pitch', spacing * scale + 'px')
    stage.resize(
      innerWidth / scale,
      innerHeight / scale,
      pitch,
      (x + width / 2 - innerWidth / 2) / scale,
      (centre - innerHeight / 2) / scale,
    )
  }
  function show(next: FestivalFrame) {
    const reset = !root.visible || frame?.program !== next.program || frame.finale !== next.finale
    root.visible = true
    if (reset) elapsed = 0
    frame = next
    const key = [next.program, next.accent, next.props?.join(), next.finale && next.stars].join('/')
    if (scenery !== key) {
      scenery = key
      ground.show(next.program)
      venue(backdrop, next)
    }
    players.show(next)
    stands.show(next, reset)
  }
  return {
    resize,
    show,
    hide() {
      root.visible = false
      last = ''
    },
    draw(dt: number) {
      if (!frame) return
      time += dt
      elapsed += dt
      const t = reduce.matches ? 0 : time
      const phase = elapsed % 11
      ground.update(t)
      props.start()
      stands.update(frame, t, dt, phase, reduce.matches)
      players.update(frame, t, elapsed, reduce.matches)
      sparkle(props, frame, t, phase, reduce.matches)
      props.commit()
      stage.draw()
    },
  }
}
