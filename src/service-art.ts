// Each customer is drawn in two mirrored halves with a separate scarf, eyes and paws.
const colors = [
  ['#fffdf1', '#ffdda3', '#ff8156', '#e84245'],
  ['#d3b29d', '#91665e', '#53dbcc', '#167c96'],
  ['#ffc66d', '#d97536', '#a8dd58', '#459548'],
  ['#fffdf9', '#ffcbbf', '#fa8ed0', '#ce4282'],
]
export function guestArt(kind: number, slot: number) {
  const [light, dark, scarf, fold] = colors[kind]
  const id = 'guest' + slot
  const fur = 'url(#' + id + 'fur)'
  const bunny = kind === 0 || kind === 3
  const both = (part: string) => part + '<g transform="translate(100 0) scale(-1 1)">' + part + '</g>'
  const ears = bunny
    ? `<g transform="rotate(-16 33 44)"><ellipse cx="33" cy="27" rx="11" ry="26" fill="${fur}"/>
       <ellipse cx="34" cy="26" rx="5.6" ry="17" fill="#ffaf98"/><path d="M32 13Q28 17 30 25" stroke="#ffdad5" stroke-width="2.5" stroke-linecap="round" fill="none"/></g>`
    : `<circle cx="20" cy="39" r="15" fill="${fur}"/><circle cx="21" cy="41" r="9" fill="#8f4937"/><circle cx="21" cy="43" r="7" fill="#f7946b"/>`
  return `<svg viewBox="0 0 100 118" aria-hidden="true">
    <defs>
      <radialGradient id="${id}fur" cx="44%" cy="28%" r="74%">
        <stop stop-color="${light}"/><stop offset=".54" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/>
      </radialGradient>
      <linearGradient id="${id}scarf" x2="0" y2="1"><stop stop-color="${scarf}"/><stop offset="1" stop-color="${fold}"/></linearGradient>
    </defs>
    <ellipse cx="50" cy="109" rx="44" ry="7" fill="#693320" opacity=".23"/>
    <path d="M20 107Q16 66 50 68Q84 66 80 107Q50 118 20 107" fill="${fold}"/>
    <path d="M22 98Q50 113 78 98L80 108Q50 118 20 108" fill="${scarf}"/>
    <path d="M14 83Q46 69 84 83L81 95Q50 111 19 95Z" fill="url(#${id}scarf)"/>
    ${both(ears)}
    <path d="M50 24C79 24 90 42 95 63C101 86 74 94 50 94S-1 86 5 63C10 42 21 24 50 24" fill="${fur}"/>
    ${kind === 1 ? both('<path d="M6 66Q19 37 50 58V70Q26 88 6 66" fill="#583a34"/><path d="M11 70Q29 88 50 69V83Q22 91 11 70" fill="#fff1d2"/>') : ''}
    ${kind === 2 ? '<path d="M32 33Q43 17 61 24L55 28L66 32L49 37" fill="#ffc365"/>' : ''}
    ${both(`<ellipse cx="19" cy="72" rx="8" ry="5.6" fill="#ff8673" opacity=".76"/>
      <ellipse cx="17" cy="70" rx="3" ry="1.5" fill="#ffd7b7"/>
      <g class="eye"><ellipse cx="31" cy="61" rx="6.1" ry="8" fill="#41251e"/>
        <ellipse cx="31" cy="65" rx="3.9" ry="2.7" fill="#935435"/><circle cx="29" cy="58" r="2.6" fill="white"/>
        <circle cx="33" cy="63" r="1.1" fill="#fff3d4"/></g>
      <path class="happy-eye" d="M24 63Q31 51 38 63" stroke="#502916" stroke-width="4" stroke-linecap="round" fill="none"/>`)}
    <ellipse cx="50" cy="75" rx="18" ry="12.5" fill="#fff3d6"/>
    <path d="M43 76Q50 77 57 76Q50 90 43 76" fill="#f97b6d"/>
    <path d="M41 74Q44 80 50 74Q56 80 59 74" stroke="#633729" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <ellipse cx="50" cy="69" rx="5.5" ry="3.9" fill="#5a3020"/><ellipse cx="49" cy="68" rx="2.5" ry="1" fill="#c77d68"/>
    ${both(`<ellipse cx="18" cy="99" rx="13" ry="11" fill="${fur}"/><path d="M14 101V106M20 102V107" stroke="#ac552e" opacity=".4" stroke-width="2" stroke-linecap="round"/>`)}
    ${kind === 3 ? `<path d="M67 28Q87 3 91 36L73 33Q53 54 51 20Z" fill="${fold}"/><circle cx="70" cy="30" r="7" fill="#ffca39"/>` : ''}
  </svg>`
}

const symbol = (body: string) => `<svg viewBox="0 0 40 40" aria-hidden="true">${body}</svg>`
export const heart = symbol(
  '<path fill="#fc5970" stroke="#bd3654" stroke-width="2" d="M20 36C-18 12 13 -5 20 10C27 -5 58 12 20 36"/><ellipse cx="11" cy="12" rx="4" ry="2.6" transform="rotate(-40 11 12)" fill="#ffdcda"/>',
)
export const lock = symbol(
  '<path fill="none" stroke="#654035" stroke-width="6" d="M11 20V13a9 9 0 0 1 18 0v7"/><rect x="4" y="15" width="32" height="23" rx="7" fill="#ffae2c"/><path fill="#ffe582" d="M5 22Q4 14 12 15H29Q35 15 35 20Z"/><circle cx="20" cy="25" r="4" fill="#874025"/><path stroke="#874025" stroke-width="5" d="M20 26V33"/>',
)
export const pointer = symbol(
  '<path fill="#fff9db" stroke="#8f4719" stroke-width="2" d="M13 35C10 29 1 27 3 22Q5 18 13 22V6C13 0 20 0 20 6V16Q24 12 27 17Q31 15 33 20Q40 19 34 32L31 36Z"/><rect x="12" y="32" width="21" height="7" rx="3.5" fill="#ffbb27" stroke="#ab5116" stroke-width="2"/>',
)
export const shears = symbol(
  '<path fill="#f7fcff" stroke="#826563" d="M5 1L25 20L19 25Q6 16 5 1M35 1L11 25L16 30Q34 17 35 1"/><g stroke="#c64125" fill="none" stroke-width="5"><circle cx="11" cy="30" r="6.6"/><circle cx="29" cy="30" r="6.6"/></g><circle cx="20" cy="20" r="2.6" fill="#a96c41"/>',
)
