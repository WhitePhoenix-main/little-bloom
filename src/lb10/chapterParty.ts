import { tr } from '../i18n'
import { escapeText } from './art/draw'
import { celebrate, type Chapter } from './art/partyArt'
import { campaign, rules } from './catalog'
import { defaultFinale, planFor } from './plan'
import type { Bloom } from './profile'
import { friendArt, friendName, paintFriends } from './shopFriends'
import { levelTitle } from './story'
import { btn, close, icon, title, type UI } from './ui'
import './chapterParty.css'

const opening = () => tr('Моя лавка', 'My shop')
function chapter(level: number): Chapter {
  return (level / rules.chapterSize) as Chapter
}
function showpiece(p: Bloom, level: number) {
  if (level === campaign.length) return p.finale ?? defaultFinale(p)
  const part = campaign[level - 1].shifts.length - 1
  return planFor(p, level, part).guests.at(-1)!.orders.at(-1)!.bouquet
}
function story(index: Chapter) {
  return [
    {
      who: 'marta',
      unlock: tr('Свадебная арка в саду', 'Wedding arch in the garden'),
      line: tr(
        'Я загадала одно желание. Пусть друзья почаще собираются под этой аркой!',
        'I made a wish. May our friends meet under this arch for years to come!',
      ),
    },
    {
      who: 'oli',
      unlock: tr('Лодка на озере', 'A boat on the lake'),
      line: tr(
        'Видишь самый яркий фонарик? На нём твои цветы. Теперь их видно с обоих берегов!',
        'See the brightest lantern? Your flowers light it up for both shores!',
      ),
    },
    {
      who: 'lea',
      unlock: tr('Своя цветочная лавка', 'Your own flower shop'),
      line: tr(
        'Помнишь нашу первую ромашку? Сегодня на твоей витрине целый сад!',
        'Remember our first daisy? Your window is full of flowers now!',
      ),
    },
  ][index - 1]
}

const at = (x: number, y: number, width: number, layer: number) =>
  `--x:${x};bottom:${(900 - y) / 9}%;--cw:${width};z-index:${layer}`
function gathering(index: Chapter) {
  const portrait = (id: string, x: number, y: number, w: number, z = 3, mirror = false) =>
    `<span class="cp-guest cp-${id}" style="${at(x, y, w, z)};--sway:${id === 'marta' ? 0 : -x * 0.007}s;--flip:${mirror ? -1 : 1}">${friendArt(id)}</span>`
  if (index === 1)
    return [
      portrait('lea', 490, 681, 172),
      portrait('flora', 335, 686, 171),
      portrait('rik', 1310, 680, 200, 3, true),
      portrait('squirrel', 1473, 666, 167, 3, true),
      portrait('marta', 780, 613, 286),
      `<canvas class="cp-pair" data-party-layer="couple" style="${at(1034, 616, 296, 2)}"></canvas>`,
      `<canvas class="cp-wreath" data-party-layer="crown" style="${at(788, 418, 230, 4)}"></canvas>`,
    ].join('')
  if (index === 2)
    return [
      portrait('lea', 415, 679, 156),
      portrait('rik', 1393, 670, 178, 3, true),
      `<span class="cp-journey">${portrait('oli', 783, 610, 268)}${portrait('duck', 1112, 599, 144, 3, true)}
    <canvas class="cp-hull" data-party-layer="boat" style="${at(900, 714, 881, 5)}"></canvas>
    <canvas class="cp-award cp-cascade" data-party-bouquet style="${at(966, 669, 225, 6)}"></canvas></span>`,
    ].join('')
  return [
    portrait('lea', 601, 661, 146),
    portrait('rik', 466, 657, 174),
    portrait('flora', 334, 679, 165),
    portrait('marta', 1197, 657, 184, 3, true),
    portrait('oli', 1347, 663, 165, 3, true),
    portrait('mei', 1477, 670, 144, 3, true),
  ].join('')
}
function party(p: Bloom, level: number) {
  const index = chapter(level)
  const script = story(index)
  const last = index === 3
  const prize =
    index === 2
      ? ''
      : `<canvas class="cp-award" data-party-bouquet style="${last ? at(900, 594, 382, 5) : at(898, 692, 207, 8)}"></canvas>`
  const name = last ? escapeText(showpiece(p, level).name) : ''
  const plate = last ? `<span class="cp-name price">${name}</span>` : ''
  const description = last
    ? tr('Букет в новой лавке', 'Bouquet in the new shop') + ' · ' + name
    : index === 1
      ? tr('Марта с женихом под цветочной аркой', 'Marta and the groom beneath a flower arch')
      : tr('Лодка Оли в свете фонариков', 'Oli’s boat by lantern light')
  const celebrateAgain = tr('Ещё огоньки', 'More sparkles')
  const next = last ? opening() : tr('Уровень ', 'Level ') + (level + 1)
  return `<div class="cp-plane cp-party-${index}" role="img" aria-label="${description}">
   <canvas class="cp-wide" data-party-layer="ground"></canvas>
   ${gathering(index)}${prize}${plate}
   <canvas class="cp-wide" data-party-layer="front"></canvas>
   <canvas class="cp-sparks"></canvas>
  </div>
  <button type="button" class="cp-tap" data-act="party-lights" aria-label="${celebrateAgain}"></button>
  ${title(levelTitle(level))}${close('home')}
  <footer class="frame cp-note">
    <strong>${friendName(script.who)}</strong>
    <p>${script.line}</p>
    <div>${icon('check')}${script.unlock}</div>
    ${btn('party-next', next + icon('right'), level, 'pill lime')}
  </footer>`
}
export function installParties(ui: UI) {
  let dispose: (() => void) | undefined
  let sparkle: (() => void) | undefined
  ui.views.party = {
    label: () => tr('Праздник', 'Celebration'),
    html: (f) => party(ui.p, Number(f.id)),
    mounted(host, f) {
      const level = Number(f.id)
      paintFriends(host)
      const scene = celebrate(host, chapter(level), showpiece(ui.p, level))
      dispose = scene.dispose
      sparkle = scene.sparkle
    },
    unmount() {
      dispose?.()
      dispose = undefined
      sparkle = undefined
    },
    back: () => ui.act('home'),
  }
  ui.actions.memories = (id) => {
    const level = Number(id)
    if (
      !Number.isInteger(level) ||
      level < rules.chapterSize ||
      level > ui.p.cleared ||
      level % rules.chapterSize
    )
      return
    ui.open('party', level)
    ui.play('star')
  }
  ui.actions['party-lights'] = () => {
    if (ui.top.page === 'party') sparkle?.()
  }
  ui.actions['party-next'] = (id) => {
    if (ui.top.page !== 'party' || ui.top.id !== id) return
    ui.until('world')
    if (Number(id) === campaign.length) ui.act('pavilion')
    else ui.act('prepare', String(Number(id) + 1))
  }
}
