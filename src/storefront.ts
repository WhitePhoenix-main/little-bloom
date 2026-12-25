// The storefront and its garden are drawn from reusable vector shapes. The
// three bunches on the counter use the actual flower stamps of this shop.
const repeat = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('')
const at = (name: string, x: number, y: number, scale = 1, angle = 0) =>
  `<use href="#home-${name}" transform="translate(${x} ${y}) scale(${scale}) rotate(${angle})"/>`
function gradient(name: string, colors: string[], radial = false) {
  const tag = radial ? 'radialGradient' : 'linearGradient'
  return `<${tag} id="home-${name}" ${radial ? 'cx=".35" cy=".2" r=".8"' : 'x2="0" y2="1"'}>${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}</${tag}>`
}
const cluster = (name: string, nodes: number[][]) =>
  nodes.map(([x, y, s, a]) => at(name, x, y, s, a)).join('')
const petalRing = (radius: number, n: number, paint: string) =>
  repeat(
    n,
    (i) =>
      `<ellipse cy="-${radius * 0.61}" rx="${radius * 0.31}" ry="${radius * 0.48}" transform="rotate(${(i * 360) / n})" fill="${paint}"/>`,
  )

export const landscape = `<svg aria-hidden="true" class="bloom-land" viewBox="0 0 1600 960" preserveAspectRatio="xMidYMid slice">
<defs>
${gradient('sky', ['#51c9fc', '#96e9ff', '#fff8cd'])}
${gradient('hills', ['#bef186', '#63c99e'])}
${gradient('sea', ['#2bcadd', '#84f1e2'])}
${gradient('field', ['#c6ee5c', '#8ed849', '#51b752'])}
${gradient('mint', ['#ccff67', '#71d442', '#269457'], true)}
${gradient('grass', ['#8ae75a', '#169664', '#08706a'], true)}
${gradient('peach', ['#ffdfb6', '#ffa79f', '#ef547e'], true)}
${gradient('gold', ['#fff975', '#ffc121', '#ed7720'], true)}
${gradient('mist', ['#fff', '#e7fff8'])}
<g id="home-cloud">
<path d="M-116 8Q-128 -18 -88 -20Q-83 -53 -41 -45Q-25 -92 24 -78Q58 -70 60 -34Q97 -48 102 -8Q134 -6 120 10Q116 18 2 18T-116 8" fill="url(#home-mist)"/>
</g>
<g id="home-bush" fill="url(#home-mint)">
<ellipse rx="74" ry="33" fill="#218c54"/><circle cx="-43" cy="-13" r="37"/>
<circle cy="-34" r="48"/><circle cx="45" cy="-13" r="37"/><circle cx="6" cy="3" r="35"/></g>
<g id="home-bloom">${petalRing(19, 7, '#eb9138')}<g transform="translate(0 -3)">${petalRing(19, 7, '#fffde4')}<circle r="9" fill="url(#home-gold)"/></g></g>
<g id="home-pink">${petalRing(18, 6, '#fa5f78')}<circle r="8" fill="#ffe452"/></g>
<g id="home-pine">
<rect x="-7" y="-65" width="14" height="70" rx="5" fill="#b46b33"/>
<path d="M-38 -19Q-54 -26 -26 -58Q-45 -63 -17 -91Q-25 -96 -4 -129Q0 -135 4 -129Q25 -96 17 -91Q45 -63 26 -58Q54 -26 38 -19Q0 -5 -38 -19" fill="url(#home-grass)"/>
<path d="M-28 -49L-13 -77L-4 -87L0 -107L-1 -54Z" fill="#b4e252" opacity=".4"/>
</g>
<g id="home-tree">
<path d="M-17 0Q-5 -62 -23 -129H12Q3 -41 18 0" fill="#9e5534"/>
<path d="M-9 -6L-7 -86L1 -70L-1 -7" fill="#e69a4a"/>
<path d="M-38 -79L1 -41L45 -85" fill="none" stroke="#975231" stroke-width="12"/>
${at('bush', 0, -110, 1.05)}<ellipse cy="-165" rx="58" ry="75" fill="url(#home-mint)"/>
<path d="M-42 -183Q-49 -216 -15 -214Q-18 -188 -42 -183" fill="#f3ff8c" opacity=".7"/>
</g>
<g id="home-sprout" fill="url(#home-grass)">
<path d="M0 5Q-55 1 -58 -42Q-12 -43 0 5M1 6Q1 -50 53 -51Q50 -6 1 6M-1 0Q-30 -45 -6 -76Q22 -68 -1 0"/>
<path d="M-3 -9L-43 -34L-3 -4L38 -37Z" fill="#75ce50"/></g>
<path id="home-glint" fill="#fffdf3" d="M0 -14Q1 0 12 0Q1 1 0 14Q-2 1 -12 0Q-1 -2 0 -14"/>
</defs>
<path fill="url(#home-sky)" d="M0 0H1600V570H0Z"/>
<g class="drifting">${cluster('cloud', [
  [110, 174, 1.6],
  [580, 98, 0.62],
  [826, 214, 1.14],
  [1165, 109, 1.1],
  [1556, 196, 1.6],
])}</g>
<path d="M0 348Q115 93 258 334Q412 126 470 343Q653 61 771 356Q821 205 937 295Q1020 87 1210 327Q1436 41 1600 320V470H0Z" fill="#89dbbf"/>
<path d="M0 292Q123 233 242 389Q355 282 480 377Q594 287 642 376Q778 184 937 392Q1022 286 1184 376Q1261 245 1406 348Q1468 239 1600 295V445H0Z" fill="url(#home-hills)"/>
<path d="M0 419Q404 398 954 412T1600 414V728H0Z" fill="url(#home-sea)"/>
<g fill="#e7fff5" opacity=".72">${repeat(51, (i) => `<rect x="${(i * 233) % 1610}" y="${416 + ((i * 421) % 210)}" width="${15 + (i % 5) * 11}" height="5" rx="3"/>`)}</g>
<g opacity=".8">${repeat(39, (i) => at('pine', i * 44, 436 - 35 * Math.sin(i * 0.27) ** 2, 0.35 + ((i * 37) % 9) * 0.055))}</g>
<path d="M0 548Q233 468 645 531T1156 560T1600 497V960H0Z" fill="url(#home-field)"/>
<path d="M1600 609Q1341 564 1121 731T576 834Q192 736 0 891V960H1600Z" fill="#83d53f"/>
${cluster('tree', [
  [53, 559, 2.1],
  [194, 534, 1.1],
  [1523, 515, 1.9],
  [1390, 498, 1.15],
  [763, 493, 1],
])}
<g fill="#efeb60">${repeat(115, (i) => `<ellipse rx="${2 + (i % 8)}" ry="3" cx="${(641 * i) % 1600}" cy="${562 + ((i * 397) % 390)}"/>`)}</g>
${repeat(13, (i) => at('bush', i * 137, 959 - (i % 3) * 15, 1.4 + (i % 2) * 0.3))}
${repeat(25, (i) => at('sprout', i * 68, 990, 1.3 + (i % 3) * 0.52, i % 2 ? 7 : -10))}
${repeat(38, (i) => at(i % 3 ? 'bloom' : 'pink', (i * 367) % 1600, 869 + ((i * 327) % 125), 0.55 + (i % 5) * 0.18, i * 25))}
</svg>`

const fur = `
${gradient('fur', ['#ffcd79', '#ea9544', '#ad5326'], true)}
${gradient('face', ['#fff4d1', '#ffcf85'], true)}
${gradient('apron', ['#70f3d9', '#12b6aa', '#008c8d'])}
<g id="home-bear">
  <path d="M-95 110Q-72 -6 -11 9H8Q78 1 97 110" fill="url(#home-fur)"/>
  <path d="M-64 36Q-33 62 62 36L74 115H-74Z" fill="url(#home-apron)"/>
  <path d="M-60 39Q-6 69 60 39" stroke="#bbffdd" fill="none" stroke-width="8"/>
  ${at('bloom', 0, 82, 0.85)}
  <g class="bear-head">
  ${[-1, 1].map((side) => `<g transform="scale(${side} 1)"><circle cx="72" cy="-84" r="37" fill="url(#home-fur)"/><circle cx="72" cy="-82" r="23" fill="#aa512e"/><circle cx="72" cy="-78" r="19" fill="#d77c47"/></g>`).join('')}
  <path d="M-110 -13C-110 -69 -78 -116 -4 -116C67 -120 110 -75 110 -11C118 39 61 59 0 59C-65 59 -118 39 -110 -13" fill="url(#home-fur)"/>
  <path d="M-68 -79Q-51 -106 -17 -104" fill="none" stroke-linecap="round" stroke-width="6" stroke="#ffe8a3" opacity=".8"/>
  ${[-1, 1]
    .map(
      (side) => `<g transform="scale(${side} 1)">
    <ellipse cx="70" cy="9" rx="21" ry="14" fill="#fc8662"/>
    <ellipse cx="68" cy="5" rx="13" ry="8" fill="#ffac7d"/>
    <g class="bear-eye"><ellipse cx="44" cy="-26" rx="10" ry="14" fill="#482318"/><circle cx="41" cy="-31" r="4" fill="white"/></g>
    <path d="M34 -56Q41 -63 51 -60" fill="none" stroke="#994b28" stroke-width="5" stroke-linecap="round"/>
  </g>`,
    )
    .join('')}
  <ellipse rx="48" ry="34" cy="14" fill="url(#home-face)"/>
  <path d="M-17 0Q-20 -13 0 -13Q19 -13 16 0Q0 21 -17 0" fill="#4a2118"/>
  <ellipse cx="-5" cy="-8" rx="6" ry="2.6" fill="white" opacity=".76"/>
  <path d="M-16 20Q-7 21 0 14Q7 21 16 20Q15 37 0 37Q-15 37 -16 20" fill="#712c24"/>
  <path d="M-11 30Q0 23 11 30Q0 42 -11 30" fill="#ff8281"/>
  <path d="M0 8V13M-24 13Q-13 30 0 13Q13 30 24 13" fill="none" stroke="#552419" stroke-width="4" stroke-linecap="round"/>
  </g>
  <g class="bear-wave">
  <path d="M-59 92Q-141 84 -145 4Q-145 -25 -119 -28Q-92 -28 -89 2L-46 55" fill="url(#home-fur)"/>
  <ellipse cx="-118" cy="5" rx="17" ry="14" fill="#a75639"/>
  ${[-1, 0, 1].map((n) => `<circle cx="${-120 + n * 13}" cy="${n === 0 ? -17 : -12}" r="5" fill="#a75639"/>`).join('')}
  </g>
</g>`
const blossoms = (icons: string[], x: number, y: number, scale: number, start: number) => {
  const bloom = (i: number) =>
    icons[(i + start) % icons.length].replace('<svg ', '<svg x="-35" y="-35" width="70" height="70" ')
  return `<g transform="translate(${x} ${y}) scale(${scale})">
   ${at('sprout', 0, 0, 1.45)}
   ${at('sprout', -10, 0, 1, -11)}
   ${[
     [-38, -54, 18],
     [36, -52, -12],
     [3, -79, 6],
     [-8, -34, -8],
   ]
     .map(([x, y, a], i) => `<g transform="translate(${x} ${y}) rotate(${a})">${bloom(i)}</g>`)
     .join('')}
   <path d="M-50 -4H50L39 49Q0 68 -39 49Z" fill="url(#home-pot)" stroke="#ae4d21" stroke-width="4"/>
   <rect x="-56" y="-15" width="112" height="23" rx="8" fill="url(#home-wood)" stroke="#bb662e" stroke-width="4"/>
   <path d="M-33 18L-29 39" stroke="#ffc98a" stroke-width="8" stroke-linecap="round"/>
   ${at('bloom', 4, 29, 0.77)}
  </g>`
}
export function storefront(icons: string[]) {
  const tiles = 9,
    dx = 504 / tiles
  return `<svg class="bloom-house" aria-hidden="true" viewBox="0 0 790 480">
 <defs>
 ${fur}
 ${gradient('wood', ['#ffe599', '#ffbd5c', '#d4792c'])}
 ${gradient('pot', ['#bf522e', '#ff984a', '#d66027'])}
 ${gradient('canvas', ['#fff8e4', '#fffdf5', '#ffdda3'])}
 ${gradient('shade', ['#80411f', '#a84c2a', '#fcaa48'])}
 ${gradient('chalk', ['#77d7bc', '#106368'])}
 <g id="home-rail">
 <rect x="2" y="12" width="26" height="95" rx="10" fill="url(#home-canvas)" stroke="#de9e5e" stroke-width="3"/>
 <circle cx="15" cy="50" r="4" fill="#ca8644"/>
 </g>
 </defs>
 <ellipse cx="395" cy="437" rx="363" ry="37" fill="#4a8729" opacity=".38"/>
 ${at('tree', 677, 362, 1.16)}
 ${at('tree', 98, 360, 1.29)}
 <g transform="translate(19,311) rotate(-5)"><rect y="49" width="735" height="34" fill="#db954a"/>
 ${repeat(17, (i) => at('rail', i * 44, 10 * (1 - Math.cos(i))))}</g>
 ${cluster('bush', [
   [660, 403, 1.18],
   [122, 410, 0.96],
   [66, 409, 0.8],
   [716, 411, 0.72],
 ])}
 <rect x="178" y="108" width="434" height="325" rx="20" fill="#a15225" stroke="#793b2a" stroke-width="7"/>
 <rect x="198" y="117" width="396" height="252" rx="14" fill="url(#home-shade)"/>
 ${repeat(6, (i) => `<path d="M${230 + 66 * i} 138V350" stroke="#672820" opacity=".18" stroke-width="6"/>`)}
 ${[183, 555]
   .map(
     (
       x,
     ) => `<rect x="${x}" y="119" width="56" height="300" rx="10" fill="#c77430" stroke="#844020" stroke-width="4"/>
 <rect x="${x + 3}" y="119" width="40" height="300" rx="10" fill="url(#home-wood)"/>`,
   )
   .join('')}
 <path d="M225 168Q388 236 551 168" stroke="#81432c" stroke-width="4" fill="none"/>
 ${repeat(9, (i) => `<circle cx="${233 + 40 * i}" cy="${205 - 32 * ((i - 4) / 4) ** 2}" r="8" fill="#fff5a8" stroke="#ffb02e" stroke-width="3"/>`)}
 ${at('bear', 392, 261, 0.92, -5)}
 <rect x="169" y="349" width="450" height="82" rx="10" fill="#ca682a"/>
 ${repeat(10, (i) => `<rect x="${174 + 44 * i}" y="360" width="41" height="67" rx="7" fill="url(#home-pot)"/>`)}
 <rect x="143" y="341" width="504" height="31" rx="14" fill="url(#home-wood)" stroke="#9e4b21" stroke-width="4"/>
 <path d="M161 348H622" stroke-linecap="round" stroke="#fff0b5" stroke-width="6"/>
 <ellipse cx="453" cy="344" rx="36" ry="25" fill="url(#home-fur)"/>
 <g transform="translate(395 401)"><path d="M-132 0Q-75 -23 0 0Q75 23 132 0" fill="none" stroke="#54852a" stroke-width="8"/>
 ${repeat(11, (i) => at(i % 2 ? 'pink' : 'bloom', (i - 5) * 22, Math.sin((i - 5) * 0.62) * 13, i === 5 ? 1.26 : 0.73))}</g>
 ${blossoms(icons, 534, 305, 0.69, 1)}
 ${blossoms(icons, 239, 317, 0.58, 2)}
 <path d="M146 126H643V168Q607 199 589 168Q560 201 531 168Q498 201 474 168Q450 192 416 168H146Z" fill="#5a281f" opacity=".28"/>
 <g stroke="#a74925" stroke-width="6" stroke-linejoin="round"><path d="M141 127L186 35Q191 24 207 24H585Q600 24 606 35L649 127Z" fill="var(--shop-color)"/></g>
 ${repeat(tiles, (i) => {
   const x = 143 + i * dx,
     u = 191 + i * 45.4
   return `<path d="M${u} 28h46L${x + dx} 125v14a28 28 0 0 1 -56 0v-14Z" fill="${i % 2 ? 'url(#home-canvas)' : 'var(--shop-color)'}"/>
 <path d="M${x} 125h56v12a28 29 0 0 1 -56 0Z" fill="#842438" opacity=".19"/>
 <path d="M${x} 121h56v12a28 25 0 0 1 -56 0Z" fill="${i % 2 ? 'url(#home-canvas)' : 'var(--shop-color)'}"/>
 <path d="M${x + 6} 125h44" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".48"/>`
 })}
 <path d="M187 39H600L612 62Q389 41 176 74" fill="#fff" opacity=".21"/>
 <rect x="178" y="18" width="435" height="22" rx="11" fill="url(#home-wood)" stroke="#b65c24" stroke-width="4"/>
 ${at('sprout', 400, 88, 0.95)}
 ${at('bloom', 395, 59, 2.38, 4)}
 ${blossoms(icons, 147, 392, 1.14, 0)}
 ${blossoms(icons, 641, 397, 1.04, 2)}
 ${cluster('sprout', [
   [79, 434, 0.9, -25],
   [711, 436, 0.96, 27],
   [226, 453, 0.92, 6],
   [572, 449, 1.12, -6],
 ])}
 ${repeat(25, (i) => at(i % 3 ? 'bloom' : 'pink', (i % 2 ? 40 : 528) + ((i * 73) % 217), 422 + ((i * 17) % 44), 0.48 + (i % 4) * 0.19, i * 37))}
 <g class="bloom-sparks">${cluster('glint', [
   [182, 181, 0.83],
   [520, 173, 0.76],
   [329, 329, 0.6],
   [707, 310, 1],
   [63, 254, 0.7],
   [243, 91, 1.13],
 ])}</g>
 </svg>`
}

export const wordmark = `<svg class="bloom-logo" viewBox="0 0 566 153" role="img" aria-label="Little Bloom">
  <defs>
  ${gradient('letters', ['#fff', '#fffece', '#ffde64'])}
  ${gradient('rose', ['#fff0dd', '#ff96ac', '#ff5281'])}
  <g id="home-name" font-size="90" font-family="Nunito,sans-serif" font-weight="1000" letter-spacing="-5" stroke-linejoin="round">
    <text x="25" y="103" textLength="213" lengthAdjust="spacingAndGlyphs">Little</text>
    <text x="248" y="103" textLength="283" lengthAdjust="spacingAndGlyphs">Bloom</text>
  </g>
  </defs>
  <g transform="rotate(-4 282 77)">
  ${at('sprout', 44, 73, 0.66, -25)}${at('sprout', 521, 68, 0.79, 27)}
  <use href="#home-name" stroke="#ad4e27" stroke-width="24" y="7"/>
  <use href="#home-name" stroke="#fff6c1" stroke-width="24"/>
  <use href="#home-name" stroke="#74322b" stroke-width="16"/>
  <use href="#home-name" stroke="#ac4623" stroke-width="6" y="5"/>
  <use href="#home-name" fill="url(#home-letters)"/>
  <text x="248" y="103" font-size="90" font-family="Nunito,sans-serif" font-weight="1000" letter-spacing="-5" textLength="283" lengthAdjust="spacingAndGlyphs" fill="url(#home-rose)">Bloom</text>
  ${at('bloom', 237, 79, 1.05, -10)}
  ${at('glint', 127, 25, 0.75)}${at('glint', 520, 113, 0.93)}
  </g></svg>`
