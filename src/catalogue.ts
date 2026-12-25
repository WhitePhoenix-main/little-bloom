import balance from '../BALANCE.json'

export const shops = balance.campaign.shops
export type ShopSpec = (typeof shops)[number]

const leaves = '<path fill="#66ac45" d="M22 46Q7 46 3 33Q17 31 22 40V24H26V40Q32 31 45 33Q41 46 26 46Z"/>'

function ring(count: number, petal: string) {
  return Array.from(
    { length: count },
    (_, i) =>
      `<path transform="rotate(${(i * 360) / count} 24 24)" d="${petal}"/><ellipse transform="rotate(${(i * 360) / count} 24 24)" cx="22" cy="8" rx="1.7" ry="2.7" fill="#fff" opacity=".34" stroke="none"/>`,
  ).join('')
}

// The small order stamps use the same silhouettes and colours as the beds.
export function flowerIcon({ shape, color, center }: ShopSpec['flowers'][number]) {
  let petals: string
  switch (shape) {
    case 'star':
      petals = ring(8, 'M24 25Q12 16 24 1Q36 16 24 25Z') + `<circle cx="24" cy="24" r="9" fill="${center}"/>`
      break
    case 'cup':
      petals =
        leaves +
        `<ellipse cx="24" cy="14" rx="12" ry="11" fill="${center}"/>
        <path d="M4 10Q14 5 24 17Q35 5 44 10Q43 33 24 34Q5 33 4 10Z"/>`
      break
    case 'spire':
      petals =
        leaves +
        `<ellipse cx="24" cy="10" rx="6" ry="9" fill="${center}"/>` +
        [0, 1, 2]
          .map(
            (row) =>
              `<path transform="translate(24 ${9 + 8 * row}) scale(${0.7 + 0.15 * row} 1)" d="M0 5C-18 -9 -21 15 0 11C21 15 18 -9 0 5Z"/>`,
          )
          .join('')
      break
    case 'pom':
      petals =
        ring(8, 'M24 24C-8 -5 56 -5 24 24Z') +
        `<g transform="translate(9 9) scale(.625)" fill="${center}">${ring(6, 'M24 24C-6 -5 54 -5 24 24Z')}</g>`
      break
    case 'bell':
      petals = `<path fill="#66ac45" d="M21 13Q21 2 37 1L38 6Q26 6 26 14Z"/>
        <circle cx="24" cy="36" r="9" fill="${center}"/>
        <path d="M4 33C14 26 6 10 24 9C42 10 34 26 44 33Q39 40 33 35Q24 43 15 35Q9 40 4 33Z"/>`
      break
    case 'fan':
      petals = `<path d="M15 20C3 -2 45 -2 33 20C52 -4 52 41 32 30C41 51 7 51 16 30C-4 41 -4 -4 15 20Z"/>
        <path fill="${center}" d="M24 21C9 12 7 28 20 28C11 42 37 42 28 28C41 28 39 12 24 21Z"/>`
      break
    default:
      throw Error('Unknown flower shape: ' + shape)
  }
  return `<svg viewBox="0 0 48 48" aria-hidden="true" fill="${color}" stroke="#863524" stroke-opacity=".23" stroke-width="1.25" stroke-linejoin="round">${petals}<path d="M12 14Q16 10 18 15Q14 21 12 14" stroke="none" fill="#fff" opacity=".36"/></svg>`
}
