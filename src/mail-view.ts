import { Group, InstancedMesh, SphereGeometry, MeshBasicMaterial, Matrix4, Color } from 'three'
import { postboat } from './scene/postboat'
import { archipelago } from './scene/archipelago'
import type { studio } from './scene/lighting'
import { archipelagoOf, type IslandPost } from './mail'
import { ports, type Sailing } from './mail-types'
import { closed, rough, tide } from './mail-rules'

const pitch = 0.94
export const screenZ = Math.sin(pitch)

function channelDots(root: Group) {
  const dots = new InstancedMesh(new SphereGeometry(1, 8, 6), new MeshBasicMaterial(), 12 * 14)
  dots.frustumCulled = false
  root.add(dots)
  const matrix = new Matrix4(),
    color = new Color()
  let paths: { ax: number; az: number; dx: number; dz: number; used: boolean; n: number }[] = []
  function show(m: IslandPost, first?: Sailing) {
    const v = m.level,
      s = first ?? m.forecast,
      phase = tide(v, s.turn)
    const stops = [m.state.at, ...m.plan.map((p) => p.to)]
    if (first) stops.unshift(first.at)
    let id = 0
    paths = v.lanes.map((l) => {
      const [x, z] = ports[l.a],
        [u, w] = ports[l.b]
      const dx = u - x,
        dz = w - z
      const self = l.a === s.at || l.b === s.at
      const forward = stops.findIndex((a, i) => a === l.a && stops[i + 1] === l.b)
      const reverse = stops.findIndex((a, i) => a === l.b && stops[i + 1] === l.a)
      const used = forward >= 0 || reverse >= 0
      const flip = reverse > forward
      color.set(
        used
          ? 0xffe569
          : closed(l, phase)
            ? m.crew === 2
              ? 0xeed4ff
              : 0xf69781
            : rough(l, phase)
              ? 0xffc48a
              : self
                ? 0xfffef0
                : 0xc2eced,
      )
      const n = Math.max(2, Math.round((Math.hypot(dx, dz) - 2.15) / (used ? 0.19 : 0.295)))
      for (let i = 0; i < n; i++) dots.setColorAt(id++, color)
      return { ax: flip ? u : x, az: flip ? w : z, dx: flip ? -dx : dx, dz: flip ? -dz : dz, used, n }
    })
    dots.count = id
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true
  }
  function update(time: number) {
    let id = 0
    for (const { ax, az, dx, dz, used, n } of paths) {
      const gap = 1.1 / Math.hypot(dx, dz)
      for (let i = 0; i < n; i++) {
        const k = (i + (used ? (time * 2.35) % 1 : 0.5)) / n
        const t = gap + k * (1 - 2 * gap),
          r = used ? 0.085 : 0.062
        matrix.makeScale(r, 0.038, r).setPosition(ax + dx * t, 0.129, az + dz * t)
        dots.setMatrixAt(id++, matrix)
      }
    }
    dots.instanceMatrix.needsUpdate = true
  }
  return { show, update }
}

export function mailView(stage: ReturnType<typeof studio>) {
  const root = new Group()
  const sea = archipelago(root),
    routes = channelDots(root),
    boat = postboat(root)
  stage.scene.add(root)
  const area = document.getElementById('mail-field')!
  let last = '',
    time = 0
  function resize() {
    const rect = area.getBoundingClientRect()
    const key = [rect.width, rect.height, rect.x, rect.y, innerWidth, innerHeight].join()
    if (key === last) return
    last = key
    const scale = Math.min(rect.width / 10.1, rect.height / 10.1)
    stage.resize(
      innerWidth / scale,
      innerHeight / scale,
      pitch,
      (rect.x + rect.width / 2 - innerWidth / 2) / scale,
      (rect.y + rect.height / 2 - innerHeight / 2) / scale,
    )
    area.style.setProperty('--unit', scale + 'px')
  }
  function show(m: IslandPost, before?: Sailing) {
    root.visible = true
    const region = archipelagoOf(m.index)
    sea.show(region, !!tide(m.level, (before ?? m.forecast).turn), m.wins(region))
    routes.show(m, before)
    boat.show(m.frame(before), !!before)
  }
  function draw(dt: number) {
    time += dt
    routes.update(time)
    boat.update(time, dt, sea.update(time, dt))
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
