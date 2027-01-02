import { tr } from '../i18n'
import { campaign, config, garden, catalog, harmonyKeys, rules, speciesName, varietyName } from './catalog'
import { friendBonuses, heartTotal } from './friends'
import { friendArt, paintFriends } from './shopFriends'
import { btn, icon, img, panel, sun, lock, wallet, type UI } from './ui'
import { paintMap, stamp } from './world'
import { openBeds, production } from './beds'
import { pinkLessonAvailable, slotsOpen } from './garden'
import { gardenTask } from './gardenTasks'
import { hasMail } from './mailView'
import { hasReadyLetter } from './peopleView'
import { albumBoosterGift } from './boosters'
import { bloomArt } from './art/draw'
import { installBreeding } from './breeding'
import { installBeds } from './bedView'
import type { Bloom } from './profile'
import './estateGarden.css'

const book = () => tr('Альбом сада', 'Garden album')
const gardenName = () => tr('Мой сад', 'My garden')
const fountainName = () => tr('Солнечный фонтан', 'Sun fountain')
const workingName = () => tr('Рабочие клумбы', 'Shop flower beds')
const fmt = (n: number) => String(Math.floor(n * 100) / 100).replace('.', tr(',', '.'))
const { world } = config

function hub(p: Bloom) {
  const g = p.garden
  const current = g.beds.find((b) => b.length > 0)
  const card = (
    act: string,
    label: string,
    art: string,
    number: string | number = '',
    after = 0,
    alert = false,
  ) => {
    const locked = p.cleared < after
    return btn(
      locked ? 'locked' : act,
      `${stamp(art)}<strong>${label}</strong>${locked ? lock() : ''}
    ${alert && !locked ? '<b class="alert-dot">!</b>' : ''}
    ${number !== '' || locked ? '<small>' + (locked ? '№' + after : number) + '</small>' : ''}`,
      locked ? after : '',
      'tile garden-card' + (locked ? ' future' : ''),
      act === 'board' && alert ? label + tr(' · Можно вручить цветы', ' · Flowers ready to give') : label,
    )
  }
  const ripe = g.pots.some((x) => x.left === 0)
  return panel(
    gardenName(),
    `<div class="garden-links">
 ${card('greenhouse', tr('Теплица', 'Greenhouse'), '@glass', g.pots.length + '/' + slotsOpen(p), 0, ripe)}
 ${card('breeding', tr('Селекция', 'Breeding'), '@mill', pinkLessonAvailable(p) ? tr('Бесплатно', 'Free pink') : '', rules.breedingAfter)}
 ${card('album', tr('Альбом', 'Album'), 'album', g.known.length + '/' + catalog.size)}
 ${card('fountain', tr('Фонтан', 'Fountain'), 'fountain', Math.floor(g.energy) + '/' + rules.energyPerSun)}
 ${card('work-garden', workingName(), 'crop:' + g.active[0])}
 ${card('decor', tr('Цветники', 'Flower beds'), ['decor', ...(current ?? [])].join(':'), openBeds(p) + '/' + garden.bedsAfter.length)}
 ${card('mail', tr('Почта', 'Mail'), 'mail', '', config.mail.opensAt - 1, hasMail(p))}
 ${card('board', tr('Письма и визиты', 'Letters & visits'), 'notice', '', world.taskAfter, hasReadyLetter(p))}</div>
 <div class="choices">${btn('zone', img('map') + tr('К усадьбе', 'Manor'), -1, 'pill teal')}
 <span class="price">${wallet(p, 'sun')}</span>
 ${btn('friends', img('album') + tr('Друзья', 'Friends'), '', 'pill teal')}</div>`,
    'garden-menu',
  )
}

function shopBeds(p: Bloom) {
  const items = p.garden.active
    .map((id, i) => {
      const after = garden.unlockAtLevel[i] - 1
      const locked = after > p.cleared
      return btn(
        locked ? 'locked' : 'working',
        stamp('crop:' + id) +
          `<strong>${speciesName(i)}</strong>${locked ? lock() : ''}
    <span>${locked ? '№' + (after + 1) : varietyName(id).split(' ')[0]}</span>`,
        locked ? after : i,
        'tile work-card',
        locked ? speciesName(i) : varietyName(id),
      )
    })
    .join('')
  return panel(
    workingName(),
    `<p>${tr('Здесь растут цветы для вёдер. Смена сорта бесплатна.', 'Flowers here refill your buckets. Change any variety for free.')}</p>
 <div class="work-grid">${items}</div>`,
    'garden-menu',
  )
}

function collection(p: Bloom) {
  const g = p.garden
  const n = g.known.length
  const goal = rules.albumStep * (1 + Math.floor(n / rules.albumStep))
  const nextGift = Array.from({ length: catalog.size - n }, (_, i) => n + i + 1).find((x) =>
    albumBoosterGift(x),
  )
  const prizes = []
  if (goal <= rules.albumCap) prizes.push({ at: goal, prize: sun(rules.albumSun) })
  if (nextGift) prizes.push({ at: nextGift, prize: img('gift') + ' ×' + albumBoosterGift(nextGift) })
  const milestones = prizes
    .sort((a, b) => a.at - b.at)
    .map(({ at, prize }) => `<span>${img('album')} ${at} ${icon('next')} +${prize}</span>`)
    .join('')
  const group = (act: string, name: string, picture: string, progress: number, total: number) =>
    btn(
      act,
      `<div class="book-cover">${picture}</div><b>${name}</b>
 <span class="book-line"><i style="width:${(progress / total) * 100}%"></i></span>
 <strong>${progress} / ${total}</strong>`,
      '',
      'tile book-card',
      name,
    )
  const known = g.known.slice(-3)
  const wishes = g.wishes
    .map((id) => btn('parent', bloomArt(id), id, 'tile book-wish', varietyName(id)))
    .join('')
  return panel(
    book(),
    `<div class="book-list">
  ${group('catalogue', tr('Растения', 'Flowers'), known.map((x) => bloomArt(x)).join(''), n, catalog.size)}
  ${group('harmonies', tr('Гармонии', 'Harmonies'), stamp('decor:daisy.pink:tulip.orange:lavender.violet'), g.harmonies.length, harmonyKeys.length)}
  ${group('friends', tr('Друзья', 'Friends'), friendArt('lea'), heartTotal(p), config.social.milestones.at(-1)!.at)}
  </div><div class="book-bonus">${milestones ? tr('Следующие подарки', 'Next rewards') + milestones : img('star') + tr('Все сорта собраны!', 'Collection complete!')}</div>
  ${wishes ? '<div class="book-wishes" data-scroll="wishes">' + tr('Для друзей', 'For friends') + wishes + '</div>' : ''}`,
    'garden-menu book-hub',
  )
}

function fountain(p: Bloom, video: string) {
  const g = p.garden
  const rate = friendBonuses(p).energyBonus
  const total = g.record * (1 + rate / 100)
  const post = p.cleared === campaign.length
  const generation = post ? total * rules.freeEnergy : total
  const explain = post
    ? tr('За результативную свободную смену', 'Per successful free shift')
    : tr('За первую победу на уровне', 'Per first level win')
  const pct = (g.energy / rules.energyPerSun) * 100
  const info = tr(
    'Фонтан запоминает лучшую общую выработку цветников. Перестановка цветов не снизит награду.',
    'The fountain remembers the best output of all your beds together. Moving flowers cannot reduce it.',
  )
  return panel(
    fountainName(),
    `<div class="fount-ledger">
  <div class="fount-sun">${stamp('fountain')}<div class="price">${wallet(p, 'sun')}</div></div>
  <div class="fount-stats">
   <h2>${tr('Энергия сада', 'Garden energy')}</h2>
   <div class="fount-level"><div class="sun-fill"><i style="width:${pct}%"></i><b>${fmt(g.energy)} / ${rules.energyPerSun}</b></div>${icon('next')}${sun(1)}</div>
   <div class="fount-row"><b>${tr('Сейчас', 'Now')} ${production(p)}</b><b>${img('star')}${tr('Рекорд', 'Best')} ${g.record}</b></div>
   <div class="fount-gain">${explain} <b>+${fmt(generation)}</b></div>
   ${rate ? '<small>' + tr('Включён бонус Флоры', 'Includes Flora’s bonus') + ' +' + rate + '%</small>' : ''}
  </div>
 </div><p class="fount-note">${info}</p>
 <div class="choices">${btn('decor', img('garden') + tr('Цветники', 'Flower beds'), '', 'pill lime')}
 ${btn('harmonies', img('album') + tr('Гармонии', 'Harmonies'), '', 'pill teal')}${video}</div>`,
    'garden-menu fountain-house',
  )
}

export function installEstateGarden(ui: UI, video = () => '') {
  const reveal = (page: string) => (ui.stack.some((f) => f.page === page) ? ui.until(page) : ui.open(page))
  ui.views.garden = { modal: true, label: gardenName, html: () => hub(ui.p), mounted: paintMap }
  ui.views.workGarden = { modal: true, label: workingName, html: () => shopBeds(ui.p), mounted: paintMap }
  ui.views.album = {
    modal: true,
    label: book,
    html: () => collection(ui.p),
    mounted: (host) => {
      paintMap(host)
      paintFriends(host)
    },
  }
  ui.views.fountain = {
    modal: true,
    label: fountainName,
    html: () => fountain(ui.p, video()),
    mounted: paintMap,
  }
  ui.actions.garden = () => reveal('garden')
  ui.actions.fountain = () => reveal('fountain')
  ui.actions['work-garden'] = () => reveal('workGarden')
  ui.actions.album = () => {
    const note = gardenTask(ui, 'album')
    if (!ui.save() && ui.protected) return
    reveal('album')
    if (note) ui.notify(note)
  }
  installBreeding(ui)
  installBeds(ui)
}
