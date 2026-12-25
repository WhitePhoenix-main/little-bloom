import { CylinderGeometry, Group, QuadraticBezierCurve3, TorusGeometry, Vector3 } from 'three'
import { bouquetKinds, papers, ribbons, type Design } from '../packaging'
import { balance } from '../shop'
import { pitch } from '../layout'
import { makeFlower, smooth } from './flowers'
import { ball, group, mat, part } from './primitives'
import type { BouquetTrim } from '../florist-tools'
import { bouquetTrim } from './branch-props'

// Keep the flowers in front of the queue until they clear the canopy.
const wide = new QuadraticBezierCurve3(
  new Vector3(0.35, 1.35, 8.2),
  new Vector3(1.48, 4.82, 6.7),
  new Vector3(3.82, 4.95, 1.09),
)
const narrow = new QuadraticBezierCurve3(
  new Vector3(0.22, 1.78, 12.25),
  new Vector3(-1.61, 5.85, 5.62),
  new Vector3(0.4, 5.47, -3.09),
)
const paper = new CylinderGeometry(0.39, 0.112, 0.55, 16)
const trim = new CylinderGeometry(0.394, 0.371, 0.048, 16, 1, true)
const loop = new TorusGeometry(0.136, 0.064, 8, 20)

const slots = balance.counter.visibleStems
// The separate garden dispatch still uses a three-dimensional bouquet.
const poses = Array.from({ length: slots + 1 }, (_, count) =>
  Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / 3)
    const width = Math.min(3, count - row * 3)
    const offset = (i % 3) - (width - 1) / 2
    const layer = Math.max(0, Math.ceil(count / 3) - 1)
    return {
      angle: -offset * (width === 2 ? 0.79 : 0.605) + (row === 1 ? 0.19 : 0),
      y: 0.202 + row * 0.255 - layer * 0.065,
      z: 0.089 - row * 0.22 + (offset === 0 ? 0.025 : 0),
      scale: (offset === 0 ? 1.11 : 0.98) * (1 - layer * 0.135),
    }
  }),
)

// Dots, stripes and stars echo the paper swatches on the sloping cuffs.
export function imprint(flap: Group) {
  const ink = 0xfff9e1
  const dots = group(flap)
  for (const x of [-1, 0, 1]) ball(dots, ink, x * 0.078, x ? -0.02 : 0.033, 0, 0.03, 0.022, 0.014)
  const stripes = group(flap)
  for (const x of [-1, 1]) ball(stripes, ink, x * 0.028, 0, 0, 0.018, 0.075, 0.016).rotation.z = -0.45
  const star = group(flap)
  ball(star, ink, 0, 0, 0, 0.022, 0.081, 0.015)
  ball(star, ink, 0, 0, 0, 0.097, 0.019, 0.015)
  return { lilac: dots, peach: stripes, sky: star }
}

function wrappedFlowers(flight: Group) {
  const bunch = group(flight)
  const sleeve = group(bunch)
  const center = part(sleeve, paper, papers.peach.fold, 0, 0.27, 0)
  const bow = group(bunch, 0, 0.22, 0.29)
  const pieces = []
  for (const s of [-1, 1]) {
    const flap = part(sleeve, paper, papers.peach.face, s * 0.102, 0.31, 0.022)
    flap.rotation.z = -s * 0.32
    flap.scale.set(0.75, 1.19, 0.96)
    const rim = part(flap, trim, papers.peach.edge, 0, 0.25, 0)
    const mark = group(flap, 0, 0.146, 0.332)
    mark.rotation.x = 0.468
    const patterns = imprint(mark)
    const ear = part(bow, loop, ribbons.mint.face, s * 0.154, 0.041)
    ear.rotation.z = s * 0.39
    ear.scale.y = 0.72
    const tail = ball(bow, ribbons.mint.face, s * 0.09, -0.134, -0.023, 0.064, 0.18, 0.035)
    tail.rotation.z = s * 0.49
    pieces.push({ ear, tail, flap, rim, patterns })
    ball(bunch, 0x9aca44, s * 0.33, 0.65, -0.067, 0.129, 0.34, 0.089).rotation.z = -s * 0.9
  }
  const knot = ball(bow, ribbons.mint.fold, 0, 0, 0.042, 0.099, 0.096, 0.07)
  ball(bow, 0xffed96, 0, 0.006, 0.091, 0.067, 0.068, 0.042)
  const sides = [...pieces]
  let last: Design | undefined
  const decorate = bouquetTrim(bunch)
  function dress(design: Design, trim?: BouquetTrim) {
    decorate(trim)
    if (design === last) return
    last = design
    const paper = papers[design.paper],
      ribbon = ribbons[design.ribbon]
    center.material = mat(paper.fold)
    knot.material = mat(ribbon.fold)
    for (const { ear, tail, flap, rim, patterns } of sides) {
      for (const [key, motif] of Object.entries(patterns)) motif.visible = key === design.paper
      flap.material = mat(paper.face)
      rim.material = mat(paper.edge)
      ear.material = tail.material = mat(ribbon.face)
    }
  }
  const stems = Array.from({ length: slots }, () => {
    const stem = group(bunch, 0, 0.202)
    return { stem, blooms: [0, 1, 2].map((i) => makeFlower(stem, i).root) }
  })
  function fill(need: number[]) {
    const flowers = bouquetKinds(need)
    stems.forEach(({ stem, blooms }, i) => {
      stem.visible = i < flowers.length
      if (!stem.visible) return
      const { angle, y, z, scale } = poses[flowers.length][i]
      stem.rotation.z = angle
      stem.position.set(0, y, z)
      stem.scale.setScalar(scale)
      blooms.forEach((flower, j) => (flower.visible = flowers[i] === j))
    })
  }
  return { bunch, bow, fill, dress }
}

function bouquet(parent: Group, side: number) {
  const flight = group(parent)
  flight.visible = false
  const { bunch, bow, fill, dress } = wrappedFlowers(flight)
  const sparks = Array.from({ length: 8 }, () => {
    const star = group(flight)
    ball(star, 0xfff29b, 0, 0, 0, 0.041, 0.145, 0.035)
    ball(star, 0xfffad6, 0, 0, 0, 0.105, 0.04, 0.036)
    return star
  })
  let start = -Infinity
  function send(need: number[], time: number, design?: Design & BouquetTrim) {
    start = time
    if (design) dress(design, design)
    fill(need)
  }
  function project(point: Vector3, portrait: boolean, t: number) {
    const path = portrait ? narrow : wide
    path.getPoint(t, point)
    point.x += side * 0.4 * Math.sin(t * Math.PI)
  }
  function pose(time: number, portrait: boolean) {
    const age = time - start
    flight.visible = age >= 0 && age < 1.56
    if (!flight.visible) return
    const t = smooth(age, 0, 1.39)
    const lift = Math.sin(t * Math.PI)
    project(bunch.position, portrait, t)
    bunch.rotation.set(-0.26, 0.22 * Math.sin(age * 5), side * 0.12 - lift * 0.23)
    const pop = smooth(age, 0, 0.22)
    bunch.scale.setScalar((pop + 0.17 * Math.sin(pop * Math.PI)) * (1 - smooth(t, 0.68, 1)))
    bow.scale.setScalar(smooth(age, 0.08, 0.28))
    sparks.forEach((spark, i) => {
      const emitted = 0.08 + i * 0.129
      const p = (age - emitted) / 0.57
      spark.visible = p > 0 && p < 1
      if (!spark.visible) return
      project(spark.position, portrait, smooth(emitted, 0, 1.39))
      spark.position.x += Math.cos(i * 2.4) * (0.36 + 0.33 * p)
      spark.position.y += 0.24 - p * p * 0.5
      spark.rotation.set(-pitch, 0, p * 1.7)
      spark.scale.setScalar(Math.sin(p * Math.PI))
    })
  }
  function clear() {
    flight.visible = false
    start = -Infinity
  }
  return { send, pose, clear }
}

export function dispatchBouquet() {
  const root = new Group()
  const pool = [bouquet(root, 1), bouquet(root, -1)]
  let next = 0,
    last = -Infinity
  return {
    root,
    send(need: number[], time: number, design?: Design & BouquetTrim) {
      // Stagger back-to-back orders so both bouquets can be seen.
      last = Math.max(last + 0.2, time)
      pool[next].send(need, last, design)
      next = (next + 1) % pool.length
    },
    pose(time: number, portrait: boolean) {
      pool.forEach((effect) => effect.pose(time, portrait))
    },
    clear() {
      pool.forEach((effect) => effect.clear())
      next = 0
      last = -Infinity
    },
  }
}
