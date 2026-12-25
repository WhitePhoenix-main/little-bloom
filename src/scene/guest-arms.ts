import { elbowPoint } from './guest-profile'
import { move, n, sides, texture, zoom } from './guest-paint'

// The near elbow follows the sleeve in the turning artwork while the heel
// of the paw stays on the bouquet. Only the exposed stretch of fur changes.
const fur = [
  ['ffe0c5', 'edb896', 'c47f5b'],
  ['aa8e8d', '836463', '553b3a'],
  ['f59a4e', 'd36527', 'aa4219'],
  ['ffe4d5', 'e9b9a3', 'bf7e70'],
]

export function carryArm(kind: number) {
  const [light, mid, shadow] = fur[kind]
  return `<defs><radialGradient id="fur" cx=".35" cy=".18" r=".85">
    <stop stop-color="#${light}"/><stop offset=".68" stop-color="#${mid}"/>
    <stop offset="1" stop-color="#${shadow}"/>
  </radialGradient></defs>
  <path data-carry display="none" fill="url(#fur)" filter="url(#feather)"/>`
}

export function holdSleeve(
  arm: SVGElement,
  kind: number,
  view: number,
  x: number,
  y: number,
  tilt: number,
  wrist: { x: number; y: number },
) {
  const [cx, cy] = elbowPoint(kind, view)
  const a = (tilt * Math.PI) / 180
  const dx = x + cx * Math.cos(a) - cy * Math.sin(a) - wrist.x
  const dy = y + cy * Math.cos(a) + cx * Math.sin(a) - wrist.y
  const length = n(Math.hypot(dx, dy))
  const r = [17, 17, 19, 16][kind]
  arm.setAttribute('transform', move(wrist.x, wrist.y, (Math.atan2(dy, dx) * 180) / Math.PI))
  arm.setAttribute(
    'd',
    `M0 ${3 - r} Q${length / 2} ${-r - 1} ${length} ${-r}
    c${r * 1.35} 0 ${r * 1.15} ${r * 2} 0 ${r * 2}
    Q${length / 2} ${r + 4} 0 ${r - 2}Z`,
  )
}

// Pivots and silhouettes in the untrimmed customer sheet, left to right.
// Two overlapping windows into ONE drawing allow the clothing (and later
// the paper) to sit between the shoulder and fingers without a moving seam.
const paws = [
  [
    {
      x: 258,
      y: 589,
      back: 'M177 593 Q189 532 257 494 L268 505 L276 553 L267 591Z',
      front:
        'M178 591 C180 566 237 550 274 549 C309 548 330 571 330 595 C330 609 321 620 310 620 C304 629 292 633 284 630 C276 635 263 634 252 626 L181 626Z',
    },
    {
      x: 470,
      y: 589,
      back: 'M458 501 Q484 524 505 521 Q545 558 543 598 L458 593Z',
      front:
        'M406 595 C406 569 427 551 457 550 C497 549 539 569 544 595 L544 626 L480 626 C472 634 457 634 449 630 C442 633 432 630 425 621 C413 621 406 610 406 595Z',
    },
  ],
  [
    {
      x: 783,
      y: 588,
      back: 'M702 589 Q708 535 792 488 L806 495 L818 551 L815 588Z',
      front:
        'M703 586 C703 553 755 544 788 544 C828 544 855 562 855 594 C855 608 847 620 831 620 C825 630 812 633 804 630 C794 634 779 634 770 624 L702 625Z',
    },
    {
      x: 1040,
      y: 588,
      back: 'M1016 554 L1025 488 Q1050 497 1091 540 L1126 590 L1012 595Z',
      front:
        'M967 597 C967 568 996 547 1035 546 C1082 543 1122 560 1122 588 L1123 623 L1049 624 C1040 634 1022 633 1015 630 C1005 634 993 631 987 621 C976 620 967 611 967 597Z',
    },
  ],
  [
    {
      x: 256,
      y: 1177,
      back: 'M166 1180 Q186 1135 200 1116 Q218 1097 266 1129 L284 1179Z',
      front:
        'M165 1179 C165 1150 229 1131 268 1130 C314 1128 338 1153 338 1187 C338 1203 330 1218 316 1219 C307 1231 296 1235 284 1231 C269 1237 252 1233 244 1226 L164 1227Z',
    },
    {
      x: 496,
      y: 1177,
      back: 'M498 1128 Q525 1104 555 1117 L589 1182 L459 1182 L487 1136Z',
      front:
        'M416 1188 C416 1157 442 1132 480 1131 C528 1128 586 1154 586 1181 L586 1227 L510 1226 C496 1237 479 1236 470 1231 C461 1234 448 1232 438 1220 C426 1218 416 1207 416 1188Z',
    },
  ],
  [
    {
      x: 772,
      y: 1184,
      back: 'M680 1186 Q689 1145 780 1083 Q790 1099 796 1135 L796 1187Z',
      front:
        'M681 1186 C681 1163 739 1134 777 1132 C821 1129 850 1150 850 1183 C850 1200 844 1212 832 1216 C826 1230 814 1233 803 1230 C788 1236 773 1234 764 1225 L680 1224Z',
    },
    {
      x: 1023,
      y: 1186,
      back: 'M1011 1145 L1033 1104 Q1050 1112 1061 1121 Q1098 1153 1108 1188 L994 1188Z',
      front:
        'M952 1189 C952 1164 977 1145 1008 1145 C1053 1144 1108 1162 1108 1188 L1108 1224 L1042 1224 C1033 1231 1014 1235 1003 1228 C992 1233 978 1230 972 1220 C960 1217 952 1206 952 1189Z',
    },
  ],
]

export function arms(kind: number) {
  // Soften the transition into the short shirt sleeves only. The fingers
  // and the outside edge of each folded paw retain their painted detail.
  let defs = kind === 2 ? '<filter id="cuff"><feGaussianBlur stdDeviation=".72"/></filter>' : ''
  const cuff = kind === 2 ? ' filter="url(#cuff)"' : ''
  let rear = ''
  const front = sides((side) => {
    const { x, y, back, front } = paws[kind][side > 0 ? 1 : 0]
    const paint = texture('pawFur' + side, x - 96, y - 120, 192, 180)
    const align = `scale(${zoom}) translate(${-x} ${-y})`
    defs += `${paint.pattern}
      <clipPath id="upper${side}"><path d="${back}"/></clipPath>
      <clipPath id="lower${side}"><path d="${front}"/></clipPath>`
    const layer = (cut: string) =>
      `<g data-skin transform="${align}" clip-path="url(#${cut}${side})">${paint.rect}</g>`
    // Let the entire far arm pass behind the chest. The front layer
    // takes over from the sleeve side, at the same wrist coordinates.
    const far = side > 0 ? '<use data-far-paw href="#farPalm" display="none"/>' : ''
    rear += `<g data-upper-paw${cuff}>${layer('upper')}${far}</g>`
    const fingers = side > 0 ? `<g id="farPalm">${layer('lower')}</g>` : layer('lower')
    return `<g data-paw clip-path="url(#${side < 0 ? 'fold' : 'approachPalm'})">${fingers}</g>`
  })
  return {
    rear: `<defs>${defs}</defs>${rear}`,
    front: `<g data-forearms>
      <clipPath id="fold"><ellipse data-fold rx="65" ry="38"/></clipPath>
      <clipPath id="approachPalm"><ellipse data-reveal rx="65" ry="38"/></clipPath>
      <clipPath id="deskEdge"><rect data-rim x="-210" y="-50" width="420" height="420"/></clipPath>
      <g data-paws clip-path="url(#deskEdge)">${front}</g></g>`,
  }
}
