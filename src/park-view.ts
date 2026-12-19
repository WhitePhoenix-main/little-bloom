import { Group } from 'three'
import { parkLand } from './scene/park-land'
import { parkKit } from './scene/park-kit'
import { animal } from './scene/animals'
import { batch, type studio } from './scene/lighting'
import type { Bear, Customer } from './sim'
import type { SeasonPark } from './park'
import { parkRules } from './park-levels'
import { parkPitch, cellSize, parkX, parkZ, type ParkFrame } from './park-types'

function visitors(root: Group) {
  const crowd = new Group()
  const actors = [animal('bear'), animal('rabbit'), animal('raccoon')]
  const scale = 0.41
  const guard: Bear = {
    x: 0,
    z: 0,
    yaw: 0,
    distance: 0,
    walking: false,
    stride: 0,
    flower: null,
    phase: 'idle',
    progress: 0,
    target: null,
  }
  const cast: (Bear | Customer)[] = [
    guard,
    ...(['rabbit', 'raccoon'] as const).map(
      (kind, id) => ({ ...guard, kind, id, leaving: false, paidAt: null }) as Customer,
    ),
  ]
  root.add(crowd)
  for (const a of actors) {
    a.root.scale.multiplyScalar(scale)
    crowd.add(a.root)
  }
  const upload = batch(crowd, true)
  let paths: number[][] = [],
    frame: ParkFrame,
    entry = 0,
    elapsed = 0
  function show(g: SeasonPark, next: ParkFrame) {
    if (frame?.showcase !== next.showcase || frame?.index !== next.index) elapsed = 0
    frame = next
    paths = g.walkPaths()
    entry = g.level.entry
  }
  const approach = (x: number, b: number, dt: number) => x + (b - x) * (1 - Math.exp(-dt * 12))
  function update(time: number, dt: number) {
    elapsed += dt
    const { w, h, cells, showcase } = frame
    for (let n = 0; n < actors.length; n++) {
      const avatar = actors[n],
        a = cast[n]
      const path = paths[n % paths.length]
      const travel = !!(showcase && path?.length > 1)
      const last = travel ? path.length - 1 : 0
      const laps = last + 1.6
      const t = travel ? ((elapsed * parkRules.walkSpeed) / cellSize + (n * laps) / 3) % laps : 0
      const p = Math.min(t, last),
        j = Math.min(Math.floor(p), last - 1)
      avatar.root.visible = travel ? n < Math.min(3, last) : n === 0
      if (!avatar.root.visible) continue
      const i = travel ? path[j] : entry,
        next = travel ? path[j + 1] : entry
      const fromX = parkX(i, w),
        fromZ = parkZ(i, w, h),
        dx = parkX(next, w) - fromX,
        dz = parkZ(next, w, h) - fromZ
      const f = travel ? p - j : 0
      const angle = travel && t < last ? Math.atan2(dx, dz) : -0.28 + Math.sin(time * 1.1 + n) * 0.23
      const diff = Math.atan2(Math.sin(angle - a.yaw), Math.cos(angle - a.yaw))
      a.yaw = elapsed < 0.05 ? angle : a.yaw + approach(0, diff, dt)
      a.x = fromX + dx * f
      a.z = fromZ + dz * f
      a.walking = travel && t < last
      a.stride = approach(a.stride, a.walking ? 1 : 0, dt)
      a.distance += ((dt * parkRules.walkSpeed) / scale) * a.stride
      const joy = travel && t >= last ? Math.sin(((t - last) / 1.6) * Math.PI) : 0
      const d = travel ? Math.min(1, t * 3.4, (laps - t) * 3.4) : 1
      avatar.root.scale.setScalar((n === 0 ? 1.074 : 0.764) * scale * Math.max(0.003, d))
      avatar.pose(a, guard, time, false, joy)
      const over = cells[i].kind === 8 ? 1 - f : cells[next].kind === 8 ? f : 0
      avatar.root.position.y = 0.045 + 0.115 * over ** 2
    }
    upload()
  }
  return { show, update }
}

export function parkView(stage: ReturnType<typeof studio>) {
  const root = new Group()
  const land = parkLand(root),
    kit = parkKit(root),
    guests = visitors(root)
  const field = document.getElementById('park-field')!
  const grid = document.getElementById('park-grid')!
  stage.scene.add(root)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let w = 0,
    h = 0,
    time = 0,
    last = '',
    walk = false
  function resize() {
    const { x, y, width, height } = field.getBoundingClientRect()
    const key = [w, h, x, y, width, height, innerWidth, innerHeight].join()
    if (key === last || !width || !height) return
    last = key
    const depth = cellSize * Math.sin(parkPitch)
    const scale = Math.min(width / (w * cellSize + 0.95), height / (h * depth + 1.43))
    const centre = y + height / 2 + 0.24 * scale
    grid.style.width = w * cellSize * scale + 'px'
    grid.style.height = h * depth * scale + 'px'
    grid.style.top = centre - y + 'px'
    grid.style.setProperty('--extent', String(w))
    grid.style.setProperty('--pitch', cellSize * scale + 'px')
    stage.resize(
      innerWidth / scale,
      innerHeight / scale,
      parkPitch,
      (x + width / 2 - innerWidth / 2) / scale,
      (centre - innerHeight / 2) / scale,
    )
  }
  function show(g: SeasonPark, showcase: boolean) {
    root.visible = true
    walk = showcase
    const frame = { ...g.frame, showcase }
    w = frame.w
    h = frame.h
    land.show(frame)
    kit.show(frame)
    guests.show(g, frame)
  }
  return {
    resize,
    show,
    hide() {
      last = ''
      root.visible = false
    },
    draw(dt: number) {
      time += dt
      const t = reduce.matches ? 0 : time
      land.update(t, dt)
      kit.update(t, dt)
      guests.update(t, reduce.matches && !walk ? 0 : dt)
      stage.draw()
    },
  }
}
