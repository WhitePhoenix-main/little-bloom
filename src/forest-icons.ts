import garden from './art/garden.webp?inline'
import basket from './art/basket.webp?inline'
import star from './art/star.webp?inline'

const icon = (src: string) => `<img alt="" draggable="false" src="${src}">`
const glyph = (body: string) =>
  `<svg viewBox="0 0 48 48" aria-hidden="true" fill="currentColor">${body}</svg>`

export const forestIcons = {
  tasks:
    glyph(`<path d="M19 11H40M19 24H40M19 37H40" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="6"/>
    <circle cx="7" cy="11" r="3.6"/><circle cx="7" cy="24" r="3.6"/><circle cx="7" cy="37" r="3.6"/>`),
  album:
    glyph(`<path d="M2 9Q13 4 22.5 10V40Q13 34 3.5 38Q2 38 2 36ZM46 9Q35 4 25.5 10V40Q35 34 44.5 38Q46 38 46 36Z"/>
    <g fill="#418ee0"><circle cx="12" cy="17" r="3"/><circle cx="8" cy="21" r="3"/><circle cx="16" cy="21" r="3"/><circle cx="12" cy="25" r="3"/>
    <rect x="29" y="15" rx="1.5" width="13" height="3"/><rect x="29" y="21" rx="1.5" width="13" height="3"/><rect x="29" y="27" rx="1.5" width="8" height="3"/></g>
    <circle cx="12" cy="21" r="1.8"/>`),
  upgrades: glyph(`<path d="M5 22Q3 22 5 19L22 3Q24 1 26 3L43 19Q45 22 42 22H33V30H15V22Z"/>
    <rect x="15" y="33" width="18" height="4" rx="1.5"/><rect x="15" y="40" width="18" height="4" rx="1.5"/>`),
  sun: glyph(
    `<circle cx="24" cy="24" r="12"/><path d="M24 3V7 M24 41V45 M3 24H7 M41 24H45 M9 9L12 12 M36 36L39 39 M9 39L12 36 M36 12L39 9" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>`,
  ),
  garden: icon(garden),
  basket: icon(basket),
  star: icon(star),
}

// A small flower key marks the playable shift. The entire marker remains
// a single HTML button for touch and keyboard use.
export const forestKey = `<svg viewBox="0 0 66 66" class="forest-key" aria-hidden="true">
  <defs>
    <linearGradient id="ticket" x2="0.4" y2="1">
      <stop stop-color="#fffab4"/><stop offset=".54" stop-color="#ffe339"/><stop offset="1" stop-color="#ffab0c"/>
    </linearGradient>
  </defs>
  <g transform="rotate(32 33 33)">
    <rect x="12" y="5" width="42" height="56" rx="8" fill="url(#ticket)" stroke="#ae5013" stroke-width="2.4"/>
    <rect x="14" y="7" width="38" height="51" rx="6" fill="none" stroke="#fff299" stroke-width="2.5"/>
    <path d="M16 19V13Q16 9 20 9H40" fill="none" stroke="white" stroke-width="3" stroke-linecap="round"/>
    <g fill="#b35113">
      <path d="M30 29H37V50H25V45H30V42H24V37H30Z"/>
      <path fill-rule="evenodd" d="M33 14C38 11 42 15 42 19C48 24 44 31 39 31C36 36 30 36 27 31C21 31 18 24 24 19Q25 11 33 14ZM33 19a4.8 4.8 0 1 0 .1 0Z"/>
    </g>
    <path d="M31 36V49H26" fill="none" stroke="#ffed86" stroke-width="1.6"/>
  </g>
</svg>`

const wing = `<path fill="#fffdf3" stroke="#d88416" stroke-width="2.4" stroke-linejoin="round"
  d="M39 32C32 19 20 17 10 5C5 0 0 13 6 22C0 24 2 32 8 36C5 43 14 49 24 49C33 50 42 43 39 32Z"/>
  <path d="M6 22Q11 29 21 32M8 36Q12 40 22 41M38 40C28 49 15 35 24 28C34 22 39 38 30 37Q26 37 28 33"
    fill="none" stroke="#f4ba36" stroke-width="2.7" stroke-linecap="round"/>
  <path fill="#fff0a0" d="M10 41Q31 51 39 37C39 49 19 53 10 41Z"/>`
const wings = `<svg class="forest-wings" viewBox="0 0 170 54" aria-hidden="true">
  ${wing}<g transform="translate(170 0) scale(-1 1)">${wing}</g></svg>`

export function forestMedals(stars?: number) {
  if (!stars) return '<span class="forest-cleared" aria-hidden="true">✓</span>'
  return (
    (stars === 3 ? wings : '') +
    `<span class="forest-rating" aria-hidden="true">${forestIcons.star.repeat(stars)}</span>`
  )
}
