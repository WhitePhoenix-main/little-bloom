import { tr } from '../i18n'
import { campaign, config, people, rules, shapeName, shapes, studio, varietyName, tier } from './catalog'
import { rewardName } from './art/peopleArt'
import { friendName } from './shopFriends'
import type { Booster } from './order'
import type { FriendAward } from './requests'
import { rankName, reputationBadge } from './rankLabels'
import { goalText } from './campaign'
import { progressText } from './goalProgress'
import { icon, img, cash, sun } from './ui'
import { bloomArt } from './art/draw'
import { boosterArt, boosterLabel } from './art/boostArt'
import type { Payout } from './session'
import { postalNotice } from './mailView'

const { free } = config
function friendship(at: number) {
  const reward = config.social.milestones.find((x) => x.at === at)!
  const name =
    reward.decor === 'photo'
      ? tr('Праздник дружбы открыт', 'Friendship festival unlocked')
      : reward.decor
        ? rewardName(reward.decor)
        : reward.boosters.map((key) => boosterLabel(key as Booster)).join(' + ')
  return tr('Сердца', 'Hearts') + ' ×' + at + ' · ' + name
}
export function visitNotice(grant: FriendAward) {
  const thanks = friendName(grant.friend) + tr(' благодарит тебя!', ' thanks you!')
  const gift = '+' + grant.sun + tr(grant.sun === 1 ? ' солнышко' : ' солнышка', ' sunshine')
  return [thanks, gift, ...grant.milestones.map(friendship)].join('  ')
}
export function receiptDetails(r: Payout, reputation: number) {
  const gains = r.discovered.map((id) => `<span>${bloomArt(id)} ${varietyName(id)}</span>`)
  if (r.albumChoices)
    gains.push(
      `<span>${img('album')}${tr('Альбом · усилитель на выбор', 'Album · choose a booster')} ×${r.albumChoices}</span>`,
    )
  if (r.visitMilestones) {
    const visit = people.visits.find((v) => v.level === r.level)!
    gains.push(
      `<span>${friendName(visit.friend)} · ${tr('уже получено', 'already received')} ${sun(visit.sun)}</span>`,
    )
  }
  for (const n of [...(r.visitMilestones ?? []), ...(r.milestones ?? [])])
    gains.push(`<span class="extra-delivery">${img('gift')}${friendship(n)}</span>`)
  const gift = r.booster
  if (r.post?.length) gains.push(`<span class="extra-delivery">${img('gift')}${postalNotice(r.post)}</span>`)
  if (r.gardenEnergy)
    gains.push(
      `<span>${img('garden')}${tr('Энергия', 'Energy')} +${String(r.gardenEnergy).replace('.', tr(',', '.'))}</span>`,
    )
  if (gift)
    gains.push(
      `<span>${gift.key === 'choice' ? img('gift') + tr('На выбор', 'Your choice') : boosterArt(gift.key) + boosterLabel(gift.key)} ×${gift.count}</span>`,
    )
  if (r.firstLevel) {
    const at = studio.shapeAt.indexOf(r.level)
    if (at > 0) gains.push(`<span>${img('bouquet')} ${shapeName(shapes[at])}</span>`)
    const helper = config.balance.estateAfter.findIndex(([level]) => level === r.level)
    if (helper >= 0)
      gains.push(
        `<span>${img('upgrades')} ${[tr('Помощница Буся', 'Busya the helper'), tr('Мельница', 'Watermill'), tr('Мастерская', 'Workshop')][helper]}</span>`,
      )
    if (r.level === rules.breedingAfter)
      gains.push(
        `<span>${img('greenhouse')}${tr('Сад', 'Garden')} ${icon('next')} ${tr('Селекция', 'Breeding')}</span>`,
      )
    if (r.level === campaign.length) gains.push(`<span>${img('bouquet')}${tr('Моя лавка', 'My shop')}</span>`)
  }
  if (r.doubled) gains.push(`<span>${tr('Удвоение', 'Double reward')} +${cash(r.doubled)}</span>`)
  const details = (r.targets ?? []).map((t, i) => {
    const met = i === 0 ? r.goalA : r.goalB
    const text = r.actual ? progressText(t, r.actual[i]) : goalText(t)
    return `<span class="${met ? 'met' : 'missed'}"><b>${icon(met ? 'check' : 'cross')}</b>${text}</span>`
  })
  if (r.free && r.minimum !== undefined) {
    if (r.success) {
      details.push(
        `<span>${tr('Свободные дни', 'Free days')} · ${r.freeDay! % free.sunEvery || free.sunEvery} / ${free.sunEvery} ${icon(r.freeDay! % free.sunEvery ? 'next' : 'check')} ${sun(free.sun)}</span>`,
      )
      if (r.reputation)
        gains.push(`<span>${reputationBadge()}${tr('Репутация', 'Reputation')} +${r.reputation}</span>`)
      const rank = tier(reputation)
      if (r.reputation && rank > tier(reputation - r.reputation))
        gains.push(`<span>${img('gift')}${tr('Ранг', 'Rank')} ${rank} · ${rankName(rank - 2)}</span>`)
    } else
      details.push(
        `<span>${tr('Для наград выдайте букетов', 'Bouquets needed for rewards')} · ${r.served}/${r.minimum}</span>`,
      )
    if (r.signatures)
      gains.push(`<span>${img('bouquet')} ${tr('Фирменные', 'Signature sales')} ×${r.signatures}</span>`)
  }
  const badges = gains.length ? `<div class="new-seeds line">${gains.join('')}</div>` : ''
  const goals = details.length ? `<div class="result-goals">${details.join('')}</div>` : ''
  return { badges, goals }
}
