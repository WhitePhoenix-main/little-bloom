import { tr } from './i18n'
import { chapter, totals, type ForestLevel, type Threshold, type Round, type Part } from './forest'
import type { Shift } from './shifts'
import { portraits as art } from './scene/guest-paint'

export const portraits = { bunny: art[0].src, raccoon: art[1].src, bear: art[2].src, lea: art[3].src }
const english = [
  [
    'A Bouquet for Bunny',
    'Place a daisy on the tray. Add paper and a ribbon, then tap Bunny.',
    'A second tray is available in Upgrades.',
  ],
  [
    'Two Ribbons',
    'Check how many daisies the guest still needs.',
    'Tulips are unlocked. Bear will plant the first bulb.',
  ],
  [
    'First Tulips',
    'Tulips take longer. Cut ripe blooms with the scissors.',
    'Mix flower varieties in the next shift.',
  ],
  [
    'The First Duet',
    'Check both flower icons before choosing your paper.',
    'The first basket expansion is available.',
  ],
  [
    'Morning Bells',
    'Serve three bouquets while their bars are green.',
    'Find the brush in the garden and Quick Paws in Upgrades.',
  ],
  [
    'Sunset Colours',
    'Lilac paper and the gold ribbon sit on different racks.',
    'All three papers and ribbons are available.',
  ],
  [
    'An Armful of Flowers',
    'Hold the tray to repeat. Bunch adds several stems of one kind.',
    'The forest brooch tray is open.',
  ],
  [
    'A Leaf for You',
    'The gold outline appears once the paper is on.',
    'Raccoon brought acorn and mushroom brooches.',
  ],
  [
    'Three Neighbours',
    'Check the brooch first. You can serve a quick order first.',
    'Check the hiring requirements for Busya in Upgrades.',
  ],
  [
    'Bunny’s Tea Party',
    'Serve three quick orders. Then make a streak of three gifts.',
    'Lavender and a second plot are open. Lea gives you Moonbell seeds if you need them.',
  ],
  [
    'Scent of Lavender',
    'Lavender takes seven seconds. Check your stock before opening.',
    'A second basket expansion is available.',
  ],
  [
    'Lilac Pairs',
    'Both opening orders use lavender. Check the other flowers.',
    'You can raise the price of lavender.',
  ],
  ['Three Colours', 'Use one stem from each crate in any order.', 'A new daisy upgrade is available.'],
  [
    'Grove Visitors',
    'Compare your lavender stock with the orders. Harvest more if needed.',
    'The accuracy challenge is open.',
  ],
  [
    'Florist Contest',
    'Match the bows and brooches. You can make two mistakes.',
    'Auto-Plant, greenery and the Twilight Star recipe are open.',
  ],
  [
    'A Touch of Green',
    'Check the paper. Add greenery before wrapping.',
    'The last basket expansion is available.',
  ],
  [
    'Four Windows',
    'Check the green bars. Serve the guest with the least time left.',
    'A new tulip upgrade is available.',
  ],
  ['Three Couriers', 'Find the rhythm of three singles and three pairs.', 'Four-stem bouquets are open.'],
  ['Full Bouquets', 'Check which flower you need twice.', 'Raccoon invites you to the fair.'],
  [
    'Raccoon’s Fair',
    'Make a streak of four. Then check each brooch at the prize stand.',
    'A third plot is open. Your wedding invitation is in the album.',
  ],
  [
    'Under the Arch',
    'Check the sample before serving. Looking is free.',
    'The final daisy upgrade is available.',
  ],
  [
    'Matching Gifts',
    'The flowers match. Check each bow and brooch separately.',
    'The final tulip upgrade is available.',
  ],
  [
    'Summer Rain',
    'Keep a simple order ready to extend your streak.',
    'The last lavender upgrade is available.',
  ],
  [
    'Wedding Rehearsal',
    'Remember the bridal bouquet. Two daisies, two tulips and lavender.',
    'Marta invites you to the forest wedding.',
  ],
  [
    'Forest Wedding',
    'Finish the bridal bouquet within 18 seconds. One mistake is allowed.',
    'Visit Lakeside Pier or plant a fourth hybrid in the forest.',
  ],
]
const parts: Record<string, string> = {
  Смена: 'Shift',
  'Стол у яблони': 'The apple tree table',
  'Подарки гостям': 'Gifts for guests',
  'Открытие рядов': 'Market opening',
  'Призовая витрина': 'Prize stand',
  'Букеты гостей': 'Guest bouquets',
  'Цветочная арка': 'Flower arch',
  'Букет невесты': 'Bridal bouquet',
}
export const partName = (p: Part) => tr(p.name, parts[p.name])
export const rareName = (i: number) =>
  tr(chapter.hybrids[i].name, ['Coral Star', 'Moonbell', 'Twilight Star'][i])
export const levelName = (l: ForestLevel) => tr(l.name, english[l.id - 1][0])
export const hintText = (l: ForestLevel) => tr(l.hint, english[l.id - 1][1])
export const clearText = (l: ForestLevel) => tr(l.firstClearMessage, english[l.id - 1][2])
export const hostName = (p: Part) =>
  p.host === 'bear'
    ? tr('Марта', 'Marta')
    : p.host === 'bunny'
      ? tr('Зайка', 'Bunny')
      : p.host === 'raccoon'
        ? tr('Енот', 'Raccoon')
        : ''
export function condition(g: Threshold, s?: Round) {
  const progress = (v?: number) => (v === undefined ? '' : v + '/')
  const labels = []
  if (g.minQuick !== undefined) labels.push(tr('Быстро ', 'Quick ') + progress(s?.quick) + g.minQuick)
  if (g.minCombo !== undefined) labels.push(tr('Серия ', 'Streak ') + progress(s?.combo) + g.minCombo)
  if (g.maxErrors !== undefined)
    labels.push(tr('Промахи ', 'Mistakes ') + (s ? progress(s.errors) : '≤ ') + g.maxErrors)
  if (g.maxActiveSec !== undefined)
    labels.push(
      (s ? Math.max(0, g.maxActiveSec - s.ms / 1000).toFixed(1) : '≤ ' + g.maxActiveSec) + tr(' с', 's'),
    )
  return labels.join(' · ')
}
export function starGoals(l: ForestLevel) {
  return [
    l.phases
      .map((p) => condition(p.required))
      .filter(Boolean)
      .join(' → ') || tr('Выдать все букеты', 'Serve all bouquets'),
    condition(l.star2),
    condition(l.star3),
  ]
}
export function forestOverview(l: ForestLevel) {
  return l.phases
    .map(
      (p, i) =>
        (l.phases.length > 1 ? i + 1 + '. ' + partName(p) + ' · ' : '') +
        p.orders.length +
        tr(' бук.', ' orders') +
        ' · ' +
        tr('чаевые ', 'tips ') +
        p.tipSec +
        tr(' с', 's') +
        ' · ' +
        (condition(p.required) || tr('выдать все', 'serve all')),
    )
    .join('<br>')
}
export function partPlan(shift: Shift) {
  const l = shift.story!,
    p = shift.part!
  const multi = l.phases.length > 1
  const heading = multi
    ? '<b class="part-label">' +
      hostName(p) +
      ' · ' +
      ((shift.state.run?.part ?? 0) + 1) +
      '/' +
      l.phases.length +
      ' · ' +
      partName(p) +
      '</b><small class="part-total">' +
      tr('За уровень Р/Т/Л ', 'Whole level D/T/L ') +
      totals(l.phases).join(' / ') +
      '</small>'
    : ''
  const goals = starGoals(l)
  if (multi) goals[0] = condition(p.required) || tr('Выдать все букеты', 'Serve all bouquets')
  return (
    heading +
    goals
      .map(
        (text, i) =>
          '<span class="' +
          (i === 0 ? 'phase-target' : '') +
          '">' +
          '★'.repeat(i + 1) +
          ' ' +
          text +
          '</span>',
      )
      .join(' ')
  )
}
