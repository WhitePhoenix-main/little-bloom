import type { Sound } from './audio'
import { tr } from './i18n'
import { get, icons } from './ui'
import {
  type Cross,
  type Nursery,
  greenhouse,
  hybrid,
  optionsFor,
  problem,
  requests,
  stories,
  storyOf,
  traits,
  varieties,
} from './nursery'
import { blossom, details, letter, note, orderName, rewardName, tale, traitName, variety } from './varieties'
import './nursery.css'
import { streamRules } from './stream'
const waterway = () => tr('Террасы ручья', 'Stream Terraces')

const { tasksPerStory: size, recipesPerVariety: limit } = greenhouse
const book = () => tr('Журнал', 'Journal')
const lab = () => tr('Свободные опыты', 'Free play')
const orders = () => tr('Заказы', 'Requests')
const left = () => tr('Основа', 'Base')
const right = () => tr('Пыльца', 'Pollen')
const back = () => tr('Назад', 'Back')
const help = () => tr('Подсказка', 'Hint')
const rules = () => tr('Как скрещивать', 'How to cross')
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)
const parts = (id: number, axis = -1) =>
  details(id)
    .map((text, k) => (k === axis ? '<b>' + text + '</b>' : text))
    .join(' · ')
const badge = (id: number) => `${blossom(id)}<span>${variety(id)}<small>${parts(id)}</small></span>`
const control = (id: string, label: string, disabled = false) =>
  `<button id="${id}" ${disabled ? 'disabled' : ''}>${label}</button>`
function rule(n: Nursery) {
  const mode = n.task?.mode ?? ''
  const labels = []
  if (mode.includes('kin')) labels.push(tr('Один общий признак', 'One shared trait'))
  if (mode.includes('relay')) labels.push(tr('Эстафета', 'Relay'))
  if (mode.includes('cycle')) labels.push(tr('Смена признаков', 'Rotation'))
  return labels.join(' · ') || tr('Любая пара', 'Any pair')
}
function explain(n: Nursery) {
  const task = n.task
  if (!task)
    return tr(
      'Все открытые сорта доступны для скрещивания. Выберите цель в журнале.',
      'Cross any collected flowers. Choose a goal in the journal.',
    )
  const instructions = []
  if (task.mode.includes('kin'))
    instructions.push(
      tr('Родители должны совпадать ровно по одному признаку.', 'The parents must share exactly one trait.'),
    )
  if (task.mode.includes('relay'))
    instructions.push(
      tr(
        'После первого хода берите последний выращенный сорт в каждую следующую пару.',
        'After the first move include the latest hybrid in the next pair.',
      ),
    )
  if (task.mode.includes('cycle'))
    instructions.push(
      tr('Признаки передаются по кругу. Сейчас очередь признака «', 'Traits rotate. The current trait is “') +
        traitName(n.axis) +
        tr('».', '”.'),
    )
  return (
    instructions.join(' ') ||
    tr(
      'Создавайте новые сорта из образцов жителя и своих результатов в этом заказе.',
      'Use the resident’s samples and any flowers you grow for this request.',
    )
  )
}
function tutorial(n: Nursery) {
  if (n.index === 1)
    return tr(
      'Сохраните цвет и аромат. Перенесите форму звезды.',
      'Keep colour and scent. Transfer the star shape.',
    )
  if (n.index === 2)
    return tr(
      'Теперь нужен запах мяты. Ищите кристалл в центре.',
      'Now look for mint. Spot the crystal in the centre.',
    )
  if (n.index === 3 && !n.run.moves.length)
    return tr(
      'Смените пыльцу в правом горшке. Сначала нужен промежуточный сорт.',
      'Tap the right pot. You need an intermediate flower first.',
    )
  if (n.index === 4)
    return tr(
      'Две цели. Меняйте родителей, нажимая на горшки.',
      'Two goals. Tap either pot to change parents.',
    )
  if (n.axis !== -1) {
    const order = traits.map((i) => traitName((n.axis + i) % traits.length)).join(' → ')
    return rule(n).replace(tr('Смена признаков', 'Rotation'), order)
  }
  return rule(n) + ' · ' + tr('Что перенесём с пыльцой?', 'Choose a pollen trait.')
}
function warning(n: Nursery) {
  const issue = n.issue
  if (issue === 'clone')
    return tr(
      'Получится родитель. Смените признак или пару.',
      'A parent would repeat. Change a trait or parent.',
    )
  if (issue === 'duplicate')
    return tr(
      'Этот сорт уже есть в заказе. Смените пару или признак.',
      'Already on this bench. Change the pair or trait.',
    )
  if (issue === 'kin')
    return tr('Нужен ровно один общий признак.', 'Choose parents sharing exactly one trait.')
  if (issue === 'cycle')
    return tr('Сейчас очередь признака «', 'The next trait is “') + traitName(n.axis) + tr('».', '”.')
  if (issue === 'relay')
    return tr('В пару нужен последний сорт · ', 'Use the latest hybrid · ') + variety(n.pool.at(-1)!)
  return ''
}

export function nurseryUI(
  current: () => Nursery,
  commit: (animate: boolean, inspect: number) => void,
  pause: () => void,
  backToGarden: () => void,
  play: (event: Sound) => void,
  blocked: () => boolean,
  visitStream: () => void,
) {
  const root = get('nursery'),
    sheet = get('lab-sheet') as HTMLDialogElement
  const tools = get('nursery-tools'),
    pots = get('pot-targets')
  let notice = '',
    inspect = -1,
    page = 0,
    highlight = -1
  let until = 0,
    chime = -1
  function notify(message: string) {
    const status = get('lab-status')
    if (status) {
      status.textContent = message
      until = performance.now() + 3600
    }
  }
  function headline(n: Nursery) {
    const story = storyOf(n.index)
    get('money').textContent = n.known.length + '/' + varieties.length
    get('commissions').innerHTML =
      `${icons.orders}<span>${n.free ? lab() : tale(story)}<small>${orders()} · ${n.free ? n.solved + '/' + requests.length : story + 1 + '–' + (1 + (n.index % size)) + '  ›'}</small></span>`
    const caption = n.free
      ? n.goals.length
        ? tr('Моя цель · пары ', 'Goal · pairs ') + n.recipes(n.target).length + '/' + limit
        : tr('Открывайте сорта и находите вторые рецепты', 'Discover flowers and second recipes')
      : orderName(n.index) + ' · ' + n.run.moves.length + '/' + n.task!.solution.length
    const targets = n.goals
      .map((id) => {
        const hit = n.free ? n.recipes(id).length === limit : n.pool.includes(id)
        return `<span class="wish-chip ${hit ? 'obtained' : ''}">${blossom(id)}<span>${hit ? '✓ ' : ''}${details(id)[0]}<small>${details(id).slice(1).join(' · ')}</small></span></span>`
      })
      .join('')
    get('wish-list').innerHTML =
      `<span class="order-caption">${caption} <b>ⓘ</b></span><span class="wanted-blooms">${targets}</span>`
  }
  function render() {
    const n = current()
    headline(n)
    const [a, b, k] = n.pair
    const pot = (id: number, label: string) =>
      `<span class="pot-tag"><strong>${label}${n.won ? '' : ' ▾'}</strong><small>${variety(id)}</small></span>`
    get('base-pot').innerHTML = pot(a, left())
    get('donor-pot').innerHTML = pot(b, right())
    for (const id of ['base-pot', 'donor-pot'])
      (get(id) as HTMLButtonElement).disabled = n.won || inspect >= 0
    const hasResult = n.result >= 0
    const preview = n.preview
    const missing = !n.known.includes(preview)
    const result = get('new-pot')
    const prospect = n.issue
      ? tr('Смените пару', 'Try another')
      : missing
        ? tr('Новый сорт', 'New variety')
        : n.newRecipe
          ? tr('Новая пара', 'New pair')
          : tr('Прогноз', 'Forecast')
    result.innerHTML = hasResult
      ? `<button id="recent-flower" class="pot-tag"><strong>${variety(n.result)}</strong><small>${tr('Рецепты', 'Recipes')} ${n.recipes(n.result).length}/${limit} ›</small></button>`
      : `<span class="pot-tag"><strong>${tr('Росток', 'Seedling')}</strong><small>${prospect}</small></span>`
    pots.classList.toggle('grown', hasResult)
    pots.classList.toggle('inspect', inspect >= 0)
    if (inspect >= 0)
      result.innerHTML = `<span class="pot-tag"><strong>${variety(inspect)}</strong><small>${parts(inspect)}</small></span>`
    if (inspect >= 0) {
      tools.innerHTML = `<div class="lab-paper"><div id="lab-status">${note(inspect)}</div><div class="lab-line">${control('close-specimen', back())}${control('herbarium', book())}</div></div>`
      return
    }
    const footer = `<div class="lab-line shortcuts">${control('lab-back', '‹ ' + tr('Сад', 'Garden'))}${control('herbarium', book())}${control('handoff', '⇄ ' + tr('Обмен', 'Swap'), n.won)}${control('lab-undo', '↶ ' + tr('Отмена', 'Undo'), n.free || n.won || !n.run.moves.length)}${control('lab-hint', help(), n.won)}<button id="lab-help" aria-label="${rules()}">?</button></div>`
    if (n.won) {
      const next = n.next()
      const actions =
        n.completed >= streamRules.requiredStories
          ? `<div class="lab-line shortcuts">${control('lab-back', '‹ ' + tr('Сад', 'Garden'))}${control('herbarium', book())}${control('to-stream', waterway() + ' ›')}<button id="lab-help" aria-label="${rules()}">?</button></div>`
          : footer
      const subtitle =
        n.solved === requests.length
          ? tr('Все заказы доставлены!', 'All orders delivered!')
          : tr('Заказ собран!', 'Order complete!')
      tools.innerHTML = `<div class="lab-paper victory"><div id="lab-status" role="status"><b>${stars(n.stars)}</b> ${subtitle}</div>
        <div class="lab-note">${notice || orderName(n.index)} · ${tr('Лучший результат', 'Best')} ${n.best(n.index)}/3</div>
        <div class="lab-line">${control('lab-reset', tr('Заново', 'Retry'))}<button id="lab-next" class="continue">${next < 0 ? lab() : storyOf(next) !== storyOf(n.index) ? tale(storyOf(next)) : tr('Дальше', 'Next')} ›</button></div></div>${actions}`
      return
    }
    const issue = warning(n)
    const unknown = missing ? tr('Новый сорт', 'New variety') : variety(preview)
    const blockedPair = n.issue !== null
    const freeTip = !n.newRecipe
      ? n.recipes(preview).length === limit
        ? tr('✦ Сорт изучен. Выберите новую цель в журнале.', '✦ Mastered. Choose a new goal in the journal.')
        : tr('Знакомый рецепт. Попробуйте другую пару.', 'Known recipe. Try another pair.')
      : missing
        ? tr('Перенесите один признак от пыльцы', 'Transfer one trait from the pollen')
        : n.recipes(preview).length
          ? tr('Вторая пара даст знак мастера ✦', 'A second pair earns a mastery mark ✦')
          : tr('Первый рецепт для знакомого сорта', 'First recipe for a familiar flower')
    const stalled = !n.free && n.run.moves.length > 0 && optionsFor(n.task, n.pool).length === 0
    const risky = !hasResult && n.deadEnd
    const status = risky
      ? tr('После этого хода не останется подходящих пар.', 'This move would leave no valid pairs.')
      : stalled
        ? tr(
            'Нет подходящей пары. Отмените ход или спросите Бусю.',
            'No valid pair. Undo a move or ask Busya for a hint.',
          )
        : notice ||
          (hasResult
            ? tr('Выберите родителей для следующего опыта.', 'Choose parents for the next cross.')
            : issue ||
              (n.index === 0 && !n.free && a === 0 && b === 10 && k === 1
                ? tr(
                    'Берём цвет справа. Форма и аромат остаются слева.',
                    'Take colour from the right, shape and scent from the left.',
                  )
                : n.free
                  ? freeTip
                  : tutorial(n)))
    const options = traits
      .map(
        (i) =>
          `<button data-gene="${i}" aria-pressed="${i === (n.axis < 0 ? k : n.axis)}" ${n.axis !== -1 && n.axis !== i ? 'disabled' : ''}><span>${traitName(i)}</span><strong>${details(b)[i]}</strong></button>`,
      )
      .join('')
    tools.innerHTML = `<div class="lab-paper"><div id="lab-status" role="status" class="${stalled || risky || (issue && !hasResult && !notice) ? 'caution' : ''}">${status}</div>
      <div id="gene-row">${options}</div>
      <div class="forecast"><div class="forecast-label">${blossom(preview)}<span>${hasResult ? variety(n.result) : unknown}<small>${parts(preview, k)}</small></span></div>
        ${hasResult ? control('use-hybrid', tr('В основу', 'Use as base') + ' ↑') : `<button class="continue" id="pollinate" ${blockedPair ? 'disabled' : ''}>${tr('Скрестить', 'Cross')}</button>`}</div>
      </div>${footer}`
  }
  function refresh(animate = false) {
    until = 0
    if (!animate) chime = -1
    render()
    commit(animate, inspect)
  }
  function setup() {
    notice = ''
    page = storyOf(current().index)
    inspect = -1
    until = 0
    chime = -1
    render()
  }
  function open(title: string, html: string) {
    sheet.innerHTML = `<div class="heading"><h2 id="sheet-title">${title}</h2><button id="sheet-close" aria-label="${tr('Закрыть', 'Close')}">×</button></div><div class="sheet-content">${html}</div>`
    if (!sheet.open) {
      sheet.showModal()
      pause()
    }
    sheet.scrollTop = 0
  }
  function close() {
    if (sheet.open) {
      sheet.close()
      pause()
    }
  }
  sheet.onclose = pause
  function parentList(side: number) {
    const n = current()
    const pool = n.pool
    const list = pool
      .map((id, i) => {
        const pair = [...n.pair] as Cross
        pair[0] = side === 0 ? id : n.pair[0]
        pair[1] = side === 1 ? id : n.pair[1]
        if (id === n.pair[1 - side]) {
          pair[1 - side] = n.pair[side]
        }
        const possible = traits.filter((k) => !problem(n.task, pool, [pair[0], pair[1], k]))
        const tag = id === n.pair[side] ? '✓' : id === n.pair[1 - side] ? '⇄' : possible.length ? '＋' : ''
        const last = !n.free && n.run.moves.length && i === pool.length - 1
        return `<button data-parent="${side}" data-id="${id}" class="sample-choice ${last ? 'latest' : ''}" aria-pressed="${id === n.pair[side]}">${badge(id)}<b>${tag}</b></button>`
      })
      .join('')
    open(
      side === 0 ? left() : right(),
      `<p>${side === 0 ? tr('Слева остаются два признака.', 'The left parent keeps two traits.') : tr('От цветка справа выбираем один признак.', 'Pick one trait from the right parent.')} ${tr('Плюс означает, что есть подходящее скрещивание с текущим партнёром.', 'A plus means a viable cross with the current partner.')}</p><div class="sample-list">${list}</div>`,
    )
  }
  function setPair(pair: Cross, auto = true) {
    const n = current()
    if (auto) {
      if (n.axis !== -1) pair[2] = n.axis
      else if (problem(n.task, n.pool, pair)) {
        const valid = traits.find((k) => !problem(n.task, n.pool, [pair[0], pair[1], k]))
        if (valid !== undefined) pair[2] = valid
      }
    }
    if (!n.choose(pair)) return
    notice = ''
    refresh()
  }
  function changeParent(side: number, id: number) {
    const n = current()
    const pair = [...n.pair] as Cross
    if (id === pair[1 - side]) pair[1 - side] = pair[side]
    pair[side] = id
    setPair(pair)
  }
  function cross() {
    const n = current()
    const before = n.completed
    const result = n.pollinate()
    if (!result) return
    const present = n.completed > before
    notice = present
      ? tr('Подарок · ', 'Gift · ') + rewardName(before)
      : result.fresh
        ? tr('Открыт сорт «', 'Discovered “') + variety(result.id) + tr('»!', '”!')
        : result.added
          ? n.recipes(result.id).length === limit
            ? tr('✦ Две пары! Сорт изучен.', '✦ Two pairs! Variety mastered.')
            : tr('В журнале новый рецепт!', 'New recipe recorded!')
          : n.free && n.target === result.id
            ? tr('Цель достигнута!', 'Goal reached!')
            : ''
    play('plant')
    refresh(true)
    chime = 1.28
  }
  function journal() {
    const n = current()
    const list = varieties
      .map((id) => {
        const known = n.known.includes(id)
        const count = n.recipes(id).length
        return `<button data-specimen="${id}" class="${known ? '' : 'unknown'} ${count === limit ? 'mastered' : ''}" aria-label="${known ? variety(id) : parts(id)}">${blossom(id)}<small>${known ? variety(id) : '?'}</small>${count === limit ? '<b>✦</b>' : ''}</button>`
      })
      .join('')
    open(
      book() + ' · ' + n.known.length + '/' + varieties.length,
      `<div class="lab-line">${control('free-lab', lab())}${control('story-map', orders())}</div>
      <p>${tr('Нажмите на силуэт, чтобы выбрать цель. Две разные пары родителей дают знак мастера.', 'Tap a silhouette to set a goal. Find two distinct pairs of parents to earn a mastery mark.')} ✦ ${n.mastered}/${varieties.length}</p>
      <div class="journal-grid">${list}</div>`,
    )
  }
  function specimen(id: number) {
    const n = current(),
      known = n.known.includes(id)
    highlight = id
    const recipes = n
      .recipes(id)
      .map(([a, b, k], i) => {
        const available = n.known.includes(a) && n.known.includes(b)
        return `<div class="recipe-line"><span>${blossom(a)}${variety(a)}</span> + <span>${blossom(b)}${variety(b)}</span> · ${traitName(k)}${available ? `<button data-formula="${i}">${tr('В опыт', 'Try')}</button>` : ''}</div>`
      })
      .join('')
    open(
      known ? variety(id) : tr('Искомый сорт', 'Discovery goal'),
      `<div class="specimen">${blossom(id)}<strong>${parts(id)}</strong></div>
      <p>${known ? note(id) : tr('Найдите основу с двумя нужными признаками. Перенесите недостающий признак от второго цветка.', 'Find a base with two matching traits. Transfer the missing trait from a second flower.')}</p>
      <div class="lab-note">${tr('Пары родителей', 'Parent pairs')} · ${n.recipes(id).length}/${limit}</div>${recipes}
      <div class="lab-line">${control('sheet-book', back())}${known ? control('see-flower', tr('Рассмотреть', 'View')) : ''}${control('track', tr('Вырастить', 'Grow'))}</div>`,
    )
  }
  function showOrders(story = storyOf(current().index)) {
    const n = current()
    page = story
    const tabs = Array.from(
      { length: stories },
      (_, j) =>
        `<button data-story="${j}" class="${n.wins(j) === size ? 'cleared' : ''}" aria-pressed="${j === story}">${j + 1}<small>${n.unlocked(j * size) ? n.wins(j) + '/' + size : '·'}</small></button>`,
    ).join('')
    const rows = Array.from({ length: size }, (_, j) => {
      const i = story * size + j
      return `<button data-contract="${i}" ${!n.unlocked(i) ? 'disabled' : ''}><small>${j + 1}</small><span>${orderName(i)}</span><b>${n.best(i) ? stars(n.best(i)) : n.tried(i) ? tr('Продолжить', 'Resume') : n.unlocked(i) ? '›' : '·'}</b></button>`
    }).join('')
    const locked = !n.unlocked(story * size)
    const next = locked
      ? tr('Завершите историй · ', 'Stories needed · ') + (story - greenhouse.storyChoices + 1)
      : letter(story)
    open(
      orders() + ' · ' + n.solved + '/' + requests.length,
      `<div class="story-grid">${tabs}</div><h3>${tale(story)}</h3><p>${next}</p><div class="contract-list">${rows}</div>
      <p>${n.completed === stories ? tr('Все подарки получены!', 'Every gift collected!') : tr('Следующий подарок · ', 'Next gift · ') + rewardName(n.completed)} · ${n.completed}/${stories}</p>
      <div class="lab-line">${control(n.free ? 'resume-work' : 'free-lab', n.free ? tr('К заказу', 'Resume order') : lab())}${control('sheet-book', book())}</div>
      <div class="lab-line">${control('map-stream', waterway() + (n.completed < streamRules.requiredStories ? tr(' · завершите одну историю', ' · complete a story') : ' ›'), n.completed < streamRules.requiredStories)}</div>`,
    )
  }
  function guide() {
    const n = current()
    const names = n.goals
      .map((id) => `<div class="sample-choice">${badge(id)}${n.pool.includes(id) ? ' ✓' : ''}</div>`)
      .join('')
    const history = (!n.free ? n.run.moves : [])
      .map(
        ([a, b, k], j) =>
          `<div class="recipe-line">${j + 1}. ${variety(a)} + ${variety(b)} · ${traitName(k)} → ${variety(hybrid([a, b, k]))}</div>`,
      )
      .join('')
    open(
      n.free ? lab() : orderName(n.index),
      `<p>${n.free ? '' : letter(storyOf(n.index))}</p>${names}<h3>${rule(n)}</h3><p>${explain(n)}</p>
      <p>${tr('Нажмите на горшки, чтобы выбрать родителей. Слева берутся два признака, справа один по вашему выбору. Прогноз показывает будущий цветок. Родители остаются у вас.', 'Tap the pots to select parents. Keep two traits from the left and transfer one from the right. Check the forecast. Both parents stay available.')}</p>
      <p>${tr('В заказе вырастите все нужные цветы. Каждый новый сорт попадает в журнал даже после отмены. Собранные сорта можно свободно скрещивать в опытах.', 'Grow all requested flowers. Discoveries stay in the journal even after undo. Cross your collection freely in free play.')}</p>
      ${n.free ? '' : `<p>${tr('Звёзды дают за выполнение, кратчайший итоговый путь и игру без подсказок. Откат не штрафуется. Каждые две истории дают заряд солнца для лавок.', 'Earn stars for completion, the shortest final route and playing without hints. Undo is free. Every two stories earn a sunshine charge for your shops.')}</p>${history}<div class="lab-line">${control('sheet-reset', tr('Начать заново', 'Restart'))}${control('story-map', orders())}</div>`}`,
    )
  }
  function hint() {
    const n = current()
    const tip = n.suggest()
    if (!tip) {
      notify(tr('Попробуйте другую цель в журнале.', 'Try another journal goal.'))
      return
    }
    const undo = n.free ? 0 : n.run.moves.length - tip.keep
    if (undo || (!n.free && !n.run.helped)) {
      open(
        help(),
        `<p>${tr('Буся подберёт родителей и признак. В этой попытке можно получить до двух звёзд.', 'Busya will select a pair and a trait. This run can earn up to two stars.')}</p>
        ${undo ? `<p>${tr('Для проверенного пути нужно отменить ходов · ', 'To return to a proven route, rewind moves · ')}${undo}. ${tr('Открытия сохранятся.', 'Discoveries will stay.')}</p>` : ''}
        <div class="lab-line">${control('cancel-tip', back())}${control('accept-tip', tr('Показать ход', 'Show move'))}</div>`,
      )
    } else applyHint()
  }
  function applyHint() {
    if (!current().acceptHint()) return
    notice =
      tr('Буся выбрала пару. Перенесите признак «', 'Busya picked the pair. Transfer “') +
      traitName(current().pair[2]) +
      tr('».', '”.')
    refresh()
  }
  function select(index: number) {
    if (!current().select(index)) return
    setup()
    refresh()
  }
  function experiment(target = -1) {
    const n = current()
    n.experiment(target)
    setup()
    refresh()
  }
  function handle(e: MouseEvent) {
    const b = (e.target as Element).closest('button')
    if (!b || b.disabled || (!sheet.open && blocked())) return
    const { id, dataset: d } = b,
      n = current()
    if (id === 'commissions' || id === 'story-map') {
      showOrders()
      return
    }
    if (id === 'wish-list' || id === 'lab-help') {
      guide()
      return
    }
    if (id === 'herbarium' || id === 'sheet-book') {
      journal()
      return
    }
    if (d.specimen !== undefined || id === 'recent-flower') {
      specimen(id === 'recent-flower' ? n.result : +d.specimen!)
      return
    }
    if (d.story !== undefined) {
      showOrders(+d.story)
      return
    }
    if (id === 'base-pot' || id === 'donor-pot') {
      parentList(id === 'base-pot' ? 0 : 1)
      return
    }
    if (id === 'lab-hint') {
      hint()
      return
    }
    close()
    if (id === 'lab-back') backToGarden()
    if (id === 'to-stream' || id === 'map-stream') visitStream()
    if (id === 'accept-tip') applyHint()
    if (id === 'free-lab') experiment()
    if (id === 'track') experiment(highlight)
    if (d.formula !== undefined) {
      const recipe = n.recipes(highlight)[+d.formula]
      n.experiment(highlight)
      inspect = -1
      setPair(recipe, false)
    }
    if (id === 'resume-work') select(n.index)
    if (id === 'see-flower') {
      inspect = highlight
      refresh()
    }
    if (id === 'close-specimen') {
      inspect = -1
      refresh()
    }
    if (d.contract !== undefined) select(+d.contract)
    if (d.parent !== undefined) changeParent(+d.parent, +d.id!)
    if (d.gene !== undefined) setPair([n.pair[0], n.pair[1], +d.gene], false)
    if (id === 'pollinate') cross()
    if (id === 'use-hybrid') changeParent(0, n.result)
    if (id === 'handoff') setPair([n.pair[1], n.pair[0], n.pair[2]])
    if (id === 'lab-undo' && n.undo()) {
      notice = ''
      refresh()
    }
    if ((id === 'lab-reset' || id === 'sheet-reset') && n.restart()) {
      notice = ''
      refresh()
    }
    if (id === 'lab-next') {
      const next = n.next()
      if (next < 0) experiment()
      else select(next)
    }
  }
  root.onclick = handle
  function key(e: KeyboardEvent) {
    if (blocked() || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape') {
      if (inspect >= 0) {
        inspect = -1
        refresh()
      } else showOrders(page)
    }
    if (inspect >= 0) return
    if (e.key === 'Backspace') {
      e.preventDefault()
      get('lab-undo')?.click()
    }
    if (['1', '2', '3'].includes(e.key))
      tools.querySelector<HTMLButtonElement>('[data-gene="' + (Number(e.key) - 1) + '"]')?.click()
  }
  return {
    setup,
    key,
    notify,
    paused: () => sheet.open,
    update(dt: number) {
      if (until && performance.now() > until) {
        until = 0
        render()
      }
      if (chime >= 0) {
        chime -= dt
        if (chime < 0) play(current().won ? 'star' : 'upgrade')
      }
    },
  }
}
