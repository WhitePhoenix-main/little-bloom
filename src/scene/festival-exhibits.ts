import type { FestivalFrame, Exhibit } from '../festival-types'
import { BufferGeometry, Group, InstancedMesh } from 'three'
import { cultivar, tints } from './corolla'
import {
  type Kit,
  blossom,
  gold,
  knot,
  wood,
  bronze,
  ribbons,
  ivory,
  pitch,
  tau,
  xOf,
  zOf,
  sides,
} from './festival-parts'
import { batch } from './lighting'
import { group } from './primitives'
import { smooth } from './flowers'

function carriage(k: Kit, c: number, travel: number) {
  k.bar(wood, 0, 0.444, 0, 1.733, 0.322, 1.386)
  k.bar(c, 0, 0.595, 0, 1.804, 0.154, 1.424)
  for (const s of sides)
    for (const e of sides) {
      const z = 0.655 * s
      k.disk(bronze, e * 0.582, 0.253, z, 0.253, 0.139, 0.253, Math.PI / 2)
      k.disk(gold, e * 0.582, 0.253, z + s * 0.082, 0.179, 0.046, 0.179, Math.PI / 2)
      k.bead(c, e * 0.582, 0.253, z + s * 0.126, 0.095)
      if (s > 0) k.bar(ivory, e * 0.582, 0.253, z + 0.148, 0.263, 0.045, 0.03, 0, 0, -travel / 0.253)
    }
  k.bar(ivory, 0, 0.678, 0, 1.568, 0.083, 1.253)
}
function skiff(k: Kit, c: number) {
  k.ball(0x9b4726, 0, 0.171, 0, 1.029, 0.4, 0.721)
  k.ball(c, 0, 0.357, 0, 1.061, 0.269, 0.734)
  k.ring(gold, 0, 0.492, 0, 0.993, 0.65, 0.749, -Math.PI / 2)
  k.disk(0xffcc88, 0, 0.509, 0, 0.888, 0.159, 0.59)
  for (const s of sides) {
    k.bead(ivory, 0.915 * s, 0.456, 0, 0.178, 0.239, 0.23, -0.131, 0, -s * 0.665)
    k.bead(gold, s * 1.019, 0.625, 0, 0.079)
  }
}
function podium(k: Kit, c: number) {
  k.disk(0x542a8e, 0, 0.256, 0, 0.905, 0.418, 0.905)
  k.disk(gold, 0, 0.159, 0, 0.945, 0.093, 0.945)
  k.disk(0xede0ff, 0, 0.445, 0, 0.88, 0.107, 0.88)
  k.disk(c, 0, 0.505, 0, 0.79, 0.087, 0.79)
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12
    const x = 0.912 * Math.sin(a),
      z = 0.912 * Math.cos(a)
    k.lamp(0xfff0a3, x, 0.312, z, 0.043)
  }
}
function decorate(k: Kit, exhibit: Exhibit, accent: number, z: number) {
  const { decor, port, gardenGold, voyageGold } = exhibit
  if (!decor) knot(k, 0, 0.405, z, 0.59, accent)
  else if (decor === 1) {
    for (const s of sides) {
      const x = s * 0.542
      k.disk(0xac5e27, x, 0.732, 0.417, 0.052, 0.548, 0.052)
      k.bead(gold, x, 1.057, 0.417, 0.146, 0.182, 0.146)
      k.lamp(0xfffa8e, x, 1.131, 0.51, 0.096)
      k.disk(accent, x, 1.253, 0.417, 0.115, 0.056, 0.115)
      k.glow(x, 1.153, 0.564, 0.45)
    }
  } else {
    k.ring(0x3d9734, 0, 0.466, z, 0.286, 0.24, 0.658, -0.424)
    for (let j = 0; j < 10; j++) {
      const a = (j * tau) / 10
      k.bead(
        j % 2 ? 0xa2d342 : 0x5bb436,
        0.29 * Math.cos(a),
        0.466 + 0.21 * Math.sin(a),
        z - 0.1 * Math.sin(a),
        0.063,
        0.118,
        0.074,
        -0.4,
        0,
        a + 0.32,
      )
    }
    for (const s of sides) k.bead(accent, s * 0.089, 0.261, z + 0.134, 0.074)
  }
  for (const s of sides) {
    const star = s < 0 ? gardenGold : voyageGold
    if (star) k.gem(0xffdb44, s * 0.358, 0.44, z - 0.009, 0.102, 0.102, 0.102, -pitch)
  }
  if (port === 1) {
    k.string(wood, 0.583, 0.668, -0.344, 0.583, 1.536, -0.344, 0.028)
    k.bar(accent, 0.758, 1.372, -0.34, 0.354, 0.222, 0.056)
    k.bead(gold, 0.583, 1.55, -0.345, 0.061)
  } else {
    k.bead(0x76ad47, -0.561, 0.856, -0.123, 0.163, 0.279, 0.124, 0.125, 0, 0.609)
    blossom(k, -0.616, 1.021, -0.08, 0.179, ivory)
  }
}

function display(k: Kit, id: number, e: Exhibit | null, accent: number, travel: number) {
  const c = e ? [accent, 0xffab13, 0x52c387][e.decor] : accent
  if (id === 0) carriage(k, c, travel)
  if (id === 1) skiff(k, c)
  if (id === 2) podium(k, c)
  const top = [0.73, 0.603, 0.57][id]
  if (e) {
    k.disk(0x5e9f37, 0, top, 0, 0.563, 0.082, 0.511)
    for (let j = 0; j < 6; j++) {
      const a = (tau * j) / 6
      k.bead(
        j % 2 ? 0x99cc45 : 0x5ac447,
        0.422 * Math.sin(a),
        top + 0.082,
        0.411 * Math.cos(a),
        0.156,
        0.098,
        0.279,
        -0.19,
        a,
      )
    }
    decorate(k, e, accent, [0.748, 0.722, 0.94][id])
  } else {
    k.disk(id === 2 ? 0x5b358d : 0xf9cf94, 0, top, 0, 0.528, 0.059, 0.477)
    for (let j = 0; j < 5; j++) {
      const a = (tau * j) / 5
      k.bead(
        id === 2 ? 0xbc96ff : 0xffe6b2,
        0.216 * Math.sin(a),
        top + 0.032,
        0.213 * Math.cos(a),
        0.114,
        0.062,
        0.197,
        0,
        a,
      )
    }
    k.bead(id === 2 ? ivory : gold, 0, top + 0.035, 0, 0.113, 0.082, 0.113)
  }
  return top
}

// A flower here is about 40 pixels across on a phone. Keep the silks,
// normals and colours of the nursery plant and skip alternate vertices of
// each swept ring. The first pole is shared by all triangles in the cap.
function smallerPetals(source: BufferGeometry) {
  const index = source.index
  if (!index || !source.getAttribute('glaze')) return source
  let sides = 0
  while (sides * 3 < index.count && index.getX(3 * sides) === 0) sides++
  const last = source.getAttribute('position').count - 1
  const rings = (last - 1) / sides
  if (!Number.isInteger(rings) || sides % 2 || rings < 5) return source
  const triangles: number[] = []
  for (let j = 0; j < sides; j += 2) {
    let a = 1 + j,
      b = 1 + ((j + 2) % sides)
    triangles.push(0, a, b)
    for (let row = 2; row < rings + 1; row += 2) {
      const step = sides * (row === rings ? 1 : 2)
      triangles.push(a, a + step, b + step, a, b + step, b)
      a += step
      b += step
    }
    triangles.push(a, last, b)
  }
  const compact = new BufferGeometry()
  for (const [name, attr] of Object.entries(source.attributes)) compact.setAttribute(name, attr)
  return compact.setIndex(triangles)
}

export function displays(root: Group, k: Kit) {
  const flowers = group(root)
  const slots = Array.from({ length: 9 }, () => {
    const base = group(flowers)
    const plant = cultivar(base, 0, 0, 0.862)
    return { plant, base, age: 10, id: -1 }
  })
  const upload = batch(flowers, true)
  const petals = flowers.children.flatMap((mesh) => {
    if (!(mesh instanceof InstancedMesh)) return []
    const full = mesh.geometry
    const small = smallerPetals(full)
    return full === small ? [] : [{ mesh, full, small }]
  })
  function quality(compact: boolean) {
    for (const { mesh, full, small } of petals) mesh.geometry = compact ? small : full
  }
  const around = [0, 1, 2, 5, 8, 7, 6, 3]
  function show(f: FestivalFrame, reset: boolean) {
    slots.forEach((s, i) => {
      const id = f.cells[i]?.flower ?? -1
      if (reset || s.id !== id) {
        s.plant.choose(id)
        s.base.visible = id >= 0
        s.id = id
        s.age = reset ? 10 : 0
      }
    })
  }
  function update(f: FestivalFrame, t: number, dt: number, elapsed: number, reduce: boolean) {
    const p = f.program,
      accent = ribbons[f.accent],
      finale = f.finale && !reduce
    const party = finale ? smooth(elapsed, 4.14, 5.183) - smooth(elapsed, 9, 10.05) : 0
    const spin = finale ? smooth(elapsed, 4.18, 10.11) : 0
    slots.forEach((s, i) => {
      const e = f.cells[i],
        selected = f.selected === i && !f.finale
      const beat = f.order.indexOf(i) * 0.5
      const pulse = finale ? Math.sin(smooth((elapsed - beat + 11) % 11, 0, 0.801) * Math.PI) : 0
      const sway = t * 1.12 + i * 1.81
      const step = party * Math.sin((elapsed - 4.14) * 2.48 + i * 0.16)
      let x = xOf(i),
        z = zOf(i),
        rise = 0,
        yaw = 0,
        tilt = 0,
        roll = 0
      if (p === 0) {
        x += 0.688 * step
        yaw = 0.061 * step
        roll = party * 0.034 * Math.cos(t * 7.05 + i)
      } else if (p === 1) {
        if (i !== 4) {
          const angle = ((around.indexOf(i) - 3) * tau) / 8 + spin * tau * (f.signature ? 1 : -1)
          x += (Math.cos(angle) * 3.004 - x) * party
          z += (Math.sin(angle) * 3.433 - z) * party
        }
        yaw = 0.141 * Math.cos(sway) + step * 0.291
        rise = 0.046 * Math.sin(sway)
        roll = 0.033 * Math.sin(sway + 0.19)
        tilt = 0.022 * Math.sin(t * 2.59 - i)
      } else {
        rise = 0.122 + 0.096 * Math.sin(sway) + Math.abs(step) * 0.57
        yaw = 0.091 * Math.sin(sway) + step * 0.21
      }
      k.anchor()
      k.shade(x, 0.01, z, 1.55, 1.332)
      if (selected || pulse > 0.04) {
        k.ring(selected ? 0xffba24 : ivory, x, 0.064, z, 1.158, 1.265, 0.72, -Math.PI / 2)
        k.glow(x, 0.363, z, 1.703)
      }
      const y = rise + 0.185 * pulse
      k.anchor(x, y, z, tilt, yaw, roll)
      const top = display(k, p, e, accent, x - xOf(i))
      if (!e) return
      if (pulse > 0.01 || selected) {
        const color = tints[(e.flower >> 1) % 4]
        k.glow(0, 1.61, -0.58, 1.32, color)
        for (const side of sides) k.starlet(side * 0.823, 1.47 + 0.159 * side, 0.211, 0.105 + 0.096 * pulse)
      }
      s.base.position.set(x, y + top, z)
      s.base.rotation.set(tilt, yaw, roll, 'YXZ')
      s.base.scale.setScalar(1 + 0.139 * pulse)
      s.age = reduce ? 10 : s.age + dt
      s.plant.pose(
        t + i * 0.67,
        smooth(s.age, 0, 0.391),
        smooth(s.age, 0.112, 0.363),
        smooth(s.age, 0.232, 0.73),
        pulse,
      )
    })
    k.anchor()
    upload()
  }
  return { show, update, quality }
}
