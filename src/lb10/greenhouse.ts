import { tr } from '../i18n'
import { base, garden, kind, rules, shiftsText, varietyName } from './catalog'
import {
  accelerate,
  harvest,
  plant,
  plantingBlock,
  recipeFor,
  setWorking,
  slotsOpen,
  type Recipe,
} from './garden'
import { bloomArt } from './art/draw'
import { draftRequests, requestVariety } from './bouquet'
import { beginGardenTask, gardenTask } from './gardenTasks'
import type { AdController } from './ads'
import { videoButton } from './video'
import { albumBoosterGift } from './boosters'
import { btn, close, icon, img, lock, panel, shopRoom, sun, tick, title, wallet, type UI } from './ui'

const name = () => tr('Теплица', 'Greenhouse')
const recipeTitle = () => tr('Рецепт скрещивания', 'Breeding recipe')
export function reasonText(reason: string, r: Recipe) {
  const text: Record<string, string> = {
    known: tr('Этот сорт уже есть в альбоме', 'Already in your album'),
    growing: tr('Этот сорт уже растёт в теплице', 'Already growing in your greenhouse'),
    pigment: tr(
      'Этот оттенок уже растёт. Соберите его для переноса.',
      'This color is already growing. Harvest it to transfer it.',
    ),
    story: tr('Откроется после уровня ', 'Complete level ') + r.after,
    occupied: tr('Горшок занят. Выберите свободный.', 'This pot is full. Choose a free one.'),
    full: tr(
      'Все горшки заняты. Соберите созревшее растение.',
      'All pots are full. Harvest a ripe flower first.',
    ),
    sun: tr('Мало солнышек. Их дают праздники и сад.', 'Earn more sunshine from events or the garden.'),
    parent: tr(
      'Сначала вырасти цветы, отмеченные замком',
      'Grow the parent flowers marked with a lock first',
    ),
  }
  return text[reason] ?? ''
}
export function showGreenhouse(ui: UI, id: string, parents?: string[]) {
  const slot = garden.potsAfter.findIndex(
    (after, i) => after <= ui.p.cleared && !ui.p.garden.pots.some((x) => x.slot === i),
  )
  const existing = ui.p.garden.pots.find((x) => x.id === id)
  if (existing) ui.open('greenhouse', '', String(existing.slot))
  else ui.open('greenhouse', id, slot < 0 ? '' : String(slot), 'push', parents)
}
export function installGreenhouse(ui: UI, ads?: AdController) {
  const known = (id: string) => ui.p.garden.known.includes(id)
  const recipePart = (id: string, output = false, seed = false) => {
    const available = known(id)
    const illustration = bloomArt(id) + (available ? tick() : seed ? '' : lock())
    const picture = output
      ? `<div class="tile result-flower">${illustration}</div>`
      : btn('parent', illustration, id, 'tile', varietyName(id))
    const label = seed && !available ? tr('Семена', 'Seeds') + ' · ' : ''
    return `<div class="parent">${picture}<b>${label}${varietyName(id)}</b></div>`
  }
  const equation = (r: Recipe) => {
    const parents = r.parents.map((id) => recipePart(id)).join(icon('add'))
    const seed = r.type === 'gift' && r.after <= ui.p.cleared
    return `<div class="equation${parents ? '' : ' solo'}">${parents}${parents ? icon('next') : ''}${recipePart(r.id, true, seed)}</div>`
  }
  const summary = (r: Recipe) => {
    // Planting can reserve the lesson, and the story can unlock another donor.
    // Returning to a planted variety shows that pot, never a new purchase price.
    const pot = ui.p.garden.pots.find((s) => s.id === r.id)
    if (pot) {
      const progress = pot.left
        ? tr('До сбора', 'Harvest in') + ' ' + img('garden') + ' ' + shiftsText(pot.left)
        : tr('Можно собрать', 'Ready to harvest')
      return `<div class="recipe-meta"><span>${tr('Без доплаты', 'No extra cost')}</span><span>${progress}</span></div>`
    }
    return `<div class="recipe-meta"><span>${r.type === 'transfer' ? tr('Перенос', 'Transfer') : tr('Стоимость', 'Cost')} ${sun(r.cost)}</span><span>${tr('Рост', 'Growth')} ${img('garden')} ${shiftsText(r.duration)}</span></div>`
  }
  ui.views.recipe = {
    modal: true,
    mounted(host) {
      // Parent and child recipes may be open together. Each names its own dialog.
      const heading = host.querySelector('h1 > span')?.textContent
      if (heading) host.setAttribute('aria-label', heading)
    },
    html: (f) => {
      const r = recipeFor(ui.p, f.id)
      const story = r.type === 'base' || r.after > ui.p.cleared
      const heading =
        r.type === 'gift'
          ? tr('Подарок Леи', 'Lea’s gift')
          : r.type === 'base'
            ? tr('Новый вид', 'New species')
            : r.type === 'transfer'
              ? tr('Перенос оттенка', 'Color transfer')
              : recipeTitle()
      return `<article class="frame recipe-card">${title(heading)}${close()}
    <div class="recipe-inner">
      ${equation(r)}
      ${story ? '<p>' + reasonText('story', r) + '</p>' : summary(r)}
      ${story ? btn('back', tr('Понятно', 'Got it'), '', 'pill teal') : btn('to-house', img('greenhouse') + tr('В теплицу', 'Greenhouse'), r.id, 'pill lime')}
    </div></article>`
    },
  }
  function pots(focus: string) {
    const p = ui.p
    return `<div class="pots">${garden.potsAfter
      .map((at, i) => {
        const pot = p.garden.pots.find((x) => x.slot === i)
        const open = i < slotsOpen(p)
        const active = focus === String(i)
        const label = pot
          ? pot.left
            ? shiftsText(pot.left)
            : tr('Созрело', 'Ready')
          : open
            ? tr('Свободно', 'Empty')
            : tr('Уровень ', 'Level ') + at
        const sprout = pot ? bloomArt(pot.id) : open ? icon('plus') : img('lock')
        const progress = pot ? 1 - pot.left / pot.duration : 0
        return btn(
          'pot',
          `<div class="growth" style="--stage:${progress}">${sprout}</div><div class="clay-pot"></div>
        <span>${label}</span>`,
          i,
          'tile pot' + (active ? ' chosen' : '') + (pot ? ' growing' : ''),
          pot ? varietyName(pot.id) + ' · ' + label : label,
          !open,
        )
      })
      .join('')}</div>`
  }
  ui.views.greenhouse = {
    label: name,
    html: (f) => {
      const p = ui.p
      const pot = p.garden.pots.find((x) => String(x.slot) === f.pick)
      const r = f.id ? recipeFor(p, f.id) : undefined
      if (r && f.parents) r.parents = f.parents
      const gift =
        p.cleared >= rules.gardenAfter &&
        !known('daisy.yellow') &&
        !p.garden.pots.some((x) => x.id === 'daisy.yellow')
      const ready = draftRequests(p.display.draft).find(known)
      let content = ''
      if (r) {
        const reason = plantingBlock(p, r, f.pick === '' ? undefined : Number(f.pick))
        content = `<div class="green-recipe">${equation(r)}<div class="pot-info">${summary(r)}
         ${reason ? '<p>' + reasonText(reason, r) + '</p>' : btn('plant', img('garden') + (r.type === 'gift' ? tr('Посадить', 'Plant') : r.type === 'transfer' ? tr('Перенести', 'Transfer') : tr('Скрестить', 'Cross')), r.id, 'pill lime')}
         ${btn('put-away', tr('К горшкам', 'See pots'), '', 'pill teal')}</div></div>`
      } else if (pot) {
        const boosts = rules.speedups
          .map(([cost, n], i) => {
            const progress = Math.min(n, pot.left)
            // Never offer a more expensive shortcut for the same remaining growth.
            if (rules.speedups.some(([price, steps]) => price < cost && steps >= progress)) return ''
            const saved = '−' + shiftsText(progress)
            return btn(
              'quicken',
              sun(cost) + ' · ' + saved,
              i,
              'pill amber',
              tr('Ускорить за ', 'Speed up for ') +
                cost +
                tr(cost === 1 ? ' солнышко' : ' солнышка', ' sunshine') +
                ' · ' +
                saved,
              cost > p.sun || pot.spent + cost > rules.maxSpeedCost,
            )
          })
          .join('')
        content = `<h3>${varietyName(pot.id)} · ${pot.duration - pot.left}/${pot.duration}</h3>
       <div class="choices">${pot.left ? boosts + videoButton(ui, ads, { place: 'greenhouse', serial: pot.serial }) : btn('harvest', img('basket') + tr('Собрать', 'Harvest'), pot.serial, 'pill lime')}</div>`
      } else {
        content = `<p>${tr('Каждая победа в смене приближает цветение на один шаг.', 'Every shift you win brings your flowers one step closer to blooming.')}</p>
       <div class="choices">${gift ? btn('gift-seed', img('gift') + tr('Семена Леи', 'Lea’s seeds'), '', 'pill lime') : ''}
       ${btn('catalogue', img('album') + tr('Выбрать сорт', 'Pick variety'), '', 'pill teal')}</div>`
      }
      const back = ready
        ? btn('return-draft', tr('Вернуться к букету', 'Return to bouquet'), ready, 'pill lime')
        : ''
      return (
        shopRoom +
        panel(
          name(),
          `<div class="house-title">${wallet(p, 'sun')}${back}${import.meta.env.DEV && ui.actions.rehearse ? btn('rehearse', tr('Сыграть смену', 'Play a shift'), '', 'pill teal') : ui.views.world ? btn('home', tr('В поместье', 'Estate'), '', 'pill teal') : ''}</div>
    ${pots(f.pick)}<div class="green-actions">${content}</div>`,
          'conservatory',
        )
      )
    },
  }
  ui.views.crop = {
    modal: true,
    label: () => tr('Новый цветок', 'New flower'),
    html: (f) =>
      panel(
        tr('Новый цветок', 'New flower'),
        `<div class="crop-flower">${bloomArt(f.id)}</div><h3>${varietyName(f.id)}</h3>
        <div class="line">${img('album')}${ui.p.garden.known.length}/${garden.varieties.length}
         ${ui.p.garden.known.length <= rules.albumCap && ui.p.garden.known.length % rules.albumStep === 0 ? '+' + sun(rules.albumSun) : ''}
         ${albumBoosterGift(ui.p.garden.known.length) ? '+' + img('gift') + ' ×' + albumBoosterGift(ui.p.garden.known.length) : ''}
        </div><div class="choices">
    ${draftRequests(ui.p.display.draft).includes(f.id) ? btn('return-draft', tr('Вернуться к букету', 'Return to bouquet'), f.id, 'pill lime') : ''}
    ${btn('use-crop', tr('В лавку', 'Use in shop'), f.id, 'pill lime')}${btn('back', tr('В альбом', 'Keep in album'), '', 'pill teal')}</div>`,
        'small harvest-panel',
      ),
  }
  ui.actions.parent = (id) => {
    if (known(id)) {
      ui.notify(varietyName(id))
      return
    }
    if (ui.stack.some((s) => s.page === 'recipe' && s.id === id)) {
      ui.notify(tr('Этот рецепт уже открыт', 'Recipe already open'))
      return
    }
    ui.open('recipe', id)
  }
  ui.actions['to-house'] = (id) => {
    const f = [...ui.stack].reverse().find((s) => s.page === 'colors')
    if (f?.id.startsWith('editor:')) {
      const d = ui.p.display.draft!
      const desired =
        ui.stack.slice(ui.stack.indexOf(f) + 1).find((frame) => frame.page === 'recipe')?.id ?? id
      requestVariety(d, desired)
      if (!ui.save() && ui.protected) return
    }
    showGreenhouse(ui, id)
  }
  ui.actions['return-draft'] = (id) => {
    const d = ui.p.display.draft
    const requests = draftRequests(d)
    const desired = id || (ui.top.page === 'crop' ? ui.top.id : requests.find(known))
    if (!d || !desired || !requests.includes(desired) || !known(desired)) return
    const index = ui.stack.map((f) => f.page).indexOf('editor')
    if (index >= 0) ui.stack.length = index
    else if (ui.top.page === 'crop') ui.stack.pop()
    // Harvest may be opened directly from a paid receipt on a later day.
    // Return a saved or discarded draft to the showcase with its way out
    // intact, including the greenhouse and the already-paid result below it.
    if (d.from === 'display' && !ui.stack.some((f) => f.page === 'display')) ui.open('display')
    ui.open('editor')
    ui.open('colors', 'editor:' + kind(desired), desired)
  }
  ui.actions.greenhouse = () => ui.open('greenhouse')
  ui.actions.catalogue = () => ui.open('colors', 'album:0', ui.p.garden.active[0])
  ui.actions['choose-album'] = (id) => {
    const changed = ui.p.garden.active[kind(id)] !== id
    if (setWorking(ui.p, id)) {
      const note = changed ? gardenTask(ui, 'working') : ''
      if (!ui.save() && ui.protected) return
      ui.back()
      ui.notify(note || tr('Ведро обновлено · ', 'Bucket updated · ') + varietyName(id))
    }
  }
  ui.actions['gift-seed'] = () => {
    delete ui.top.parents
    ui.top.id = 'daisy.yellow'
    ui.draw()
  }
  ui.actions.pot = (id) => {
    const pot = ui.p.garden.pots.find((x) => String(x.slot) === id)
    ui.top.pick = id
    if (pot) {
      ui.top.id = ''
      delete ui.top.parents
    } else if (!ui.top.id) {
      if (!known('daisy.yellow') && !ui.p.garden.pots.some((x) => x.id === 'daisy.yellow'))
        ui.top.id = 'daisy.yellow'
      else {
        ui.open('colors', 'album:0', base(0))
        return
      }
    }
    ui.draw()
  }
  ui.actions.plant = (id) => {
    const complete = beginGardenTask(ui, 'plant')
    const reason = plant(ui.p, id, ui.top.pick === '' ? undefined : Number(ui.top.pick), ui.top.parents)
    if (reason !== 'planted') {
      ui.notify(reasonText(reason, recipeFor(ui.p, id)))
      return
    }
    ui.play('plant')
    const note = complete()
    delete ui.top.parents
    ui.top.id = ''
    ui.top.pick = String(ui.p.garden.pots.find((x) => x.id === id)!.slot)
    ui.change()
    ui.notify(note || tr('Посажено · ', 'Planted · ') + varietyName(id))
  }
  ui.actions['put-away'] = () => {
    delete ui.top.parents
    ui.top.id = ''
    ui.top.pick = ''
    ui.draw()
  }
  ui.actions.quicken = (id) => {
    const pot = ui.p.garden.pots.find((x) => String(x.slot) === ui.top.pick)
    if (pot && accelerate(ui.p, pot.serial, Number(id))) {
      ui.play('water')
      ui.change()
    }
  }
  ui.actions.harvest = (id) => {
    const complete = beginGardenTask(ui, 'harvest')
    const crop = harvest(ui.p, Number(id))
    if (!crop) return
    ui.play('star')
    ui.top.pick = ''
    const note = complete()
    if (!ui.save() && ui.protected) return
    ui.open('crop', crop)
    if (note) ui.notify(note)
  }
  ui.actions['use-crop'] = (id) => {
    const changed = ui.p.garden.active[kind(id)] !== id
    if (!setWorking(ui.p, id)) return
    const note = changed ? gardenTask(ui, 'working') : ''
    if (!ui.save() && ui.protected) return
    ui.back()
    ui.notify(note || tr('Сорт появится в следующей смене', 'This variety will appear next shift'))
  }
}
