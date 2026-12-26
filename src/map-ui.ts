import { shopName, shopCount, localName, levelCount } from './campaign'
import { shops, flowerIcon } from './catalogue'
import { tr } from './i18n'
import type { Profile } from './profile'
import { icons, svg } from './ui'
import './map.css'

const lock = svg(`<path d="M13 21V15a11 11 0 0 1 22 0v6" stroke="currentColor" stroke-width="6" fill="none"/>
  <rect x="6" y="18" width="36" height="27" rx="8" fill="currentColor"/>
  <path d="M24 28v7" stroke="#fff4d0" stroke-width="6" stroke-linecap="round"/>`)

// Reuse the same bits of wooden stall, foliage and blossoms across the route.
const scenery = `<svg width="0" height="0" aria-hidden="true"><defs>
  <linearGradient id="map-oak" x2="0" y2="1"><stop stop-color="#ffe29d"/><stop offset="1" stop-color="#e79046"/></linearGradient>
  <radialGradient id="map-leaf" cx=".35" cy=".2" r=".75"><stop stop-color="#dcef6c"/><stop offset="1" stop-color="#79ad3d"/></radialGradient>
  <g id="map-tree"><rect x="-4" y="-35" width="8" height="35" rx="4" fill="#af632c"/>
    <g fill="url(#map-leaf)"><ellipse cy="-44" rx="18" ry="25"/><circle cx="-10" cy="-37" r="13"/><circle cx="10" cy="-36" r="13"/></g></g>
  <g id="map-flower" fill="currentColor">${[0, 60, 120].map((a) => `<ellipse rx="4" ry="10" transform="rotate(${a})"/>`).join('')}<circle r="4" fill="#ffb516"/></g>
  <g id="map-stall">
    <rect x="44" y="46" width="82" height="57" rx="5" fill="#b26432"/>
    <path d="M49 93V52H121V93" stroke="#ffc275" stroke-width="9" fill="#8f4e2a"/>
    <rect x="41" y="81" width="88" height="21" rx="5" fill="url(#map-oak)"/>
    <rect x="37" y="78" width="96" height="8" rx="4" fill="#ffcd86"/>
    <path d="M57 24H113Q123 24 126 36L134 55H36L44 36Q47 24 57 24" fill="currentColor"/>
    <path d="M37 52H133V56Q126 70 114 60Q107 70 95 60Q85 70 75 60Q64 70 56 60Q44 70 37 56" fill="#773813" opacity=".3"/>
    <path d="M36 55Q46 69 56 55Q66 69 75 55Q85 69 95 55Q104 69 114 55Q124 69 134 55M36 55H134" fill="currentColor"/>
    <path d="M56 55L63 24H77L75 55Q66 69 56 55M95 55L93 24H107L114 55Q104 69 95 55" fill="#fff5da"/>
    <path d="M54 26H116" stroke="#fff4df" stroke-width="4" stroke-linecap="round" opacity=".4"/>
    <circle cx="85" cy="27" r="15" fill="#ce772f"/><circle cx="85" cy="25" r="15" fill="#ffcb76"/>
    <use href="#map-flower" x="85" y="24" color="#ffffef"/>
    <path d="M58 67H75L73 76Q66 81 60 76" fill="#ffc76d"/>
    <use href="#map-flower" x="64" y="66" color="#ff6c48"/><use href="#map-flower" transform="translate(73 64) scale(.75)" color="#ffefe3"/>
    <rect x="100" y="65" width="14" height="14" rx="4" fill="#fff3cd"/>
    <rect x="102" y="67" width="10" height="6" rx="2" fill="#79c98f"/>
  </g>
</defs></svg>`

const landmarks = [
  '<use href="#map-tree" x="30" y="87"/>',
  '<path fill="#fff8d7" d="M27 81V39L9 81M31 81V51L44 81"/><path fill="#db7240" d="M6 84H51Q29 107 6 84"/>',
  '<path fill="#ffd036" stroke="#da8e2d" stroke-width="3" d="M9 85Q15 25 36 48Q43 60 45 85ZM13 69H42M16 57H37"/><circle cx="27" cy="80" r="8" fill="#955032"/>',
  '<path fill="#aeeae0" stroke="#fff7d9" stroke-width="4" d="M8 87V62Q8 23 48 23V87ZM9 60H45M24 87V62Q24 27 48 23"/>',
  '<path fill="#83bbb0" d="M5 88V57H17V34H49V88"/><path fill="#acfcff" d="M26 35H37V85H11V59H26"/><circle cx="19" cy="85" r="10" fill="#eaffff"/>',
  '<rect x="22" y="60" width="8" height="33" fill="#ad5a27"/><rect x="7" y="44" width="40" height="27" rx="6" fill="#fff3d4"/><path d="M8 48L27 61L46 48" fill="none" stroke="#f59d6f" stroke-width="4"/><circle cx="27" cy="61" r="5" fill="#ef5b33"/>',
  '<path d="M19 93L24 45H35L40 93" fill="#ffdfac"/><path d="M9 25L50 66M9 66L50 25" stroke="#fff2ca" stroke-width="11"/><circle cx="29" cy="45" r="7" fill="#d46f3c"/>',
  '<path stroke="#b65c24" stroke-width="8" d="M28 52V94"/><ellipse cx="28" cy="45" rx="20" ry="31" fill="#ed8138"/><ellipse cx="24" cy="37" rx="15" ry="23" fill="#ffc34c"/>',
  '<path stroke="#ba7030" stroke-width="5" d="M14 23V90"/><path fill="#f35f5b" d="M12 20H48L37 32L48 44H12"/><use href="#map-flower" x="26" y="32" color="#fff4af"/>',
]
function stall(i: number) {
  const branch = shops[i - 2]
  const water = i === 1 || i === 4 || i === 5
  return `<svg class="map-stall" viewBox="0 0 170 128" aria-hidden="true" color="${branch?.color ?? (i === 0 ? '#ff7854' : '#48bad2')}">
    <ellipse cx="85" cy="103" rx="84" ry="23" fill="#1e83a6" opacity=".36"/>
    <ellipse cx="85" cy="99" rx="83" ry="22" fill="#ffce71" stroke="#dcfff4" stroke-width="3"/>
    <ellipse cx="85" cy="93" rx="77" ry="21" fill="${water ? '#78d7df' : '#96d84d'}"/>
    <ellipse cx="85" cy="97" rx="55" ry="13" fill="#ffdb99"/>
    <use href="#map-tree" x="139" y="89"/>${landmarks[i] ?? ''}
    <use href="#map-stall"/>
    <path d="M14 102Q12 78 28 91Q36 65 50 91Q71 90 61 103M112 103Q110 82 125 91Q126 72 140 89Q157 80 157 101" fill="url(#map-leaf)"/>
    ${[30, 45, 131, 145].map((x, j) => `<use href="#map-flower" color="${branch?.flowers[j % 3].color ?? (j % 2 ? '#fff5de' : '#ff7b5c')}" transform="translate(${x} ${j % 2 ? 97 : 91}) scale(.67)"/>`).join('')}
  </svg>`
}

const route = Array.from({ length: shopCount }, (_, i) => i)
function preview(i: number) {
  const flowers = shops[i - 2]?.flowers
  const petals = flowers?.map(flowerIcon).join('') ?? ''
  const names = flowers?.map((f) => localName(f.name)).join(', ')
  const sample = petals ? `<span class="map-sample" role="img" aria-label="${names}">${petals}</span>` : ''
  return `${sample}<span class="map-lock">${lock}${tr('После лавки ', 'After shop ')}${i}</span>`
}

function stop(p: Profile, i: number) {
  const n = levelCount(i)
  const cleared = p.cleared(i)
  const here = p.location === i
  const open = p.unlocked(i)
  const done = cleared === n
  const steps = Array.from({ length: n }, (_, level) => {
    const state = level < cleared ? 'cleared' : level === cleared ? 'current' : 'locked'
    return `<i class="${state}">${level < cleared ? '✓' : level + 1}</i>`
  }).join('')
  const progress =
    i === 0
      ? '<span class="map-progress">' + tr('Лес ', 'Forest ') + cleared + '/' + n + '</span>'
      : `<span class="map-progress" role="img" aria-label="${tr('Уровни', 'Levels')} ${cleared}/${n}">${steps}</span>`
  const action = done ? tr('В лавку', 'Visit') : here ? tr('Продолжить', 'Resume') : tr('Играть', 'Play')
  return `<div class="map-stop">
    ${
      i < route.length - 1
        ? `<svg class="map-road" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" fill="none">
      <path d="M0 0 C0 62 100 38 100 100" stroke="#ffe0a2" stroke-width="17"/>
      <path d="M0 0 C0 62 100 38 100 100" stroke="${p.unlocked(i + 1) ? '#6aaa62' : '#fff6d8'}" stroke-linecap="round" stroke-dasharray=".1 8" stroke-width="3"/>
    </svg>`
        : ''
    }
    <button data-shop="${i}" ${open ? '' : 'disabled'} ${here ? 'aria-current="location" autofocus' : ''}>
      <span class="map-island">${stall(i)}<b>${i + 1}${open ? `<span>${icons.star}${p.stars(i)}</span>` : ''}</b></span>
      <span class="map-label"><strong>${shopName(i)}</strong>
        ${open ? progress + `<span class="map-action">${action} ▶</span>` : preview(i)}
      </span>
    </button>
  </div>`
}

export function shopMap(current: () => Profile, pause: () => void, go: (index: number) => void) {
  const dialog = document.createElement('dialog')
  dialog.id = 'shop-map'
  dialog.setAttribute('aria-labelledby', 'map-title')
  document.body.append(dialog)
  function close() {
    dialog.close()
    pause()
  }
  dialog.oncancel = (event) => {
    event.preventDefault()
    close()
  }
  function open() {
    const p = current()
    if (dialog.open || p.game.paused) return
    const total = route.reduce((n, i) => n + levelCount(i), 0)
    const cleared = route.reduce((n, i) => n + p.cleared(i), 0)
    const stars = route.reduce((n, i) => n + p.stars(i), 0)
    const last = route[route.length - 1]
    const end = p.cleared(last) >= levelCount(last)
    dialog.innerHTML = `${scenery}
      <div class="map-heading">
        <h2 id="map-title">${end ? tr('Поздравляем!', 'Well played!') : tr('Карта лавок', 'Shop map')}</h2>
        <span class="map-stars">${icons.star} ${stars}</span>
        <button id="close-map" aria-label="${tr('Закрыть', 'Close')}">×</button>
        <span class="map-total">${cleared === total ? tr('Все уровни пройдены', 'All levels complete') : end ? tr('Фестиваль пройден', 'Festival complete') : tr('Уровни', 'Levels')} ${cleared}/${total}
          <span><i style="width:${(100 * cleared) / total}%"></i></span>
        </span>
      </div>
      <div class="map-route">${route.map((i) => stop(p, i)).join('')}</div>`
    dialog.querySelector<HTMLButtonElement>('#close-map')!.onclick = close
    for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-shop]:enabled')) {
      button.onclick = () => {
        const i = Number(button.dataset.shop)
        close()
        if (i !== p.location) go(i)
      }
    }
    dialog.showModal()
    pause()
    dialog.querySelector('[aria-current]')!.scrollIntoView({ block: 'center' })
  }
  return { open, paused: () => dialog.open }
}
