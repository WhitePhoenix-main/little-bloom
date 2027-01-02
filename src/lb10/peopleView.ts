import { tr } from '../i18n'
import { bloomArt, bouquetArt } from './art/draw'
import { boosterArt, boosterLabel, paintBoosters } from './art/boostArt'
import { paintPeople, postcard, rewardArt, rewardName } from './art/peopleArt'
import { bouquet } from './bouquet'
import { base, campaign, cap, config, kind, people, rules, varietyName } from './catalog'
import {
  displayFlower,
  festivalReady,
  friendDecorations,
  friendIds,
  friendInfo,
  gardenFriends,
  hearts,
  heartTotal,
  letterId,
  letterSlots,
  nextLandscape,
  takePhoto,
  type Friend,
} from './friends'
import type { Bloom } from './profile'
import type { Booster } from './order'
import {
  acceptLetter,
  board,
  deferLetter,
  deliverLetter,
  requestGreeting,
  swapLetter,
  visitTiming,
  type FriendAward,
  type RequestCard,
} from './requests'
import { friendArt, friendName, paintFriends } from './shopFriends'
import { levelTitle } from './story'
import { btn, cash, close, icon, img, lock, sun, tick, title, type Frame, type UI } from './ui'
import './peopleView.css'

export { paintPeople, rewardArt, rewardName }
const { social, world } = config
const album = () => tr('Друзья', 'Friends')
const requests = () => tr('Доска заказов', 'Request board')
const reunion = () => tr('Праздник дружбы', 'Friendship festival')
const picture = () => tr('Общее фото', 'Group photo')
const gotIt = () => tr('Спасибо!', 'Thank you!')
const letters = () => tr('Письма', 'Letters')
const visits = () => tr('Визиты', 'Visits')
const visitId = (n: number) => 'visit-' + n
const allHearts = social.milestones[social.milestones.length - 1].at
const stageProp = (p: Bloom, id: Friend) =>
  ({
    lea: 'wreath',
    rik: 'case-' + (p.friends.gallery || base(0)),
    marta: 'bench',
    flora: 'easel' + p.friends.landscape,
    oli: 'boat',
    mei: 'cup',
  })[id]
const heart = (filled = true) => `<i class="pv-heart${filled ? '' : ' pv-ghost'}" aria-hidden="true"></i>`
const row = (n: number) =>
  `<span class="pv-hearts" aria-label="${n} / 3">${[0, 1, 2].map((i) => heart(n > i)).join('')}</span>`
const field = (x: number, y: number, width: number) => `left:${x}px;top:${y}px;z-index:${y};width:${width}px`
// Anchors sit on the same ground plane as the estate. Decorative objects must
// never intercept a tap on a bed or the draggable landscape behind them.
const locations: Record<string, [number, number, number]> = {
  leaBasket: [786, 1044, 77],
  nuts: [231, 1065, 72],
  archFlowers: [507, 740, 67],
  ducklings: [2076, 459, 85],
  lantern: [1615, 713, 82],
  teaSet: [1331, 467, 81],
  lanternString: [1457, 318, 187],
  goldFountain: [1198, 888, 60],
  keepsake: [1756, 1160, 91],
  frame: [926, 807, 75],
  garland: [1031, 704, 167],
  table: [1308, 1051, 124],
  photo: [world.photo[0], world.photo[1], world.photo[2]],
}
export function visitors(p: Bloom) {
  if (p.cleared < rules.gardenAfter) return ''
  const tokens = friendDecorations(p)
    .map((id) => {
      const at = locations[id]
      if (!at) return ''
      const art =
        id === 'photo' ? btn('festival', rewardArt(id), '', 'pv-album-photo', picture()) : rewardArt(id)
      return `<span class="pv-land-gift pv-${id}" style="${field(...at)}" title="${rewardName(id)}">${art}</span>`
    })
    .join('')
  return (
    tokens +
    gardenFriends(p)
      .map((id) => {
        const [x, y] = world.visitors[id]
        const person = `<span class="pv-walk">${friendArt(id)}</span><i class="pv-land-prop">${rewardArt(stageProp(p, id))}</i>`
        return `<div class="pv-visitor pv-${id}" style="${field(x, y, 103)}">${btn('meet', person, id, 'pv-talk', friendName(id) + ' · ' + friendInfo(id).place)}</div>`
      })
      .join('')
  )
}

function mount(host: HTMLElement, frame: Frame) {
  paintFriends(host)
  paintPeople(host)
  paintBoosters(host)
  const list = host.querySelector<HTMLElement>('.pv-list')
  const active = list?.querySelector<HTMLElement>('.pv-current')
  if (!list || !active) return
  // UI restores each tab's scroll position after mounting. Keep a usable
  // position, but reveal the selected card if the selection has changed.
  const top = frame.scroll[frame.id]?.[1] ?? 0
  if (active.offsetTop < top || active.offsetTop + active.offsetHeight > top + list.clientHeight)
    frame.scroll[frame.id] = [
      0,
      Math.max(0, active.offsetTop - (list.clientHeight - active.offsetHeight) / 2),
    ]
}
const sheet = (heading: string, body: string, cls: string) =>
  `<article class="frame pv-sheet pv-${cls}">${title(heading)}${close()}<div class="pv-body">${body}</div></article>`
const avatar = (id: string) => `<span class="pv-face">${friendArt(id)}</span>`
const prize = (id: string, label = rewardName(id)) =>
  `<span class="pv-prize">${rewardArt(id)}<b>${label}</b></span>`
const boosterPrize = (id: string) =>
  `<span class="pv-prize">${boosterArt(id as Booster)}<b>${boosterLabel(id as Booster)}</b></span>`
const milestone = (at: number, photoLabel?: string) => {
  const item = social.milestones.find((m) => m.at === at)!
  if (!item.decor) return item.boosters.map(boosterPrize).join('')
  return prize(item.decor, item.decor === 'photo' ? photoLabel : undefined)
}
const text = (after: number, repeat = false) => {
  if (repeat)
    return [
      tr(
        'В нашей лавке сегодня много гостей. Пришлёшь цветы к открытию?',
        'Lots of visitors today! Could you send flowers for the shop?',
      ),
      tr('Как раз вовремя! Ставлю цветы у входа.', 'Just in time! I’ll set these by the entrance.'),
    ]
  return (
    {
      10: [
        tr(
          'Для мамы я плету венок. Не хватает двух цветков. Поможешь?',
          'I’m weaving a wreath for Mum. Can you help me find the last two flowers?',
        ),
        tr(
          'Мама улыбнулась! Узнала ромашки из бабушкиного сада.',
          'Mum smiled! She recognised the daisies from Grandma’s garden.',
        ),
      ],
      18: [
        tr(
          'Орешки спрятаны. Хочу отметить тайники яркими цветами!',
          'I’ve hidden my acorns. I need bright flowers to mark the hiding places!',
        ),
        tr(
          'Теперь я найду свои запасы даже под листьями.',
          'Now I can find my acorns even under the leaves.',
        ),
      ],
      27: [
        tr(
          'Помнишь нашу свадьбу? Давай снова украсим арку.',
          'Remember our wedding? Let’s dress up the arch again.',
        ),
        tr(
          'Я снова под аркой, а в воздухе пахнет лавандой.',
          'Under the arch again, with lavender in the air.',
        ),
      ],
      36: [
        tr(
          'Малыш впервые переплыл пруд. Встретим его с букетом?',
          'My little one swam across the pond! Shall we greet him with flowers?',
        ),
        tr('Смотри, он привёл за собой всех утят!', 'Look, he brought all the other ducklings!'),
      ],
      44: [
        tr(
          'На закате я зажгу фонарь на пристани. Подберёшь цветы в тон?',
          'I’ll light a lantern on the jetty at sunset. Can you match the colours?',
        ),
        tr(
          'Лодочники видят твои цветы с другого берега!',
          'The boat crew can see your flowers from across the river!',
        ),
      ],
      54: [
        tr(
          'Чай уже заварен. Помоги мне украсить стол для друзей.',
          'The tea is ready. Could you help set the table for our friends?',
        ),
        tr('Я оставила тебе место под цветущей веткой.', 'I saved you a seat under the blossoms.'),
      ],
      61: [
        tr(
          'Пишу вечерний сад. Эти три оттенка мне никак не удаются!',
          'I’m painting the garden at dusk. I can’t quite mix these three shades!',
        ),
        tr(
          'Вот он, последний луч заката. Теперь я знаю, как его написать.',
          'That last ray of sunlight! Now I know how to paint it.',
        ),
      ],
      67: [
        tr(
          'Из ярмарочной палатки выросла целая выставка. Добавим редкие сорта?',
          'My little fair stall is now an exhibition! Shall we add a few rare flowers?',
        ),
        tr(
          'Зрители просят оставить выставку до весны!',
          'Visitors want the exhibition to stay until spring!',
        ),
      ],
      74: [
        tr(
          'По цветку из каждой лавки. Составим букет на память о нашем пути?',
          'One flower from each shop. Shall we make a bouquet to remember our journey?',
        ),
        tr(
          'Три цветка, а сколько воспоминаний! Поставим их в саду.',
          'Three flowers, so many memories! Let’s give them a place in the garden.',
        ),
      ],
    } as Record<number, string[]>
  )[after]
}
type Entry = Omit<RequestCard, 'kind'> & { kind: RequestCard['kind'] | 'visit' }
const readyLetter = (item: Entry) =>
  item.kind !== 'visit' && item.active && !item.done && item.missing.length === 0
export function hasReadyLetter(p: Bloom) {
  return board(p).some(readyLetter)
}
const visitDone = (p: Bloom, id: string) =>
  people.visits.some((v) => v.friend === id && p.friends.visits.includes(v.level))
const letterDone = (p: Bloom, id: string) =>
  people.letters.some((l) => l.friend === id && p.friends.letters.includes(l.after))

function entries(p: Bloom, tab: string): Entry[] {
  if (tab !== 'visits') return board(p)
  return people.visits
    .filter((v) => v.level <= cap(p.cleared))
    .map((v) => ({
      kind: 'visit',
      title: levelTitle(v.level),
      id: visitId(v.level),
      after: v.level,
      friend: v.friend,
      done: p.friends.visits.includes(v.level),
      active: p.garden.wishes.includes(v.request),
      coins: 0,
      sun: v.sun,
      canAccept: false,
      canSwap: false,
      needs: [v.request],
      missing: p.garden.known.includes(v.request) ? [] : [v.request],
    }))
}
const payment = (item: Entry | FriendAward) =>
  [
    item.coins ? cash(item.coins) : '',
    item.sun ? sun(item.sun) : '',
    item.booster ? boosterPrize(item.booster) : '',
    item.decor ? prize(item.decor) : '',
  ].join('')
const flowerTile = (p: Bloom, id: string) => {
  const known = p.garden.known.includes(id)
  return btn(
    'letter-flower',
    bloomArt(id) + `<span>${varietyName(id)}</span>` + (known ? tick() : lock()),
    id,
    'pv-flower tile',
    varietyName(id) + ' · ' + (known ? tr('В саду', 'In your garden') : tr('Рецепт', 'Recipe')),
  )
}

function body(p: Bloom, item: Entry) {
  const { id, done, after, friend, active, missing, canAccept, canSwap } = item
  const visit = item.kind === 'visit'
  const extra = !done && (visit ? visitDone(p, friend) : item.kind === 'story' && letterDone(p, friend))
  const sender = friendName(friend) + (extra ? tr(' · Сердце уже получено', ' · Heart already earned') : '')
  const prompt = visit
    ? done
      ? tr('Спасибо за цветы из твоего сада!', 'Thank you for the flowers from your garden!')
      : visitTiming()
    : text(after, item.kind === 'repeat')[Number(done)]
  const action = (act: string, label: string, look: string = 'teal', disabled = false) =>
    btn(act, label, id, 'pill ' + look, '', disabled)
  const open = missing.length
    ? btn('letter-flower', img('greenhouse') + tr('Рецепт', 'Recipe'), missing[0], 'pill teal')
    : ''
  const swap = canSwap ? action('swap-letter', tr('Заменить 1 раз', 'Swap once'), 'amber') : ''
  const buttons = done
    ? visit
      ? btn('back', tr('Назад', 'Back'), '', 'pill teal')
      : action('read-thanks', tr('Вспомнить', 'Replay'), 'lime')
    : visit
      ? open + action('visit-level', tr('Уровень ', 'Level ') + after, 'lime')
      : active
        ? action('defer-letter', tr('Отложить', 'Set aside'), 'amber') +
          (open || action('deliver-letter', img('gift') + tr('Вручить', 'Deliver'), 'lime')) +
          swap
        : swap +
          action(
            'accept-letter',
            canAccept ? tr('Принять', 'Accept') : tr('Лимит писем', 'At capacity'),
            'lime',
            !canAccept,
          )
  const line = done
    ? tr('Вручено', 'Delivered')
    : visit
      ? active
        ? tr('Сорт отмечен для сада', 'Saved for the garden')
        : tr('Из резерва сада', 'From the garden reserve')
      : !canAccept && !active
        ? tr('Отложи одно из активных писем.', 'Set an active letter aside first.')
        : item.kind === 'repeat'
          ? tr('Без срока · Цветы остаются · Без сердец', 'No deadline · Keep flowers · No hearts')
          : tr('Без срока. Цветы остаются в саду.', 'No deadline. You keep your flowers.')
  return `<section class="pv-letter">
   <header>${avatar(friend)}<div><small>${sender}</small><h2>${item.title}</h2></div></header>
   <p>${prompt}</p>
   <div class="pv-needs">${item.needs.map((s) => flowerTile(p, s)).join('')}</div>
   <div class="pv-payment">${done ? tick() : ''}${payment(item)}</div>
   <aside>${line}</aside>
   <footer>${buttons}</footer>
 </section>`
}

function boardView(p: Bloom, f: Frame) {
  const visiting = f.id === 'visits'
  const list = entries(p, f.id)
  const selected =
    list.find((l) => l.id === f.pick) ??
    list.find(readyLetter) ??
    list.find((l) => l.active) ??
    list.find((l) => l.kind === 'repeat') ??
    list.find((l) => !l.done) ??
    list[0]
  const nav = (visit: boolean) =>
    btn(
      'request-tab',
      visit ? visits() : letters(),
      visit ? 'visits' : 'letters',
      'pill ' + (visiting === visit ? 'lime' : 'teal'),
      '',
      false,
      visiting === visit,
    )
  const cards = list
    .map((l) => {
      const ready = readyLetter(l)
      const hint = l.done
        ? tick()
        : ready
          ? '<span class="pv-pin pv-ready" aria-hidden="true">!</span>'
          : l.active
            ? '<span class="pv-pin"></span>'
            : l.kind === 'repeat'
              ? img('gift')
              : ''
      const status = l.done
        ? tr(' · вручено', ' · delivered')
        : ready
          ? tr(' · можно вручить', ' · ready to deliver')
          : l.active
            ? tr(' · отмечено', ' · pinned')
            : ''
      const n = l.kind === 'visit' ? '№' + l.after + ' · ' : ''
      return btn(
        'read-letter',
        avatar(l.friend) + `<span><b>${friendName(l.friend)}</b>${n}${l.title}</span>${hint}`,
        l.id,
        'tile pv-note' + (selected === l ? ' pv-current' : '') + (l.done ? ' pv-done' : ''),
        friendName(l.friend) + ' · ' + n + l.title + status,
        false,
        selected === l,
      )
    })
    .join('')
  const count = visiting
    ? list.filter((x) => x.done).length + ' / ' + list.length
    : p.friends.active.length + ' / ' + letterSlots(p)
  const helper = visiting ? tr('Вручено', 'Delivered') : tr('Активные', 'Active')
  const total = heartTotal(p)
  const friends = btn(
    'friends',
    heart() + total,
    '',
    'pv-board-hearts',
    album() + ' · ' + total + ' / ' + allHearts,
  )
  const locked =
    tr('Первое письмо придёт после уровня ', 'Your first letter arrives after level ') + social.lettersAfter
  const empty = visiting
    ? tr('Первый визит на уровне ', 'Your first visitor comes in level ') + people.visits[0].level
    : locked
  return sheet(
    requests(),
    `<aside class="pv-stack">
    <nav>${nav(false)}${nav(true)}</nav>
    <div class="pv-list" data-scroll="${f.id}">${cards}</div>
    <div class="pv-count">${helper}<b>${count}</b>${friends}</div>
   </aside>${selected ? body(p, selected) : `<section class="pv-blank">${img('orders')}<h2>${empty}</h2></section>`}`,
    'board',
  )
}

function albumView(p: Bloom) {
  const cards = friendIds
    .map((id) => {
      const n = hearts(p, id)
      const when = tr('Уровень ', 'Level ') + friendInfo(id).meet
      return btn(
        'meet',
        avatar(id) + `<b>${friendName(id)}</b>` + (n ? row(n) : `<small>${img('lock')}${when}</small>`),
        id,
        'tile pv-member' + (n ? '' : ' pv-unmet'),
        friendName(id) + ' · ' + (n ? n + '/3' : when),
      )
    })
    .join('')
  const total = heartTotal(p)
  const canGather = festivalReady(p)
  const invited = canGather && !p.friends.photo
  const lockedPhoto = tr('Фото · №', 'Photo · Lv. ') + campaign.length
  const track = social.milestones
    .map((m) => {
      // Reaching the final milestone opens the gathering. The actual photo
      // appears in the garden only when the player takes it.
      const photo = m.decor === 'photo'
      const earned = photo ? p.friends.photo : p.friends.rewards.includes(m.at)
      const invitation = photo && invited
      const label = photo && !canGather ? lockedPhoto : undefined
      const status = earned ? tick() : invitation ? img('star') : lock()
      const cls = earned ? ' pv-earned' : invitation ? ' pv-invited' : ''
      return `<div class="pv-step${cls}"><b>${heart()}${m.at}</b>${milestone(m.at, label)}${status}</div>`
    })
    .join('')
  const launch = canGather
    ? btn('festival', p.friends.photo ? picture() : reunion(), '', 'pill lime')
    : letterSlots(p)
      ? btn('board', img('orders') + requests(), '', 'pill teal')
      : btn('board', img('lock') + requests() + ' · ' + social.lettersAfter, '', 'pill teal', '', true)
  const note = invited
    ? tr('Все собрались! Сделаем общее фото?', 'Everyone’s here! Shall we take a group photo?')
    : total === allHearts && !canGather
      ? tr('Праздник после уровня ', 'Party after level ') + campaign.length
      : tr(
          'Три сердца за знакомство, визит и письмо.',
          'Earn hearts by meeting, serving and answering each friend.',
        )
  return sheet(
    album(),
    `<div class="pv-book"><div class="pv-members">${cards}</div>
   <section class="pv-track"><h2>${heart()} ${total} / ${allHearts}</h2>${track}</section></div>
   <div class="pv-bridge"><p>${note}</p>${launch}</div>`,
    'album',
  )
}

function stage(p: Bloom, id: Friend) {
  return `<div class="pv-stage pv-${id}">${postcard(id)}
 <div class="pv-hero">${friendArt(id)}</div><div class="pv-prop">${rewardArt(stageProp(p, id))}</div>
 </div>`
}
const activity = (id: Friend) =>
  ({
    lea: tr('Сплести венок', 'Weave a wreath'),
    rik: tr('Выбрать цветок', 'Choose flower'),
    marta: tr('Фото у арки', 'Wedding photo'),
    flora: tr('Другой пейзаж', 'Next landscape'),
    oli: tr('В лодку', 'Go sailing'),
    mei: tr('Выпить чаю', 'Have some tea'),
  })[id]
function greeting(p: Bloom, id: Friend) {
  const visit = visitDone(p, id)
  const letter = letterDone(p, id)
  if (visit && letter)
    return {
      lea: tr(
        'Мы с мамой сберегли семена. Весной у каждого друга будет своя полянка!',
        'Mum and I saved the seeds. Next spring every friend will have a little meadow!',
      ),
      rik: tr(
        'Помнишь наш первый лоток? Теперь к нам на выставку едут издалека.',
        'Remember our first stall? Visitors travel for miles to see our exhibition now.',
      ),
      marta: tr(
        'С тех пор под аркой побывали все мои друзья. Спасибо за наш праздник!',
        'All my friends have stood under our arch now. Thank you for the celebration!',
      ),
      flora: tr(
        'Твои цветы научили меня рисовать закаты. Возьми картину на память!',
        'Your flowers taught me to paint sunsets. Keep a painting to remember me by!',
      ),
      oli: tr(
        'Я назвал лодку «Ромашка». Место у самого носа всегда твоё!',
        'I named the boat Daisy. You’ll always have the seat up front!',
      ),
      mei: tr(
        'Теперь ты завязываешь бант быстрее меня. Давай научим наших друзей!',
        'You tie a bow faster than I do now. Shall we teach our friends?',
      ),
    }[id]
  if (id === 'marta' && p.cleared < rules.chapterSize)
    return tr(
      'Мы нашли место для свадьбы. Поставим скамейку рядом с аркой?',
      'We chose our wedding spot. Could we put a bench next to the arch?',
    )
  if (id === 'oli' && p.cleared < world.restorations[3])
    return tr(
      'Хочу снова запустить старую мельницу. Первая доска пойдёт на лодку!',
      'I’ll get the old mill running. The first plank is for my boat!',
    )
  return requestGreeting(p, id) ?? friendInfo(id).line
}
function meetView(p: Bloom, id: Friend) {
  const n = hearts(p, id)
  const info = friendInfo(id)
  const hero = `<section class="pv-place">${stage(p, id)}<h2>${info.place}</h2>${btn('friend-scene', activity(id), id, 'pill lime')}</section>`
  const records = people.visits
    .filter((v) => v.friend === id)
    .map((v) => ({ id: visitId(v.level), n: v.level, done: p.friends.visits.includes(v.level) }))
  const notes = people.letters
    .filter((l) => l.friend === id)
    .map((l) => ({ id: letterId(l.after), n: l.after, done: p.friends.letters.includes(l.after) }))
  const history = (list: typeof records, visit: boolean) => {
    const done = list.some((x) => x.done)
    const next = list.find((x) => !x.done) ?? list[0]
    const open = next.n <= (visit ? cap(p.cleared) : p.cleared)
    const heading = visit ? tr('Визит', 'Visit') : tr('Письмо', 'Letter')
    const extra = done && !next.done
    const line = extra
      ? visit
        ? tr('Ещё на №', 'Extra at Lv. ')
        : tr('Ещё после №', 'Extra after Lv. ')
      : visit
        ? tr('Уровень ', 'Level ')
        : tr('После уровня ', 'After level ')
    const status = done ? tr(' · сердце получено', ' · heart earned') : ''
    return btn(
      visit && !letterSlots(p) ? 'visit-level' : 'board',
      `${done ? heart() : heart(false)}<strong>${heading}</strong><small>${line}${next.n}</small>${open ? icon('right') : img('lock')}`,
      next.id,
      'tile pv-record' + (done ? ' pv-fulfilled' : ''),
      heading + status + ' · ' + line + next.n,
      !open,
    )
  }
  const detail = `<div class="pv-story">
   ${row(n)}<p>${greeting(p, id)}</p>
   <div class="pv-history">${history(records, true)}${history(notes, false)}</div>
   <div class="pv-perk${n === 3 ? ' pv-active' : ''}">${n === 3 ? img('star') : img('lock')}<b>${info.bonus}</b></div>
 </div>`
  return sheet(friendName(id), hero + detail, 'profile')
}

function giftFlowers(needs: string[]) {
  // Repeated requests may include several shades of a single species. The
  // basket preserves every requested cultivar outside the one-shade editor.
  if (new Set(needs.map(kind)).size !== needs.length)
    return `<div class="pv-basket">${needs.map((id) => bloomArt(id)).join('')}${rewardArt('leaBasket')}</div>`
  return bouquetArt(bouquet(needs, { shape: needs.length === 3 ? 'cloud' : 'classic' }))
}
function delivery(p: Bloom, item: Entry, grant?: FriendAward, gained = false) {
  const medals =
    grant?.milestones.map((at) => milestone(at, tr('Праздник открыт', 'Party unlocked'))).join('') ?? ''
  const friend = friendIds.find((id) => id === item.friend)
  const count = hearts(p, item.friend)
  const friendship =
    gained && friend
      ? `<div class="pv-friend-gain">${row(count)}${count === 3 ? `<span>${friendInfo(friend).bonus}</span>` : ''}</div>`
      : ''
  const words = text(item.after, item.kind === 'repeat')[1]
  const present = `<div class="pv-stage pv-presentation">${postcard(item.friend)}
 <div class="pv-hero">${friendArt(item.friend)}</div><div class="pv-surprise">${giftFlowers(item.needs)}</div>
 <div class="pv-cheer">${heart()}${heart()}${heart()}</div></div>`
  return sheet(
    friendName(item.friend),
    present +
      `<div class="pv-thanks">${friendship || `<h2>${item.title}</h2>`}<p>${words}</p>
  <div class="pv-payment">${grant ? payment(grant) : tick() + tr('Вручено', 'Delivered')}</div>
  ${medals ? `<div class="pv-new">${medals}</div>` : ''}
  ${btn('back', gotIt(), '', 'pill lime')}</div>`,
    'delivery',
  )
}
function photo(p: Bloom, mode: string) {
  const wedding = mode === 'marta'
  const ready = p.friends.photo || wedding
  const together = wedding ? ['marta'] : gardenFriends(p, true)
  const caption = wedding ? activity('marta') : ready ? picture() : reunion()
  const photo = `<div class="pv-shot${ready ? ' pv-print' : ''}">${postcard(wedding ? 'marta' : 'festival')}
  <div class="pv-row">${together.map((id) => `<span>${friendArt(id)}</span>`).join('')}</div>
  <div class="pv-border">${Array.from({ length: 10 }, (_, i) => bloomArt(['daisy.white', 'tulip.red', 'daisy.yellow', 'camellia.red'][i % 4])).join('')}</div>
 </div>`
  const action = ready
    ? btn('back', gotIt(), '', 'pill lime')
    : btn('take-photo', tr('Сделать фото', 'Take photo'), '', 'pill lime')
  return sheet(
    caption,
    photo +
      `<footer><h2>${wedding ? friendName('marta') : heart() + heartTotal(p) + ' / ' + allHearts}</h2>${action}</footer>`,
    'festival',
  )
}

export function installPeople(ui: UI) {
  let last: { item: Entry; grant?: FriendAward; gained?: boolean } | undefined
  const save = () => ui.save() || !ui.protected
  const openBoard = (id: string) => {
    if (!letterSlots(ui.p))
      return ui.notify(
        tr('Доска откроется после уровня ', 'Request board opens after level ') + social.lettersAfter,
      )
    const tab = id.startsWith('visit-') ? 'visits' : 'letters'
    const previous = ui.stack.find((f) => f.page === 'board')
    if (previous) {
      if (id) {
        previous.id = tab
        previous.pick = id
        delete previous.scroll[tab]
      }
      ui.until('board')
      return
    }
    ui.open('board', tab, id)
  }
  ui.views.board = { modal: true, label: requests, html: (f) => boardView(ui.p, f), mounted: mount }
  ui.views.friends = { modal: true, label: album, html: () => albumView(ui.p), mounted: mount }
  ui.views.meet = { modal: true, label: album, html: (f) => meetView(ui.p, f.id as Friend), mounted: mount }
  ui.views.delivery = {
    modal: true,
    label: () => tr('Вручение', 'Delivery'),
    html: () => delivery(ui.p, last!.item, last!.grant, last!.gained),
    mounted: mount,
  }
  ui.views.festival = { modal: true, label: reunion, html: (f) => photo(ui.p, f.id), mounted: mount }
  ui.actions.board = openBoard
  ui.actions.friends = () =>
    ui.stack.some((f) => f.page === 'friends') ? ui.until('friends') : ui.open('friends')
  ui.actions.meet = (id) => {
    const f = friendIds.find((x) => x === id)
    if (!f) return
    if (!hearts(ui.p, id))
      return ui.notify(tr('Знакомство на уровне ', 'Meet at level ') + friendInfo(f).meet)
    ui.open('meet', id)
  }
  ui.actions.festival = () => {
    if (festivalReady(ui.p)) ui.open('festival')
  }
  ui.actions['take-photo'] = () => {
    if (ui.top.page !== 'festival' || !takePhoto(ui.p) || !save()) return
    ui.play('star')
    ui.draw()
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      ui.screen
        .querySelector('.pv-shot')
        ?.animate([{ filter: 'brightness(3)' }, { filter: 'brightness(1)' }], { duration: 420 })
  }
  ui.actions['friend-scene'] = (id) => {
    if (ui.top.page !== 'meet' || ui.top.id !== id) return
    if (id === 'rik') {
      const flower = ui.p.friends.gallery || base(0)
      ui.open('colors', 'rik:' + kind(flower), flower)
      return
    }
    if (id === 'marta') {
      if (ui.p.cleared < rules.chapterSize)
        return ui.notify(tr('Свадьба на уровне ', 'Wedding in level ') + rules.chapterSize)
      ui.open('festival', 'marta')
      return
    }
    if (id === 'flora' && nextLandscape(ui.p)) ui.change()
    ui.play(id === 'oli' ? 'water' : id === 'mei' ? 'ship' : 'plant')
    const spot = ui.screen.querySelector('.pv-stage')
    if (!spot) return
    spot.classList.remove('pv-play')
    void spot.getBoundingClientRect()
    spot.classList.add('pv-play')
  }
  ui.actions['choose-rik'] = (id) => {
    if (ui.top.page === 'colors' && ui.top.id.startsWith('rik:') && displayFlower(ui.p, id) && save())
      ui.back()
  }
  ui.actions['request-tab'] = (id) => {
    if (ui.top.page !== 'board' || ui.top.id === id) return
    ui.top.id = id
    ui.top.pick = ''
    ui.draw()
  }
  ui.actions['read-letter'] = (id) => {
    if (ui.top.page !== 'board') return
    ui.top.pick = id
    ui.draw()
  }
  ui.actions['letter-flower'] = (id) => {
    if (ui.p.garden.known.includes(id))
      ui.notify(varietyName(id) + tr(' уже в саду', ' is already in your garden'))
    else ui.open('recipe', id)
  }
  ui.actions['accept-letter'] = (id) => {
    if (ui.top.page === 'board' && acceptLetter(ui.p, id)) ui.change()
  }
  ui.actions['defer-letter'] = (id) => {
    if (ui.top.page === 'board' && deferLetter(ui.p, id)) ui.change()
  }
  ui.actions['swap-letter'] = (id) => {
    if (ui.top.page !== 'board') return
    const next = swapLetter(ui.p, id)
    if (!next) return
    ui.top.pick = next.id
    ui.change()
  }
  ui.actions['visit-level'] = (id) => {
    const visit = people.visits.find((v) => visitId(v.level) === id)
    if (visit && visit.level <= cap(ui.p.cleared)) ui.act('prepare', visit.level + '.' + social.visitPart)
  }
  ui.actions['read-thanks'] = (id) => {
    const item = board(ui.p).find((x) => x.id === id && x.done)
    if (!item || ui.top.page !== 'board') return
    last = { item }
    ui.open('delivery', id)
  }
  ui.actions['deliver-letter'] = (id) => {
    if (ui.top.page !== 'board') return
    const item = board(ui.p).find((x) => x.id === id)
    if (!item) return
    const before = hearts(ui.p, item.friend)
    const grant = deliverLetter(ui.p, id)
    if (!grant || !save()) return
    last = { item, grant, gained: hearts(ui.p, item.friend) > before }
    ui.play('star')
    ui.open('delivery', id)
  }
}
