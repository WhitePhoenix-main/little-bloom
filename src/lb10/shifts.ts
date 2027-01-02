import { tr } from '../i18n'
import { campaign, cap, config, varietyName } from './catalog'
import { advance } from './counter'
import { countAdTime, type AdController } from './ads'
import { videoButton } from './video'
import { mailEvent } from './daily'
import { postalNotice } from './mailView'
import { productive } from './free'
import { failureSummary, pauseSummary } from './shiftFeedback'
import { planFor } from './plan'
import { startShift, activateBooster, finishShift, type Payout } from './session'
import { installShop } from './shop'
import { pavilionLook } from './pavilion'
import { claimVisit, rememberVisit } from './requests'
import { levelTitle, periodName } from './story'
import type { Outcome, Plan, Run } from './order'
import { paintBoosters } from './art/boostArt'
import { receiptDetails, visitNotice } from './results'
import { locationLabel } from './freeView'
import { escapeText } from './art/draw'
import { btn, cash, icon, img, panel, shopRoom, sun, type UI } from './ui'
import './shifts.css'

const goOn = () => tr('Продолжить', 'Continue')
const pauseLabel = () => tr('Пауза', 'Paused')
const homeLabel = () => tr('В поместье', 'Estate')
const failureLabel = () => tr('Попробуем ещё?', 'Try again?')
const retry = () => tr('Ещё раз', 'Try again')
const resultLabel = (r: Payout) =>
  r.free
    ? tr('Итоги дня', 'Day summary')
    : r.firstLevel
      ? tr('Уровень пройден!', 'Level complete!')
      : tr('Смена завершена', 'Shift complete')
export function stars(number: number) {
  return `<span class="star-line" aria-label="${number} / 3">${[1, 2, 3].map((i) => `<i class="pic pic-star ${i <= number ? 'earned' : ''}"></i>`).join('')}</span>`
}
const prizes = (r: Payout) => {
  const text = {
    sales: tr('Продажи', 'Sales'),
    bonus: tr('Надбавки', 'Extras'),
    premium: tr('Первая победа', 'First win'),
    chest: tr('Сундук', 'Star chest'),
    garden: tr('Сад', 'Garden'),
    days: tr('Смены', 'Shifts'),
    fountain: tr('Фонтан', 'Fountain'),
    final: tr('Праздник', 'Festival'),
    album: tr('Альбом', 'Album'),
  }
  return r.rewards
    .map(
      (x) =>
        `<span class="prize">${text[x.kind]} ${['garden', 'final', 'days', 'fountain', 'album'].includes(x.kind) ? sun(x.amount) : cash(x.amount)}</span>`,
    )
    .join('')
}
export function installShifts(ui: UI, manual = false, ads?: AdController) {
  let last = 0,
    dirty = 0,
    paused = true,
    raf = 0
  function collect(run: Run, type: 'win' | 'counter') {
    const rewards = mailEvent(ui.p, Date.now(), { run, type })
    if (!rewards.length) return
    if (run.status === 'playing') ui.notify(postalNotice(rewards))
  }
  function onAction(result: Outcome) {
    if (result.bouquet && !result.special && ui.p.run) collect(ui.p.run, 'counter')
    if (result.special && ui.p.run) {
      const grant = claimVisit(ui.p, ui.p.run)
      if (grant) {
        ui.play('star')
        ui.notify(visitNotice(grant))
      }
    }
  }
  const shop = installShop(ui, onAction, pavilionLook)
  const home = () => ui.act('home')
  const gotoCounter = () => ui.open('counter', '', '', 'root')
  function start(plan: Plan) {
    if (!startShift(ui.p, plan)) return false
    dirty = 0
    if (!ui.save() && ui.protected) return false
    gotoCounter()
    return true
  }
  const abandon = () => {
    const p = ui.p
    if (p.run?.status === 'won') return
    delete p.run
    if (ui.save() || !ui.protected) home()
  }
  ui.views.pause = {
    modal: true,
    label: pauseLabel,
    mounted: paintBoosters,
    html: () => {
      return panel(
        pauseLabel(),
        `${pauseSummary(ui.p.run!)}
     <div class="choices">${btn('back', icon('check') + goOn(), '', 'pill lime')}${ui.views.settings ? btn('settings', img('gear') + tr('Настройки', 'Settings'), '', 'pill teal') : ''}
       ${btn('ask-exit', homeLabel(), '', 'pill amber')}</div>`,
        'pause-panel',
      )
    },
  }
  ui.views.confirmExit = {
    modal: true,
    label: () => tr('Выйти из смены?', 'Leave this shift?'),
    html: () =>
      panel(
        tr('Выйти из смены?', 'Leave this shift?'),
        `<p>${tr('Завершённые смены сохранятся. Выручка текущей смены будет потеряна.', 'Completed shifts are safe. You will lose the earnings from this shift.')}</p>
   <div class="choices">${btn('resume', goOn(), '', 'pill lime')}${btn('abandon', tr('Завершить без награды', 'Leave without rewards'), '', 'pill amber')}</div>`,
        'small',
      ),
  }
  ui.actions.pause = () => {
    if (ui.top.page === 'counter' && ui.p.run?.status === 'playing') {
      if (ui.save() || !ui.protected) ui.open('pause')
    }
  }
  ui.actions.resume = () => ui.until('counter')
  ui.actions['ask-exit'] = () => ui.open('confirmExit')
  ui.actions.abandon = abandon
  ui.actions.boost = () => {
    if (!ui.p.run || ui.top.page !== 'counter') return
    if (activateBooster(ui.p)) {
      ui.play('star')
      ui.save()
      shop.update()
    }
  }
  ui.actions.remember = (id) => {
    if (ui.p.run) rememberVisit(ui.p, ui.p.run)
    if (ui.save() || !ui.protected) ui.back()
    ui.notify(tr('Запомнили · ', 'Remembered · ') + varietyName(id))
  }
  ui.views.failed = {
    modal: true,
    label: failureLabel,
    back: abandon,
    mounted: paintBoosters,
    html: () => {
      return panel(
        failureLabel(),
          `${failureSummary(ui.p.run!, ui.p.wins)}
   ${videoButton(ui, ads, { place: 'continue' })}
   <div class="choices">${btn('retry', retry(), '', 'pill lime')}${btn('abandon', homeLabel(), '', 'pill teal')}</div>`,
        'try-panel',
        'abandon',
      )
    },
  }
  ui.actions.retry = () => {
    const p = ui.p,
      r = p.run
    if (!r || r.status !== 'failed') return
    const { level, part } = r.plan
    delete p.run
    if (ui.actions.prepareAgain) {
      if (!ui.save() && ui.protected) return
      ui.act('prepareAgain', level + '.' + part)
      return
    }
    start(planFor(p, level, part))
  }
  function more() {
    const p = ui.p,
      r = p.payout
    if (!r) return
    delete p.payout
    if (!ui.save() && ui.protected) return
    if (import.meta.env.DEV && ui.actions.rehearse) {
      ui.open('display', '', '', 'root')
      if (!r.free && p.garden.pots.length) ui.open('greenhouse', '', String(p.garden.pots[0].slot))
      return
    }
    if (ui.actions.afterShift) ui.act('afterShift', JSON.stringify(r))
    else home()
  }
  ui.views.result = {
    back: more,
    mounted: paintBoosters,
    label: () => resultLabel(ui.p.payout!),
    html: () => {
      const r = ui.p.payout!
      const upcoming = !r.free && !r.stars && r.level === cap(ui.p.cleared)
      const heading = r.free
        ? r.shop === 'own'
          ? escapeText(ui.p.pavilion.name)
          : locationLabel(r.shop)
        : r.level + ' · ' + levelTitle(r.level)
      const crop = ui.p.garden.pots.some((x) => x.left === 0)
        ? btn('ripe', img('garden') + tr('Собрать', 'Harvest'), '', 'pill teal')
        : ''
      const progress = r.free
        ? ''
        : r.stars
          ? stars(r.stars)
          : `<p>${periodName(r.level, r.part)} · ${r.part + 1}/${campaign[r.level - 1].shifts.length}</p>`
      const amount = `<div class="pay-total">${img('bouquet')} ×${r.served} ${cash(r.coins)} ${r.sun ? sun(r.sun) : ''}</div>`
      const { badges, goals } = receiptDetails(r, ui.p.reputation)
      const next = upcoming ? tr('Следующая смена', 'Next shift') : goOn()
      return (
        shopRoom +
        panel(
          resultLabel(r),
          `<h2>${heading}</h2>${progress}${goals}${amount}
      <div class="pay-lines">${prizes(r)}</div>
      ${badges}
      ${videoButton(ui, ads, { place: 'double' })}
      <div class="choices">${btn('more', icon('check') + next, '', 'pill lime')}${crop}${btn('end-home', homeLabel(), '', 'pill teal')}</div>`,
          'pay-panel',
          'end-home',
        )
      )
    },
  }
  ui.actions.more = async () => {
    const offer = { place: 'interstitial' } as const
    const paid = ui.p.payout,
      frame = ui.top
    if (ads?.can(offer)) await ads.show(offer)
    ui.whenInteractive(() => {
      if (!ui.protected && ui.top === frame && ui.p.payout === paid) more()
    })
  }
  ui.actions['end-home'] = () => {
    delete ui.p.payout
    if (ui.save() || !ui.protected) home()
  }
  ui.actions.ripe = () => {
    const pot = ui.p.garden.pots.find((x) => !x.left)
    if (pot) ui.open('greenhouse', '', String(pot.slot))
  }
  function resolve() {
    const r = ui.p.run
    if (!r || r.status === 'playing' || shop.delivering() || ui.top.page !== 'counter') return
    if (r.status === 'failed') {
      if (ui.save() || !ui.protected) ui.open('failed')
    } else {
      if (!r.plan.free || productive(r)) collect(r, 'win')
      const paid = finishShift(ui.p)
      if (!paid) throw new Error('Unsettled shift ' + r.plan.id)
      if (ui.save() || !ui.protected) {
        ui.play('star')
        ui.open('result', '', '', 'root')
      }
    }
  }
  function update(seconds: number) {
    const r = ui.p.run
    if (paused || !r || ui.top.page !== 'counter' || ui.locked) return
    if (r.status === 'playing') {
      advance(r, seconds)
      countAdTime(ui.p, r)
      dirty += seconds
      if (dirty >= config.runtime.autosaveSeconds) {
        ui.save()
        dirty = 0
      }
    }
    shop.update()
    resolve()
  }
  function frame(now: number) {
    raf = 0
    const seconds = last ? Math.max(0, now - last) / 1000 : 0
    last = now
    update(manual ? 0 : Math.min(config.runtime.maxFrameSeconds, seconds))
    if (!paused && !raf) raf = requestAnimationFrame(frame)
  }
  function pause(value: boolean) {
    if (value && !paused && ui.p.run && dirty > 0) {
      dirty = 0
      ui.save()
    }
    paused = value
    shop.pause(value)
    if (raf) cancelAnimationFrame(raf)
    last = 0
    raf = value ? 0 : requestAnimationFrame(frame)
  }
  return { start, pause, update }
}
