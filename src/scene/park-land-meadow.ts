import { ClampToEdgeWrapping, Group, MeshStandardMaterial, PlaneGeometry } from 'three'
import { cellSize, parkX, parkZ, type ParkFrame } from '../park-types'
import { part, random, texture } from './primitives'

// The bank, meadow, seams and grain share a single receiving surface. Only
// a new plot or the transition into a walk repaints it, never a brush stroke.
const extent = 16
const half = cellSize / 2
const full = Math.PI * 2
const seasons = [
  {
    border: '#77c966',
    soil: '#88b942',
    base: '#bce66c',
    turf: '#c8eb78',
    gleam: '#f6ff90',
    edge: '#fff29e',
    bank: '#aa9656',
    water: '#72dcdf',
    deep: '#3dbfd7',
  },
  {
    border: '#40ad75',
    soil: '#71a943',
    base: '#a8df64',
    turf: '#b6e970',
    gleam: '#edff7a',
    edge: '#ffe89a',
    bank: '#b29850',
    water: '#53dddc',
    deep: '#1db9d6',
  },
  {
    border: '#cea24c',
    soil: '#be8b35',
    base: '#e9be56',
    turf: '#f5d16b',
    gleam: '#ffeb83',
    edge: '#ffe78b',
    bank: '#b0743d',
    water: '#7ccece',
    deep: '#409bb8',
  },
  {
    border: '#6db9d3',
    soil: '#78a4c9',
    base: '#b7dbf7',
    turf: '#cde8fa',
    gleam: '#effaff',
    edge: '#f4fdff',
    bank: '#89bbd8',
    water: '#87d6ff',
    deep: '#52b1ee',
  },
]

export function edgeAt(i: number, w: number, h: number) {
  const x = i % w,
    z = Math.floor(i / w)
  const nearest = Math.min(x, w - 1 - x, z, h - 1 - z)
  if (z === nearest) return [0, -1]
  if (h - 1 - z === nearest) return [0, 1]
  return x === nearest ? [-1, 0] : [1, 0]
}

function paint(ctx: CanvasRenderingContext2D, frame: ParkFrame) {
  const { w, h, terrain, season, index, showcase } = frame
  const rand = random(index * 37 + 7193)
  const colors = seasons[season]
  const gradient = ctx.createRadialGradient(0, 0, 3, -0.65, -1, 9)
  gradient.addColorStop(0, colors.turf)
  gradient.addColorStop(1, colors.border)
  ctx.fillStyle = gradient
  ctx.fillRect(-extent / 2, -extent / 2, extent, extent)
  const oval = (x: number, z: number, rx: number, rz: number, tint: string, tilt = 0) => {
    ctx.beginPath()
    ctx.ellipse(x, z, rx, rz, tilt, 0, full)
    ctx.fillStyle = tint
    ctx.fill()
  }
  const pad = (x: number, z: number, width: number, depth: number, round: number) => {
    ctx.roundRect(x - width / 2, z - depth / 2, width, depth, round)
  }
  const stitch = (field: string, breadth: number, r: number, dz: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    for (let i = 0; i < terrain.length; i++) {
      if (!field.includes(terrain[i])) continue
      const x = parkX(i, w),
        z = parkZ(i, w, h) + dz
      const east = i % w < w - 1 && field.includes(terrain[i + 1])
      const south = i < terrain.length - w && field.includes(terrain[i + w])
      pad(x, z, breadth, breadth, r)
      if (east) pad(x + half, z, cellSize, breadth, 0)
      if (south) pad(x, z + half, breadth, cellSize, 0)
      if (east && south && field.includes(terrain[i + w + 1])) pad(x + half, z + half, cellSize, cellSize, 0)
      // Join diagonally touching stretches of the stream with a narrow neck.
      // Leave the two lawn centres either side free for paths and furniture.
      if (field === '~' && !south && i + w < terrain.length) {
        for (const dir of [-1, 1]) {
          const xx = (i % w) + dir
          if (xx < 0 || xx >= w || terrain[i + dir] === '~' || terrain[i + w + dir] !== '~') continue
          ctx.save()
          ctx.translate(x + dir * half, z + half)
          ctx.rotate((dir * Math.PI) / 4)
          pad(0, 0, 1.42, breadth - 0.77, 0.13)
          ctx.restore()
        }
      }
    }
    ctx.fill()
  }
  // The plane extends past the texture on tall phones. Leave an unspotted
  // border at every mip level used here so no grain stretches into a line.
  for (let k = 0; k < 1000; k++) {
    const x = (rand() - 0.5) * (extent - 1),
      z = (rand() - 0.5) * (extent - 1),
      size = 0.024 + rand() ** 3 * 0.139
    oval(x, z, size, size * 0.8, k % 3 ? '#ffffff23' : '#4384351f')
  }
  const land = '.#SG~'
  stitch(land, 1.58, 0.32, 0.115, '#49431b2e')
  stitch(land, 1.55, 0.29, 0.066, colors.soil)
  stitch(land, 1.55, 0.29, 0, colors.base)
  if (!showcase) {
    stitch(land, 1.48, 0.21, 0.012, colors.soil + '78')
  }
  const pick = random(index * 83 + 427)
  for (let i = 0; i < terrain.length; i++) {
    const cell = terrain[i]
    if (cell === 'x' || cell === '~') continue
    const x = parkX(i, w),
      z = parkZ(i, w, h)
    if (!showcase) {
      ctx.beginPath()
      pad(x, z, 1.466, 1.466, 0.18)
      ctx.fillStyle = colors.gleam
      ctx.fill()
      ctx.beginPath()
      pad(x, z + 0.012, 1.457, 1.436, 0.175)
      ctx.fillStyle = pick() < 0.51 ? colors.turf : colors.base
      ctx.fill()
    }
    for (let k = 0; k < 17; k++) {
      const s = 0.014 + rand() ** 2 * 0.046
      oval(
        x + (rand() - 0.5) * 1.32,
        z + (rand() - 0.5) * 1.31,
        s,
        s * 0.71,
        k % 3 ? '#ffffff43' : colors.soil + '38',
      )
    }
    for (let k = 0; k < 2; k++) {
      const xx = x + (0.38 + rand() * 0.16) * (k ? 1 : -1),
        zz = z + (rand() - 0.5) * 0.94
      oval(xx, zz, 0.061, 0.023, colors.soil + '69', -0.93)
      oval(xx - 0.078, zz + 0.016, 0.05, 0.024, colors.soil + '65', 0.86)
      oval(xx - 0.03, zz - 0.034, 0.049, 0.018, colors.gleam + '95', -1.6)
    }
  }
  // Soft bands of the aurora reflected by the snow on the final plot.
  if (index === 15) {
    const glow = ctx.createLinearGradient(-1.6, -5.7, 1.7, 5.7)
    for (const [j, shade] of [
      '#7861df76',
      '#54e4ed66',
      '#58ffba85',
      '#f3ffff00',
      '#a29cff72',
      '#c180ee61',
      '#48ecf1a6',
      '#68fdc693',
      '#8a94fa7f',
    ].entries())
      glow.addColorStop(j / 8, shade)
    ctx.fillStyle = glow
    ctx.fillRect(-extent / 2, -extent / 2, extent, extent)
  }
  for (let i = 0; i < terrain.length; i++)
    if (terrain[i] === 'S' || terrain[i] === 'G') {
      const [dx, dz] = edgeAt(i, w, h)
      const x = parkX(i, w) + dx * 6.61,
        z = parkZ(i, w, h) + dz * 6.61
      for (const margin of [0.16, 0]) {
        ctx.beginPath()
        pad(x, z, Math.abs(dx) * 12 + 1.12 + margin, Math.abs(dz) * 12 + 1.12 + margin, 0.5)
        ctx.fillStyle = margin ? '#ce984c8e' : '#ffdc98'
        ctx.fill()
      }
    }
  if (!terrain.includes('~')) return
  stitch('~', 1.494, 0.37, 0.012, colors.bank)
  stitch('~', 1.451, 0.35, -0.014, colors.edge)
  stitch('~', 1.363, 0.32, 0, colors.water)
  stitch('~', 1.26, 0.3, -0.027, colors.deep)
  stitch('~', 1.211, 0.29, 0.018, colors.water)
  stitch('~', 1.087, 0.26, 0.015, colors.deep + '5a')
  for (let i = 0; i < terrain.length; i++)
    if (terrain[i] === '~') {
      const x = parkX(i, w),
        z = parkZ(i, w, h)
      if (season === 3 && rand() > 0.23) {
        const ox = x + (rand() - 0.5) * 0.49,
          oz = z + (rand() - 0.5) * 0.57,
          size = 0.21 + rand() * 0.28
        oval(ox - 0.08, oz, size, size * 0.161, '#e6faff91', -0.95)
        oval(ox + 0.07, oz - 0.03, size * 0.61, size * 0.067, '#e6faffbe', -0.95)
      }
      for (let j = 0; j < 12; j++) {
        const px = x + (rand() - 0.5) * 1.09,
          pz = z + (rand() - 0.5) * 1.13
        const size = 0.013 + rand() * 0.027
        oval(px, pz, size * (j % 3 === 0 ? 2.45 : 1), size * 0.75, j % 2 ? '#ffffff80' : '#1481a62a')
      }
    }
}

export function parkMeadow(root: Group) {
  const map = texture(1024, () => {})
  const ctx = (map.image as HTMLCanvasElement).getContext('2d')!
  ctx.scale(ctx.canvas.width / extent, ctx.canvas.height / extent)
  ctx.translate(extent / 2, extent / 2)
  map.wrapS = map.wrapT = ClampToEdgeWrapping
  map.repeat.setScalar(8)
  map.offset.set(-3.5, -3.5)
  const surface = part(
    root,
    new PlaneGeometry(extent * 8, extent * 8),
    new MeshStandardMaterial({ map, roughness: 0.98 }),
  )
  surface.rotation.x = -Math.PI / 2
  surface.castShadow = false
  return (frame: ParkFrame) => {
    paint(ctx, frame)
    map.needsUpdate = true
  }
}
