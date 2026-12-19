import type { FestivalTask } from './festival-types'
import { tr } from './i18n'
import { genes, traits } from './nursery'
import { blossom, details, note, traitName, variety } from './varieties'
import {
  forecast,
  focus,
  help,
  hint,
  pollen,
  wait,
  water,
  thirst,
  settings,
  pot,
} from './festival-grow-logic'
import { garden, learn, weatherGlyph } from './festival-grow-art'
export { grow, growPlan } from './festival-grow-logic'

type Game = ReturnType<typeof forecast>
const goal = (p: number) =>
  [
    tr('Меняйте форму и цвет вдоль парада.', 'Vary shape and colour along the parade.'),
    tr(
      'Для регаты важны украшения и способ доставки.',
      'Decorations and delivery routes matter for the regatta.',
    ),
    tr(
      'Для пары на балу нужны один цвет и разные ароматы.',
      'Pairs need matching colours and different scents at the ball.',
    ),
  ][p]
const targetName = (id: number) => `<span>${variety(id)}<small>${details(id).join(' · ')}</small></span>`
const dayName = () => tr('Дни', 'Days')
const method = (g: Game['g']) =>
  g.bee
    ? tr(
        'Буся берёт пыльцу на каплю раньше, если погода подходит.',
        'Busya takes pollen one drop early in matching weather.',
      )
    : tr('Лея направляет воду сразу к трём горшкам.', 'Lea sends water to three pots in one go.')
function pick(t: FestivalTask) {
  const samples = t.targets.map((id) => forecast(t, [id]))
  const g = samples[0].g
  const offers = samples
    .map(({ g, par }) => {
      const donor = g.moves[g.base][0],
        id = g.flower
      return `<button data-fg-do="${id}" class="fg-offer">
 <span class="fg-choice">${blossom(id)}${targetName(id)}</span>
 <span class="fg-pair">${blossom(g.base)} + ${blossom(g.donors[donor.plot])} <small>${traitName((donor.code - pollen) % 3)}</small> → ${blossom(donor.plant)}</span>
 <span class="fg-plan"><span>${dayName()} · ${par}</span><span>${t.known.includes(id) ? tr('Журнал', 'Journal') + ' +' + settings.knownBonus : ''}</span></span></button>`
    })
    .join('')
  return `<div class="fg-intro"><b>${tr('Выберите выставочный сорт', 'Choose a show flower')}</b><p>${goal(t.program)}</p></div>
 <div class="fg-offers">${offers}</div>
 <p class="fg-caption">${tr('Под каждым сортом — пример первого скрещивания. Число дней влияет только на медаль.', 'A possible first cross is shown under each flower. The day target affects only the medal.')}</p>
 <div class="fg-legacy">${method(g)} ${tr('Роса из сада', 'Garden dew')} +${g.dew} · ${tr('Дожди с террас', 'Terrace rains')} +${g.rains}</div>`
}
function success(s: Game) {
  const id = s.g.flower
  return `<div class="fg-prize">
 <div class="fg-winner">${blossom(id)}</div>
 <b>${variety(id)}</b><span>${details(id).join(' · ')}</span>
 <p>${note(id)}</p>
 <div class="fg-legacy">${dayName()} · ${s.cost}/${s.par} · ${s.gold ? tr('★ Медаль садовника', '★ Grower medal') : tr('Цветок готов', 'Flower ready')}</div>
 </div>`
}
const flow = (s: Game) =>
  [
    tr('По кругу ↻', 'Circle ↻'),
    s.day % 2
      ? tr('Отлив · назад на 1', 'Low tide · back 1')
      : tr('Прилив · вперёд на 3', 'High tide · ahead 3'),
    tr('Лучи · шаг ', 'Rays · step ') + (genes(s.plant)[0] + 1),
  ][s.g.program]
function sky(s: Game) {
  const days = s.g.weather
    .map((_, n) => {
      const d = (s.day + n) % s.g.weather.length,
        w = s.g.weather[d]
      const tag =
        w === 'rain' ? tr('Дождь', 'Rain') : w === 'sun' ? tr('Солнце', 'Sun') : tr('Облака', 'Cloud')
      const tide = s.g.program === 1 ? (d % 2 ? ' ↓' : ' ↑') : ''
      return `<span title="${tag}" aria-label="${tag}">${weatherGlyph(w)}${s.cost + n + 1}${tide}</span>`
    })
    .join('')
  return `<div class="fg-weather">${days}</div>`
}
function guidance(s: Game) {
  const { g, selected: i, tip, plant, left } = s
  if (tip === wait) return tr('Совет · дождитесь следующего дня.', 'Hint · wait for the next day.')
  if (tip >= pollen)
    return (
      tr('Совет · перенесите признак «', 'Hint · take “') +
      details(g.flower)[(tip - pollen) % 3] +
      tr('» с горшка ', '” from pot ') +
      (i + 1) +
      '.'
    )
  if (tip >= water) return tr('Совет · полейте от горшка ', 'Hint · water from pot ') + (i + 1) + '.'
  if (g.flower === plant)
    return tr(
      'Сорт получен! Осталось полить горшки с флажками.',
      'Variety ready! Finish watering the flagged pots.',
    )
  if (i < 0)
    return tr(
      'Выберите горшок. Полейте отмеченные и перенесите нужные признаки к центру.',
      'Pick a pot. Water flagged plants and pass the missing traits to the centre.',
    )
  const graft = g.moves[plant].find((m) => m.plot === i)
  if (!graft)
    return tr(
      'Этот горшок пригодится для полива. Пыльцу ищите у цветов с ✦.',
      'Use this pot for water. Find pollen at flowers marked ✦.',
    )
  if (s.legal.includes(graft.code))
    return tr(
      'Можно перенести признак. Это займёт один день.',
      'A trait can be transferred. It takes one day.',
    )
  return (
    tr('До цветения осталось капель · ', 'Drops until bloom · ') +
    thirst(left, i) +
    '. ' +
    (g.bee ? tr('Буся может помочь.', 'Busya can help.') : tr('Сначала полейте.', 'Water first.'))
  )
}
function controls(s: Game) {
  const { g, plant, selected: i, legal, tip, left } = s
  const command = (code: number, name: string, cls: string, disabled = false) =>
    `<button data-fg-do="${code}" class="${cls} ${code === tip ? 'fg-hinted' : ''}" ${disabled ? 'disabled' : ''}>${name}</button>`
  const target = details(g.flower)
  const badges = traits
    .map(
      (k) =>
        `<span class="${genes(plant)[k] === genes(g.flower)[k] ? 'fg-match' : ''}">${genes(plant)[k] === genes(g.flower)[k] ? '✓ ' : ''}${target[k]}</span>`,
    )
    .join('')
  const donors = g.moves[plant].filter((m) => m.plot === i)
  const hits = i < 0 ? 0 : s.streams[i].filter((j) => left & g.drink[s.day] & (1 << j)).length
  const use = donors
    .map((f) =>
      command(
        f.code,
        `${blossom(f.plant)}<span>${traitName((f.code - pollen) % 3)}<small>${target[(f.code - pollen) % 3]}</small></span>`,
        'fg-pollinate',
        !legal.includes(f.code),
      ),
    )
    .join('')
  const chosen =
    i >= 0
      ? `<span class="fg-source">${i + 1} · ${variety(g.donors[i])}</span>`
      : `<span class="fg-source">${tr('Выберите горшок', 'Select a pot')}</span>`
  return `<div class="fg-panel">
 <div class="fg-target"><span>${blossom(plant)}<small>${variety(plant)}</small></span>→<span>${blossom(g.flower)}<small>${variety(g.flower)}</small></span>
 <div class="fg-days"><small>${dayName()}</small>${s.cost}/${s.par}</div></div>
 <div class="fg-badges">${badges}</div>
 <div class="fg-summary">${chosen}<span>${flow(s)}</span></div>
 <p class="fg-tip" aria-live="polite">${guidance(s)}</p>
 <div class="fg-apply">${command(i < 0 ? water : water + i, tr('Полить', 'Water') + (hits ? ' +' + hits : ''), 'fg-water', !hits)}${use}</div>
 <div class="fg-more">${command(wait, tr('Ждать', 'Wait'), 'fg-next', !legal.includes(wait))}
 <button data-fg-hint>${tr('Совет', 'Hint')}</button><button data-fg-help aria-label="${tr('Как играть', 'How to play')}">?</button></div>
 </div>`
}
function play(s: Game) {
  const { g, left } = s
  const flagCount = (n: number) => n.toString(2).split('1').length - 1
  const total = flagCount(g.required)
  const weather = g.weather[s.day]
  const drinks =
    weather === 'rain'
      ? tr('Пьют все', 'All drink')
      : weather === 'sun'
        ? tr('Только мёд', 'Honey only')
        : tr('Только мята', 'Mint only')
  const deck = `<div class="fg-deck">
 <div class="fg-bar"><span>⚑ ${tr('В цвету', 'In bloom')} ${total - flagCount(left & g.required)}/${total}</span><span>${drinks}</span><span>✦ ${tr('Пыльца', 'Pollen')}</span></div>
 ${garden(s)}
 ${sky(s)}
 </div>`
  return s.cursor === help ? learn(s, method(g)) : `<div class="fg-stage">${deck}${controls(s)}</div>`
}
export function growMarkup(task: FestivalTask, moves: number[]) {
  const s = moves.length ? forecast(task, moves) : null
  return `<section class="fg-body fg-theme-${task.program}">${!s ? pick(task) : s.done ? success(s) : play(s)}</section>`
}
export function growAction(task: FestivalTask, moves: number[], button: HTMLElement): number[] | null {
  const d = button.dataset
  const code = d.fgDo === undefined ? -1 : Number(d.fgDo)
  if (!moves.length) return task.targets.includes(code) ? [code] : null
  const s = forecast(task, moves)
  if (s.done) return null
  const path = moves.slice(0, s.cost + 1)
  if (d.fgBack !== undefined) return path
  if (d.fgHelp !== undefined) return [...path, help]
  if (d.fgHint !== undefined) return [...path, hint]
  if (d.fgPot !== undefined) {
    const i = Number(d.fgPot)
    return Number.isInteger(i) && i >= 0 && i < 8 ? [...path, focus + i] : null
  }
  if (s.legal.includes(code) && (code === wait || pot(code) === s.selected)) return [...path, code]
  return null
}
