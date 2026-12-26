import { Journal, slots, encode, decode, fileLimit } from './journal'
import { Profile } from './profile'
import type { Layout } from './sim'
import { claimIdle } from './idle'
import { tr } from './i18n'
import { shopName, levelCount, shopCount, Outlet } from './campaign'
import { Lake } from './lake'
import { branches } from './florist-tools'
import { place, wrap, tie, useTool } from './free-trays'
import './save.css'

// A development-only visit for reviewing the new location without opening or
// overwriting the player's local profile. Production never enters this branch.
const demo = import.meta.env.DEV ? new URLSearchParams(location.search).get('preview') : null
const destination = demo
  ? ['lake', 'garden', 'nursery', 'terraces', 'mail', 'craft', 'park', 'festival'].indexOf(demo) + 1
  : 0
const preview = destination > 0 || demo === 'forest' || demo === 'welcome'
const equipped = preview && new URLSearchParams(location.search).has('tools')
const savePrefix = demo + (equipped ? ':tools' : '') + ':'

function firstCrossing(layout: Layout) {
  const profile = new Profile(layout)
  const g = profile.forest
  if (!destination && !equipped) return profile
  // Build real, restorable saves for deeper previews by filling regular orders.
  while (profile.location < destination || (equipped && !destination && !profile.unlocked(1))) {
    const { game, shift } = profile
    for (let second = 0; second < 9000 && !profile.unlocked(profile.location + 1); second++) {
      if (shift.visit) {
        shift.visit.open = true
        shift.decide(game, false)
        continue
      }
      if (shift.blocked) throw Error('Preview missed a target')
      if (shift.done) shift.next(game, true)
      if (shift.preparing) {
        for (let i = 0; i < 120 && shift.preparation(game).some((row) => row.missing); i++)
          profile.tick(1, false)
        shift.start(game)
      }
      game.beds.forEach((_, i) => game.plant(i))
      profile.tick(1)
      const [ticket] = shift.state.tickets
      if (!ticket || ticket.need.some((n, i) => n > shift.available(game, i))) continue
      const [tray] = shift.state.trays
      ticket.need.forEach((n, i) => {
        for (let stem = 0; stem < n; stem++) place(profile, tray, i)
      })
      wrap(profile, tray, ticket.design.paper)
      profile.tick(tray.wrapping)
      tie(profile, tray, ticket.design.ribbon)
      if (ticket.design.charm) useTool(profile, tray, ticket.design.charm)
      if (!shift.give(game, tray, ticket, profile.tipBoost)) throw Error('Preview handoff failed')
    }
    if (!destination) {
      if (!profile.unlocked(1)) throw Error('Forest preview blocked')
      profile.shift.next(g, true)
      g.buy('speed')
      g.buy('hire')
      g.buy('auto')
      break
    }
    if (!profile.go(profile.location + 1, layout, profile.location + 1 === destination))
      throw Error('Preview blocked')
  }
  if (destination === 1) profile.game.tick(24)
  // Earn the demo equipment by ordinary harvests before seating the first guests.
  if (equipped) {
    const { game } = profile
    for (let second = 0; second < 1800; second++) {
      if (game instanceof Outlet) {
        game.spec.equipment.forEach((_, i) => game.equip(i))
        if (game.installed.every(Boolean)) break
      } else if (game instanceof Lake) {
        for (const key of branches) if (!game.levels[key]) game.improve(key)
        if (branches.every((key) => game.levels[key])) break
      } else break
      game.beds.forEach((_, i) => game.plant(i))
      game.tick(1)
    }
    const { shift } = profile
    shift.prepare()
    for (let i = 0; i < 60; i++) {
      profile.tick(1)
      if (shift.preparation(game).every((row) => !row.missing)) break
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
    storage && (destination > 1 || equipped || demo === 'forest' || demo === 'welcome')
      ? {
          getItem: (key) => storage!.getItem(savePrefix + key),
          setItem: (key, text) => storage!.setItem(savePrefix + key, text),
        }
      : storage,
  )
  const loaded = journal.load((value) => Profile.restore(value, layout))
  const profile = loaded ?? (preview && demo !== 'welcome' ? firstCrossing(layout) : new Profile(layout))
  profile.shift.prepare()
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
  const describe = (profile: Profile) => {
    const progress = Array.from({ length: shopCount }, (_, i) => i).filter((i) => profile.unlocked(i))
    const i = profile.location
    return [
      shopName(i) + ' · ' + coins(profile.game.coins),
      tr('Открыто лавок', 'Shops open') +
        ' ' +
        progress.length +
        '/' +
        shopCount +
        ' · ' +
        tr('Уровни', 'Levels') +
        ' ' +
        profile.cleared(i) +
        '/' +
        levelCount(i) +
        ' · ★ ' +
        profile.stars(i),
      ...(i === 0 ? [] : [shopName(0) + ' · ' + coins(profile.forest.coins)]),
      ...(profile.lake && i !== 1 ? [shopName(1) + ' · ' + coins(profile.lake.coins)] : []),
    ].join('\n')
  }
  let feedback = () => ''
  function message(render: () => string) {
    feedback = render
    result.textContent = feedback()
  }
  function relabel() {
    if (preview) document.title = tr('Демо · ', 'Demo · ') + shopName(current().location)
    get('vault-title').textContent = preview ? tr('Демоверсия', 'Demo') : tr('Сохранение', 'Save Game')
    get('dismiss').setAttribute('aria-label', tr('Закрыть', 'Close'))
    get('wallet').setAttribute('aria-label', tr('Монеты и сохранение', 'Coins and saved game'))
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
    const profile = current()
    const rest = tr(
      'Пока вас нет, сады выращивают цветы до заполнения корзин. Заказы и чаевые подождут.',
      'Gardens refill your baskets while you are away. Orders and tips wait for you.',
    )
    get('save-summary').textContent = describe(profile) + (warn ? '' : '\n' + rest)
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
  // visibilitychange and pagehide often arrive together. Keep the first
  // departure timestamp and consume it once, even on a back/forward restore.
  let away = true
  function checkpoint(force = false) {
    if (away || journal.status === 'temporary') return
    const game = current().game
    if (!force && game.time - lastCheckpoint < 2) return
    if (!force && !game.crops && !game.beds.some((b) => b.phase !== 'empty')) return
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
  function suspend() {
    checkpoint(true)
    away = true
    pause(true)
  }
  function resume() {
    if (!document.hidden && away) {
      away = false
      const amount = claimIdle(current(), journal)
      if (amount) notify(tr('Сады пополнили запас цветов · +', 'Flowers harvested while away · +') + amount)
      if (journal.status === 'unavailable') display()
    }
    sync()
    pause(document.hidden)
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
  document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : resume()))
  window.addEventListener('pagehide', suspend)
  window.addEventListener('pageshow', resume)
  resume()
  relabel()
  if (journal.status === 'recovered') notify(tr('Загружена резервная копия', 'Backup restored'))
  else if (journal.status !== 'ok') show()
  else if (preview && demo !== 'welcome')
    notify(tr('Демо · основное сохранение не изменится', 'Demo · your main save stays safe'))
  return { checkpoint, paused: () => dialog.open, relabel }
}
