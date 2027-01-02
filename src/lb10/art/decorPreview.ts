import type { Shop } from '../order'
import type { Bloom } from '../profile'
import type { Piece } from '../pavilion'
import { tier } from '../catalog'
import { createRun } from '../counter'
import { freePlan } from '../free'
import { makeShelves, workshop } from '../shopView'
import { paintGoods } from '../shopDecor'
import { scenery, type ShopLook } from '../shopScenery'
import { cached, canvas } from './brush'
import { fitArt, paint } from './draw'

// Make a read-only counter from the real workshop. Use the player's actual
// three flowers and stock, without starting a shift or mounting its handlers.
export function paintPreview(host: HTMLElement, p: Bloom, look: ShopLook) {
  const run = createRun(freePlan(p, 'own', 0))
  const template = document.createElement('template')
  template.innerHTML = workshop(run, makeShelves(run, p))
  const board = template.content.querySelector<HTMLElement>('.sb-board')!
  for (const el of board.querySelectorAll(
    '.sb-seats,.sb-tray,.sb-undo,.sb-guide,.sb-flash,.sb-stock,.sb-workbar',
  ))
    el.remove()
  // Keep the shelf layout identical, including the space reserved for the
  // paging arrows beneath the third charm.
  for (const pager of board.querySelectorAll<HTMLElement>('.sb-pager')) {
    pager.replaceChildren()
    pager.hidden = true
  }
  for (const button of board.querySelectorAll('button')) {
    const holder = document.createElement('span')
    holder.className = button.className
    holder.append(...button.childNodes)
    button.replaceWith(holder)
  }
  host.querySelector('.look-counter')!.append(board)
  const badge = scenery(board, 'own', tier(p.reputation), { ...look, sign: p.pavilion.name })
  paint(board)
  paintGoods(board)
  return badge
}

// These are crops in the same 1843 × 853 drawing coordinates as scenery().
// The base is the shared CSS WebP, including in the single-file build. Only
// these small transparent crops are cached, never a copy of the full room.
const regions: Record<Piece, number[]> = {
  view: [782, 3, 280, 209],
  cloth: [730, 402, 384, 254],
  trim: [242, 0, 248, 154],
}
export function sample(piece: Piece, style: Shop, rank: number) {
  const [x, y, w, h] = regions[piece]
  const size = `${184300 / w}% ${85300 / h}%`
  const position = `${(100 * x) / (1843 - w)}% ${(100 * y) / (853 - h)}%`
  const level = piece === 'trim' ? (rank >= 8 ? 8 : rank >= 4 ? 4 : 1) : 1
  return `<span class="look-sample counter sb-own" aria-hidden="true"><i class="sb-room" style="background-size:${size};background-position:${position}"></i><canvas data-sample="${piece}.${style}.${level}"></canvas></span>`
}
const crop = cached(12, (key) => {
  const [k, s, rank] = key.split('.')
  const piece = k as Piece
  const board = document.createElement('div')
  board.innerHTML = '<i class="sb-light"></i>'
  const look: ShopLook = { view: piece === 'cloth' ? 'forest' : 'own', [piece]: s as Shop }
  scenery(board, 'own', Number(rank), look)
  const layer = board.querySelector<HTMLCanvasElement>('.sb-landscape')!
  const [x, y, w, h] = regions[piece]
  const out = canvas(w, h)
  out.getContext('2d')!.drawImage(layer, x, y, w, h, 0, 0, w, h)
  return out
})
export function paintSamples(host: HTMLElement) {
  fitArt(host, '[data-sample]', (node) => crop(node.dataset.sample!))
}
