import { tr } from './i18n'
import { blossom, details, variety } from './varieties'
import { faces } from './mail-text'
import { icon, item } from './craft-art'
import { star } from './park-art'
import { enough, unique } from './craft-rules'
import { festivalRules as rules, nine } from './festival-acts'
import { outcome, type Festival } from './festival'
import { voyageStory } from './festival-voyage'

const pick = (i: number, ru: string, en: string) => tr(ru, en).split('|')[i]
export const title = () => tr('Фестиваль цветения', 'Bloom Festival')
export const name = (p: number) =>
  pick(p, 'Парад лепестков|Лунная регата|Бал созвездий', 'Petal Parade|Moonlight Regatta|Starlight Ball')
export const actName = (a: number) => pick(a, 'Встреча|Украшение|Премьера', 'Welcome|Decorations|Premiere')
export const grower = (i: number) => pick(i, 'Буся|Лея', 'Busya|Lea')
export const carrier = (i: number) => pick(i, 'Мишка|Енот', 'Bear|Raccoon')
export const design = (i: number) => pick(i, 'Ленты|Фонари|Венки', 'Ribbons|Lanterns|Wreaths')
export const finish = (i: number) => pick(i, 'По суше|По воде', 'By road|By river')
export const shortName = (p: number) => pick(p, 'Парад|Регата|Бал', 'Parade|Regatta|Ball')
export const emblem = (p: number) =>
  p === 0
    ? blossom(3)
    : `<svg viewBox="0 0 48 48" aria-hidden="true">${p === 1 ? '<path fill="#795ea9" d="M37 33A20 20 0 0 1 16 4 19 19 0 1 0 37 33"/><path fill="#ffb940" d="M29 4v23H13Z"/><path fill="#fa815b" d="m32 11 11 16H32Z"/><path fill="#167d97" d="M10 30h36l-9 10H19Z"/>' : '<path stroke="#e78c23" stroke-width="2" fill="#ffcd47" stroke-linejoin="round" d="m24 3 6 13 15 2-11 11 3 15-13-7-13 7 3-15L3 18l15-2Z"/><path fill="#fff5a9" d="m24 8 4 12 11 1-15 5Z"/>'}</svg>`
export const bee =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse fill="#a2e8eb" cx="16" cy="12" rx="8" ry="11" transform="rotate(-27 16 12)"/><ellipse fill="#a2e8eb" cx="32" cy="12" rx="8" ry="11" transform="rotate(27 32 12)"/><circle fill="#9d512d" cx="21" cy="26" r="17"/><circle fill="#ffbf3c" cx="26" cy="26" r="16"/><g fill="#51271b"><circle cx="21" cy="26" r="2.5"/><circle cx="33" cy="26" r="2.5"/></g><path fill="none" stroke="#632d24" stroke-width="2" d="M24 31q3 5 6 0"/></svg>'
export const teamIcon = (k: number, n: number) => (k ? faces[n] : n ? faces[2] : bee)

export const description = (p: number) =>
  pick(
    p,
    'Проведите цветочные повозки по городу. Соберите флажки и проложите путь Буси.|Соберите жемчуг на приливе и отливе. Разведите лодки по причалам.|Зажгите звёзды в верном порядке. Соберите огни в единое созвездие.',
    'Lead a flower parade. Gather flags and trace a route for Busya.|Gather pearls as the tides turn. Guide the boats to their moorings.|Visit stars in order and light the sky with a constellation.',
  )
export const theme = (p: number) =>
  pick(
    p,
    'На пути Буси у соседей должны различаться и цвет, и форма. Соберите шесть таких переходов из восьми.|В каждом ряду соберите все три украшения и обе доставки. По одному очку за полный ряд.|Составьте три пары напротив друг друга через центр. В каждой паре один цвет, два разных аромата.',
    'Change both shape and colour between neighbours along the parade. Make six such transitions out of eight.|Each row needs all three decorations and both kinds of delivery. Score one point per full row.|Make three opposing pairs across the centre. Match colours and contrast scents in each pair.',
  )
export function instructions(p: number, a: number) {
  if (p === 0)
    return tr(
      'Начните с 1. Посетите все места по стороне, проходя флажки по порядку. Повторяться нельзя.',
      'Start at 1. Visit every spot once along edges, taking flags in order.',
    )
  if (p === 1)
    return tr(
      'Совместите большие знаки с маленькими. Сдвигайте ряд вправо или колонку вниз по кругу.',
      'Match large symbols to small ones. Shift rows right or columns down with wraparound.',
    )
  return (
    tr('Зажгите все звёзды. Касание меняет огни ', 'Light all stars. A tap toggles ') +
    pick(
      a,
      'в центре и по сторонам.|в центре и по диагонали.|во всём квадрате 3×3 вокруг клетки.',
      'the centre and adjacent sides.|the centre and diagonal neighbours.|the surrounding 3×3 square.',
    )
  )
}
export function introduction(g: Festival) {
  if (g.rehearsing) return instructions(g.program, g.act)
  if (g.making)
    return tr(
      'Из трёх доставок остались материалы. Выберите оформление и соберите его в мастерских.',
      'Use supplies from the last three deliveries to craft a stage set.',
    )
  if (g.delivery?.done)
    return tr(
      'Коснитесь места на сцене, чтобы поставить цветок.',
      'Tap a spot on stage to place your flower.',
    )
  if (g.work)
    return g.shipment
      ? tr(
          'Доставьте цветок и заберите украшение в мастерской по пути.',
          'Deliver your flower and collect a decoration on the way.',
        )
      : tr(
          'Вырастите сорт для выставки. Прогресс сохранится при выходе.',
          'Grow a flower for the show. Your work is saved on exit.',
        )
  if (g.ready) return theme(g.program)
  if (!g.count) return description(g.program)
  return pick(
    g.program,
    'Меняйте форму и цвет вдоль пути Буси.|Каждому ряду нужны ленты, фонари, венки и обе доставки.|Ставьте напротив цветы одной окраски с разными ароматами.',
    'Vary shape and colour along the route.|Each row needs ribbons, lamps, wreaths and both delivery types.|Pair opposite flowers of the same colour with different scents.',
  )
}
export const propName = (act: number, k: number) =>
  pick(
    act * 2 + k,
    'Цветочные арки|Ленты и флаги|Тёплые огни|Сад в вазах|Театр для соседей|Встреча гостей',
    'Flower arches|Ribbons and flags|Candlelight|Garden in vases|Neighbourhood theatre|Visitors’ welcome',
  )
export const active = (on: boolean) => `aria-pressed="${on}"`
export const off = (disabled: boolean) => (disabled ? 'disabled' : '')
const counts = (list: number[], bag?: number[]) =>
  unique(list)
    .map((i) => {
      const n = list.filter((v) => v === i).length
      return `<span class="fs-quantity ${bag && bag[i] >= n ? 'good' : ''}">${icon(i)}${item(i)} ${bag ? bag[i] + '/' : '×'}${n}</span>`
    })
    .join('')
export function studioPanel(g: Festival, tip = -1) {
  const s = g.studio,
    c = g.commission
  if (c.choice < 0)
    return `<div class="fs-paper"><p>${tr('С привезённых украшений осталось кое-что для сцены. Выберите, что изготовить.', 'The decorations came with extra supplies. Pick a set to build.')}</p>
 <div class="fs-row">${counts(c.supplies.map((n) => rules.supplies[n]))}</div>
 ${s.offers.map((a, n) => `<button class="fs-card" data-blueprint="${n}"><span>${propName(g.act, n)}<small class="fs-row">${counts(a, s.bag)}</small></span>›</button>`).join('')}</div>`
  const full = c.log.length >= rules.history
  const message = s.done
    ? tr('Готово! Можно открыть репетицию.', 'Ready for rehearsal!')
    : full || tip === -2
      ? tr(
          'В этой серии не хватит ходов. Нажмите ↶ для отмены или ⟳ для возврата материалов.',
          'Too few moves left. Tap ↶ to undo or ⟳ to recover the supplies.',
        )
      : tip >= 0
        ? tr('Следующая работа · ', 'Next job · ') + item(s.recipes.find((r) => r.id === tip)!.product)
        : tr(
            'Нажмите на рецепт, чтобы сделать партию. Справа указаны запасы.',
            'Tap a recipe to make a batch. Stocks are shown on the right.',
          )
  const list = s.recipes
    .map(
      (
        r,
      ) => `<button class="fs-card fs-recipe ${tip === r.id ? 'fs-hinted' : ''}" data-make-fest="${r.id}" ${off(!enough(s.bag, r.needs) || c.log.length >= rules.history)}>
 ${icon(r.product)}<span>${item(r.product)} ×${r.qty}<small>${
   r.needs.length
     ? unique(r.needs)
         .map((n) => item(n) + ' ' + s.bag[n] + '/' + r.needs.filter((k) => k === n).length)
         .join(' · ')
     : tr('Собрать', 'Collect')
 }</small></span><b>${s.bag[r.product]}</b></button>`,
    )
    .join('')
  return `<div class="fs-paper"><h3>${propName(g.act, c.choice)}</h3><div class="fs-row">${counts(s.target, s.bag)}</div>
 <p>${message}</p>
 <div class="fs-recipes">${list}</div>
 <button class="fs-card" id="fest-alternative">${tr('Сменить замысел', 'Change set')} ›</button></div>`
}
export function teamPanel(g: Festival) {
  const { grower: a, courier: b } = g.play
  const traits = [
    tr('Два горшка за полив. Ускоряет перенос пыльцы.', 'Waters two pots. Speeds up pollination.'),
    tr('Три горшка за полив.', 'Waters three pots at a time.'),
    tr('Без доплаты за холмы.', 'No surcharge for hills.'),
    tr('Без доплаты за волны.', 'No surcharge for waves.'),
  ]
  const pair = (k: number) =>
    `<div class="fs-pair">${[0, 1].map((n) => `<button class="fs-card" data-member="${k * 2 + n}" ${active((k ? b : a) === n)} ${off(!!g.work)}>${teamIcon(k, n)}<span>${k ? carrier(n) : grower(n)}<small>${traits[k * 2 + n]}</small></span></button>`).join('')}</div>`
  const s = g.support
  return `<div class="fs-paper"><h3>${tr('Выращивание', 'Cultivation')}</h3>${pair(0)}<h3>${tr('Доставка', 'Delivery')}</h3>${pair(1)}
 <p>${g.work ? tr('Текущий состав занят. Команду можно сменить после размещения цветка.', 'The team is busy. Change it after placing your flower.') : tr('Выбирайте пару перед каждым цветком. На поклоны первыми выйдут выбранные ведущие.', 'Choose a duo before each flower. Your selected hosts lead the curtain call.')}</p>
 <details><summary>${tr('Помощь из города', 'Help from town')} ›</summary>
 <p>${tr('Цветы Буси', 'Garden blooms')} · ${s.blooms}　${tr('Главы террас', 'Terrace regions')} · ${s.terraces}<br>${tr('Сорта', 'Varieties')} · ${s.known.length}/24　${tr('Архипелаги', 'Island groups')} · ${s.islands}　${tr('Истории', 'Stories')} · ${s.shops}</p>
 <p>${tr('Каждые две главы сада дают росу, каждые две главы террас добавляют дождь. Знакомый сорт даёт лишний день. За каждый новый архипелаг можно один раз бесплатно подождать. За три истории мастеров смета рейса растёт на единицу.', 'Every two garden chapters add dew, every two terrace regions add rain. Known flowers get an extra day. Extra island groups allow free waits, and every three workshop stories add one to the voyage budget.')}</p></details></div>`
}
export function catalogue(g: Festival) {
  return `<div class="fs-paper">${[0, 1, 2].map((p) => `<button class="fs-card fs-program" data-program="${p}" ${active(g.program === p)}>${emblem(p)}<span>${name(p)}<small>${description(p)}</small></span><b>${g.progress(p)}/9<br>${star(g.best(p))}</b></button>`).join('')}
 <p>${tr('Достаточно одной премьеры, чтобы увидеть титры. У каждой программы свой черновик.', 'One premiere unlocks the credits. Each programme has its own draft.')}</p>
 ${[0, 1, 2]
   .filter((p) => g.best(p))
   .map(
     (p) =>
       `<button class="fs-card" data-replay="${p}">${tr('Смотреть рекорд', 'Watch best')} · ${name(p)} ›</button>`,
   )
   .join('')}</div>`
}
export function report(g: Festival) {
  const s = g.rating
  return `<div class="fs-paper"><h3>${tr('Премьера', 'Premiere')} · ${star(s.stars)}</h3>
 <p>${tr('Вырастите девять разных сортов, доставьте каждый с украшением и поставьте на сцену. После каждых трёх цветов выберите реквизит, соберите его и пройдите репетицию. Первая звезда даётся за готовую постановку.', 'Grow nine different flowers, deliver each with a decoration and place it on stage. After each trio, build a set and rehearse. The complete show earns the first star.')}</p>
 <p>${tr('Одна премьера открывает титры. За каждую из трёх программ лавки получат по заряду солнца.', 'One premiere unlocks the credits. Each programme earns one sunshine charge for your shops.')}</p>
 <h3>★ ${tr('Мастерство', 'Mastery')} · ${s.medals}/18 · ${tr('цель', 'goal')} ${rules.medals}</h3>
 <p>${tr('Один знак за выращивание в срок и ещё один за доставку по смете. Всего их 18. Аромат задаёт начальный прилив. Выращивание в срок даёт единицу к смете.', 'One medal for growing on time and one for delivery within budget, up to 18. Scent sets the starting tide. Growing on time adds one to the voyage budget.')}</p>
 <h3>★ ${tr('Композиция', 'Composition')} · ${s.matches.length} · ${tr('цель', 'goal')} ${rules.arrangement[g.program]}</h3>
 <p>${theme(g.program)}</p><p>${tr('Коснитесь двух мест для перестановки. Через коллекцию можно заменить цветок или переиграть только доставку. Рекорд хранится отдельно.', 'Tap two spots to swap. Replace a flower or replay just its journey from the collection. Your best show is kept separately.')}</p>
 ${g.program === 0 ? `<p>${tr('Путь по местам', 'Route through spots')} · ${s.order.map((i) => i + 1).join(' → ')} ${s.ready ? '' : tr('(до последней репетиции — пример)', '(preview until final rehearsal)')}</p>` : ''}
 <p>${tr('Собраны', 'Matched')} · ${s.matches.map((row) => row.map((i) => i + 1).join('–')).join(', ') || '—'}</p>
 ${g.play.props.map((pr, i) => (pr.built ? `<b>✓ ${propName(i, pr.choice)}</b>` : '')).join('')}
 </div>`
}
export function collection(g: Festival) {
  return `<div class="fs-paper"><p>${theme(g.program)}</p>
 <div class="fs-collection">${nine
   .map((slot) => {
     const i = g.play.layout[slot]
     if (i < 0) return `<div class="fs-empty">${slot + 1}</div>`
     const e = outcome(g.play.entries[i])
     return `<button class="fs-card" data-exhibit="${i}">${blossom(e.flower)}<span>${slot + 1} · ${variety(e.flower)}<small>${design(e.decor)} · ${finish(e.port)}<br>${details(e.flower)[2]} ${e.gardenGold ? '✦' : ''}${e.voyageGold ? '✦' : ''}</small></span></button>`
   })
   .join('')}</div></div>`
}
export function record(g: Festival, i: number) {
  const row = g.play.entries[i],
    f = outcome(row)
  const lock = !!g.work || g.making || g.rehearsing
  return `<div class="fs-paper"><h3>${blossom(f.flower)} ${variety(f.flower)}</h3>
 <b>${details(f.flower).join(' · ')}</b><p>${grower(f.grower)} · ${carrier(f.courier)} · ${design(f.decor)} · ${finish(f.port)}</p>
 <p>${voyageStory({ ...row.task, flower: f.flower, gardenGold: f.gardenGold }, row.sail)}</p>
 <p>${tr('Замена появится только после размещения нового экспоната.', 'Your original stays in place until the new exhibit is installed.')}</p>
 <button class="fs-card" data-replant="${i}" ${off(lock)}>${tr('Вырастить замену', 'Grow a replacement')}</button>
 <button class="fs-card" data-reroute="${i}" ${off(lock)}>${tr('Сменить маршрут и украшение', 'Change delivery and decoration')}</button></div>`
}
