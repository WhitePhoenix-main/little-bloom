const svg = (body: string) => '<svg viewBox="0 0 48 48" aria-hidden="true">' + body + '</svg>'
const dot = (x: number, y: number, r: number, c: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#${c}"/>`
const path = (d: string, c: string) => `<path d="${d}" fill="#${c}"/>`
const line = (d: string, c: string, w = 4) =>
  `<path d="${d}" stroke="#${c}" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="${w}"/>`
const slab = (x: number, y: number, w: number, h: number, c: string, r = 3) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#${c}"/>`
const bark = '9e5730',
  wood = 'd48a4a',
  sun = 'ffbb35',
  amber = 'ffde72',
  red = 'ee675a',
  green = '8bc759',
  leaf = '519c57',
  blue = '4096cf',
  sky = '93e4eb',
  paper = 'ffefc7',
  dark = '745536',
  mint = '53b996'
function daisy(x: number, y: number, c: string, r = 4) {
  return (
    [0, 1.256, 2.513, 3.77, 5.026]
      .map((a) => dot(x + Math.sin(a) * r * 1.35, y - Math.cos(a) * r * 1.35, r, c))
      .join('') + dot(x, y, r, sun)
  )
}
const icons = [
  `<g transform="rotate(-45 24 24)">${slab(4, 11, 40, 26, bark, 6) + slab(4, 9, 38, 24, red, 5) + slab(4, 9, 17, 24, 'ffd0ad', 5) + line('M21 11V31', paper, 3)}</g>`,
  slab(3, 29, 42, 15, wood, 5) +
    slab(3, 25, 42, 15, 'ffda93', 5) +
    slab(8, 10, 32, 12, bark, 4) +
    slab(8, 7, 32, 12, 'edba79', 4) +
    line('M18 29H28M20 11H25', paper, 4),
  slab(3, 24, 42, 19, bark, 5) +
    slab(3, 21, 42, 18, wood, 5) +
    line('M10 26h28', leaf, 8) +
    daisy(12, 21, 'ff8879') +
    daisy(26, 12, red, 4.7) +
    daisy(37, 23, paper),
  slab(18, 23, 12, 22, bark, 4) +
    dot(24, 18, 16, leaf) +
    dot(13, 23, 11, green) +
    dot(34, 21, 11, '6cad51') +
    dot(24, 15, 13, 'a7d656') +
    dot(18, 11, 3, 'd8ef7b'),
  line('M10 42V14M38 42V14', bark, 5) +
    slab(4, 7, 40, 13, wood) +
    slab(3, 23, 42, 10, bark) +
    slab(3, 21, 42, 9, 'ecac61') +
    slab(25, 13, 12, 11, mint),
  '<ellipse cx="24" cy="27" rx="22" ry="15" fill="#489ad1"/><ellipse cx="24" cy="24" rx="22" ry="15" fill="#8de0e0"/>' +
    dot(29, 20, 10, mint) +
    daisy(32, 16, 'ff9bae', 3.4) +
    line('M8 28h10M21 34h10', paper, 2),
  line('M23 18V42M16 43H30', dark, 5) +
    slab(12, 10, 23, 20, wood, 5) +
    slab(15, 9, 17, 17, sun) +
    dot(23, 18, 5, paper) +
    path('M6 13L23 1L41 13Z', red),
  slab(9, 17, 30, 25, bark) +
    slab(14, 22, 20, 13, paper) +
    slab(3, 36, 42, 8, wood) +
    path('M2 21L11 5H37L46 21', red) +
    path('M9 21L16 5H21L18 21M30 21L26 5H31L38 21', paper) +
    line('M18 30H25', mint, 6),
  line('M4 35Q13 30 23 35T44 35', blue, 6) +
    line('M6 27Q23 14 42 27', bark, 7) +
    line('M6 28V12M23 21V7M42 28V12', wood, 5) +
    line('M5 13Q23 2 43 13', bark, 3),
  slab(4, 32, 40, 11, blue, 6) +
    slab(1, 28, 46, 9, sky, 5) +
    line('M24 28Q24 1 11 13M24 26Q25 1 37 15', blue, 4) +
    dot(23, 7, 5, sky) +
    dot(9, 17, 3, sky) +
    dot(38, 20, 3, sky) +
    slab(18, 21, 12, 12, wood),
  slab(5, 34, 38, 9, wood) +
    slab(7, 22, 34, 14, sun, 6) +
    slab(9, 13, 30, 12, 'e89236', 6) +
    slab(13, 6, 22, 11, amber, 5) +
    dot(22, 29, 5, bark) +
    daisy(37, 11, paper, 3),
  line('M4 24H44M24 4V44M16 12L24 4L32 12M16 36L24 44L32 36M12 16L4 24L12 32M36 16L44 24L36 32', bark, 4),
]
export const icon = (i: number) => svg(icons[i])
export const seasonIcon = (s: number) =>
  svg(
    [
      daisy(24, 24, 'ff9897', 8.5),
      dot(24, 24, 14, sun) +
        line('M24 3V7M24 41V45M3 24H7M41 24H45M9 9L12 12M36 36L39 39M9 39L12 36M36 12L39 9', sun),
      path('M7 39Q-2 12 41 4Q45 50 7 39', 'ef8641') + line('M5 44L32 16M14 35V23M20 29H30', bark, 3),
      [0, 60, 120]
        .map(
          (a) =>
            `<g transform="rotate(${a} 24 24)">${line('M24 3V45M17 8L24 15L31 8M17 40L24 33L31 40', blue, 3.7)}</g>`,
        )
        .join(''),
    ][s],
  )
export const star = (s: number) => '★'.repeat(s) + '☆'.repeat(3 - s)
