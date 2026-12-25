import peach from './art/wrap-peach.webp?inline'
import sky from './art/wrap-sky.webp?inline'
import lilac from './art/wrap-lilac.webp?inline'
import mint from './art/wrap-mint.webp?inline'
import berry from './art/wrap-berry.webp?inline'
import gold from './art/wrap-gold.webp?inline'
import { tr } from './i18n'
import { bouquetKinds, papers, type Paper, type Ribbon } from './packaging'
import type { Ticket } from './shifts'
import { toolArt } from './tool-art'

export const paperName = (color: Paper) =>
  ({
    peach: tr('Персиковая бумага', 'Peach paper'),
    sky: tr('Голубая бумага', 'Sky blue paper'),
    lilac: tr('Сиреневая бумага', 'Lilac paper'),
  })[color]
export const bowName = (color: Ribbon) =>
  ({
    mint: tr('Мятный бант', 'Mint bow'),
    berry: tr('Ягодный бант', 'Berry bow'),
    gold: tr('Золотой бант', 'Gold bow'),
  })[color]

const motif = {
  peach: '<path d="M-9 0 4-5M-4 5 9 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  sky: '<path d="M0-8 2-2 8 0 2 2 0 8-2 2-8 0-2-2Z"/>',
  lilac: '<circle cx="-6" cy="-2" r="3"/><circle cx="4" cy="-5" r="3"/><circle cx="3" cy="5" r="3"/>',
}
export function paperArt(color: Paper) {
  const { face, fold, edge } = papers[color]
  return `<svg viewBox="0 0 48 48" aria-hidden="true">
    <g transform="rotate(-13 24 24)" stroke-linejoin="round">
      <path d="M9 10 38 6 42 39 12 43Z" fill="${fold}" stroke="${fold}" stroke-width="3"/>
      <path d="M8 6H29L39 16V40H8Z" fill="${face}" stroke="${fold}" stroke-width="2.5"/>
      <path d="M10 10V8H28V10Z" fill="${edge}"/>
      <path d="M28 6V18H39" fill="${fold}"/><path d="M29 6V16H39Z" fill="${edge}"/>
      <g transform="translate(23 26)" fill="white" opacity=".92">${motif[color]}</g>
    </g></svg>`
}
const sleeves = { peach, sky, lilac }
const bows = { mint, berry, gold }
export const bowArt = (color: Ribbon) =>
  `<svg viewBox="0 0 64 48" aria-hidden="true"><image href="${bows[color]}" width="64" height="48"/></svg>`

// The card, the movable pieces on the tray and the drag preview share one drawing.
// Only the card can show a requested pin before the player actually attaches it.
export function bouquetArt(t: Ticket, blooms: string[], view: 'order' | 'tray' = 'order') {
  const { paper, ribbon } = t.design
  const charm = (view === 'order' && t.design.charm) || t.arrangement?.charm
  const flowers = bouquetKinds(view === 'order' ? t.need : t.packed)
  const rows = Math.ceil(flowers.length / 3)
  const heads = flowers
    .map((i, index) => {
      const row = Math.floor(index / 3)
      const width = Math.min(3, flowers.length - 3 * row)
      const offset = (index % 3) - (width - 1) / 2
      // One large bunch, a staggered pair, or a triangle. Larger orders
      // overlap in rows of three so every requested variety stays visible.
      const size = rows > 1 ? 41 - (rows - 2) * 5 : [0, 94, 67, 55][width]
      const x = 50 + offset * (width === 2 ? 42 : rows === 1 ? 25 : 32)
      const singleRowY = [0, 29, 31 + offset * 6, offset ? 37 : 13]
      const y = rows > 1 ? 44 - row * (rows === 2 ? 30 : 21) : singleRowY[width]
      return blooms[i].replace(
        '<svg ',
        `<svg data-stem="${i}" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" `,
      )
    })
    .reverse()
    .join('')
  // Paint the rear of the open wrapper first. The V-shaped front folds cover
  // the ends of the stems independently of quantity and recipe.
  const wrapper = `<image href="${sleeves[paper]}" x="4" y="35" width="92" height="74"/>`
  return `<svg class="bouquet-art" viewBox="-5 -14 110 132" aria-hidden="true">
    <g class="bouquet-back">${wrapper}</g>
    ${t.arrangement?.sprigs ? '<path stroke="#198554" stroke-width="4" fill="#6cca43" d="M37 68Q5 58 2 12Q18 19 18 38L11 37Q29 36 37 68M63 68Q95 58 98 12Q82 19 82 38L89 37Q71 36 63 68"/>' : ''}
    ${heads}
    <g class="bouquet-front" style="clip-path:polygon(0 11%, 9% 19%, 33% 28%, 42% 34%, 50% 44%, 58% 34%, 67% 28%, 91% 19%, 100% 11%, 100% 100%, 0 100%) fill-box">${wrapper}</g>
    <image class="bouquet-bow" href="${bows[ribbon]}" x="21" y="76" width="56" height="42"/>
    ${charm ? '<g class="bouquet-charm" transform="translate(64 45)"><circle cx="18" cy="18" r="20" fill="#fffae5" stroke="#cd7528" stroke-width="2"/>' + toolArt(charm).replace('<svg ', '<svg width="36" height="36" ') + '</g>' : ''}
  </svg>`
}
