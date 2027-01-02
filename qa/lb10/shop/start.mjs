// Isolated development harness. The real application never imports this page.
import { setLanguage } from '/src/i18n.ts'
import { Journal } from '/src/journal.ts'
import { UI, panel, btn } from '/src/lb10/ui.ts'
import { fresh } from '/src/lb10/profile.ts'
import { base } from '/src/lb10/catalog.ts'
import { bouquet } from '/src/lb10/bouquet.ts'
import { act, advance, createRun, validateRun } from '/src/lb10/counter.ts'
import { installShop } from '/src/lb10/shop.ts'

if (!import.meta.env.DEV) throw Error('Development only')
const query = new URLSearchParams(location.search)
setLanguage(query.get('lang') === 'en' ? 'en' : 'ru')
const p = fresh()
const ui = new UI(p, new Journal(null, true))
p.reputation = Number(query.get('rep') ?? 1600)
const [a, b, c] = query.has('lake')
  ? [base(3), base(4), base(5)]
  : query.has('east')
    ? [base(6), base(7), base(8)]
    : [base(0), base(1), base(2)]
const order = (ids, paper = 'cream', ribbon = 'red', charm = null, shape = 'classic', name = '') => ({
  bouquet: bouquet(ids, { paper, ribbon, charm, shape, name }),
  price: 5 + ids.length * 3,
  ...(name ? { signature: 'own' } : {}),
})
const guest = (friend, ...orders) => ({ friend, at: 0, patience: 53, orders })
let guests = [
  guest('lea', order([a, b, c], 'pink', 'red'), order([a, a, a], 'sky', 'gold')),
  guest('rik', order([b, b, b], 'sky', 'gold')),
  guest(
    'marta',
    order([c, a, a], 'lilac', 'pink'),
    order([a, b, b], 'pink', 'red'),
    order([c, c, c], 'sky', 'gold'),
  ),
]
let types = [a, b, c]
let level = 20,
  part = 0
let extra = {}
if (query.has('full')) {
  level = 75
  const title = query.get('lang') === 'en' ? 'A summer by the lake' : 'Букет летнего солнца'
  guests = [
    guest(
      'flora',
      order(
        [c, a, a, b, b],
        query.has('ranks') ? 'mint' : 'signature',
        'silver',
        query.has('ranks') ? 'leaf' : 'emblem',
        'cloud',
        title,
      ),
      order([a, a, a], 'wine', 'violet', 'pearl'),
    ),
    guest('mei', order([a, b, b, c, c], 'sky', 'gold', 'star', 'waterfall')),
    guest(
      'oli',
      order([c, a, a], 'lilac', 'pink'),
      order([a, b, b], 'pink', 'red', 'butterfly'),
      order([c, c, c], 'sky', 'gold', 'leaf'),
    ),
  ]
  extra = { active: 'dew', limit: 145 }
}
if (query.has('ambiguous')) {
  level = 75
  const signed = order([c, b, a], 'cream', 'red', 'heart', 'crown', 'Закат')
  const copy = order([b, a, c], 'cream', 'red', 'heart', 'classic', 'Повтор')
  guests = [
    guest(
      'lea',
      order([a, b, c], 'cream', 'gold', null, 'cloud'),
      order([a, c, b], 'cream', 'red', 'heart', 'waterfall'),
    ),
    guest('rik', { ...signed, signature: 'signature-1' }),
    guest('marta', { ...copy, signature: 'signature-2' }),
  ]
  extra = { active: 'magic' }
}
if (query.has('special') || query.has('unavailable')) {
  guests = guests.slice(0, 2)
  extra.special = {
    friend: 'squirrel',
    bouquet: bouquet(['daisy.yellow']),
    available: query.has('special'),
    at: 0,
  }
}
if (query.has('first')) {
  level = 1
  guests = [guest('lea', order([a, a, a]))]
  types = [a]
}
if (query.has('two')) {
  guests = [guest('lea', order([a])), guest('rik', order([b]))]
  types = [a, b]
  level = 4
}
if (query.has('seventh')) guests.push(guest('duck', order([a])))
const plan = {
  id: 'QA',
  level,
  part: query.has('evening') ? 2 : query.has('day') ? 1 : part,
  shop: query.has('lake') ? 'lake' : query.has('east') ? 'east' : query.has('own') ? 'own' : 'forest',
  guests,
  buckets: types.map((id, i) => ({ id, capacity: 6, seconds: 1 + i })),
  seats: Math.min(3, guests.length),
  paperSeconds: 0.37,
  bowSeconds: 0.32,
  helpers: [0, 0, 0],
  required: guests.reduce((n, g) => n + g.orders.length, 0),
  maxLost: 1,
  goals: [
    { kind: 'lost', value: 1 },
    { kind: 'time', value: 120 },
  ],
  firstWinTargetCoins: 123,
  targetSeconds: 126,
  ...extra,
}
p.cleared = level - 1
p.run = createRun(plan)
const run = p.run
if (query.has('wrapped')) for (const id of [a, b, c]) act(run, { type: 'stem', id })
if (query.has('wrapped')) {
  act(run, { type: 'paper', id: 'pink' })
  advance(run, 1)
  act(run, { type: 'ribbon', id: 'red' })
  advance(run, 0.33)
}
ui.views.pause = { modal: true, html: () => panel('Пауза', btn('back', 'Назад')) }
ui.actions.pause = () => ui.open('pause')
ui.actions.boost = () => {
  act(run, { type: 'activate' })
  shop.update()
}
ui.actions.remember = (id) => {
  window.remembered = id
  ui.back()
}
let sales = 0
const shop = installShop(
  ui,
  (result) => {
    if (result.bouquet) sales++
  },
  () => ({
    view: query.get('view') ?? undefined,
    trim: query.get('trim') ?? undefined,
    cloth: query.get('cloth') ?? undefined,
    sign: query.get('sign') ?? (query.get('lang') === 'en' ? 'Morning Bloom' : 'Утренняя роса'),
  }),
)
const portrait = matchMedia('(orientation: portrait)')
const rotate = document.querySelector('#rotate')
function sync() {
  if (portrait.matches && !rotate.open) rotate.showModal()
  if (!portrait.matches && rotate.open) rotate.close()
  shop.pause(portrait.matches || ui.top.page !== 'counter' || document.hidden)
}
ui.onChange = sync
portrait.addEventListener('change', sync)
document.addEventListener('visibilitychange', sync)
window.addEventListener('blur', () => shop.pause(true))
window.addEventListener('focus', sync)
ui.open('counter')
const tick = (s) => {
  if (ui.top.page === 'counter' && !portrait.matches && !document.hidden) advance(run, s)
  shop.update()
}
let last = performance.now()
function frame(now) {
  if (query.has('live')) tick((now - last) / 1000)
  else shop.update()
  last = now
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
Object.assign(window, {
  ready: true,
  ui,
  shop,
  run,
  tick,
  check: () => {
    validateRun(run)
    return sales
  },
})
