import type { Bouquet } from '../bouquet'
import { Brush, cached, stamp } from './brush'
import { keyFor, sticker, type Phase } from './arrangement'
import { head, leaf } from './petals'
import { trim } from './trimmings'

export const escapeText = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export const bloomArt = (id: string, green = true) =>
  `<canvas class="bloom" aria-hidden="true" data-bloom="${escapeText(id)}" data-leaves="${green ? 1 : 0}"></canvas>`
export const materialArt = (section: string, id: string | null) =>
  `<canvas class="swatch" aria-hidden="true" data-trim="${section}.${id ?? 'none'}"></canvas>`
export const bouquetArt = (b: Bouquet, phase: Phase = 'finished') =>
  `<canvas class="bouquet" aria-hidden="true" data-bouquet="${escapeText(keyFor(b, phase))}"></canvas>`
export const leaves = () => '<canvas data-leaves="sprig" aria-hidden="true"></canvas>'
const decorated = cached(56, (key) =>
  stamp(244, (b) => {
    const [id, green] = key.split(':')
    const stalk = green === '1'
    const lavender = id.startsWith('lavender.')
    const tulip = id.startsWith('tulip.')
    const angle = lavender ? 21 : tulip ? 12 : id.startsWith('daisy.') ? 3 : -7
    // Keep the tilted lower leaf inside the tile. The bare spire in head()
    // sits four units below the centre to meet the stems of a bouquet.
    const x = stalk && (lavender || tulip) ? 52 : 50
    const y = !stalk && lavender ? 46 : 50
    const size = stalk ? (lavender ? 95 : 98) : 104
    head(b, id, x, y, size, stalk ? angle : 0, stalk)
  }),
)
const sprig = cached(1, () =>
  stamp(
    140,
    (b: Brush) => {
      for (const [a, x, y] of [
        [-114, 88, 48],
        [-35, 86, 59],
        [-67, 87, 56],
      ])
        leaf(b, x, y, a, a === -67 ? 81 : 59, 16)
    },
    { willReadFrequently: true },
  ),
)
// Static thumbnails are much smaller than the cached artwork. Downsample from
// the original on every resize to avoid jagged edges or cumulative softening.
const originals = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
function sample(nodes: HTMLCanvasElement[]) {
  const dpr = (window.devicePixelRatio || 1) * 1.45
  const sizes = nodes.map((node) => {
    const source = originals.get(node)!
    const x = (node.clientWidth * dpr) / source.width
    const y = (node.clientHeight * dpr) / source.height
    const scale = Math.min(1, x, y)
    const stretch = getComputedStyle(node).objectFit === 'fill'
    const w = Math.round(source.width * (stretch ? Math.min(1, x) : scale))
    const h = Math.round(source.height * (stretch ? Math.min(1, y) : scale))
    return { node, source, w: w || source.width, h: h || source.height }
  })
  for (const { node, source, w, h } of sizes) {
    node.width = w
    node.height = h
    const c = node.getContext('2d')!
    c.imageSmoothingQuality = 'high'
    c.drawImage(source, 0, 0, w, h)
  }
}
export function fitArt(
  root: ParentNode,
  selector: string,
  source: (node: HTMLCanvasElement) => HTMLCanvasElement,
) {
  const nodes = [...root.querySelectorAll<HTMLCanvasElement>(selector)]
  for (const node of nodes) {
    const picture = source(node)
    originals.set(node, picture)
    // Establish the intrinsic aspect ratio before measuring CSS auto sizes.
    node.width = picture.width
    node.height = picture.height
  }
  sample(nodes)
}
if (typeof window !== 'undefined') {
  let resizeFrame = 0
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame)
    resizeFrame = requestAnimationFrame(() =>
      sample([...document.querySelectorAll('canvas')].filter((node) => originals.has(node))),
    )
  })
}
export function paint(root: ParentNode = document) {
  fitArt(
    root,
    'canvas[data-bloom],canvas[data-trim],canvas[data-bouquet],canvas[data-leaves="sprig"]',
    ({ dataset: d }) =>
      d.bloom
        ? decorated(d.bloom + ':' + d.leaves)
        : d.trim
          ? trim(d.trim)
          : d.bouquet
            ? sticker(d.bouquet)
            : sprig('cap'),
  )
}
