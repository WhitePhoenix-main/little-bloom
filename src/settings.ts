import { language, setLanguage, tr, type Language } from './i18n'
import type { Quality, studio } from './scene/lighting'
import type { soundscape } from './audio'
import type { platform } from './platform'
import type { Profile } from './profile'
import { balance } from './shop'
import { get } from './ui'
import './settings.css'

type Options = { music: boolean; effects: boolean; quality: Quality; language?: Language }
const key = 'little-bloom:settings'
export function preferences(lang: string) {
  const values: Options = { music: true, effects: true, quality: 'auto' }
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (typeof data.music === 'boolean') values.music = data.music
    if (typeof data.effects === 'boolean') values.effects = data.effects
    if (['auto', 'eco', 'high'].includes(data.quality)) values.quality = data.quality
    if (data.language === 'en' || data.language === 'ru') values.language = data.language
  } catch {
    /* Private browsing and corrupted preferences use defaults. */
  }
  setLanguage(values.language ?? (lang.toLowerCase().startsWith('ru') ? 'ru' : 'en'))
  return values
}
function persist(values: Options) {
  try {
    localStorage.setItem(key, JSON.stringify(values))
  } catch {
    /* Keep the preferences for this session. */
  }
}

export function options(
  prefs: Options,
  stage: ReturnType<typeof studio>,
  audio: ReturnType<typeof soundscape>,
  portal: ReturnType<typeof platform>,
  current: () => Profile,
  pause: () => void,
  relabel: () => void,
  save: () => void,
  notify: (text: string) => void,
) {
  const dialog = get('options') as HTMLDialogElement
  const body = get('options-body'),
    badge = get('sun-time'),
    meter = get('meter')
  const { seconds, multiplier } = balance.sunshine
  const duration = 15000
  let measuring = false,
    prior = 0,
    elapsed = 0,
    nextPaint = 0
  let frames: number[] = []
  let result = ''
  function labels() {
    const label = tr('Настройки', 'Settings')
    get('settings').setAttribute('aria-label', label)
    get('settings').title = label
    get('prefs-title').textContent = label
    get('prefs-close').setAttribute('aria-label', tr('Закрыть', 'Close'))
  }
  labels()
  function update() {
    const p = current()
    const value = p.sunLeft > 0 ? Math.ceil(p.sunLeft) + tr(' с', ' s') : p.sunshine ? String(p.sunshine) : ''
    badge.classList.toggle('running', p.sunLeft > 0)
    if (badge.textContent !== value) {
      badge.textContent = value
      badge.hidden = !value
    }
  }
  function frame(now: number) {
    if (!measuring) return
    if (prior && now > prior) {
      elapsed += now - prior
      frames.push(now - prior)
    }
    prior = now
    if (elapsed < nextPaint) return
    nextPaint = elapsed + 250
    const fps = ((frames.length * 1000) / (elapsed || 1)).toFixed(1) + ' FPS'
    if (elapsed < duration) {
      meter.textContent = `${fps} · ${Math.ceil((duration - elapsed) / 1000)}${tr(' с', ' s')}`
      return
    }
    const s = stage.stats()
    frames.sort((a, b) => a - b)
    const p95 = frames[Math.ceil(frames.length * 0.95) - 1]
    result = `${fps} · P95 ${p95.toFixed(1)} ms · ${s.width}×${s.height} · ${s.mode}`
    meter.textContent = fps + ' ✓'
    measuring = false
    window.setTimeout(() => {
      if (!measuring) meter.hidden = true
    }, 3500)
  }
  function row(id: string, label: string, enabled: boolean) {
    return `<button type="button" class="switch" id="${id}" role="switch" aria-checked="${enabled}">${label}<b></b></button>`
  }
  function render() {
    const p = current()
    const free = p.sunshine > 0,
      active = p.sunLeft > 0
    const bonus = `×${String(multiplier).replace('.', tr(',', '.'))} · ${seconds}${tr(' с', ' s')}`
    const graphics = stage.stats()
    const reward =
      !active && (free || (p.forest.bouquetStems >= balance.sunshine.offerAfterSales && portal.enabled()))
    const benefit = active
      ? tr('Осталось ', 'Remaining · ') + Math.ceil(p.sunLeft) + tr(' с', ' s')
      : free
        ? tr('Заряды солнца · ', 'Sunshine charges · ') + p.sunshine
        : tr(
            `За задания и каждые ${balance.shifts.starsPerSunshine} ★`,
            `From tasks and every ${balance.shifts.starsPerSunshine} stars`,
          )
    body.innerHTML = `${get('worktop').hidden ? '' : `<button id="pause-goals">${tr('Меню уровня · карта и сохранение', 'Level menu · map and save')} →</button>`}
      <div class="choice"><span>${tr('Язык', 'Language')}</span>
      <button id="ru" lang="ru" aria-pressed="${language() === 'ru'}">Русский</button>
      <button id="en" lang="en" aria-pressed="${language() === 'en'}">English</button></div>
      <div class="sounds">${row('music', tr('Музыка', 'Music'), prefs.music)}${row('fx', tr('Звуки', 'Effects'), prefs.effects)}</div>
      <div class="choice"><span>${tr('Графика', 'Graphics')}</span>
      ${(['auto', 'eco', 'high'] as const).map((q, i) => `<button id="quality-${q}" aria-pressed="${prefs.quality === q}">${[tr('Авто', 'Auto'), tr('Эко', 'Eco'), tr('Макс.', 'High')][i]}</button>`).join('')}</div>
      <div class="performance"><button id="measure">${measuring ? tr('Замер идёт', 'Measuring') : tr('Замерить FPS', 'Test FPS')} · 15 ${tr('с', 's')}</button><small id="reading">${result || `${graphics.width}×${graphics.height} · ${tr('Играйте во время замера', 'Play during the test')}`}</small></div>
      <div class="sunshine"><strong>☀ ${tr('Темп игры', 'Game speed')} ${bonus}</strong>
      <small>${benefit}</small></div>
      <div class="alternatives"><button id="resume">${tr('Продолжить', 'Continue')}</button>
      ${reward ? `<button id="reward">${free ? tr('☀ Ускорить', '☀ Speed up') : tr('🎬 Реклама', '🎬 Watch ad')}<br>${bonus}</button>` : ''}</div>`
  }
  get('settings').onclick = () => {
    if (portal.paused()) return
    render()
    dialog.showModal()
    pause()
    save()
  }
  get('prefs-close').onclick = () => dialog.close()
  dialog.onclose = pause
  body.onclick = async (e) => {
    const button = (e.target as Element).closest('button')
    if (!button || portal.paused()) return
    const id = button.id
    if (id === 'resume') {
      dialog.close()
      return
    }
    if (id === 'pause-goals') {
      dialog.close()
      pause()
      get('shift').click()
      return
    }
    if (id === 'measure') {
      if (!measuring) {
        prior = elapsed = nextPaint = 0
        frames = []
        result = ''
        measuring = true
        meter.hidden = false
      }
      dialog.close()
      return
    }
    if (id === 'reward') {
      const owner = current()
      if (owner.sunLeft > 0) return
      const video = !owner.sunshine
      dialog.close()
      let ok = false
      const grant = () => {
        if (current() !== owner) return
        ok = owner.reward(video)
        if (ok) save()
      }
      if (video) await portal.watch(grant)
      else grant()
      pause()
      notify(
        ok
          ? tr('Солнечное ускорение · ×', 'Sunshine boost · ×') + multiplier
          : tr('Просмотр не завершён · игра продолжается', 'Video incomplete · keep playing'),
      )
      if (ok) audio.play('star')
      return
    }
    if (id === 'ru' || id === 'en') {
      setLanguage(id)
      prefs.language = id
      labels()
      relabel()
    } else if (id === 'music' || id === 'fx') {
      if (id === 'music') prefs.music = !prefs.music
      else prefs.effects = !prefs.effects
      audio.set(prefs.music, prefs.effects)
    } else if (id.startsWith('quality-')) {
      prefs.quality = id.slice(8) as Quality
      stage.setQuality(prefs.quality)
      stage.draw()
    }
    persist(prefs)
    render()
    body.querySelector<HTMLButtonElement>('button#' + id)?.focus({ preventScroll: true })
  }
  return {
    frame,
    update,
    resize() {
      if (dialog.open) render()
    },
    paused: () => dialog.open,
    interrupt() {
      prior = 0
    },
  }
}
