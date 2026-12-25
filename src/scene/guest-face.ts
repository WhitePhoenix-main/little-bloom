import { portraits } from './guest-paint'
import { muzzle } from './guest-mouth'
import { eyebrows } from './guest-brows'
import { portraitWithEars } from './guest-ears'

// Measured in source pixels, including the individual tilt of each head.
// A lid covers the socket, never the nearby frame of Lea's glasses.
type Eye = [number, number, number, number, number, number, number, number, string]
export const eyes: [Eye, Eye][] = [
  [
    [
      300,
      338,
      45,
      38,
      313,
      340,
      29,
      31,
      'M255 356C250 331 264 305 288 300 312 295 336 310 342 336 346 359 340 365 319 370 295 375 259 378 255 356Z',
    ],
    [
      444,
      310,
      34,
      36,
      437,
      315,
      26,
      30,
      'M412 322C404 287 416 276 431 273 453 268 473 288 477 307 482 329 473 337 445 344 424 348 417 346 412 322Z',
    ],
  ],
  [
    [
      850,
      367,
      41,
      34,
      838,
      380,
      27,
      28,
      'M811 384C805 361 818 339 841 333 861 328 882 340 888 363 894 383 881 392 866 396 842 402 816 403 811 384Z',
    ],
    [
      988,
      331,
      39,
      36,
      977,
      345,
      27,
      28,
      'M953 347C946 322 958 301 978 295 996 291 1020 302 1026 326 1030 341 1010 360 993 365 972 371 958 367 953 347Z',
    ],
  ],
  [
    [
      303,
      875,
      38,
      32,
      312,
      872,
      27,
      28,
      'M267 897C260 876 268 851 290 845 310 838 331 850 338 874 342 887 333 897 302 907 282 913 272 913 267 897Z',
    ],
    [
      451,
      831,
      32,
      31,
      443,
      831,
      25,
      27,
      'M421 846C414 823 424 805 436 801 455 795 475 808 483 833 486 844 487 848 454 858 435 864 426 861 421 846Z',
    ],
  ],
  [
    [
      818,
      934,
      39,
      35,
      827,
      942,
      28,
      27,
      'M780 924C784 905 797 894 813 897 838 901 857 924 854 944 850 963 842 970 822 966 796 962 776 945 780 924Z',
    ],
    [
      968,
      961,
      43,
      35,
      960,
      965,
      29,
      27,
      'M930 960C934 934 954 921 983 926 1003 930 1016 948 1013 967 1010 985 984 995 954 990 932 986 927 977 930 960Z',
    ],
  ],
]
const cheeks = [
  [
    [250, 411],
    [498, 369],
  ],
  [
    [786, 436],
    [1056, 368],
  ],
  [
    [232, 948],
    [515, 874],
  ],
  [
    [766, 992],
    [1033, 1030],
  ],
]
const tones = [
  ['efb994', 'fbcdaf', 'ba641a', '451910'],
  ['60413e', '744e48', '965328', '361713'],
  ['ce6028', 'e57334', 'af5a1f', '471a10'],
  ['f2c8b7', 'facfc2', '358380', '1e141a'],
]

function socket(kind: number, eye: Eye, i: number) {
  const [x, y, rx, ry, cx, cy, r, h, contour] = eye
  const [warm, cool, iris, rim] = tones[kind]
  const angle = portraits[kind].eyeAngle
  const lens =
    kind === 3
      ? `<clipPath id="lens${i}"><circle cx="${i ? 976 : 810}" cy="${i ? 952 : 924}" r="${i ? 53 : 51}"/></clipPath>`
      : ''
  return `<g data-socket>
    <defs>
      ${lens}
      <linearGradient id="fur${i}" x2="0" y2="1"><stop offset=".35" stop-color="#${warm}"/><stop offset="1" stop-color="#${cool}"/></linearGradient>
      <radialGradient id="white${i}" cx=".53" cy=".61" r=".65"><stop stop-color="#fff9f3"/><stop offset=".53" stop-color="#fff0e9"/><stop offset=".83" stop-color="#edbcad"/><stop offset="1" stop-color="#995442"/></radialGradient>
      <radialGradient id="iris${i}" cx=".5" cy=".84" r=".8"><stop stop-color="#${iris}"/><stop offset=".75" stop-color="#${rim}"/><stop offset="1" stop-color="#28120d"/></radialGradient>
      <path id="opening${i}" data-opening d="${contour}"/>
      <clipPath id="sclera${i}"><use href="#opening${i}" transform="translate(${x} ${y + 2.6}) scale(.954 .905) translate(${-x} ${-y})"/></clipPath>
      <clipPath id="colour${i}"><ellipse cx="${cx}" cy="${cy}" rx="${r - 2}" ry="${h - 2}"/></clipPath>
      <clipPath id="aperture${i}"><path id="edge${i}" data-cover transform="translate(${x} ${y}) rotate(${angle})"/></clipPath>
    </defs>
    <g data-lid ${kind === 3 ? `clip-path="url(#lens${i})"` : ''}>
      <g filter="url(#lidEdge)" fill="url(#fur${i})">
        <use href="#opening${i}" stroke="url(#fur${i})" stroke-width="14"/>
        ${kind === 3 || kind === 0 ? `<ellipse transform="translate(${x} ${y}) rotate(${angle})" cx="${(i ? 1 : -1) * rx}" cy="-18" rx="23" ry="24"/>` : ''}
      </g>
      <g clip-path="url(#aperture${i})">
        <rect x="${x - rx - 3}" y="${y - ry - 3}" width="${2 * rx + 6}" height="${2 * ry + 6}" fill="url(#white${i})"/>
        <g data-pupil>
          <ellipse rx="${r}" ry="${h}" fill="url(#iris${i})" stroke="#${rim}" stroke-width="2"/>
          <ellipse cy="-3" rx="${r * 0.74}" ry="${h * 0.74}" fill="${kind === 3 ? '#1f191f' : '#301916'}"/>
          <g transform="translate(${-cx} ${-cy})" clip-path="url(#colour${i})">
            <use href="#sheet" clip-path="url(#sclera${i})"/>
          </g>
        </g>
        <use href="#edge${i}" fill="none" stroke="#73352a" stroke-width="5" opacity=".42" filter="url(#feather)"/>
      </g>
      <g transform="translate(${x} ${y}) rotate(${angle})">
        <path data-lash fill="#381815" stroke="#381815" stroke-width="1.2" stroke-linejoin="round" filter="url(#softInk)"/>
        ${kind === 3 || kind === 0 ? `<path data-fringe d="M-5-7Q4-1 12-12Q11 0 3 0Q11 3 16-1Q13 7 0 6Z" fill="#381815"/>` : ''}
      </g>
    </g>
  </g>`
}

export function face(kind: number) {
  const { cx, cy } = portraits[kind]
  return `<g data-head>
    <defs>
      <filter id="lidEdge" x="-35%" y="-50%" width="170%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
      <filter id="softInk" x="-25%" y="-50%" width="150%" height="200%"><feGaussianBlur stdDeviation=".68"/></filter>
    </defs>
    <ellipse cx="${cx}" cy="${cy - 134}" rx="148" ry="36" fill="url(#shadow)" opacity=".55"/>
    ${portraitWithEars(kind)}
    ${eyebrows(kind)}
    ${eyes[kind].map((e, i) => socket(kind, e, i)).join('')}
    <g data-blush>${cheeks[kind].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="48" ry="26" fill="url(#rose)"/>`).join('')}</g>
    ${muzzle(kind)}
  </g>`
}
