import { tr } from '../i18n'
import type { AdController, AdOffer, AdReceipt } from './ads'
import { config, shiftsText } from './catalog'
import { levelBase } from './campaign'
import { btn, cash, img, sun, type UI } from './ui'
import './video.css'

const { ads: settings, counter } = config
const title = () => tr('Реклама', 'Ad')
const film = () => '<i class="film-play"></i>'
const rewardText = (ui: UI, offer: AdOffer) => {
  switch (offer.place) {
    case 'fountain':
      return '+' + sun(settings.fountainSun)
    case 'greenhouse': {
      const current = ui.p.garden.pots.find((x) => x.serial === offer.serial)!
      return '−' + shiftsText(Math.min(current.left, settings.greenhouseShifts))
    }
    case 'double':
      return '+' + cash(levelBase(ui.p, ui.p.payout!.level))
    case 'continue': {
      const reason = ui.p.run!.failure!
      if (reason === 'time') return '+' + counter.continueSeconds + tr(' с', 's')
      if (reason === 'lost') return '+' + counter.continueMisses + tr(' допустимый уход', ' missed guest')
      return '+' + counter.continueGuests + tr(' гостя', ' guests')
    }
    default:
      return ''
  }
}
function offerLabel(ui: UI, offer: AdOffer) {
  switch (offer.place) {
    case 'fountain':
      return tr('Солнышки за рекламу', 'Sunshine for an ad')
    case 'greenhouse':
      return tr('Ускорить рост за рекламу', 'Grow faster for an ad')
    case 'double':
      return tr('Удвоить базовые монеты уровня за рекламу', 'Double the level’s base coins for an ad')
    case 'continue':
      return tr('Продолжить смену за рекламу', 'Continue the shift for an ad')
    case 'boost':
      return tr('Усилитель за рекламу', 'Booster for an ad')
    default:
      return ui.top.page
  }
}
export function videoButton(ui: UI, ads: AdController | undefined, offer: AdOffer) {
  if (!ads || ui.protected || !['ok', 'recovered'].includes(ui.journal.status) || !ads.present(offer))
    return ''
  const place = offer.place
  const label = offerLabel(ui, offer)
  const id = offer.place === 'greenhouse' ? offer.serial : ''
  const reward = rewardText(ui, offer)
  const tip =
    label +
    ' · ' +
    reward.replace(/<[^>]*>/g, '') +
    (place === 'fountain' || place === 'greenhouse' || place === 'double'
      ? tr(' · Осталось сегодня ', ' · Left today ') + ads.remaining(place)
      : '')
  const html = btn('ad-' + place, film() + title() + ' · ' + reward, id, 'pill film-offer', tip)
  if (place === 'double')
    return `<span class="double-coins">${tr('Базовые монеты ×2', 'Double base coins')} ${html}</span>`
  if (place === 'continue') return `<div class="extra-attempt">${tr('Продолжить', 'Continue')} ${html}</div>`
  return html
}
export function filmProblem({ result }: AdReceipt) {
  if (result === 'closed') return tr('Видео закрыто без награды', 'Video closed without a reward')
  if (result === 'storage')
    return tr(
      'Не удалось записать результат. Проверьте сохранение.',
      'Unable to save the outcome. Check your save.',
    )
  if (result === 'timeout') return tr('Видео не загрузилось вовремя', 'Video timed out')
  return tr('Видео сейчас недоступно', 'Video unavailable')
}
export function adScreen() {
  const overlay = document.createElement('div')
  overlay.id = 'ad-break'
  overlay.hidden = true
  overlay.setAttribute('role', 'status')
  overlay.tabIndex = -1
  // Only the local, non-interactive test overlay lives here. A platform's
  // own controls must keep their native keyboard handling.
  window.addEventListener('keydown', (event) => {
    if (overlay.hidden || event.key !== 'Tab') return
    event.preventDefault()
    overlay.focus({ preventScroll: true })
  })
  document.body.append(overlay)
  return (active: boolean) => {
    if (active)
      overlay.innerHTML = `<div>${img('bouquet')}<strong>${tr('Тестовая реклама', 'Test ad')}</strong><b>${tr('Игра на паузе', 'Game paused')}</b></div>`
    overlay.hidden = !active
  }
}
export function installVideo(ui: UI, ads: AdController) {
  async function play(offer: AdOffer) {
    if (!ads.can(offer)) return
    const p = ui.p,
      f = ui.top
    const receipt = await ads.show(offer)
    if (ui.p !== p || ui.protected || ui.top !== f) return
    const success = receipt.result === 'rewarded'
    if (success && offer.place === 'continue') {
      ui.until('counter')
      return
    }
    ui.draw()
    if (success) ui.play('star')
    else ui.notify(filmProblem(receipt))
  }
  ui.actions['ad-fountain'] = () => play({ place: 'fountain' })
  ui.actions['ad-greenhouse'] = (id) => play({ place: 'greenhouse', serial: Number(id) })
  ui.actions['ad-double'] = () => play({ place: 'double' })
  ui.actions['ad-continue'] = () => play({ place: 'continue' })
}
