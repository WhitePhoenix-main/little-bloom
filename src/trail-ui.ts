import { tr } from './i18n'
import { pins } from './pins'
import { get, svg, icons, blooms } from './ui'
import { chapters, rules, levels, chapterOf, type Trails, type Move } from './trails'
import type { Sound } from './audio'
import './trails.css'
import { greenhouse } from './nursery'

const { chapterSize, toBloom, goldStars } = rules
const title = (c: number) =>
  [
    tr('Ромашковый луг', 'Daisy Meadow'),
    tr('Вишнёвый сад', 'Cherry Orchard'),
    tr('Заводь кувшинок', 'Lily Pond'),
    tr('Грибная роща', 'Mushroom Grove'),
    tr('Янтарная осень', 'Amber Autumn'),
    tr('Сад светлячков', 'Firefly Garden'),
  ][c]
const pinName = (c: number) =>
  [
    tr('Лютик', 'Buttercup'),
    tr('Сакура', 'Cherry blossom'),
    tr('Незабудка', 'Forget-me-not'),
    tr('Мак', 'Poppy'),
    tr('Подсолнух', 'Sunflower'),
    tr('Лунная астра', 'Moon aster'),
  ][c]
function portrait(i: number) {
  const p = pins[i]
  return svg(
    Array.from(
      { length: p.rays },
      (_, n) =>
        `<ellipse cx="24" cy="12.5" rx="${46 / p.rays}" ry="10.7" fill="#${p.petals.toString(16)}" stroke="#9752263b" stroke-width="1" transform="rotate(${(360 * n) / p.rays} 24 24)"/>`,
    ).join('') +
      `<circle cx="24" cy="24" r="8" fill="#${p.centre.toString(16)}"/><circle cx="22" cy="21" r="2" fill="#fff9"/>`,
  )
}
const atlasIcon = svg(
  '<path fill="#f3a955" d="M3 9 17 4 31 9 45 4V39L31 44 17 39 3 44Z"/><path fill="#88cb74" d="M6 11 17 7V36L6 40ZM31 12 42 8V37L31 41Z"/><path fill="#ffe397" d="M17 7 31 12V41L17 36Z"/><path d="M8 32Q28 9 37 22" fill="none" stroke="#955637" stroke-width="3" stroke-dasharray="4 3"/><circle cx="35" cy="21" r="7" fill="#f46652"/><circle cx="35" cy="21" r="3" fill="#fff8d8"/>',
)
const light = svg(
  '<path fill="#fbb329" d="M17 36C16 26 8 27 8 18A16 16 0 0 1 40 18C40 27 32 26 31 36Z"/><path d="M16 17Q17 10 24 10" stroke="#fff9c1" fill="none" stroke-width="5" stroke-linecap="round"/><rect x="16" y="34" width="16" height="9" rx="4" fill="#bf7549"/>',
)
const pathIcon = svg(
  '<path d="M9 35H29Q46 35 40 22C36 14 7 32 8 15Q8 9 20 9H34" stroke="#b87745" stroke-width="4" fill="none" stroke-linecap="round" stroke-dasharray="2 7"/><circle cx="9" cy="35" r="7" fill="#ef8554"/><circle cx="35" cy="9" r="7" fill="#78b54d"/>',
)
const mark = (n: number) =>
  `<span class="flight-stars" aria-label="${n}/3">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'lit' : ''}">${icons.star}</i>`).join('')}</span>`
const control = (id: string, icon: string, word: string) =>
  `<button class="tile" id="${id}" title="${word}"><b aria-hidden="true">${icon}</b><span>${word}</span></button>`
const back = () => tr('Причал', 'Pier')
const map = () => tr('Карта', 'Map')
const wind = () =>
  tr('Вход с любой стороны, выход по стрелке.', 'Enter from any side and leave in the arrow’s direction.')
const numbers = () => tr('Соберите цветы с цифрами по порядку.', 'Visit numbered flowers in order.')
const portal = () =>
  tr('Из одного водоворота в другой — за один ход.', 'A whirlpool jumps to its twin in one move.')
const basic = () => tr('Соберите все цветы и летите к улью.', 'Visit every flower, then fly to the hive.')
function prompt(t: Trails) {
  const cell = t.level.cells[t.tile]
  if (t.stuck) return tr('Тупик. Коснитесь следа, чтобы вернуться.', 'Dead end. Tap the trail to go back.')
  if (cell === 'P')
    return tr('Продолжайте от второго водоворота.', 'Start a new swipe from the other whirlpool.')
  if ('^>v<'.includes(cell)) return wind()
  if (t.collected === t.total)
    return tr('Все цветы собраны! Летите к улью.', 'All flowers collected! Fly to the hive.')
  if (t.index === 0 && !t.steps)
    return tr(
      'Нажмите на ромашку рядом с Бусей, затем на улей.',
      'Tap the daisy next to Busya, then the hive.',
    )
  if (t.index === 1)
    return tr('Ведите пальцем или нажимайте соседние клетки.', 'Drag or tap adjacent tiles to fly.')
  if (t.index === 2)
    return tr(
      'След нельзя пересекать. Касание следа отменит ходы.',
      'Avoid crossing the trail. Tap it to rewind.',
    )
  if (t.index === 3 && !t.steps)
    return tr(
      'Числа у следа — ваши ходы и длина лучшего пути.',
      'The trail counter shows your moves and the shortest path.',
    )
  if (t.index === 4 && !t.steps)
    return tr('Без подсказок можно заработать ещё одну звезду.', 'Fly without hints for one more star.')
  if (t.index % chapterSize === toBloom - 1 && !t.steps && t.wins(t.chapter) === toBloom - 1)
    return tr('Ещё один полёт до награды. Удачи, Буся!', 'One flight to your reward. Good luck, Busya!')
  if (t.index % chapterSize >= toBloom && !t.steps)
    return tr(
      'Сложное поле. На карте можно продолжить начатые пути.',
      'Challenge field. Resume earlier flights from the map.',
    )
  if (t.chapter === 2 && !t.steps) return wind()
  if (t.level.cells.includes('P') && !t.steps)
    return t.chapter === 3 && t.index % chapterSize < 2
      ? portal()
      : tr('Сравните путь через водоворот и в обход.', 'Compare the whirlpool route with a detour.')
  if (t.level.cells.includes('1') && !t.path.includes(t.level.cells.indexOf('2'))) return numbers()
  return basic()
}
function reason(result: Move) {
  if (result === 'early') return basic()
  if (result === 'order') return numbers()
  if (result === 'wind') return wind()
  if (result === 'stone') return tr('Облетите камни.', 'Fly around the rocks.')
  if (result === 'far')
    return tr(
      'Летите на одну клетку по горизонтали или вертикали.',
      'Move one tile horizontally or vertically.',
    )
  return ''
}

export function flightUI(
  current: () => Trails,
  commit: (layout: boolean) => void,
  pause: () => void,
  pier: () => void,
  play: (sound: Sound) => void,
  blocked: () => boolean,
  visit: () => void,
) {
  const dialog = get('album') as HTMLDialogElement
  const actions = get('flight-actions'),
    win = get('flight-win'),
    tip = get('flight-tip')
  let hint = -1,
    page = 0,
    notice = '',
    until = 0
  function notify(message: string) {
    tip.textContent = message
    until = performance.now() + 3600
  }
  function status() {
    const t = current()
    const wins = t.wins(t.chapter)
    const door = get('glasshouse')
    door.hidden = t.blooms < greenhouse.requiredBlooms
    door.innerHTML = icons.auto + tr('Оранжерея', 'Greenhouse')
    door.onclick = visit
    const progress =
      wins < toBloom
        ? wins + '/' + toBloom
        : t.gold(t.chapter)
          ? '✦ ' + wins + '/' + chapterSize
          : '★ ' + t.points(t.chapter) + '/' + goldStars
    const field = t.chapter + 1 + '–' + ((t.index % chapterSize) + 1)
    get('atlas').innerHTML =
      `${atlasIcon}<span>${title(t.chapter)}<small>${map()} · ${field} · ${progress}</small></span>`
    get('flight-stats').innerHTML =
      `<span>${blooms[0]} ${t.collected}/${t.total}</span><span title="${tr('Ходы / кратчайший путь', 'Moves / shortest route')}">${pathIcon} ${t.steps}/${t.par}</span>`
    get('money').textContent = String(
      Array.from({ length: chapters }, (_, i) => t.points(i)).reduce((a, b) => a + b, 0),
    )
    actions.hidden = t.won
    win.hidden = !t.won
    tip.hidden = t.won
    until = 0
    if (t.won) {
      const next = t.next()
      const done = t.cleared === levels.length
      const reward =
        notice ||
        (done
          ? tr('Все поля пройдены!', 'Every field cleared!')
          : t.stars === 3
            ? tr('Идеальный полёт!', 'Perfect flight!')
            : tr('Улей найден!', 'Home safe!'))
      const nextLabel =
        next < 0 ? map() : chapterOf(next) !== t.chapter ? title(chapterOf(next)) : tr('Дальше', 'Next')
      win.innerHTML = `<div role="status">${mark(t.stars)}<b>${reward}</b>
      <small>${t.steps}/${t.par} · ${t.steps === t.par ? tr('Кратчайший путь', 'Shortest route') : tr('Есть путь короче', 'A shorter route exists')} · ${t.run.helped ? tr('С подсказкой', 'With hint') : tr('Без подсказок', 'No hints')}</small></div>
      <div class="win-buttons"><button id="replay" class="tile">↻ ${tr('Ещё раз', 'Replay')}</button><button id="next-flight" class="continue">${nextLabel} ›</button></div>`
      return
    }
    const undo = get('rewind') as HTMLButtonElement
    undo.disabled = !t.steps
    tip.classList.toggle('hinting', hint >= 0)
    tip.textContent =
      hint < 0
        ? prompt(t)
        : t.path.includes(hint)
          ? tr('Вернитесь на розовую клетку.', 'Rewind to the pink tile.')
          : tr('Летите на розовую клетку.', 'Fly to the pink tile.')
    get('advice').classList.toggle('used', t.run.helped)
  }
  function setup() {
    hint = -1
    notice = ''
    actions.innerHTML =
      control('to-pier', '‹', back()) +
      control('rewind', '↶', tr('Назад', 'Undo')) +
      control('retry', '↻', tr('Заново', 'Reset')) +
      control('advice', light, tr('Подсказка', 'Hint')) +
      control('rules', '?', tr('Правила', 'Rules'))
    status()
  }
  function wear() {
    const t = current()
    if (t.equip(t.pin === page ? -1 : page)) {
      play('upgrade')
      commit(true)
      album(page)
    }
  }
  function select(index: number) {
    const t = current()
    if (!t.select(index)) return
    if (dialog.open) dialog.close()
    setup()
    commit(true)
  }
  function album(c: number) {
    const t = current()
    page = c
    const unlocked = t.blooms >= c,
      earned = t.blooms > c
    const tabs = pins
      .map(
        (_, j) =>
          `<button data-chapter="${j}" aria-label="${title(j)}" aria-pressed="${c === j}" class="${j > t.blooms ? 'locked' : ''} ${t.gold(j) ? 'gilded' : ''}">${portrait(j)}<small>${j + 1}</small></button>`,
      )
      .join('')
    const resume = levels.findIndex(
      (_, i) => chapterOf(i) === c && i !== t.index && t.unfinished(i) && !t.best(i),
    )
    const description = unlocked
      ? [
          basic(),
          numbers(),
          wind(),
          portal(),
          tr(
            'Сочетайте правила. Ищите короткий путь через водовороты.',
            'Combine the rules. Look for whirlpool shortcuts.',
          ),
          tr('Ищите путь от улья навстречу Бусе.', 'Try planning backwards from the hive.'),
        ][c]
      : tr('Завершите предыдущую главу', 'Finish the previous chapter') +
        ' · ' +
        t.wins(c - 1) +
        '/' +
        toBloom
    const tiles = Array.from({ length: chapterSize }, (_, j) => {
      const i = c * chapterSize + j
      return `<button class="${t.unfinished(i) ? 'in-progress' : ''} ${j >= toBloom ? 'challenge' : ''}" data-field="${i}" ${t.unlocked(i) ? '' : 'disabled'} aria-current="${t.index === i}">
      ${j + 1}${t.unfinished(i) ? '<sup>…</sup>' : ''}${mark(t.best(i))}</button>`
    }).join('')
    const gift = earned
      ? `<button class="continue" id="wear">${t.pin === c ? tr('Снять', 'Remove') : tr('Надеть', 'Wear')}</button>`
      : `<span>${tr('Побед', 'Wins')} ${t.wins(c)}/${toBloom}</span>`
    dialog.innerHTML = `<div class="heading"><h2 id="album-title">${tr('Сад опыления', 'Pollination Garden')}</h2><button id="album-close" aria-label="${tr('Закрыть', 'Close')}">×</button></div>
      <div class="chapter-tabs">${tabs}</div>
      <div class="album-caption"><strong>${title(c)}</strong> <b>${t.wins(c)}/${chapterSize} · ★ ${t.points(c)}</b></div>
      <p>${description}</p><div class="field-grid">${tiles}</div>
      ${
        unlocked
          ? `<div class="album-guide"><span>◆ ${tr('Сложные поля', 'Challenge fields')}</span>
        ${resume >= 0 ? `<button id="resume-field" data-resume="${resume}">${tr('Продолжить №', 'Resume #')}${(resume % chapterSize) + 1} ›</button>` : `<span>${earned ? tr('Глава пройдена', 'Chapter clear') : tr('Цель главы', 'Chapter goal') + ' · ' + toBloom}</span>`}</div>`
          : ''
      }
      <div class="gift-row">${portrait(c)}<span>${pinName(c)} ${t.gold(c) ? '✦' : ''}
      <small>${earned ? (t.gold(c) ? tr('В золотой оправе', 'Set in gold') : tr('Золото за ', 'Gold at ') + goldStars + ' ★') : tr('Для Буси и +', 'For Busya and +') + rules.sunshinePerBloom + ' ☀'}</small></span>${gift}</div>
      <button class="continue" id="album-lab" ${t.blooms < greenhouse.requiredBlooms ? 'disabled' : ''}>${tr('Оранжерея', 'Greenhouse')}${t.blooms < greenhouse.requiredBlooms ? tr(' · пройдите первую главу', ' · clear the first chapter') : ' ›'}</button>
      <div class="album-links"><button id="album-pier">‹ ${back()}</button>
      <span>${t.cleared}/${levels.length}</span><button id="instructions">${tr('Правила', 'Rules')} ?</button></div>`
    if (!dialog.open) {
      dialog.showModal()
      pause()
    }
  }
  function help() {
    dialog.innerHTML = `<div class="heading"><h2 id="album-title">${tr('Полёт Буси', 'Busya’s flight')}</h2><button id="album-close" aria-label="${tr('Закрыть', 'Close')}">×</button></div>
      <div class="flight-help"><p>${basic()} ${tr('Нажимайте соседние клетки, ведите пальцем или используйте стрелки. По диагонали лететь нельзя. Камни мешают полёту.', 'Tap a neighbour, drag or press arrow keys. No diagonals. Rocks block the way.')}</p>
      <p>${tr('Нельзя посещать клетку дважды. Коснитесь своего следа или нажмите Backspace, чтобы отменить ход.', 'Each tile can be visited once. Tap the trail or press Backspace to undo.')}</p>
      <p>${numbers()} ${wind()} ${portal()}</p>
      <p>${tr('Первая звезда за финиш. Ещё по одной за кратчайший путь и игру без подсказок. Числа рядом со следом показывают ваши ходы и кратчайший путь. Заново можно начать бесплатно.', 'Earn one star for finishing, one for the shortest route and one for playing without hints. The trail counter shows moves and the shortest distance. Restart for free.')}</p>
      <p>${tr('Пройдите любые ', 'Solve any ')}${toBloom}${tr(' полей в главе, чтобы получить цветок и заряд солнца для лавок. Меняйте украшения Буси на карте.', ' fields in a chapter to earn a flower and one sunshine charge for the shops. Change Busya’s pin on the map.')}</p></div>
      <button class="continue" id="show-map">${map()}</button>`
    if (!dialog.open) {
      dialog.showModal()
      pause()
    }
  }
  get('atlas').onclick = () => album(current().chapter)
  dialog.onclose = pause
  dialog.onclick = (e) => {
    const b = (e.target as Element).closest('button')
    if (!b || b.disabled) return
    if (b.id === 'album-close') dialog.close()
    else if (b.id === 'album-lab') {
      dialog.close()
      pause()
      visit()
    } else if (b.id === 'album-pier') {
      dialog.close()
      pause()
      pier()
    } else if (b.id === 'wear') wear()
    else if (b.id === 'instructions') help()
    else if (b.id === 'resume-field') select(Number(b.dataset.resume))
    else if (b.id === 'show-map') album(current().chapter)
    else if (b.dataset.chapter) album(Number(b.dataset.chapter))
    else if (b.dataset.field) select(Number(b.dataset.field))
  }
  function reset() {
    current().restart()
    setup()
    commit(true)
  }
  function undo() {
    if (!current().undo()) return
    hint = -1
    status()
    commit(false)
  }
  get('flight-footer').onclick = (e) => {
    if (blocked()) return
    const id = (e.target as Element).closest('button')?.id
    const t = current()
    if (id === 'to-pier') pier()
    if (id === 'rewind') undo()
    if (id === 'rules') help()
    if (id === 'replay' || id === 'retry') reset()
    if (id === 'advice') {
      hint = t.hint()
      status()
      commit(false)
    }
    if (id === 'next-flight') {
      const i = t.next()
      if (i < 0) album(t.chapter)
      else select(i)
    }
  }
  function step(i: number) {
    const t = current()
    if (blocked() || t.won || i < 0) return
    const before = t.blooms,
      gold = t.gold(t.chapter)
    const result = t.move(i)
    if (result === 'stay') return
    const error = reason(result)
    if (error) {
      notify(error)
      return
    }
    hint = -1
    if (t.blooms > before) {
      notice =
        (t.blooms === chapters ? tr('Сад расцвёл! ', 'Garden complete! ') : '') +
        pinName(t.chapter) +
        ' · +' +
        rules.sunshinePerBloom +
        ' ☀'
    } else if (!gold && t.gold(t.chapter)) notice = tr('Золотая оправа!', 'Gold unlocked!')
    play(
      t.won
        ? 'star'
        : result === 'flower'
          ? 'sale'
          : result === 'portal'
            ? 'water'
            : result === 'back'
              ? 'store'
              : 'tap',
    )
    status()
    commit(t.won)
    return result
  }
  function key(e: KeyboardEvent) {
    if (blocked() || e.altKey || e.ctrlKey || e.metaKey) return
    const direction = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key)
    if (direction >= 0) {
      e.preventDefault()
      step(current().adjacent(direction))
    } else if (e.key === 'Backspace') {
      e.preventDefault()
      undo()
    } else if (e.key === 'Escape') album(current().chapter)
  }
  return {
    setup,
    step,
    key,
    notify,
    hint: () => hint,
    paused: () => dialog.open,
    update() {
      if (until && performance.now() > until) status()
    },
  }
}
