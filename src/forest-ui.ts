import type { Profile } from './profile'
import { chapter, combine, gate, type Book } from './forest'
import { condition, hostName, levelName, partName, portraits, rareName, clearText } from './forest-text'
import { paperArt, bowArt, bowName, paperName } from './bouquet-art'
import type { Paper, Ribbon } from './packaging'
import { flowerFor } from './ui'
import { tr, language } from './i18n'
import './forest-chapter.css'

const { hybrids } = chapter
export function rareArt(i: number) {
  const [edge, face] = [
    ['#cc3b51', '#ff8968'],
    ['#5336bc', '#8268ff'],
    ['#812695', '#e456d6'],
  ][i]
  const petals = Array.from({ length: i === 1 ? 3 : 6 }, (_, k) =>
    i === 1
      ? '<path transform="translate(' +
        (k - 1) * 11 +
        ' ' +
        (k % 2 ? 7 : -2) +
        ')" d="M25 14Q16 16 17 26L14 30Q25 37 36 30L33 26Q34 16 25 14"/>'
      : '<path transform="rotate(' + k * 60 + ' 25 20)" d="M25 23Q12 15 25 2Q38 15 25 23Z"/>',
  ).join('')
  return (
    '<svg viewBox="0 0 50 50" aria-hidden="true"><path fill="#79c447" stroke="#35824c" stroke-width="2" d="M25 47Q11 46 7 32Q20 32 25 43V20V43Q31 33 44 31Q39 46 25 47Z"/><g stroke="' +
    edge +
    '" fill="' +
    face +
    '" stroke-width="1.6">' +
    petals +
    '</g><circle cx="25" cy="' +
    (i === 1 ? 35 : 20) +
    '" r="5" fill="#ffb628" stroke="#fff094" stroke-width="2"/></svg>'
  )
}
function recipe(i: number) {
  const h = hybrids[i]
  return (
    [
      tr('Ромашка × тюльпан', 'Daisy × tulip'),
      tr(
        'Подарок Леи за первую продажу Коралловой звезды или после уровня',
        'Lea’s gift after a Coral Star sale or level',
      ),
      rareName(0) + ' × ' + rareName(1),
    ][i] +
    (i === 1 ? ' ' : ' · ' + tr('После ', 'After ')) +
    h.afterClear
  )
}
export function albumRare(book: Book) {
  return (
    '<div class="stamp-title hybrid-title">' +
    tr('Гибриды', 'Hybrids') +
    '</div><div class="book-stamps">' +
    book.rare
      .map(
        (flower, i) =>
          '<button class="book-stamp ' +
          (flower.known ? '' : 'unseen') +
          '" data-hint="' +
          recipe(i) +
          ' · ' +
          tr('Побед до срезки ', 'Wins to harvest ') +
          hybrids[i].growthClears +
          '"><i>' +
          rareArt(i) +
          '</i>' +
          rareName(i) +
          '<br>' +
          (flower.bloomed ? tr('Цвёл', 'Bloomed') : flower.known ? tr('Семена', 'Seeds') : '?') +
          '</button>',
      )
      .join('') +
    '</div>' +
    (book.best.length >= gate('thirdPlot')
      ? '<p>' +
        tr('Марта приглашает вас на лесную свадьбу', 'Marta invites you to the forest wedding') +
        '</p>'
      : '')
  )
}
export function resultDetail(p: Profile) {
  const { shift } = p
  const r = shift.state.run
  if (!r?.result) return ''
  const stats = combine(r.rounds)
  return `<div class="forest-receipt">
    <div>${tr('Цветы', 'Flowers')} <b>${stats.base}</b> · ${tr('Чаевые', 'Tips')} <b>${stats.tips}</b> · ${tr('Броши', 'Pins')} <b>${stats.pins}</b></div>
    <div>${tr('Редкие', 'Rare')} <b>+${shift.rareRevenue}</b> · ${tr('Соседи', 'Neighbours')} <b>${stats.neighbors}</b> · ${tr('Промахи', 'Mistakes')} <b>${stats.errors}</b></div>
    <strong>${r.result.first ? clearText(shift.story!) : tr('Лучший результат', 'Personal best') + ' · ' + shift.levelStars(shift.state.day) + ' ★'}</strong></div>`
}
function button(id: string, label: string, kind = '') {
  return '<button class="' + kind + '" data-forest="' + id + '">' + label + '</button>'
}
export function chapterUI(current: () => Profile, change: () => void) {
  const hud = document.createElement('aside')
  hud.id = 'chapter-hud'
  hud.innerHTML =
    '<button id="part-progress"></button><button id="rare-request"></button><button id="hybrid-garden"></button>'
  document.querySelector('main')!.append(hud)
  const progress = hud.children[0] as HTMLButtonElement,
    request = hud.children[1] as HTMLButtonElement,
    garden = hud.children[2] as HTMLButtonElement
  const dialog = document.createElement('dialog')
  dialog.id = 'forest-card'
  dialog.setAttribute('aria-labelledby', 'card-title')
  document.body.append(dialog)
  let mode = '',
    signature = '',
    slot = 0,
    kind = 0
  const parents = new Set<string>()
  function close() {
    mode = signature = ''
    if (dialog.open) dialog.close()
  }
  function show(next: string, content: string) {
    mode = next
    if (signature === content && dialog.open) return
    signature = content
    dialog.innerHTML = content
    if (!dialog.open) dialog.showModal()
    else dialog.querySelector('button')?.focus()
  }
  function gardenCard() {
    const { shift } = current(),
      b = shift.state.chapter!
    let html = '<h2 id="card-title">' + tr('Сад гибридов', 'Hybrid garden') + '</h2>'
    html +=
      '<p>' +
      tr(
        'Каждая победа даёт шаг роста. Срезанный цветок вырастет снова.',
        'Every win adds one step. Cut flowers grow back.',
      ) +
      '</p>'
    const plant = b.plots[slot]
    html +=
      '<div class="rare-plots">' +
      b.plots
        .map((v, j) =>
          button(
            'plot-' + j,
            v
              ? rareArt(v.kind) + rareName(v.kind) + '<br>' + v.growth + '/' + hybrids[v.kind].growthClears
              : '＋ ' + tr('Грядка ', 'Plot ') + (j + 1),
            slot === j ? 'picked' : '',
          ),
        )
        .join('') +
      '</div>'
    if (plant && plant.growth === hybrids[plant.kind].growthClears)
      html += button('cut', tr('Срезать', 'Harvest'), 'primary')
    if (plant) html += button('empty', tr('Освободить грядку', 'Clear plot'))
    for (const [i, f] of b.rare.entries()) {
      const available = !!hybrids[i].cross && shift.completed >= hybrids[i].afterClear
      html +=
        '<div class="seed-row">' +
        rareArt(i) +
        '<div><b>' +
        rareName(i) +
        ' × ' +
        f.stock +
        '</b><small>' +
        (f.known
          ? tr('Побед до срезки ', 'Wins to harvest ') +
            hybrids[i].growthClears +
            ' · ' +
            hybrids[i].price +
            tr(' мон.', ' coins')
          : recipe(i)) +
        '</small></div>' +
        (f.known
          ? button('seed-' + i, tr('Посадить', 'Plant'))
          : available && !plant
            ? button('seed-' + i, tr('Кисточка', 'Brush'))
            : '') +
        '</div>'
    }
    show(
      'garden',
      html + '<p id="garden-error" role="status"></p>' + button('close', tr('К грядкам', 'Back to garden')),
    )
  }
  function brush() {
    const { shift } = current(),
      b = shift.state.chapter!
    const h = hybrids[kind]
    const buttons = h.cross!.map((id) => {
      const i = chapter.flowers.findIndex((f) => f.id === id),
        j = hybrids.findIndex((f) => f.id === id)
      const n = i >= 0 ? shift.state.stock[i] : b.rare[j].stock
      const title = i >= 0 ? flowerFor(i) : rareName(j)
      return button(
        'parent-' + id,
        title + ' × ' + n + (parents.has(id) ? ' ✓' : ''),
        parents.has(id) ? 'picked' : '',
      )
    })
    show(
      'brush',
      '<h2 id="card-title">' +
        rareName(kind) +
        '</h2><p>' +
        tr(
          'Выбери двух родителей. Понадобится по одному свободному стеблю каждого сорта.',
          'Choose both parents. This uses one unreserved stem of each variety.',
        ) +
        '</p><div class="rare-plots">' +
        buttons.join('') +
        '</div>' +
        button('garden', tr('Назад', 'Back')) +
        (parents.size === 2 ? button('plant', tr('Скрестить и посадить', 'Cross and plant'), 'primary') : ''),
    )
  }
  function visitor() {
    const { shift } = current(),
      v = shift.visit!,
      h = hybrids[v.kind]
    const paper = h.paper as Paper,
      ribbon = h.ribbon as Ribbon
    const stages = [rareArt(v.kind), paperArt(paper), bowArt(ribbon)]
    const labels = [
      tr('Взять цветок', 'Take flower'),
      paperName(paper),
      bowName(ribbon),
      tr('Отдать', 'Serve'),
    ]
    const canClose = shift.state.run?.phase !== 'decision'
    show(
      'visit',
      `<img class="rare-face" src="${portraits.lea}" alt=""><h2 id="card-title">${tr('Заказ Леи', 'Lea’s order')}</h2>
      <div class="rare-sample">${rareArt(v.kind)}<strong>${rareName(v.kind)}<br>+${v.price} ${tr('монет', 'coins')}</strong></div>
      ${v.available ? '<div class="rare-plots">' + stages.map((s, i) => '<span class="' + (v.step > i ? 'picked' : '') + '">' + s + (v.step > i ? '✓' : '') + '</span>').join('') + '</div>' + button('serve-' + v.step, labels[v.step], 'primary') : '<p>' + tr('Нет в запасе', 'Out of stock') + ' · ' + recipe(v.kind) + '</p>'}
      <div>${button('decline', tr('Отказать', 'Decline'), 'decline')}${canClose ? button('fold', tr('Свернуть', 'Minimise')) : ''}</div>`,
    )
  }
  function confirmCancel() {
    show(
      'cancel',
      '<h2 id="card-title">' +
        tr('Прервать попытку?', 'Abandon this attempt?') +
        '</h2><p>' +
        tr(
          'Пройденные части и редкие продажи оплачены. Текущая часть будет отменена.',
          'Completed parts and rare sales stay paid. This part will be undone.',
        ) +
        '</p>' +
        button('back', tr('Назад', 'Back')) +
        button('cancel', tr('Прервать', 'Abandon'), 'decline'),
    )
  }
  function choose(action: string) {
    const { shift, game } = current(),
      v = shift.visit
    const b = shift.state.chapter!
    if (game.paused) return
    if (action === 'close') return close()
    if (action === 'abandon') return confirmCancel()
    if (action === 'back') {
      close()
      change()
      return
    }
    if (action === 'retry') shift.retry(game)
    if (action === 'cancel') shift.abandon(game)
    if (action === 'decline') shift.decide(game, false)
    if (action === 'fold' && v && shift.state.run?.phase !== 'decision') v.open = false
    if (v && action === 'serve-' + v.step) {
      if (v.step < 3) v.step++
      else shift.decide(game, true)
      change()
      return
    }
    if (action.startsWith('plot-')) {
      slot = Number(action.slice(5))
      return gardenCard()
    }
    if (action === 'empty')
      return show(
        'empty',
        '<h2 id="card-title">' +
          tr('Освободить грядку?', 'Clear plot?') +
          '</h2><p>' +
          tr(
            'Рост этой грядки будет потерян. Семена сохранятся.',
            'Growth will be lost. You will keep the seeds.',
          ) +
          '</p>' +
          button('garden', tr('Назад', 'Back')) +
          button('clear-plot', tr('Освободить', 'Clear'), 'decline'),
      )
    if (action === 'clear-plot' && !shift.attempting && b.plots[slot]) {
      b.plots[slot] = null
      change()
      return gardenCard()
    }
    if (action.startsWith('parent-')) {
      const id = action.slice(7)
      if (parents.has(id)) parents.delete(id)
      else parents.add(id)
      return brush()
    }
    if (action === 'cut') {
      shift.cutHybrid(slot)
      change()
      return gardenCard()
    }
    if (action.startsWith('seed-')) {
      kind = Number(action.slice(5))
      if (!b.rare[kind].known) {
        parents.clear()
        return brush()
      }
      if (b.plots[slot]) {
        return show(
          'plant',
          '<h2 id="card-title">' +
            rareName(kind) +
            '</h2><p>' +
            tr(
              'Заменить посадку? Рост этой грядки будет потерян.',
              'Replace this plant and lose its growth?',
            ) +
            '</p>' +
            button('garden', tr('Назад', 'Back')) +
            button('plant', tr('Посадить', 'Plant'), 'primary'),
        )
      }
      action = 'plant'
    }
    if (action === 'garden') return gardenCard()
    if (action === 'plant') {
      const ok = shift.plantHybrid(slot, kind, true)
      if (ok) change()
      gardenCard()
      if (!ok)
        dialog.querySelector('#garden-error')!.textContent = tr(
          'Нужны свободная грядка и оба стебля',
          'You need an empty plot and both stems',
        )
      return
    }
    close()
    change()
  }
  dialog.onclick = (event) => {
    const target = (event.target as Element).closest('button')
    if (target?.dataset.forest) choose(target.dataset.forest)
  }
  dialog.oncancel = (event) => {
    event.preventDefault()
    if (mode === 'visit') choose('fold')
    else if (mode === 'cancel') choose('back')
    else if (mode !== 'retry') close()
  }
  garden.onclick = () => {
    slot = 0
    gardenCard()
  }
  request.onclick = () => {
    const v = current().shift.visit
    if (v) {
      v.open = true
      change()
    }
  }
  progress.onclick = () => document.getElementById('shift')!.click()
  let previous = ''
  function update(inGarden: boolean) {
    const { shift, location } = current()
    const { chapter: b, run: r } = shift.state,
      v = shift.visit,
      l = shift.story,
      p = shift.part
    const counter = !inGarden && !shift.preparing && !shift.done
    garden.hidden = !(inGarden && b?.plots.length && !shift.attempting)
    request.hidden = !(v && counter)
    progress.hidden = !(l && r && counter)
    if (!b || location !== 0) {
      close()
      return
    }
    if (!garden.hidden) garden.textContent = tr('✿ Гибриды', '✿ Hybrids')
    const key = [
      language(),
      r?.id,
      r?.phase,
      r?.part,
      r?.errors,
      r?.receipts.length,
      v?.id,
      Math.floor((r?.ms ?? 0) / 100),
      shift.state.day,
      counter,
    ].join()
    if (previous !== key) {
      previous = key
      if (l && p && r && counter) {
        const label = p.host ? hostName(p) + ' · ' + (r.part + 1) + '/' + l.phases.length : levelName(l)
        const main = condition(p.required, shift.round)
        progress.textContent =
          label + (main ? ' · ' + main : '') + (shift.pending ? ' · +' + shift.pending + ' ◉' : '')
        progress.title = partName(p)
      }
      if (v)
        request.innerHTML =
          '<img src="' +
          portraits.lea +
          '" alt="' +
          tr('Лея', 'Lea') +
          '">' +
          rareArt(v.kind) +
          ' +' +
          v.price
    }
    if (v?.open) return visitor()
    if (mode === 'cancel') return
    if (r?.phase === 'retry' && p) {
      const reason =
        r.ms > (p.required.maxActiveSec ?? Infinity) * 1000
          ? tr('Время вышло', 'Time is up')
          : r.errors > (p.required.maxErrors ?? Infinity)
            ? tr('Слишком много промахов', 'Too many mistakes')
            : tr('Цель не выполнена', 'Goal missed')
      show(
        'retry',
        '<h2 id="card-title">' +
          reason +
          '</h2><p>' +
          partName(p) +
          ' · ' +
          condition(p.required, shift.round) +
          '</p>' +
          button('retry', tr('Повторить часть', 'Retry part'), 'primary') +
          button('abandon', tr('Прервать', 'Abandon')),
      )
    } else if (mode === 'visit' || mode === 'retry') close()
  }
  return { update, confirmCancel, confirming: () => mode === 'cancel' }
}
