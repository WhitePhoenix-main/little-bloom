import { tr } from '../i18n'
import { total } from './bouquet'
import {
  cap,
  check,
  config,
  flower,
  garden,
  harmony,
  hue,
  keys,
  kind,
  materialIds,
  natural,
  rules,
  species,
  speciesName,
  unique,
  varieties,
} from './catalog'
import { outcome } from './counter'
import { guestPlan, orderId } from './counter-orders'
import { plantingBlock, recipeFor, type Grower } from './garden'
import type { Run } from './order'

const { templates } = config.mail
export const categories = keys(templates)
export type Category = keyof typeof templates
export type TaskKey =
  keyof typeof templates.shop | keyof typeof templates.garden | keyof typeof templates.mastery
export type Task = { id: TaskKey; target: number; progress: number; seen: string[] }
export type GardenAction = 'plant' | 'harvest' | 'working' | 'album'
export type BedEvent = { type: 'bed'; before: string[][] }
type GardenEvent = { type: Exclude<GardenAction, 'plant'> } | { type: 'plant'; cost: number } | BedEvent
export type MailEvent = { type: 'counter' | 'win'; run: Run } | GardenEvent
export type Cursor = {
  attempt: number
  served: number
  guests: number
  quick: number
  won: boolean
  dayServed: number
  dayQuick: number
}

const targets: Record<TaskKey, number[]> = { ...templates.shop, ...templates.garden, ...templates.mastery }
const metrics: Partial<Record<TaskKey, string[]>> = {
  papers: materialIds('paper'),
  ribbons: materialIds('ribbon'),
  species,
  sizes: Array.from({ length: rules.maxStems }, (_, i) => String(i + 1)),
}
const thresholds: Partial<Record<TaskKey, number>> = config.mail.at

export function categoryName(category: Category) {
  return category === 'shop'
    ? tr('Лавка', 'Shop')
    : category === 'garden'
      ? tr('Сад', 'Garden')
      : tr('Мастерство', 'Mastery')
}

export function taskName(id: TaskKey, index: number) {
  const local = speciesName(index * rules.maxTypes)
  const names: Record<TaskKey, [string, string]> = {
    customers: ['Обслужить гостей', 'Serve guests'],
    shifts: ['Успешные смены', 'Productive shifts'],
    deliveries: ['Выдать букеты', 'Deliver bouquets'],
    sales: ['Продажи до надбавок', 'Base sales'],
    mixed: ['Букеты из разных видов', 'Mixed bouquets'],
    cream: ['Букеты в кремовой бумаге', 'Bouquets in cream paper'],
    group: ['Букеты из групповых заказов', 'Bouquets from group orders'],
    quick: ['Быстрые выдачи', 'Fast deliveries'],
    charm: ['Букеты с брошью', 'Bouquets with a charm'],
    large: [
      'Букеты от ' + config.mail.largeSize + ' стеблей',
      'Bouquets with ' + config.mail.largeSize + ' or more stems',
    ],
    harvest: ['Забрать цветок из теплицы', 'Collect a greenhouse flower'],
    plant: ['Посадить бесплатный сорт', 'Plant a free variety'],
    working: ['Сменить сорт для лавки', 'Change a shop variety'],
    bed: ['Посадить цветок на клумбу', 'Add a flower to a garden bed'],
    fullBed: ['Заполнить клумбу', 'Fill a garden bed'],
    harmony: ['Собрать гармонию на клумбе', 'Create a bed harmony'],
    stems: ['Стебли в выданных букетах', 'Stems in delivered bouquets'],
    species: ['Разные виды в выданных букетах', 'Different species delivered'],
    album: ['Заглянуть в альбом', 'Open the album'],
    local: ['Стебли в букетах · ' + local, 'Stems delivered · ' + local],
    streak: ['Серия без ошибок и уходов', 'Streak with no errors or exits'],
    precision: ['Успешные смены без ошибок', 'Error-free productive shifts'],
    hospitality: ['Успешные смены без уходов', 'Productive shifts, no guests lost'],
    rush: ['Быстрые выдачи за одну смену', 'Fast deliveries in one shift'],
    papers: ['Разные цвета бумаги', 'Different paper colours'],
    ribbons: ['Разные цвета лент', 'Different ribbon colours'],
    shape: ['Букеты особой формы', 'Special bouquet shapes'],
    trio: ['Три вида в одном букете', 'Three species in a bouquet'],
    goals: ['Сюжетные смены с доп. целью', 'Story shifts with a bonus goal'],
    sizes: ['Разные размеры букетов', 'Different bouquet sizes'],
  }
  return tr(...names[id])
}

function possibleHarmony(known: string[]) {
  for (let i = 0; i < known.length; i++)
    for (let j = i + 1; j < known.length; j++)
      for (let k = j + 1; k < known.length; k++)
        if (harmony([known[i], known[j], known[k]]).points) return true
  return false
}

// A day can always be completed with ordinary direct sales. Garden actions are
// selected only when the player already has the materials to do them for free.
export function taskAvailable(p: Grower, id: TaskKey) {
  const { known, pots } = p.garden
  const level = cap(p.cleared)
  if (level < config.mail.opensAt || level < (thresholds[id] ?? 0)) return false
  switch (id) {
    case 'harvest':
      return pots.length > 0
    case 'plant':
      return varieties.some((v) => {
        if (v.source !== 'gift' && hue(v.id) !== rules.firstFreeHue) return false
        const recipe = recipeFor(p, v.id)
        return !recipe.cost && !plantingBlock(p, recipe)
      })
    case 'working':
      return new Set(known.map(flower)).size < known.length
    case 'album':
      return p.cleared >= rules.gardenAfter
    case 'bed':
      return p.cleared >= garden.bedsAfter[0] && known.length > 0
    case 'fullBed':
      return p.cleared >= garden.bedsAfter[0] && known.length >= rules.maxTypes
    case 'harmony':
      return p.cleared >= garden.bedsAfter[0] && possibleHarmony(known)
    default:
      return true
  }
}

export function chooseTask(p: Grower, day: number, index: number, category: Category, skip?: TaskKey): Task {
  const list = (Object.keys(templates[category]) as TaskKey[]).filter(
    (id) => id !== skip && taskAvailable(p, id),
  )
  check(list.length, 'No available mail task')
  const offset = day + categories.indexOf(category) + index + Number(!!skip)
  const id = list[((offset % list.length) + list.length) % list.length]
  return { id, target: targets[id][index], progress: 0, seen: [] }
}

export function checkTask(task: Task, category: Category, index: number) {
  check(
    task && Object.hasOwn(templates[category], task.id) && task.target === targets[task.id][index],
    'Unknown mail task',
  )
  check(
    natural(task.progress, task.target) && Array.isArray(task.seen) && unique(task.seen),
    'Invalid task progress',
  )
  const possible = metrics[task.id]
  if (possible)
    check(
      task.seen.length === task.progress && task.seen.every((id) => possible.includes(id)),
      'Invalid task collection',
    )
  else check(task.seen.length === 0, 'Unexpected task collection')
}

export const done = (task: Task) => task.progress === task.target
export const emptyCursor = (attempt = 0): Cursor => ({
  attempt,
  served: 0,
  quick: 0,
  guests: 0,
  won: false,
  dayServed: 0,
  dayQuick: 0,
})
function collect(task: Task, values: string[]) {
  task.seen = [...new Set([...task.seen, ...values])].slice(0, task.target)
  task.progress = task.seen.length
}
function add(task: Task, count: number) {
  task.progress = Math.min(task.target, task.progress + count)
}

// Only newly recorded ordinary sales count. Keep the receipt cursor across the
// 04:00 boundary, so an in-progress shift cannot award yesterday's actions twice.
export function advanceCounter(tasks: Task[], cursor: Cursor, index: number, r: Run, won: boolean) {
  if (r.attempt < cursor.attempt || !r.score.served) return
  if (r.attempt !== cursor.attempt) Object.assign(cursor, emptyCursor(r.attempt))
  if (cursor.won || cursor.served > r.score.served) return
  const sales = r.receipts.slice(cursor.served)
  const delivered = sales.map((s) => {
    const guest = guestPlan(r, s.guest - 1)
    const order = guest.orders.find((_, i) => orderId(s.guest, i) === s.order)!
    return { guest, b: order.bouquet }
  })
  const variants = delivered.flatMap((o) => o.b.stems)
  const stems = variants.reduce((a, s) => a + s.count, 0)
  const daily = r.score.served - cursor.dayServed
  const best = cursor.dayServed ? r.score.streak : r.score.best
  for (const t of tasks) {
    if (done(t)) continue
    switch (t.id) {
      case 'customers':
        add(t, r.score.guests - cursor.guests)
        break
      case 'shifts':
        if (won) add(t, 1)
        break
      case 'deliveries':
        add(t, sales.length)
        break
      case 'sales':
        add(
          t,
          sales.reduce((a, s) => a + s.price, 0),
        )
        break
      case 'mixed':
        add(t, delivered.filter((o) => o.b.stems.length > 1).length)
        break
      case 'cream':
        add(t, delivered.filter((o) => o.b.paper === 'cream').length)
        break
      case 'group':
        add(t, delivered.filter((o) => o.guest.orders.length > 1).length)
        break
      case 'quick':
        add(t, r.score.quick - cursor.quick)
        break
      case 'charm':
        add(t, delivered.filter((o) => o.b.charm).length)
        break
      case 'large':
        add(t, delivered.filter((o) => total(o.b) >= config.mail.largeSize).length)
        break
      case 'stems':
        add(t, stems)
        break
      case 'species':
        collect(
          t,
          variants.map((s) => flower(s.id)),
        )
        break
      case 'local':
        add(
          t,
          variants.filter((s) => kind(s.id) === index * rules.maxTypes).reduce((a, s) => a + s.count, 0),
        )
        break
      case 'streak':
        t.progress = Math.min(t.target, Math.max(t.progress, Math.min(best, daily)))
        break
      case 'precision':
        if (won && !r.score.errors) add(t, 1)
        break
      case 'hospitality':
        if (won && !r.score.lost) add(t, 1)
        break
      case 'rush':
        t.progress = Math.min(t.target, Math.max(t.progress, r.score.quick - cursor.dayQuick))
        break
      case 'papers':
        collect(
          t,
          delivered.map((o) => o.b.paper),
        )
        break
      case 'ribbons':
        collect(
          t,
          delivered.map((o) => o.b.ribbon),
        )
        break
      case 'shape':
        add(t, delivered.filter((o) => o.b.shape !== 'classic').length)
        break
      case 'trio':
        add(t, delivered.filter((o) => o.b.stems.length === rules.maxTypes).length)
        break
      case 'goals':
        if (won && !r.plan.free && (outcome(r).a || outcome(r).b)) add(t, 1)
        break
      case 'sizes':
        collect(
          t,
          delivered.map((o) => String(total(o.b))),
        )
        break
    }
  }
  cursor.served = r.score.served
  cursor.quick = r.score.quick
  cursor.guests = r.score.guests
  cursor.won = won
}

export function advanceGarden(p: Grower, t: Task, event: GardenEvent) {
  if (done(t)) return
  if (event.type === 'bed') {
    // A trade can complete either bed. Ignore unrelated beds and simple reordering.
    const earned = p.garden.beds.some((row, i) => {
      const previous = event.before[i]
      if (!row.some((id) => !previous.includes(id))) return false
      if (t.id === 'fullBed') return previous.length < rules.maxTypes && row.length === rules.maxTypes
      if (t.id === 'harmony') return harmony(row).points > 0
      return t.id === 'bed'
    })
    if (earned) add(t, 1)
  } else if (t.id === event.type) {
    if (event.type === 'plant') {
      // Planting reserves the lesson, so the next recipe can already cost more.
      // A pot's "spent" counter covers subsequent speed-ups only.
      const pot = p.garden.pots.find((s) => s.serial === p.garden.serial)
      if (!pot || event.cost !== 0) return
    }
    add(t, 1)
  }
}
