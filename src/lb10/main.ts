import '@fontsource/nunito/cyrillic-900.css'
import '@fontsource/nunito/latin-900.css'
import './theme.css'
import './studio.css'
import { soundscape } from '../audio'
import { platform } from '../platform'
import { loadingScreen } from '../loading'
import { language, setLanguage, tr, type Language } from '../i18n'
import { preferences, settingsKey } from './preferences'
import { UI, btn, panel, img } from './ui'
import { installWorld } from './world'
import { prepareLandscape } from './art/landscape'
import Terrain from './art/terrain.worker?worker&inline'
import { installEstateGarden } from './estateGarden'
import { installParties } from './chapterParty'
import { installPeople } from './peopleView'
import { installMail } from './mailView'
import { openBloom } from './storage'
import { installStudio } from './studio'
import { installGreenhouse } from './greenhouse'
import { installShifts } from './shifts'
import { installRecovery } from './recovery'
import { acquireWriter } from './profileWriter'
import { installPreparation, preparationOptions } from './preparation'
import { installBoosterUI } from './boosterView'
import { installFree } from './freeView'
import { installPavilion } from './pavilionView'
import { installStock } from './stockView'
import { installDecor } from './pavilionDecor'
import { createAds } from './ads'
import { adScreen, installVideo, videoButton } from './video'
import { mockAds, mockResults, portalDriver } from './adsPlatform'
import { planFor, nextPart, defaultFinale } from './plan'
import { lastPartId } from './finale'
import { friendBonuses } from './friends'
import { visitFor } from './requests'
import { campaign, cap, config, kind } from './catalog'
import { draftRequests } from './bouquet'
import { shopReady } from './shop'

// Acknowledge the inline check before the first await. Both the script and
// the actual game theme must be present before opening any save slots.
const root = document.documentElement
if (
  root.hasAttribute('data-launch-pending') &&
  getComputedStyle(root).getPropertyValue('--lb-theme').trim() === '1'
) {
  root.removeAttribute('data-launch-pending')
  await play()
}

async function play() {
  const url = new URLSearchParams(location.search)
  const qa = import.meta.env.DEV && url.has('qa')
  const fixture = qa && url.get('fixture')
  const loading = loadingScreen(qa)
  const audio = soundscape()
  const portal = platform({ legacyAds: false })
  const portrait = matchMedia('(orientation: portrait)')
  const rotate = document.querySelector<HTMLDialogElement>('#rotate')!
  rotate.oncancel = (e) => e.preventDefault()
  loading.progress('module')
  await portal.initialized
  const settings = preferences()
  const prefs = settings.values
  let storage: Storage | null = null
  try {
    storage = fixture ? sessionStorage : localStorage
  } catch {
    /* Restricted storage is handled by the save menu. */
  }
  const lang = qa ? url.get('lang') : undefined
  const browserLanguage = (): Language => (portal.language().toLowerCase().startsWith('ru') ? 'ru' : 'en')
  function showLanguage(value: Language) {
    setLanguage(value)
    document.documentElement.lang = value
    document.title = tr('Little Bloom · Цветочная лавка', 'Little Bloom · Flower Shop')
    loading.language()
  }
  showLanguage(lang === 'en' || lang === 'ru' ? lang : (prefs.language ?? browserLanguage()))
  audio.set(prefs.music !== false, prefs.effects !== false)
  async function claimWriter() {
    const cancel = new AbortController()
    const abort = () => cancel.abort()
    const hide = () => {
      if (document.hidden) abort()
    }
    window.addEventListener('pagehide', abort)
    document.addEventListener('visibilitychange', hide)
    try {
      return await acquireWriter(config.runtime.writerWaitMs, undefined, cancel.signal)
    } finally {
      window.removeEventListener('pagehide', abort)
      document.removeEventListener('visibilitychange', hide)
    }
  }
  let writer = storage && !fixture ? await claimWriter() : undefined
  let leaving = false
  let navigation = 0
  const pendingSignals: Array<(valid: boolean) => void> = []
  const { journal, profile } = openBloom(
    storage && writer
      ? {
          getItem: storage.getItem.bind(storage),
          setItem(key, value) {
            if (!writer?.writable) throw Error('This page has no write access')
            storage!.setItem(key, value)
          },
        }
      : storage,
  )
  const ui = new UI(profile, journal)
  ui.play = audio.play
  loading.progress('profile')
  installStudio(ui)
  const manual = qa && url.get('clock') === 'manual'
  const mockMode = import.meta.env.DEV && qa ? mockResults.find((m) => m === url.get('ads')) : undefined
  const mock = import.meta.env.DEV && mockMode ? mockAds(mockMode) : undefined
  const adOverlay = import.meta.env.DEV && mock ? adScreen() : undefined
  const ads = createAds({
    profile: () => ui.p,
    save: () => ui.save(),
    deliver: (process) => {
      if (leaving) pendingSignals.push(process)
      else process(!ui.protected)
    },
    driver: mock ?? portalDriver(portal),
    blocked: () =>
      ui.locked ||
      ui.protected ||
      portrait.matches ||
      portal.paused() ||
      !['ok', 'recovered'].includes(ui.journal.status),
    busy: (active) => {
      ui.busy = active
      adOverlay?.(active)
      sync()
      if (!active) writer?.retry()
    },
  })
  const controller = installShifts(ui, manual, ads)
  installGreenhouse(ui, ads)
  installVideo(ui, ads)
  installBoosterUI(ui, ads)
  installPreparation(ui)
  ui.actions.launch = (id) => {
    const [level, part = nextPart(ui.p, level)] = id.split('.').map(Number)
    if (!campaign[level - 1]?.shifts[part] || level > cap(ui.p.cleared)) return
    const plan = planFor(ui.p, level, part, {
      ...friendBonuses(ui.p),
      ...preparationOptions(ui, id),
      specialVisit: visitFor(ui.p, level, part),
    })
    if (!controller.start(plan)) ui.notify(tr('Смена пока недоступна', 'Shift unavailable'))
  }
  ui.actions.finale = () => {
    if (ui.p.cleared < campaign.length - 1) return
    const d = ui.p.display
    if (d.draft && d.draft.from !== 'finale') {
      ui.notify(tr('Сначала завершите букет на витрине', 'Finish your showcase draft first'))
      return
    }
    if (!d.draft) {
      const value = ui.p.finale ? structuredClone(ui.p.finale) : defaultFinale(ui.p)
      d.draft = { value, from: 'finale', selected: kind(value.main) }
      if (!ui.save() && ui.protected) return
    }
    ui.act('resume-editor')
  }
  const world = installWorld(ui)
  installFree(ui, controller.start)
  installPavilion(ui)
  installStock(ui)
  installDecor(ui)
  installParties(ui)
  ui.actions.returnFinale = () => {
    if (ui.stack.some((f) => f.page === 'prepare' && f.id === lastPartId)) ui.until('prepare')
    else {
      ui.open('world', '', '', 'root')
      ui.act('prepare', lastPartId)
    }
  }
  installPeople(ui)
  installMail(ui)
  const settingsLabel = () => tr('Настройки', 'Settings')
  const prefLine = (on: boolean, action: string, label: string) => {
    const state = on ? tr('Вкл.', 'On') : tr('Выкл.', 'Off')
    const button = btn(action, state, '', 'pill ' + (on ? 'lime' : 'teal'), label + ' · ' + state, false, on)
    return '<div class="line"><span>' + label + '</span>' + button + '</div>'
  }
  ui.views.settings = {
    modal: true,
    label: settingsLabel,
    html: () =>
      panel(
        settingsLabel(),
        '<div class="line"><span>' +
          tr('Язык', 'Language') +
          '</span>' +
          btn('language', tr('Русский', 'English'), '', 'pill teal') +
          '</div>' +
          prefLine(prefs.music !== false, 'music', tr('Музыка', 'Music')) +
          prefLine(prefs.effects !== false, 'effects', tr('Звуки', 'Effects')) +
          '<div class="choices">' +
          btn('saves', img('album') + tr('Сохранение', 'Save game'), '', 'pill teal') +
          btn('back', tr('Готово', 'Done'), '', 'pill lime') +
          '</div>',
        'small settings-panel',
      ),
  }
  function refreshSettings() {
    const previous = prefs.language
    if (!settings.refresh()) return
    const translate = previous !== prefs.language && lang !== 'en' && lang !== 'ru'
    if (translate) showLanguage(prefs.language ?? browserLanguage())
    audio.set(prefs.music !== false, prefs.effects !== false)
    if (ui.top && (translate || ui.top.page === 'settings')) ui.draw()
  }
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key === settingsKey) refreshSettings()
  })
  window.addEventListener('focus', refreshSettings)
  window.addEventListener('pageshow', refreshSettings)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshSettings()
  })
  ui.actions.settings = () => ui.open('settings')
  for (const key of ['language', 'music', 'effects'] as const) {
    ui.actions[key] = () => {
      settings.change(key, language())
      if (key === 'language' || (prefs.language && !lang)) showLanguage(prefs.language ?? browserLanguage())
      audio.set(prefs.music !== false, prefs.effects !== false)
      ui.draw()
    }
  }
  installEstateGarden(ui, () => videoButton(ui, ads, { place: 'fountain' }))
  function routeProfile() {
    world.reset()
    if (ui.p.run || ui.p.payout) ui.open(ui.p.run ? 'counter' : 'result', '', '', 'root')
    else if (fixture === 'studio') ui.open('display', '', '', 'root')
    else if (ui.protected) ui.open('recovery', '', '', 'root')
    else world.home()
  }
  const recovery = installRecovery(ui, {
    files: !document.documentElement.dataset.portal,
    onProfile: () => {
      if (journal.status === 'temporary') writer?.close()
      routeProfile()
    },
    anotherWriter: () => !!writer && !writer.writable,
  })
  function followWriter() {
    if (!writer) return
    const turn = writer
    function stopWriting() {
      if (journal.status === 'temporary' || journal.status === 'newer') return
      if (turn.writable && !ui.protected && (ui.p.run || journal.status === 'unavailable')) {
        if (!ui.save() && !ui.protected) {
          recovery.show()
          return false
        }
      }
      // Close only after the synchronous checkpoint, before the next page can
      // open its own pair. A queued file dialog can no longer confirm an import.
      turn.close()
      journal.status = 'conflict'
      recovery.show()
    }
    if (!turn.writable) stopWriting()
    else turn.onRequest(stopWriting, () => !ui.busy)
  }
  if (import.meta.env.DEV && fixture) {
    const { studioFixture, connectPreview, through, counterFixture, completeAlbum } =
      await import('./fixtures')
    if (!journal.savedAt) {
      if (fixture === 'studio' || fixture === 'orders') ui.p = studioFixture()
      if (fixture.startsWith('level-')) ui.p = through(Number(fixture.slice(6)))
      if (fixture === 'album') ui.p = completeAlbum()
      if (fixture === 'orders') controller.start(counterFixture(ui.p))
    }
    if (fixture === 'studio') connectPreview(ui, controller.start)
  }
  const opening = document.createElement('div')
  opening.id = 'opening-shop'
  opening.setAttribute('role', 'status')
  opening.hidden = true
  document.body.append(opening)
  let prepared = false,
    requestedFor = -1,
    shopGate: Promise<void> | undefined
  function prepareArt() {
    const current = ui.p.run?.attempt
    if (
      current === undefined ||
      prepared ||
      current === requestedFor ||
      !ui.stack.some((f) => f.page === 'counter')
    )
      return
    requestedFor = current
    opening.innerHTML = img('bouquet') + '<b>' + tr('Открываем лавку…', 'Opening the shop…') + '</b>'
    opening.hidden = false
    shopGate = new Promise<boolean>((resolve) => {
      const timeout = window.setTimeout(() => resolve(false), config.runtime.shopLoadMs)
      shopReady().then((ok) => {
        clearTimeout(timeout)
        resolve(ok)
      })
    }).then((ok) => {
      prepared = ok
      opening.hidden = true
      sync()
      if (!ok) ui.notify(tr('Часть украшений загрузится позже', 'Some decorations will load later'))
    })
  }
  function sync() {
    prepareArt()
    const paused =
      leaving ||
      portrait.matches ||
      document.hidden ||
      portal.paused() ||
      ui.busy ||
      !loading.screen.hidden ||
      !opening.hidden
    if (paused) ui.suspend(true)
    if (portrait.matches && !rotate.open) rotate.showModal()
    if (!portrait.matches && rotate.open) rotate.close()
    if (!paused) ui.suspend(false)
    audio.mute(paused || journal.status === 'conflict' || portal.muted() || !document.hasFocus())
    audio.lake((ui.p.run?.plan.shop ?? ui.p.payout?.shop) === 'lake')
    const active = !paused && document.hasFocus() && ui.top?.page === 'counter'
    controller.pause(!active)
    const crazy = ['crazygames', 'crazygames-basic'].includes(document.documentElement.dataset.portal ?? '')
    const playing = crazy
      ? !leaving &&
        !portrait.matches &&
        !portal.paused() &&
        !ui.busy &&
        loading.screen.hidden &&
        opening.hidden &&
        ui.top?.page === 'counter'
      : active
    portal.gameplay(playing && ui.p.run?.status === 'playing')
    ui.resumeNavigation()
  }
  ui.onChange = sync
  const needsWriter = () =>
    !['temporary', 'conflict', 'newer'].includes(journal.status) &&
    (!ui.protected || journal.status === 'corrupt')
  function saveFirstFrame() {
    if (!leaving && ui.top && !journal.savedAt && journal.status === 'ok') ui.save()
  }
  window.addEventListener('pagehide', () => {
    if (ui.p.run && !ui.protected && !leaving) ui.save()
    if (!writer) return
    navigation++
    if (needsWriter()) {
      leaving = true
      sync()
    }
    writer.close()
  })
  window.addEventListener('pageshow', async () => {
    // Back/forward cache restoration can happen after a different tab has
    // changed the journal. Keep the whole game frozen until it is safe again.
    const restoring = leaving && needsWriter()
    if (restoring && writer) {
      const visit = ++navigation
      const renewed = await claimWriter()
      if (navigation !== visit) {
        renewed?.close()
        return
      }
      if (renewed) writer = renewed
      if (recovery.check()) writer.close()
      else followWriter()
    }
    leaving = false
    // The first frame may have arrived after pagehide released the journal.
    // Finish the initial checkpoint only after ownership has been restored.
    if (restoring) saveFirstFrame()
    for (const process of pendingSignals.splice(0)) process(!ui.protected)
    sync()
  })

  // A slow first drawing must not keep another visible window from asking
  // for the journal. Register both the handover and page lifecycle first.
  const painting =
    !ui.p.run && !ui.p.payout && !ui.protected && (!writer || writer.writable) && fixture !== 'studio'
  if (painting) {
    followWriter()
    await prepareLandscape(Terrain)
  }
  loading.progress('models')
  routeProfile()
  if (!painting) followWriter()
  if (fixture === 'studio' && ui.top.page === 'display' && ui.p.display.draft) {
    ui.open('editor')
    const requests = draftRequests(ui.p.display.draft)
    const pending =
      requests.find((id) => ui.p.garden.known.includes(id)) ??
      requests.find((id) => ui.p.garden.pots.some((x) => x.id === id))
    const pot = ui.p.garden.pots.find((x) => x.id === pending)
    if (pot) ui.open('greenhouse', '', String(pot.slot))
    else if (pending && ui.p.garden.known.includes(pending))
      ui.open('colors', 'editor:' + kind(pending), pending)
  }
  loading.progress('frame')
  saveFirstFrame()
  if (shopGate) await shopGate
  await loading.finish()
  portal.ready(sync)
  if (import.meta.env.DEV && qa)
    Object.assign(window, { bloom: ui, stepBloom: manual ? controller.update : undefined, mockBloom: mock })
  recovery.start()
  document.addEventListener('visibilitychange', sync)
  portrait.addEventListener('change', sync)
  window.addEventListener('blur', sync)
  window.addEventListener('focus', sync)
  function startInteraction() {
    if (ui.locked) return
    audio.unlock()
    portal.input()
  }
  window.addEventListener('pointerdown', startInteraction, true)
  // For a pen or finger, user activation can start only on release. Retry
  // suspended audio in that event without repeating the portal input signal.
  window.addEventListener(
    'pointerup',
    (event) => {
      if (event.isTrusted && event.isPrimary && event.pointerType !== 'mouse' && !ui.locked) audio.unlock()
    },
    true,
  )
  window.addEventListener(
    'keydown',
    (event) => {
      if (
        !event.isTrusted ||
        event.repeat ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return
      if (event.key === 'Enter' || event.key === ' ') startInteraction()
    },
    true,
  )
  window.addEventListener('contextmenu', (e) => e.preventDefault())
}
