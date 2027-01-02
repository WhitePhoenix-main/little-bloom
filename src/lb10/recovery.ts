import { language, tr } from '../i18n'
import { bloomSlots, encodeBloom, fileLimit, oversized, type Journal } from '../journal'
import { prepareBackup, type Backup } from './backup'
import { campaign } from './catalog'
import { fresh, type Bloom } from './profile'
import { importProfile, legacyLimit, LegacySizeError } from './storage'
import { btn, cash, icon, img, panel, shopRoom, sun, type Frame, type UI } from './ui'
import './recovery.css'

type State = Journal['status']
type Options = { files: boolean; onProfile: () => void; anotherWriter: () => boolean }
type Pending = { value: Bloom; kind: 'import' | 'restart'; temporary: boolean }
type Part = 'full' | 'current'
function backupInfo(copy: Backup) {
  const limit = fileLimit / 1024
  const note = copy.tooLarge
    ? tr(
        `Полный файл больше ${limit} КиБ. Загрузить его в игру нельзя.`,
        `The full file exceeds ${limit} KiB. The game cannot load it.`,
      )
    : tr(
        `Старый архив занимает больше ${legacyLimit / 1024} КиБ. Лимит загрузки — ${limit} КиБ.`,
        `The old archive exceeds ${legacyLimit / 1024} KiB. The import limit is ${limit} KiB.`,
      )
  return copy.current
    ? note +
        tr(' «Без архива» сохраняет весь прогресс текущей игры.', ' “Game only” keeps all current progress.')
    : note
}
const readOnly = (state: State) => state === 'conflict' || state === 'newer'
const guarded = (state: State) => readOnly(state) || state === 'corrupt'
// A failed repair can leave a placeholder profile in memory. Never present
// that placeholder as the player's previous game or offer it for export.
const hasCopy = (journal: Journal) =>
  journal.unconfirmed !== 'repair' &&
  (!!journal.savedAt || (journal.status !== 'corrupt' && journal.status !== 'newer'))
const title = (state: State, unconfirmed: Journal['unconfirmed']) => {
  if (unconfirmed) return tr('Запись не подтверждена', 'Save not confirmed')
  switch (state) {
    case 'conflict':
      return tr('Другая вкладка', 'Another tab')
    case 'corrupt':
      return tr('Восстановление', 'Recovery')
    case 'newer':
      return tr('Новая версия', 'Newer version')
    default:
      return tr('Сохранение', 'Save game')
  }
}
function description(state: State, files: boolean, stamp: number, unconfirmed: Journal['unconfirmed']) {
  if (unconfirmed)
    return files && unconfirmed === 'save'
      ? tr(
          'Не удалось проверить запись. Игра на паузе. Скачайте копию этой вкладки, затем обновите страницу.',
          'Could not verify the save. The game is paused. Download this tab’s copy, then reload.',
        )
      : tr(
          'Не удалось проверить запись. Игра на паузе. Обновите страницу, чтобы проверить сохранение.',
          'Could not verify the save. The game is paused. Reload to check your progress.',
        )
  switch (state) {
    case 'ok': {
      if (!stamp) return tr('Игра сохранится на этом устройстве.', 'The game will save on this device.')
      const date = new Intl.DateTimeFormat(language() === 'ru' ? 'ru-RU' : 'en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(stamp)
      return tr('Сохранено на этом устройстве · ', 'Saved on this device · ') + date
    }
    case 'recovered':
      return tr(
        'Одна запись повреждена. Открыта последняя исправная копия.',
        'One save was damaged. The last working copy is open.',
      )
    case 'corrupt':
      return files
        ? tr(
            'Не удалось прочитать сохранение. Загрузите копию или подтвердите начало новой игры.',
            'Could not read the save. Load a backup or confirm a new game.',
          )
        : tr(
            'Не удалось прочитать сохранение. Попробуйте обновить страницу или начните новую игру.',
            'Could not read the save. Try reloading or start a new game.',
          )
    case 'newer':
      return tr(
        'Эта запись из более новой версии игры. Обновите игру, чтобы продолжить. Данные не изменены.',
        'This save needs a newer game version. Update the game to continue. Your data is unchanged.',
      )
    case 'conflict':
      return files
        ? tr(
            'Прогресс изменился в другой вкладке. Здесь игра на паузе. Скачайте эту копию перед обновлением.',
            'Another tab changed the save. This tab is paused. Download this copy before reloading.',
          )
        : tr(
            'Прогресс изменился в другой вкладке. Обновите страницу, чтобы продолжить с новой записи.',
            'Another tab changed the save. Reload to continue from the latest save.',
          )
    case 'temporary':
      return files
        ? tr(
            'Автосохранение отключено. Скачайте копию перед выходом.',
            'Autosave is off. Download a copy before leaving.',
          )
        : tr(
            'Автосохранение отключено. При закрытии вкладки прогресс будет потерян.',
            'Autosave is off. Closing this tab will erase your progress.',
          )
    case 'unavailable':
      return files
        ? tr(
            'Браузер не смог сохранить игру. Скачайте копию перед закрытием вкладки.',
            'The browser could not save the game. Download a copy before closing this tab.',
          )
        : tr(
            'Браузер не смог сохранить игру. При закрытии вкладки прогресс может потеряться.',
            'The browser could not save the game. Closing this tab may erase your progress.',
          )
  }
}
function summary(p: Bloom, label: string) {
  const run = p.run
  const active = run
    ? run.plan.free
      ? tr('Свободный день', 'Free day')
      : tr('Уровень ', 'Level ') + run.plan.level + tr(' · смена ', ' · shift ') + (run.plan.part + 1)
    : p.display.draft
      ? tr('Черновик букета', 'Bouquet draft')
      : p.payout
        ? tr('Итоги смены', 'Shift results')
        : ''
  return `<div class="tile save-card">
    ${img(run ? 'orders' : p.display.draft ? 'bouquet' : 'album')}
    <div><h2>${label}</h2><p>${tr('Пройдено ', 'Cleared ')}${p.cleared}/${campaign.length}${active ? ' · ' + active : ''}</p></div>
    <div class="save-wallet">${cash(p.coins)}${sun(p.sun)}</div>
  </div>`
}
function question(pending: Pending) {
  if (pending.temporary && pending.kind === 'restart')
    return tr(
      'Начать новую игру только в этой вкладке? Автосохранение будет отключено.',
      'Start a new game in this tab only? Autosave will be off.',
    )
  if (pending.kind === 'restart')
    return tr(
      'Заменить повреждённую запись новой игрой? Вернуть прежний прогресс из этой записи уже не получится.',
      'Replace the damaged save with a new game? Progress from that save cannot be restored.',
    )
  return pending.temporary
    ? tr(
        'Открыть файл только в этой вкладке? Автосохранение будет отключено.',
        'Open this file in this tab only? Autosave will be off.',
      )
    : tr('Заменить текущую игру этой копией?', 'Replace your current game with this backup?')
}

// This is an independent screen. A save conflict can occur after an action
// deleted the previous scene's run, draft or payout but before navigation.
export function installRecovery(ui: UI, options: Options) {
  const files = options.files && !document.documentElement.dataset.portal
  const journal = ui.journal
  const placeholder = hasCopy(journal) ? undefined : ui.p
  const canDownload = () => ui.p !== placeholder && hasCopy(journal)
  let pending: Pending | undefined
  let choice: { copy: Backup; sent: Set<Part> } | undefined
  let message = ''
  let reading = false
  let generation = 0
  let frame: Frame | undefined
  let rendered: State | undefined
  const visible = () => ui.top?.page === 'recovery'
  function clear() {
    pending = undefined
    choice = undefined
    message = ''
    reading = false
    generation++
  }
  function show() {
    clear()
    if (guarded(journal.status)) ui.protected = true
    if (visible()) ui.draw()
    else ui.open('recovery')
  }
  function check() {
    if (journal.status === 'temporary') return false
    const conflict = journal.changed()
    if (conflict && (!visible() || rendered !== 'conflict' || pending || reading)) show()
    return conflict
  }
  function start() {
    if (journal.status !== 'ok') show()
  }
  function dismiss() {
    if (!visible()) return
    const cancel = !!pending || !!choice || reading
    clear()
    if (cancel || guarded(journal.status)) {
      ui.draw()
      return
    }
    if (ui.stack.length > 1) {
      ui.stack.pop()
      ui.draw(false)
    } else options.onProfile()
  }

  function render(now: Frame) {
    if (frame !== now) {
      frame = now
      clear()
    }
    const state = journal.status
    rendered = state
    if (guarded(state)) ui.protected = true
    const protectedFile = readOnly(state)
    const available = canDownload()
    const canExport = files && available
    const copy =
      state === 'conflict' ? tr('В этой вкладке', 'In this tab') : tr('Текущая игра', 'Current game')
    const summaryNow = available ? summary(ui.p, copy) : ''
    const status =
      state === 'conflict' && !journal.unconfirmed && options.anotherWriter()
        ? tr(
            'Здесь игра на паузе. Проверьте другие вкладки и обновите страницу, чтобы продолжить с последней записи.',
            'This tab is paused. Check your other tabs and reload to continue from the latest save.',
          )
        : description(state, files, journal.savedAt, journal.unconfirmed)
    const actions: string[] = []
    const cancel = btn('save-cancel', tr('Отмена', 'Cancel'), '', 'pill teal')
    if (choice) {
      actions.push(
        btn('save-cancel', tr('Назад', 'Back'), '', 'pill teal'),
        btn(
          'save-full',
          tr('Полный файл', 'Full file'),
          generation,
          'pill teal',
          tr('Скачать полный файл', 'Download the full file'),
          choice.sent.has('full'),
        ),
      )
      if (choice.copy.current)
        actions.push(
          btn(
            'save-current',
            tr('Без архива', 'Game only'),
            generation,
            'pill lime',
            tr('Скачать игру без архива', 'Download current game only'),
            choice.sent.has('current'),
          ),
        )
    } else if (pending) {
      const afterFailure = state === 'corrupt' && pending.temporary
      const confirm = pending.temporary
        ? tr('Играть без записи', 'Play without saving')
        : pending.kind === 'restart'
          ? tr('Начать заново', 'Start over')
          : tr('Заменить прогресс', 'Replace progress')
      // Avoid placing a new consent action under the failed confirmation.
      if (afterFailure) actions.push(btn('save-temporary', confirm, '', 'pill amber'), cancel)
      else actions.push(cancel, btn('save-confirm', confirm, '', 'pill amber'))
    } else if (reading) actions.push(cancel)
    else {
      if (canExport) actions.push(btn('save-export', tr('Скачать копию', 'Download backup'), '', 'pill teal'))
      if (files && !protectedFile)
        actions.push(btn('save-import', tr('Загрузить файл', 'Load file'), '', 'pill teal'))
      if (protectedFile || state === 'corrupt')
        actions.push(btn('save-reload', tr('Обновить', 'Reload'), '', 'pill lime'))
      if (state === 'corrupt') actions.push(btn('save-reset', tr('Новая игра', 'New game'), '', 'pill amber'))
      else if (!protectedFile && state !== 'temporary')
        actions.push(btn('save-now', icon('check') + tr('Сохранить', 'Save now'), '', 'pill lime'))
    }
    const body = `
      <p id="save-state" class="save-state" data-save-state="${state}" role="status">${choice ? backupInfo(choice.copy) : reading ? tr('Читаем файл…', 'Reading file…') : pending ? question(pending) : status}</p>
      ${summaryNow}
      ${pending?.kind === 'import' ? summary(pending.value, tr('Из файла', 'From file')) : ''}
      ${message ? `<p class="save-message" role="alert">${message}</p>` : ''}
      <div class="choices">${actions.join('')}</div>
      ${files && !protectedFile && !choice ? '<input type="file" accept=".json,application/json" hidden>' : ''}
    `
    return (
      shopRoom +
      '<div class="save-shade"></div>' +
      panel(
        choice ? tr('Скачать копию', 'Download backup') : title(state, journal.unconfirmed),
        body,
        choice ? 'save-panel save-backup' : 'save-panel',
        guarded(state) || choice ? '' : 'save-dismiss',
      )
    )
  }

  function save() {
    if (
      !visible() ||
      choice ||
      pending ||
      reading ||
      guarded(journal.status) ||
      journal.status === 'temporary' ||
      check()
    )
      return
    const saved = journal.save(ui.p)
    if (guarded(journal.status)) return show()
    message = saved ? tr('Игра сохранена.', 'Game saved.') : ''
    ui.draw()
  }
  function send(text: string, part?: Part) {
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      window.setTimeout(() => URL.revokeObjectURL(url), 2000)
      const link = document.createElement('a')
      link.href = url
      const date = new Date().toISOString().slice(0, 10)
      link.download = 'Little-Bloom-' + (part ? part + '-' : '') + date + '.json'
      link.click()
      if (!part && message) {
        message = ''
        ui.draw()
      }
    } catch {
      if (part) choice?.sent.delete(part)
      message = tr('Не удалось скачать файл. Попробуйте ещё раз.', 'Could not download the file. Try again.')
      if (!part) ui.draw()
    }
  }
  const exportAllowed = () => files && visible() && !pending && !reading && canDownload()
  function download() {
    if (!exportAllowed() || choice) return
    const copy = prepareBackup(ui.p)
    if (!copy.tooLarge && !copy.current) return send(copy.full)
    clear()
    choice = { copy, sent: new Set() }
    ui.draw()
  }
  function select(part: Part, id: string) {
    if (!exportAllowed() || id !== String(generation) || !choice || choice.sent.has(part)) return
    const text = choice.copy[part]
    if (!text) return
    message = ''
    choice.sent.add(part)
    send(text, part)
    ui.draw()
  }
  async function load(file: File) {
    if (!files || !visible() || choice || readOnly(journal.status) || check()) return
    clear()
    const ticket = generation
    const current = ui.top
    reading = true
    ui.draw()
    const active = () => ticket === generation && ui.top === current && !readOnly(journal.status)
    try {
      if (!file.size || file.size > fileLimit) throw Error('Invalid size')
      const data = await file.text()
      if (!active() || check()) return
      const value = importProfile(data)
      if (oversized(encodeBloom(value))) throw Error('Converted save exceeds limit')
      const temporary = journal.status === 'temporary' || journal.status === 'unavailable'
      pending = { value, temporary, kind: 'import' }
    } catch (error) {
      if (!active()) return
      if (file.size > fileLimit)
        message = tr(
          `Файл больше ${fileLimit / 1024} КиБ. Выбери копию меньшего размера. Игра осталась без изменений.`,
          `File larger than ${fileLimit / 1024} KiB. Choose a smaller backup. Your game is unchanged.`,
        )
      else if (error instanceof LegacySizeError)
        message = tr(
          `Для новых смен нужно место. Лимит старых данных — ${legacyLimit / 1024} КиБ. Игра осталась без изменений.`,
          `New shifts need space. Older save data can take up to ${legacyLimit / 1024} KiB. Your game is unchanged.`,
        )
      else
        message = tr(
          'Файл повреждён или несовместим. Игра осталась без изменений.',
          'This file is damaged or incompatible. Your game is unchanged.',
        )
    }
    reading = false
    ui.draw()
  }
  function confirm(afterFailure: boolean) {
    if (!visible() || !pending || readOnly(journal.status) || check()) return
    const copy = pending
    if (afterFailure !== (copy.temporary && journal.status === 'corrupt')) return
    if (copy.kind === 'restart' && journal.status !== 'corrupt') return
    clear()
    const stored = copy.temporary
      ? journal.useTemporaryProfile(afterFailure)
      : journal.save(copy.value, journal.status === 'corrupt')
    if (!stored) {
      if (readOnly(journal.status)) return show()
      if (journal.status === 'corrupt' && !copy.temporary) {
        pending = { ...copy, temporary: true }
        message = tr('Браузер не смог сохранить игру.', 'The browser could not save the game.')
        ui.draw()
        return
      }
      message =
        journal.status === 'unavailable'
          ? tr(
              'Не удалось заменить игру. Выберите файл ещё раз, чтобы играть без записи.',
              'Could not replace the game. Select the file again to play without saving.',
            )
          : tr(
              'Не удалось заменить игру. Текущий прогресс сохранён.',
              'The game could not be replaced. Current progress is unchanged.',
            )
      ui.draw()
      return
    }
    ui.p = copy.value
    ui.protected = false
    options.onProfile()
    ui.notify(
      copy.temporary ? tr('Игра без автосохранения', 'Autosave is off') : tr('Игра загружена', 'Game loaded'),
    )
  }

  ui.views.recovery = {
    label: () =>
      choice ? tr('Скачать копию', 'Download backup') : title(journal.status, journal.unconfirmed),
    html: render,
    back: dismiss,
    mounted(host) {
      host.setAttribute('role', 'dialog')
      host.setAttribute('aria-modal', 'true')
      host.setAttribute('aria-describedby', 'save-state')
      const picker = host.querySelector<HTMLInputElement>('input[type=file]')
      if (picker)
        picker.onchange = () => {
          const file = picker.files?.[0]
          if (file && picker.isConnected) void load(file)
        }
    },
  }
  ui.actions.saves = () => {
    if (!check()) show()
  }
  ui.actions['save-dismiss'] = ui.actions['save-cancel'] = dismiss
  ui.actions['save-reload'] = () => {
    if (visible() && !choice && guarded(journal.status)) location.reload()
  }
  ui.actions['save-now'] = save
  ui.actions['save-export'] = download
  ui.actions['save-full'] = (id) => select('full', id)
  ui.actions['save-current'] = (id) => select('current', id)
  ui.actions['save-import'] = () => {
    if (!files || !visible() || choice || pending || reading || readOnly(journal.status) || check()) return
    const picker = ui.screen.querySelector<HTMLInputElement>('input[type=file]')
    if (picker) {
      picker.value = ''
      picker.click()
    }
  }
  ui.actions['save-reset'] = () => {
    if (!visible() || choice || journal.status !== 'corrupt' || check()) return
    clear()
    pending = { kind: 'restart', value: fresh(), temporary: false }
    ui.draw()
  }
  ui.actions['save-confirm'] = () => confirm(false)
  ui.actions['save-temporary'] = () => confirm(true)

  if (guarded(journal.status)) ui.protected = true
  window.addEventListener('storage', (e) => {
    if (e.key === null || bloomSlots.some((k) => k === e.key)) check()
  })
  window.addEventListener('focus', check)
  window.addEventListener('pageshow', check)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check()
  })
  return { start, check, show }
}
