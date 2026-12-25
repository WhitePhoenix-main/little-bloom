import { portraits, texture } from './guest-paint'

// Atlas pixels. Keep the flower and bow ties below the chin cut so they
// follow the clothing only. Stop the painted bodice before the old paws,
// and let the lining follow the inside edges of the sleeves.
const cuts = [
  {
    chin: 'M140 477 L242 472 C310 486 355 471 395 464 Q446 455 480 445 L570 409',
    bodice:
      'M261 456 L463 421 L557 470 L559 520 Q505 529 459 497 L458 542 Q391 549 396 612 H342 Q349 542 274 542 L269 503 L247 495Z',
    lining: 'M280 476 H455 Q461 548 454 656 H278 Q283 550 280 476Z',
    colors: ['b45008', 'd17e12', 'de901b', 'b4570c'],
  },
  {
    chin: 'M654 456 L773 465 Q909 513 1037 430 L1158 426',
    bodice:
      'M783 448 Q917 487 975 454 L1030 446 Q1052 438 1095 427 L1134 433 L1156 551 L1104 543 Q1073 505 1024 486 L1018 516 L968 516 L959 523 L949 605 H879 L868 523 L816 516 L806 494 L779 484Z',
    lining: 'M816 461 H1015 Q1009 538 1014 632 H806 Q817 540 816 461Z',
    colors: ['aa775e', 'ebc5ac', 'ebc3a9', 'a87765'],
  },
  {
    chin: 'M115 1070 L227 1040 C295 1047 389 1044 471 1016 L597 981',
    bodice:
      'M245 1000 L478 980 Q541 1018 560 1112 Q531 1126 503 1129 Q419 1113 407 1181 L407 1206 H349 Q346 1114 267 1126 Q221 1122 199 1115 Q215 1068 241 1047Z',
    lining:
      'M264 1041 L483 1035 Q495 1090 494 1126 Q492 1184 507 1244 H251 Q265 1184 268 1126 Q269 1069 264 1041Z',
    colors: ['182952', '2b4683', '2a457d', '152448'],
  },
  {
    chin: 'M670 1000 L786 1051 Q921 1102 1048 1063 L1158 1028',
    bodice:
      'M765 1023 L1041 1022 L1034 1081 L1028 1102 L1013 1129 Q940 1133 936 1208 H869 Q853 1123 798 1121 L783 1093 Q767 1092 744 1109 L735 1073Z',
    lining: 'M793 1049 L1011 1049 Q1005 1130 1024 1242 H788 Q803 1130 793 1049Z',
    colors: ['c05d04', 'f5a00c', 'f7a30c', 'cc6604'],
  },
]

// The atlas ends at each sleeve. Continue its shaded underside a few
// pixels behind the fur where the paw moves inward to meet the paper.
const seams = [
  ['M255 501 L274 507 L286 570 L246 562Z M454 499 L482 519 L488 557 L451 563Z', 'bd7752', 'e29a68'],
  ['M785 488 L810 488 L832 564 L796 550Z M1017 481 L1040 493 L1041 559 L1000 550Z', '66443c', '88655c'],
  [
    'M210 1100 L265 1107 L278 1149 L217 1149 Q202 1129 210 1100Z M494 1108 L550 1100 Q561 1139 542 1158 Q528 1171 488 1161Z',
    'a53912',
    'e57a3d',
  ],
  [
    'M751 1100 L783 1070 L807 1141 L752 1148Z M1006 1148 L1032 1088 L1041 1107 L1046 1143Z',
    'c18d84',
    'ffe2ca',
  ],
]

export function underSleeves(kind: number) {
  const [cut, shade, fur] = seams[kind]
  return `<defs><linearGradient id="seam" x2="0" y2="1">
    <stop stop-color="#${shade}"/><stop offset="1" stop-color="#${fur}"/>
  </linearGradient></defs><path d="${cut}" fill="url(#seam)" filter="url(#feather)"/>`
}

// The front panel gets narrower as the guest turns. The fabric between
// the near sleeve and the hem becomes visible behind the painted elbow.
export function coatSide(kind: number) {
  const [shadow, light, mid, hem] = cuts[kind].colors
  return `<defs>
    <linearGradient id="coatSide">
      <stop stop-color="#${mid}"/><stop offset=".34" stop-color="#${light}"/>
      <stop offset=".88" stop-color="#${hem}"/><stop offset="1" stop-color="#${shadow}"/>
    </linearGradient>
    <linearGradient id="sleeveShade" x2="0" y2="1">
      <stop stop-color="#311722" stop-opacity=".5"/><stop offset=".85" stop-color="#311722" stop-opacity="0"/>
    </linearGradient>
    <path id="sidePanel" d="M-0.65 -7 Q0.98 -3 1 36 Q1.04 56 0.81 90 H-0.65Z"/>
  </defs>
  <g data-coat-side>
    <use href="#sidePanel" fill="url(#coatSide)"/>
    <use href="#sidePanel" fill="url(#sleeveShade)"/>
  </g>`
}

// On the original sheet the folded arms cover both lower buckles. The
// replacement continues the real straps downwards under the scarf.
function braces() {
  const buckle = (x: number, y: number, angle: number) => `
    <g transform="translate(${x} ${y}) rotate(${angle})">
      <rect x="-20" y="-25" width="44" height="74" rx="9" filter="url(#weave)" fill="#481b0f" opacity=".48"/>
      <rect x="-18" y="-34" width="36" height="78" rx="8" fill="url(#strap)" stroke="#94470e" stroke-width="1.5"/>
      <path d="M-14 17 V34 Q-14 40 -9 40 H9 Q14 40 14 34 V17" fill="none" stroke="#ffe697" stroke-width="1.3" opacity=".46"/>
      <rect x="-20" y="-7" width="40" height="25" rx="8" fill="#8d3606" filter="url(#weave)" opacity=".8"/>
      <rect x="-19" y="-10" width="38" height="21" rx="7" stroke="#8c3c05" fill="#78350b" stroke-width="9"/>
      <rect x="-19" y="-11" width="38" height="21" rx="7" stroke="url(#brass)" stroke-width="7" fill="url(#leather)"/>
      <path d="M-21 1 V-4 Q-21 -12 -13 -13 H12" fill="none" stroke="#fff3ac" stroke-width="2.3" opacity=".86"/>
      <path d="M17 7 Q20 6 19 -4 M-16 8 L9 8" stroke="#ffe194" stroke-width="1.7" fill="none" opacity=".58"/>
    </g>`
  return `<defs>
    <linearGradient id="strap">
      <stop stop-color="#b2530b"/><stop offset=".18" stop-color="#eea14d"/>
      <stop offset=".62" stop-color="#e78b32"/><stop offset="1" stop-color="#b44e0a"/>
    </linearGradient>
    <linearGradient id="leather" x2="0" y2="1">
      <stop stop-color="#6e2709"/><stop offset=".29" stop-color="#b16028"/>
      <stop offset=".58" stop-color="#e6ac82"/><stop offset="1" stop-color="#ad5a21"/>
    </linearGradient>
    <linearGradient id="brass" x2=".12" y2="1">
      <stop stop-color="#ffdc72"/><stop offset=".27" stop-color="#ffb628"/>
      <stop offset=".62" stop-color="#db7608"/><stop offset="1" stop-color="#a44c09"/>
    </linearGradient>
    <filter id="brushed" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".75"/></filter>
  </defs><g filter="url(#brushed)">${buckle(839, 541, -7)}${buckle(996, 539, 7)}</g>`
}

// Continue both wings of the bow over the apron. The small cap sleeve
// widens from the collar seam at x=1026 to cover the rotating shoulder.
function apron(hem: string) {
  return `<defs>
    <clipPath id="hem"><path d="${hem}"/></clipPath>
    <radialGradient id="silk" cx=".49" cy=".35" r=".72">
      <stop stop-color="#a83aad"/><stop offset=".57" stop-color="#87298e"/>
      <stop offset=".81" stop-color="#6c1b6d"/><stop offset="1" stop-color="#52124e"/>
    </radialGradient>
    <path id="lowerBow" d="M811 1094 Q801 1156 837 1168 Q856 1175 886 1140 L897 1114Z
      M1001 1097 Q1006 1163 972 1173 Q950 1176 927 1141 L919 1112Z"/>
    <mask id="capSleeve" maskUnits="userSpaceOnUse" x="1008" y="1062" width="70" height="70">
      <path d="M1023 1078 H1067 L1064 1120 Q1045 1106 1025 1103Z" fill="white" filter="url(#weave)"/>
    </mask>
  </defs>
  <g transform="translate(1026 -3) scale(1.5 1) translate(-1026 0)" mask="url(#capSleeve)"><use href="#sheet"/></g>
  <g clip-path="url(#hem)">
    <path d="M790 1177 Q909 1205 1019 1178" fill="none" stroke="#aa4503" stroke-width="5" opacity=".45"/>
    <path d="M790 1172 Q909 1200 1019 1173" fill="none" stroke="#ffce46" stroke-width="4" opacity=".36"/>
  </g>
  <use href="#lowerBow" fill="#62240a" filter="url(#weave)" opacity=".74" y="5"/>
  <use href="#lowerBow" fill="url(#silk)"/>
  <path d="M817 1150 Q844 1165 872 1141 Q851 1166 825 1159Z M943 1143 Q980 1165 996 1152 Q980 1170 956 1155Z"
        fill="#450939" opacity=".46" filter="url(#feather)"/>`
}

export function body(kind: number) {
  const { x, y, w, h } = portraits[kind]
  const { chin, bodice, lining, colors } = cuts[kind]
  const coat = texture('coat', x, y, w, h)
  return `<defs>
    ${coat.pattern}
    <clipPath id="portrait"><path d="${chin} H${x + w} V${y} H${x} Z"/></clipPath>
    <filter id="weave" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="3.6"/></filter>
    <linearGradient id="waist" x2="0" y2="1"><stop offset=".8" stop-color="white"/><stop offset="1" stop-color="black"/></linearGradient>
    <mask id="bodice" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}">
      <path d="${bodice}" fill="url(#waist)" filter="url(#weave)"/>
    </mask>
    <linearGradient id="lining">${colors.map((c, i) => `<stop offset="${i / 3}" stop-color="#${c}"/>`).join('')}</linearGradient>
  </defs>
  <g data-torso>
    <path d="${lining}" fill="url(#lining)"/>
    ${kind === 1 ? braces() : kind === 3 ? apron(lining) : ''}
    <g mask="url(#bodice)">
      ${coat.rect}
    </g>
  </g>`
}
