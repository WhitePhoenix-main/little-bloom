import { Journal, slots, encode, decode, fileLimit } from './journal'
import { Profile } from './profile'
import type { Layout } from './sim'
import { tr } from './i18n'
import { levels, rules } from './trails'
import { greenhouse, requests, varieties, type Cross } from './nursery'
import { fields, streamRules } from './stream'
import { voyages } from './mail'
import { mailRules } from './mail-rules'
import { craftRules, orderCount } from './craft-rules'
import { parks, parkRules } from './park-levels'
import { openExhibition } from './festival-preview'
import './save.css'

// A development-only visit for reviewing the new location without opening or
// overwriting the player's local profile. Production never enters this branch.
const demo = import.meta.env.DEV ? new URLSearchParams(location.search).get('preview') : null
const gardenDemo = demo === 'garden'
const festivalDemo = demo === 'festival'
const parkDemo = demo === 'park' || festivalDemo
const craftDemo = demo === 'craft' || parkDemo
const mailDemo = demo === 'mail' || craftDemo
const streamDemo = demo === 'terraces' || mailDemo
const nurseryDemo = demo === 'nursery' || streamDemo
const preview = gardenDemo || nurseryDemo || demo === 'lake'

function firstCrossing(layout: Layout) {
  const profile = new Profile(layout)
  const g = profile.forest
  for (let second = 0; second < 1800 && !g.auto; second++) {
    g.beds.forEach((_, i) => g.plant(i))
    if (g.order === null && g.availableOrders.length) g.accept(g.availableOrders[0])
    for (const key of [0, 1, 'speed', 'hire', 2, 'auto'] as const) {
      if (typeof key === 'number') {
        if (g.beds[key].level < (key === 0 ? 2 : 1)) g.upgrade(key)
      } else g.buy(key)
    }
    g.tick(1)
  }
  if (profile.travel(layout)) profile.game.tick(24)
  if (gardenDemo || nurseryDemo) {
    const pier = profile.lake!
    while (pier.stars < rules.pierStars && pier.time < 1800) {
      for (const key of ['wrap', 'basket', 'retail'] as const) pier.improve(key)
      const offer = pier.offers.find((o) => o.ready)
      if (offer) pier.send(offer.id)
      pier.tick(5)
    }
    profile.garden()
    if (nurseryDemo) {
      const trail = profile.trail!
      for (let c = 0; c < greenhouse.requiredBlooms; c++) {
        for (let j = 0; j < rules.toBloom; j++) {
          trail.select(c * rules.chapterSize + j)
          for (const cell of trail.level.solution.slice(1)) trail.move(cell)
        }
      }
      profile.glasshouse()
      if (streamDemo) {
        const n = profile.nursery!
        for (let i = 0; i < streamRules.requiredStories * greenhouse.tasksPerStory; i++) {
          n.select(i)
          for (const pair of requests[i].solution) {
            n.choose(pair as Cross)
            n.pollinate()
          }
        }
        profile.terraces()
        if (mailDemo) {
          const s = profile.stream!
          for (let i = 0; i < mailRules.requiredChapters * streamRules.chapterSize; i++) {
            s.select(i)
            for (const plan of s.level.solution) {
              s.choose(plan)
              s.pour()
            }
          }
          profile.islands()
          if (craftDemo) {
            const m = profile.mail!
            for (let i = 0; i < craftRules.requiredChapters * mailRules.chapterSize; i++) {
              m.select(i)
              m.hire(m.level.crew)
              m.append(m.level.solution)
              while (m.plan.length && m.sail()) {
                /* sail the first chapter */
              }
            }
            profile.street()
            if (parkDemo) {
              const c = profile.craft!
              for (let i = 0; i < parkRules.requiredStories * craftRules.storySize; i++) {
                c.select(i)
                if (c.deciding) c.choose(0)
                for (const a of c.hint()) c.act(a)
                c.deliver()
              }
              profile.seasons()
              if (import.meta.env.DEV && festivalDemo) {
                openExhibition(profile.park!)
                profile.celebrate()
              }
            }
          }
        }
      }
    }
  }
  return profile
}

export function openProfile(layout: Layout) {
  let storage: Storage | null = null
  try {
    storage = preview ? window.sessionStorage : window.localStorage
  } catch {
    /* Storage access can be disabled by the browser. */
  }
  const journal = new Journal(
    storage && (gardenDemo || nurseryDemo)
      ? {
          getItem: (key) => storage!.getItem(demo + ':' + key),
          setItem: (key, text) => storage!.setItem(demo + ':' + key, text),
        }
      : storage,
  )
  const loaded = journal.load((value) => Profile.restore(value, layout))
  const profile = loaded ?? (preview ? firstCrossing(layout) : new Profile(layout))
  return { journal, profile }
}

export function saveMenu(
  journal: Journal,
  current: () => Profile,
  layout: () => Layout,
  replace: (profile: Profile) => void,
  notify: (message: string) => void,
  onPause?: (paused: boolean) => void,
) {
  const portal = !!document.documentElement.dataset.portal
  const get = (id: string) => document.getElementById(id)!
  const dialog = get('vault') as HTMLDialogElement
  const picker = get('save-file') as HTMLInputElement
  const status = get('save-status'),
    confirm = get('confirm-load'),
    result = get('file-result')
  let pending: Profile | null = null
  let temporary = false
  let lastCheckpoint = current().game.time
  const clock = (when: number) =>
    new Date(when).toLocaleString(tr('ru-RU', 'en-US'), { dateStyle: 'short', timeStyle: 'medium' })
  const coins = (n: number) => n + tr(' мон.', n === 1 ? ' coin' : ' coins')
  const describe = (profile: Profile) =>
    `${tr('Лесная лавка', 'Forest Shop')} · ★ ${profile.forest.rank} · ${coins(profile.forest.coins)}\n` +
    (profile.lake
      ? `${tr('Озёрный причал', 'Lakeside Pier')} · ★ ${profile.lake.stars} · ${coins(profile.lake.coins)}`
      : tr('Озёрный причал ещё не открыт', 'Lakeside Pier is still locked')) +
    (profile.trail
      ? '\n' + tr('Сад опыления', 'Pollination Garden') + ' · ' + profile.trail.cleared + '/' + levels.length
      : '') +
    (profile.nursery
      ? '\n' +
        tr('Оранжерея', 'Greenhouse') +
        ' · ' +
        profile.nursery.solved +
        '/' +
        requests.length +
        ' · ' +
        tr('Сорта', 'Varieties') +
        ' ' +
        profile.nursery.known.length +
        '/' +
        varieties.length
      : '') +
    (profile.stream
      ? '\n' + tr('Террасы ручья', 'Stream Terraces') + ' · ' + profile.stream.solved + '/' + fields.length
      : '') +
    (profile.mail
      ? '\n' + tr('Почта островов', 'Island Post') + ' · ' + profile.mail.solved + '/' + voyages.length
      : '') +
    (profile.craft
      ? '\n' + tr('Улица мастерских', 'Workshop Lane') + ' · ' + profile.craft.solved + '/' + orderCount
      : '') +
    (profile.park
      ? '\n' +
        tr('Парк четырёх сезонов', 'Four Seasons Park') +
        ' · ' +
        profile.park.solved +
        '/' +
        parks.length
      : '') +
    (profile.festival
      ? '\n' +
        tr('Фестиваль цветения', 'Bloom Festival') +
        ' · ' +
        profile.festival.performed +
        '/3 · ' +
        profile.festival.total +
        ' ★'
      : '')
  let feedback = () => ''
  function message(render: () => string) {
    feedback = render
    result.textContent = feedback()
  }
  function relabel() {
    if (preview)
      document.title = festivalDemo
        ? tr('Демо · Фестиваль цветения', 'Demo · Bloom Festival')
        : parkDemo
          ? tr('Демо · Парк четырёх сезонов', 'Demo · Four Seasons Park')
          : craftDemo
            ? tr('Демо · Улица мастерских', 'Demo · Workshop Lane')
            : mailDemo
              ? tr('Демо · Почта островов', 'Demo · Island Post')
              : streamDemo
                ? tr('Демо · Террасы ручья', 'Demo · Stream Terraces')
                : nurseryDemo
                  ? tr('Демо · Оранжерея', 'Demo · Greenhouse')
                  : gardenDemo
                    ? tr('Демо · Сад опыления', 'Demo · Pollination Garden')
                    : tr('Демо · Озёрный причал', 'Demo · Lakeside Pier')
    get('vault-title').textContent = preview ? tr('Демоверсия', 'Demo') : tr('Сохранение', 'Save Game')
    get('dismiss').setAttribute('aria-label', tr('Закрыть', 'Close'))
    get('wallet').setAttribute(
      'aria-label',
      current().festival?.active
        ? tr('Звёзды фестиваля и сохранение', 'Festival stars and save')
        : current().park?.active
          ? tr('Звёзды парка и сохранение', 'Park stars and save')
          : current().craft?.active
            ? tr('Звёзды мастерских и сохранение', 'Workshop stars and save')
            : current().mail?.active
              ? tr('Звёзды почты и сохранение', 'Mail stars and save')
              : current().stream?.active
                ? tr('Звёзды террас и сохранение', 'Terrace stars and save')
                : current().nursery?.active
                  ? tr('Коллекция и сохранение', 'Collection and save')
                  : current().trail?.active
                    ? tr('Звёзды и сохранение', 'Stars and saved game')
                    : tr('Монеты и сохранение', 'Coins and saved game'),
    )
    get('sync').textContent = tr('Загрузить свежую игру', 'Load latest save')
    get('export').textContent = tr('Скачать копию', 'Download a copy')
    get('import').textContent = tr('Из файла', 'Load from file')
    get('export').hidden = portal
    dialog.querySelector<HTMLElement>('.file-actions')!.hidden = portal
    dialog.querySelector('.save-hint')!.textContent = preview
      ? tr(
          'Демо хранится только до закрытия этой вкладки. Основное сохранение остаётся отдельным.',
          'This demo lasts until you close the tab. Your main save is separate.',
        )
      : portal
        ? tr(
            'Игра хранится в этом браузере. Пока окно открыто, время остановлено.',
            'This browser stores your game. Play pauses while this window is open.',
          )
        : tr(
            'Игра хранится в этом браузере. Для другого устройства или адреса скачайте копию. Пока окно открыто, время остановлено.',
            'This browser stores your game. Download a copy to play on another device or site. Play pauses while this window is open.',
          )
    result.textContent = feedback()
    display()
  }
  function display() {
    const state = journal.status
    dialog.querySelector<HTMLElement>('.save-hint')!.hidden =
      (portal && state === 'unavailable') || state === 'temporary'
    const text = {
      ok: preview
        ? tr('Отдельная игра в этой вкладке', 'Separate game in this tab')
        : journal.savedAt
          ? tr('Сохранено на устройстве · ', 'Saved on this device · ') + clock(journal.savedAt)
          : tr('Автосохранение включено', 'Autosave is on'),
      recovered:
        tr(
          'Последняя запись повреждена. Восстановлена резервная копия от ',
          'The latest save was damaged. Restored a backup from ',
        ) + clock(journal.savedAt),
      corrupt: portal
        ? tr(
            'Не удалось прочитать сохранение. Автосохранение приостановлено. Для продолжения записи подтвердите замену.',
            'Could not read the save. Confirm replacement to resume autosaving.',
          )
        : tr(
            'Не удалось прочитать сохранение. Автосохранение приостановлено. Откройте копию из файла или подтвердите замену.',
            'Could not read the save. Autosave is paused. Load a backup file or confirm replacement.',
          ),
      conflict: portal
        ? tr(
            'Прогресс изменился в другой вкладке. Игра приостановлена. Загрузите свежую игру.',
            'Progress changed in another tab. Play is paused. Load the latest save to continue.',
          )
        : tr(
            'Прогресс изменился в другой вкладке. Эта вкладка приостановлена. Можно скачать здешнюю копию перед обновлением.',
            'Progress changed in another tab. This tab is paused. You can download a copy before reloading.',
          ),
      newer: tr(
        'Сохранение создано в более новой версии игры. Запись отключена, чтобы сохранить ваши данные.',
        'A newer game version created this save. Saving is off to protect your progress.',
      ),
      unavailable: portal
        ? tr(
            'Браузер не смог сохранить игру. При закрытии страницы прогресс может потеряться.',
            'Your browser could not save the game. Closing the page may erase your progress.',
          )
        : tr(
            'Браузер не смог сохранить игру. Скачайте копию перед закрытием окна.',
            'Your browser could not save the game. Download a copy before closing this window.',
          ),
      temporary: tr(
        'Игра из файла без автосохранения. Скачайте копию перед выходом или перезагрузкой страницы.',
        'Playing from a file without autosave. Download a copy before leaving or reloading this page.',
      ),
    }
    const warn = state !== 'ok' && state !== 'recovered'
    get('wallet').classList.toggle('unsaved', warn)
    get('wallet').title =
      (portal
        ? tr('Сохранение', 'Save Game')
        : tr('Сохранение и перенос игры', 'Save and transfer your game')) +
      ' · ' +
      text[state]
    status.textContent = text[state]
    status.classList.toggle('warning', warn)
    get('save-summary').textContent = describe(current())
    get('sync').hidden = state !== 'conflict'
    get('save-now').hidden = state === 'conflict' || state === 'newer' || state === 'temporary'
    get('save-now').textContent =
      state === 'corrupt'
        ? tr('Заменить повреждённую запись', 'Replace damaged save')
        : tr('Сохранить сейчас', 'Save now')
    get('dismiss').hidden = state === 'conflict'
    get('import').hidden = portal || state === 'conflict' || state === 'newer'
    confirm.textContent = temporary
      ? tr('Играть из файла без автосохранения', 'Play without autosave')
      : tr('Заменить прогресс', 'Replace progress')
    if (state === 'conflict') confirm.hidden = true
  }
  function show() {
    pending = null
    temporary = false
    confirm.hidden = true
    message(() => '')
    display()
    if (!dialog.open) dialog.showModal()
    pause(true)
  }
  function checkpoint(force = false) {
    if (journal.status === 'temporary') return
    const game = current().game
    if (!force && game.time - lastCheckpoint < 2) return
    if (!force && !game.sales && !game.beds.some((b) => b.phase !== 'empty')) return
    lastCheckpoint = game.time
    const prior = journal.status
    if (prior === 'conflict' || prior === 'newer' || prior === 'corrupt') return
    const initial = !journal.savedAt
    if (journal.save(current().snapshot()) && initial) journal.save(current().snapshot())
    if (dialog.open || prior !== journal.status || initial) display()
    if (journal.status === 'conflict') show()
    if (prior !== 'unavailable' && journal.status === 'unavailable')
      notify(tr('Сохранение недоступно · нажмите на кошелёк', 'Saving unavailable · tap the wallet'))
  }
  function sync() {
    if (journal.changed() && !dialog.open) show()
    if (dialog.open) display()
  }
  function pause(hidden: boolean) {
    const paused = hidden || dialog.open || journal.status === 'conflict'
    if (onPause) onPause(paused)
    else current().game.paused = paused
  }
  get('wallet').onclick = show
  get('dismiss').onclick = () => dialog.close()
  dialog.oncancel = (event) => {
    if (journal.status === 'conflict') event.preventDefault()
  }
  dialog.onclose = () => pause(document.hidden)
  get('sync').onclick = () => location.reload()
  get('save-now').onclick = () => {
    if (journal.status === 'corrupt') {
      pending = current()
      message(() =>
        tr(
          'Подтвердите замену повреждённой записи текущей игрой.',
          'Replace the damaged save with your current game?',
        ),
      )
      confirm.hidden = false
    } else {
      checkpoint(true)
      display()
    }
  }
  get('export').onclick = () => {
    if (portal) return
    const blob = new Blob([encode(current().snapshot())], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'Little-Bloom-' + new Date().toISOString().slice(0, 10) + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  get('import').onclick = () => {
    if (portal) return
    picker.value = ''
    picker.click()
  }
  picker.onchange = async () => {
    if (portal) return
    pending = null
    confirm.hidden = true
    const file = picker.files?.[0]
    if (!file) return
    try {
      if (file.size > fileLimit) throw Error('Oversized save')
      const entry = decode(await file.text(), (data) => Profile.restore(data, layout()))
      if (!dialog.open || journal.status === 'conflict') return
      pending = entry.value
      temporary = journal.status === 'unavailable' || journal.status === 'temporary'
      display()
      message(
        () =>
          tr('Копия от ', 'Backup from ') +
          clock(entry.savedAt) +
          '\n' +
          describe(entry.value) +
          '\n' +
          (temporary
            ? tr(
                'Заменить текущую игру до закрытия страницы? Скачайте копию перед выходом.',
                'Use this backup until you close the page? Download a copy before you leave.',
              )
            : tr('Заменить текущую игру этой копией?', 'Replace your current game with this backup?')),
      )
      confirm.hidden = false
    } catch {
      message(() =>
        tr(
          'Копия повреждена или несовместима. Текущая игра сохранена без изменений.',
          'This backup is damaged or incompatible. Your current game is unchanged.',
        ),
      )
    }
  }
  confirm.onclick = () => {
    if (!pending || journal.status === 'conflict') return
    if (temporary && !journal.useTemporaryProfile()) return
    if (!temporary && !journal.save(pending.snapshot(), true)) {
      display()
      message(() =>
        journal.status === 'unavailable'
          ? tr(
              'Не удалось записать копию. Текущая игра осталась без изменений. Выберите файл повторно для временной игры.',
              'Could not save this backup. Your current game is unchanged. Select the file again to play without autosave.',
            )
          : tr(
              'Не удалось записать копию. Текущая игра осталась без изменений.',
              'Could not save this backup. Your current game is unchanged.',
            ),
      )
      confirm.hidden = true
      return
    }
    const incoming = pending
    pending = null
    if (!onPause) incoming.game.paused = true
    lastCheckpoint = incoming.game.time
    replace(incoming)
    if (onPause) pause(true)
    display()
    dialog.close()
    notify(
      temporary
        ? tr(
            'Игра из файла · скачайте копию перед выходом',
            'Playing from a file · download a copy before leaving',
          )
        : tr('Прогресс восстановлен', 'Progress restored'),
    )
  }
  window.addEventListener('storage', (e) => {
    if (e.key === null || slots.some((k) => k === e.key)) sync()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) checkpoint(true)
    else sync()
    pause(document.hidden)
  })
  window.addEventListener('pagehide', () => {
    checkpoint(true)
    pause(true)
  })
  window.addEventListener('pageshow', () => {
    sync()
    pause(document.hidden)
  })
  relabel()
  if (journal.status === 'recovered') notify(tr('Загружена резервная копия', 'Backup restored'))
  else if (journal.status !== 'ok') show()
  else if (preview && !gardenDemo && !nurseryDemo)
    notify(tr('Демо · основное сохранение не изменится', 'Demo · your main save stays safe'))
  return { checkpoint, paused: () => dialog.open, relabel }
}
