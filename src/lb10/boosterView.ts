import { tr } from '../i18n'
import type { AdController } from './ads'
import { filmProblem } from './video'
import { boosterArt, boosterLabel, paintBoosters } from './art/boostArt'
import {
  availableBoosters,
  boosterLevel,
  canEquip,
  isAdBooster,
  powers,
  preparations,
  quoteBoosters,
  usefulBooster,
  type Loadout,
} from './boosters'
import { config } from './catalog'
import { activeSeconds } from './counter-helpers'
import type { Active, Booster, Plan, Preparation } from './order'
import { btn, close, icon, img, sun, title, wallet, type Frame, type UI } from './ui'
import './boosterView.css'

export { boosterArt, boosterLabel, paintBoosters }
type Slot = keyof Loadout
type Choice = { plan: Plan; selected: Loadout; attempt: number }
const slots: Slot[] = ['prep', 'active']
const items = (slot: Slot): Booster[] => (slot === 'prep' ? preparations : powers)
const section = (id: Booster): Slot => (preparations.includes(id as Preparation) ? 'prep' : 'active')
const label = () => tr('Усилители', 'Boosters')
const tabName = (s: Slot) => (s === 'prep' ? tr('На старте', 'At start') : tr('В смене', 'In play'))
const cellName = (s: Slot) => (s === 'prep' ? tr('На старт', 'At start') : tr('В смене', 'In play'))

// Keep the plan and the two temporary choices on this specific screen.
// A free day can use frame.pick for its difficulty independently of boosters.
// There is deliberately no debit or journal write while browsing the tray.
const pending = new WeakMap<Frame, Choice>()
function bound(ui: UI, frame: Frame, plan: Plan): Choice {
  const prev = pending.get(frame)
  if (prev && prev.attempt === ui.p.attempts + 1 && prev.plan.id === plan.id) {
    prev.plan = plan
    return prev
  }
  const attempt = ui.p.attempts + 1
  const ad = ui.p.ads.boost
  const selected: Loadout = {}
  if (ad && isAdBooster(ui.p, plan.id, attempt, ad.id) && usefulBooster(ui.p, plan, ad.id)) {
    if (section(ad.id) === 'prep') selected.prep = ad.id as Preparation
    else selected.active = ad.id as Active
  }
  const choice = { plan, selected, attempt }
  pending.set(frame, choice)
  return choice
}
export function chosenBoosters(ui: UI, frame: Frame, plan: Plan): Loadout {
  return { ...bound(ui, frame, plan).selected }
}
export function boosterBar(ui: UI, frame: Frame, plan: Plan) {
  const { selected } = bound(ui, frame, plan)
  const open = availableBoosters(ui.p).filter((id) => usefulBooster(ui.p, plan, id))
  if (!open.length || !ui.views.boosters) return ''
  const methods = quoteBoosters(ui.p, { ...plan, ...selected })
  const buttons = slots.map((s) => {
    if (!items(s).some((id) => open.includes(id))) return ''
    const id = selected[s]
    const caption = id ? boosterLabel(id) : cellName(s)
    const cost = id && methods[id] === 'sun' ? sun(config.boosters.cost) : ''
    const image = id ? boosterArt(id) : icon('plus')
    const sub = cost || (id ? cellName(s) : tr('Усилитель', 'Booster'))
    const text = `${image}<span><small>${sub}</small><b>${caption}</b></span>`
    return btn(
      'boosters',
      text,
      s,
      'pill boost-slot ' + (id ? 'lime' : 'teal'),
      label() + ' · ' + tabName(s) + (id ? ' · ' + caption : ''),
    )
  })
  return `<div class="boost-bar">${buttons.join('')}</div>`
}
function effect(plan: Plan, id: Booster) {
  const { clockSeconds, cookiePercent, basketPercent, dewPercent } = config.counter
  const seconds = (n: number) => n + tr(' с', ' s')
  const plus = (n: number) => '+' + n + '%'
  const duration = activeSeconds({ ...plan, active: id as Active })
  switch (id) {
    case 'clock': {
      const both = plan.limit && plan.goals.some((g) => g?.kind === 'time')
      const target = both
        ? tr('к лимиту и цели', 'to timer and goal')
        : plan.limit
          ? tr('к лимиту смены', 'to the shift timer')
          : tr('к цели на время', 'to the time goal')
      return '+' + seconds(clockSeconds) + ' ' + target
    }
    case 'cookie':
      return plus(cookiePercent) + tr(' к терпению гостей', ' guest patience')
    case 'basket':
      return plus(basketPercent) + tr(' к продажам без изменения цели', ' sales without changing the goal')
    case 'bee':
      return tr('Мгновенная упаковка на ', 'Instant wrapping for ') + seconds(duration)
    case 'dew':
      return (
        tr('Наполнить вёдра', 'Fill buckets') +
        (duration ? ' · ' + plus(dewPercent) + tr(' роста на ', ' refill for ') + seconds(duration) : '')
      )
    case 'magic':
      return tr('Автобант и брошь на ', 'Auto bow and charm for ') + seconds(duration)
  }
}
function offer(ui: UI, c: Choice, slot: Slot, id: Booster, ads?: AdController) {
  const plan = { ...c.plan, ...c.selected, [slot]: id }
  const picked = c.selected[slot] === id
  const opened = availableBoosters(ui.p).includes(id)
  const method = quoteBoosters(ui.p, plan)[id]
  const useful = method !== 'useless'
  const allowed = canEquip(ui.p, plan)
  const video =
    !picked &&
    opened &&
    useful &&
    !ui.protected &&
    ['ok', 'recovered'].includes(ui.journal.status) &&
    ads?.present({ place: 'boost', shift: plan, id })
  const count = ui.p.boosters[id]
  const mark = count ? `<span class="count">×${count}</span>` : ''
  const cost = config.boosters.cost
  const name = boosterLabel(id)
  const action = () => {
    if (!opened)
      return `<span class="boost-blocked">${img('lock')}${tr('С №', 'Level ')}${boosterLevel(id)}</span>`
    if (!useful)
      return `<span class="boost-blocked">${id === 'clock' ? tr('Нет таймера', 'No timer') : tr('Только за первый проход', 'First run only')}</span>`
    const text = picked
      ? icon('check') + tr('Убрать', 'Remove')
      : !allowed
        ? sun(cost)
        : method === 'stock'
          ? tr('Выбрать', 'Choose')
          : method === 'choice'
            ? img('gift') + tr('Взять', 'Use')
            : method === 'video'
              ? tr('Бесплатно', 'Free')
              : sun(cost)
    const pay = !picked && (method === 'sun' || !allowed) ? ' · ' + cost + tr(' солнышка', ' sunshine') : ''
    const hint = picked
      ? tr('Убрать', 'Remove')
      : !allowed
        ? tr('Не хватает солнца', 'Not enough sunshine')
        : tr('Выбрать', 'Choose')
    const take = btn(
      'pickBoost',
      text,
      id,
      'pill ' + (picked ? 'teal' : allowed ? 'lime' : 'boost-poor'),
      hint + ' · ' + name + pay,
      !picked && !allowed,
    )
    if (!video) return take
    return (
      take +
      btn(
        'boostVideo',
        '<i class="boost-film"></i>' + tr('Реклама', 'Ad'),
        id,
        'pill boost-video',
        tr('Реклама · Получить за просмотр', 'Ad · Watch to claim') + ' · ' + name,
      )
    )
  }
  return `<div class="tile boost-card${picked ? ' picked' : ''}${!opened || !useful ? ' inactive' : ''}" data-item="${id}">
     <h3>${name}</h3>
     <div class="boost-picture">${boosterArt(id)}${mark}</div>
     <p>${effect(plan, id)}</p>
     <div class="boost-actions">${action()}</div>
  </div>`
}
function current(ui: UI) {
  const frame = ui.stack.at(-2)
  if (ui.top.page !== 'boosters' || !frame || ui.p.run) return
  const choice = pending.get(frame)
  if (choice?.attempt === ui.p.attempts + 1) return choice
}
function drawer(ui: UI, f: Frame, ads?: AdController) {
  const c = current(ui)
  if (!c) return ''
  const slot = f.id as Slot
  const tabs = slots
    .map((s) =>
      btn(
        'boostTab',
        (c.selected[s] ? icon('check') : '') + tabName(s),
        s,
        'boost-tab' + (s === slot ? ' is-current' : ''),
      ),
    )
    .join('')
  const cards = items(slot)
    .map((id) => offer(ui, c, slot, id, ads))
    .join('')
  const hint =
    slot === 'prep'
      ? tr('Один предмет. Расход при старте.', 'One item. Used when the shift begins.')
      : tr('Один предмет. Расход при нажатии в лавке.', 'One item. Used when activated at the counter.')
  const gifts = ui.p.boosterChoices ? img('gift') + ui.p.boosterChoices : ''
  return `<article class="frame boost-sheet">
     ${title(label())}${close()}
     <div class="boost-head"><div class="boost-tabs">${tabs}</div>
     <div class="price">${gifts}${wallet(ui.p, 'sun')}</div></div>
     <div class="boost-grid">${cards}</div>
     <div class="boost-foot"><p>${hint}</p>${btn('back', icon('check') + tr('Готово', 'Done'), '', 'pill lime')}</div>
  </article>`
}
export function installBoosterUI(ui: UI, ads?: AdController) {
  ui.views.boosters = { modal: true, label, html: (f) => drawer(ui, f, ads), mounted: paintBoosters }
  ui.actions.boosters = (id) => {
    if (!pending.has(ui.top) || !slots.includes(id as Slot) || ui.p.run || ui.protected) return
    ui.open('boosters', id)
  }
  ui.actions.boostTab = (id) => {
    if (!current(ui) || !slots.includes(id as Slot)) return
    ui.top.id = id
    ui.draw()
  }
  function choose(c: Choice, slot: Slot, id: Booster, picked = false) {
    if (picked) delete c.selected[slot]
    else if (canEquip(ui.p, { ...c.plan, ...c.selected, [slot]: id })) {
      if (slot === 'prep') c.selected.prep = id as Preparation
      else c.selected.active = id as Active
      ui.play('star')
    } else return
    ui.draw()
  }
  ui.actions.pickBoost = (id) => {
    const c = current(ui),
      slot = ui.top.id as Slot
    if (!c || !items(slot).includes(id as Booster) || ui.protected || ads?.busy()) return
    choose(c, slot, id as Booster, c.selected[slot] === id)
  }
  ui.actions.boostVideo = async (key) => {
    const c = current(ui),
      slot = ui.top.id as Slot,
      id = key as Booster
    if (!c || !ads || !items(slot).includes(id) || ui.protected || c.selected[slot] === id) return
    const shift = { ...c.plan, ...c.selected, [slot]: id }
    if (!usefulBooster(ui.p, shift, id) || !ads.can({ place: 'boost', shift, id })) return
    const receipt = await ads.show({ place: 'boost', shift, id })
    if (current(ui) !== c || ui.top.id !== slot) return
    if (receipt.result === 'rewarded') choose(c, slot, id)
    else {
      ui.draw()
      ui.notify(filmProblem(receipt))
    }
  }
}
