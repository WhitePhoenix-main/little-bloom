import { tr } from '../i18n'
import { campaign, cap, chapter, config, garden, kind, rules, speciesName, varietyName } from './catalog'
import { chapterStars, levelStars, totalStars } from './campaign'
import { home as homeOf, gearFor, shops } from './equipment'
import { levelTitle } from './story'
import type { Payout } from './session'
import { friendArt, paintFriends } from './shopFriends'
import { stars } from './shifts'
import { hasReadyLetter, visitors, paintPeople } from './peopleView'
import { hasMail, postalRewards, paintPostal } from './mailView'
import { gardenTask } from './gardenTasks'
import { btn, icon, img, panel, wallet, type UI } from './ui'
import { setWorking } from './garden'
import { landscape } from './art/landscape'
import { cottage } from './art/cottage'
import { feature, restoredShrub } from './art/features'
import { bloomArt, fitArt } from './art/draw'
import { EstateCamera, bindCamera } from './estateCamera'
import type { Bloom } from './profile'
import './world.css'
const m = config.world
const prime = 'daisy.yellow'
const notPlanted = (p: Bloom) =>
  p.cleared >= rules.gardenAfter &&
  !p.garden.known.includes(prime) &&
  !p.garden.pots.some((x) => x.id === prime)
const pendingGift = (p: Bloom) => notPlanted(p) && !p.giftDeferred
const worldLabel = () => tr('Цветочное поместье', 'Bloom Estate')
const returnLabel = () => tr('К обзору', 'Overview')
const zoomOut = () => tr('Отдалить', 'Zoom out')
const zoomIn = () => tr('Приблизить', 'Zoom in')
const navLabel = () => tr('Куда пойдём?', 'Where to?')
const houseLabel = () => tr('Усадьба', 'Manor')
const giftLabel = () => tr('Подарок Леи', 'Lea’s gift')
const toolsLabel = () => tr('Улучшения', 'Upgrades')
const bedsLabel = () => tr('Рабочая клумба', 'Shop flower bed')
const settingsLabel = () => tr('Настройки', 'Settings')
const ownLabel = () => tr('Моя лавка', 'My shop')
const seedLabel = () => tr('В теплицу', 'Greenhouse')
const estateLabel = () => tr('Сад', 'Garden')
const names = () => [
  tr('Лесная лавка', 'Forest shop'),
  tr('Озёрная пристань', 'Lake pier'),
  tr('Восточный сад', 'Eastern garden'),
]
const locksAt = (n: number) => tr('Откроется после уровня ', 'Complete level ') + n + tr('', ' to unlock')
const phase = (p: Bloom) => m.restorations.filter((n) => n <= p.cleared).length - 1
const offset = (p: Bloom) => chapter(p.cleared) - 1
const saved = (ui: UI) => ui.save() || !ui.protected
type Landmark = {
  at: number[]
  name: string
  action: string
  id?: number | string
  art: string
  after?: number
  tag?: string
  label?: boolean
  spot?: boolean
  hint?: boolean
}
function landmarks(p: Bloom) {
  const marks: Landmark[] = []
  const { glass, mill, manor, fountain, album, mail, notice, own } = m.buildings
  const begin = rules.gardenAfter
  const levels = names()
  const hasSeed = pendingGift(p)
  const ripe = p.garden.pots.some((x) => !x.left)
  const lockedHouse = tr('Теплица', 'Greenhouse')
  const study = tr('Селекция', 'Breeding')
  marks.push({ at: manor, name: houseLabel(), action: 'manor', art: '@manor:' + phase(p), label: true })
  marks.push({
    at: glass,
    name: lockedHouse,
    action: hasSeed && !ripe ? 'seeds' : 'greenhouse',
    art: '@glass',
    after: begin,
    label: true,
    hint: hasSeed || ripe,
  })
  marks.push({
    at: mill,
    name: study,
    action: 'breeding',
    art: '@mill',
    after: rules.breedingAfter,
    label: true,
  })
  marks.push({
    at: fountain,
    name: tr('Солнечный фонтан', 'Sun fountain'),
    action: 'fountain',
    art: 'fountain',
    after: begin,
  })
  marks.push({ at: album, name: tr('Альбом', 'Album'), action: 'album', art: 'album', after: begin })
  marks.push({
    at: mail,
    name: tr('Почта', 'Mail'),
    action: 'mail',
    art: 'mail',
    after: config.mail.opensAt - 1,
    hint: hasMail(p),
  })
  marks.push({
    at: notice,
    name: tr('Доска заказов', 'Request board'),
    action: 'board',
    art: 'notice',
    after: m.taskAfter,
    hint: hasReadyLetter(p),
  })
  marks.push({
    at: own,
    name: ownLabel(),
    action: 'pavilion',
    art: '@own:' + Number(p.cleared === campaign.length),
    after: campaign.length,
    label: true,
  })
  for (const [index, at] of m.shops.entries())
    marks.push({
      at: [...at, m.shopSize[index]],
      name: levels[index],
      action: 'zone',
      id: index,
      art: '@' + shops[index],
      after: index * rules.chapterSize,
      label: true,
      spot: index === offset(p) && p.cleared < campaign.length,
    })
  for (const [index, at] of m.beds.entries()) {
    const id = p.garden.active[index],
      opened = p.garden.known.includes(id)
    if (!opened) continue
    marks.push({
      at: [...at, 152],
      name: bedsLabel() + ' · ' + speciesName(index),
      action: 'working',
      id: index,
      art: 'crop' + (opened ? ':' + id : ''),
      after: Math.max(begin, garden.unlockAtLevel[index] - 1),
      tag: 'field',
    })
  }
  for (const [index, at] of m.decor.entries()) {
    if (p.cleared < garden.bedsAfter[index]) continue
    marks.push({
      at: [...at, 124],
      name: tr('Клумба ', 'Flower bed ') + (index + 1),
      action: 'decor',
      id: index,
      art: ['decor', ...p.garden.beds[index]].join(':'),
      after: garden.bedsAfter[index],
      tag: 'field decor',
    })
  }
  const monuments = [
    { at: m.monuments[0], art: 'arch', name: tr('Свадебная арка', 'Wedding arch') },
    { at: m.monuments[1], art: 'boat', name: tr('Лодка Оли', 'Oli’s boat') },
    {
      at: m.monuments[2],
      art: 'decor:camellia.red:peony.pink:chrysanthemum.yellow',
      name: tr('Праздник сакуры', 'Cherry blossom festival'),
    },
  ]
  for (const [i, t] of monuments.entries())
    if (p.cleared >= (i + 1) * rules.chapterSize)
      marks.push({
        ...t,
        action: 'memories',
        id: (i + 1) * rules.chapterSize,
        tag: 'monument ' + t.art.split(':')[0],
      })
  return marks
}
export const stamp = (key: string) => `<i data-land-art="${key}"></i>`
export function paintMap(host: HTMLElement) {
  fitArt(host, 'canvas[data-shrub]', (node) => restoredShrub(node.dataset.shrub!))
  // Reattach the detailed sprites between window changes. Only repeated empty
  // flower beds need a copy. No image serialization or new backdrop per view.
  for (const slot of host.querySelectorAll<HTMLElement>('[data-land-art]')) {
    const key = slot.dataset.landArt!
    const item = key.startsWith('@') ? cottage(key.slice(1)) : feature(key)
    if (item.isConnected) {
      const copy = document.createElement('canvas')
      copy.width = item.width
      copy.height = item.height
      copy.getContext('2d')!.drawImage(item, 0, 0)
      slot.append(copy)
    } else {
      item.dataset.pooled = ''
      slot.append(item)
    }
  }
}
function marker(ui: UI, o: Landmark) {
  const p = ui.p
  const [x, y, size] = o.at
  const locked = (o.after ?? 0) > p.cleared
  const symbol = locked
    ? img('lock') + (o.label ? '<strong>' + o.after + '</strong>' : '')
    : o.hint
      ? '<b class="alert-dot">!</b>'
      : ''
  const pin = o.label
    ? `<span class="place-name">${symbol}${o.name}</span>`
    : o.art === 'decor'
      ? '<b class="seed-plus">' + icon('plus') + '</b>'
      : symbol
        ? `<span class="place-lock">${symbol}</span>`
        : ''
  const spot = o.spot ? `<span class="arrival">${cap(p.cleared)}</span>` : ''
  const label = locked
    ? o.name + ' · ' + locksAt(o.after!)
    : o.action === 'board' && o.hint
      ? o.name + tr(' · Можно вручить цветы', ' · Flowers ready to give')
      : o.name
  const action = locked && o.action !== 'zone' ? 'locked' : o.action
  const identity = action === 'locked' ? o.after : o.id
  const classes = [
    'estate-token',
    o.tag ?? '',
    o.label ? 'named' : '',
    o.action === 'zone' ? 'destination' : '',
    o.spot ? 'present' : '',
    locked ? 'future' : '',
  ].join(' ')
  const site = ui.actions[action]
    ? btn(action, stamp(o.art) + pin + spot, identity, classes, label)
    : `<i class="${classes}" aria-hidden="true">${stamp(o.art)}</i>`
  return `<div class="lot" style="left:${x}px;top:${y}px;--size:${size}px;z-index:${y}">${site}</div>`
}
const box = (act: string, pic: string, name: string, id: number | string = '', badge = false) =>
  btn(
    act,
    img(pic) + `<span>${name}</span>` + (badge ? '<b class="alert-dot">!</b>' : ''),
    id,
    'travel-link',
    name,
  )
function hud(p: Bloom) {
  const n = cap(p.cleared),
    post = p.cleared === campaign.length
  const onNext = post ? ownLabel() : tr('Играть', 'Play') + ' · ' + n
  const top = `<div class="estate-bank price">${wallet(p, 'coins')}${wallet(p, 'sun')}<span class="currency">${img('star')}${totalStars(p)}</span></div>`
  const corner = `<div class="estate-top line">${btn('settings', img('gear'), '', 'round', settingsLabel())}</div>`
  const right = `<div class="map-tools">${btn('zoom', icon('plus'), '+', 'round teal', zoomIn())}${btn('zoom', icon('minus'), '-', 'round teal', zoomOut())}</div>`
  const seed = notPlanted(p)
    ? '<div class="seed-shortcut">' + box('seeds', 'gift', giftLabel(), '', true) + '</div>'
    : ''
  const free =
    p.cleared >= rules.chapterSize ? box('free', 'orders', tr('Свободная смена', 'Free shift')) : ''
  const ripe = p.garden.pots.some((pot) => pot.left === 0)
  const gardenLink =
    p.cleared >= rules.gardenAfter
      ? box('garden', 'garden', estateLabel(), '', ripe || hasReadyLetter(p))
      : ''
  const lower = `<div class="estate-shortcuts">${box('map', 'map', tr('Карта', 'Map'))}${box('basket', 'upgrades', toolsLabel())}${gardenLink}${free}</div>${seed}`
  const play = `<div class="play-flag">${btn(post ? 'pavilion' : 'prepare', icon('next') + onNext, n, 'pill lime', post ? ownLabel() : onNext + ' · ' + levelTitle(n))}</div>`
  return (
    top +
    corner +
    right +
    lower +
    play +
    `<div class="map-return">${btn('overview', icon('left') + returnLabel(), '', 'pill teal')}</div>`
  )
}
const slot = (i: number, first: number) =>
  first + Math.floor(Math.max(0, Math.min(rules.chapterSize - 1, i - first)) / m.localSteps) * m.localSteps
function milestones(p: Bloom, index: number, from: number) {
  const first = index * rules.chapterSize + 1
  const earlier = btn('earlier', icon('left'), '', 'round', tr('Раньше', 'Earlier'), from <= first)
  const later = btn(
    'later',
    icon('right'),
    '',
    'round',
    tr('Дальше', 'Later'),
    from + m.localSteps >= first + rules.chapterSize,
  )
  const steps = campaign
    .slice(from - 1, from - 1 + m.localSteps)
    .map(({ level: n, event }) => {
      const locked = n > cap(p.cleared)
      const filled = levelStars(p, n)
      const num = `<strong>${n}</strong>` + (locked ? img('lock') : filled ? stars(filled) : '')
      return btn(
        locked ? 'locked' : 'prepare',
        num,
        locked ? n - 1 : n,
        'round level-medal ' +
          (event ? 'festival ' : '') +
          (locked ? 'sealed' : filled ? 'won teal' : 'lime'),
        n + ' · ' + levelTitle(n) + (locked ? ' · ' + locksAt(n - 1) : ''),
      )
    })
    .join('')
  return earlier + steps + later
}
function shopBed(p: Bloom, i: number) {
  const id = p.garden.active[i]
  const bucket = gearFor(p, shops[homeOf(i)], [id]).buckets[0]
  const colors = p.garden.known
    .filter((v) => kind(v) === i)
    .map((c) => btn('sow', bloomArt(c), c, 'bed-choice' + (id === c ? ' chosen' : ''), varietyName(c)))
    .join('')
  return panel(
    bedsLabel(),
    `<div class="cultivar-hero">${bloomArt(id)}<div><h2>${varietyName(id)}</h2>
  <p>${names()[homeOf(i)]}</p>
  <p>${tr('Ведро', 'Bucket')} · ${bucket.capacity}  &nbsp; ${tr('Рост', 'Refill')} · ${String(bucket.seconds).replace('.', tr(',', '.'))} ${tr('с', 's')}</p></div></div>
  <div class="bed-options" data-scroll="colors">${colors}</div>
  <p>${tr('Сорт в ведре и новых заказах изменится со следующей смены.', 'Your bucket and new orders will use this variety next shift.')}</p>
  <div class="choices">${btn('varieties', img('album') + tr('Все цветы', 'All flowers'), i, 'pill teal')}${btn('upgrades', img('upgrades') + toolsLabel(), homeOf(i), 'pill lime')}</div>`,
    'small shop-bed',
  )
}

// A sign belongs to a world-space building. Hide just the text plate when it
// would be cut by the viewport or a fixed control. Keep the building, hit area
// and accessible name intact. Batch reads so panning needs a single layout.
function fitSigns(host: HTMLElement) {
  const clip = host.getBoundingClientRect()
  if (!clip.width || !clip.height) return
  const masks = Array.from(
    host.querySelectorAll(
      '.estate-bank,.map-return,.estate-top,.map-tools,.estate-shortcuts,.play-flag,.seed-shortcut,.level-rail:not([hidden])',
    ),
    (el) => el.getBoundingClientRect(),
  ).filter((r) => r.width && r.height)
  const signs = Array.from(host.querySelectorAll<HTMLElement>('.place-name,.arrival'), (el) => {
    const r = el.getBoundingClientRect()
    const m = r.height * 0.1
    const outside =
      r.top < clip.top + m || r.left < clip.left + m || r.right > clip.right - m || r.bottom > clip.bottom - m
    const obscured = masks.some(
      (box) =>
        r.left < box.right + m && r.top < box.bottom + m && r.right > box.left - m && r.bottom > box.top - m,
    )
    return { el, hide: r.width > 0 && (outside || obscured) }
  })
  for (const { el, hide } of signs) el.classList.toggle('obscured', hide)
}

export function installWorld(ui: UI) {
  const camera = new EstateCamera()
  let control: ReturnType<typeof bindCamera> | undefined
  let zone = -1,
    from = 0
  const select = (index: number) => {
    zone = index
    from = zone < 0 ? 0 : slot(cap(ui.p.cleared), 1 + index * rules.chapterSize)
  }
  const nearest = () => {
    const p = camera.pos
    let best = -1
    let distance = Math.hypot(p.x - m.home[0], p.y - m.home[1])
    m.shops.forEach(([x, y], i) => {
      const d = Math.hypot(p.x - x, p.y - y)
      if (
        d < distance &&
        Math.abs(p.x - x) < (camera.width / camera.scale) * 0.41 &&
        Math.abs(p.y - y) < (camera.height / camera.scale) * 0.36
      ) {
        best = i
        distance = d
      }
    })
    return best
  }
  const renderRoad = (host: HTMLElement) => {
    const rail = host.querySelector<HTMLElement>('.level-rail')!
    if (zone < 0) {
      rail.hidden = true
      return
    }
    rail.innerHTML = milestones(ui.p, zone, from)
  }
  function show(host: HTMLElement) {
    const scene = host.querySelector<HTMLElement>('.estate-canvas')!
    const rail = host.querySelector<HTMLElement>('.level-rail')!
    const corner = camera.project(0, 0)
    const z = camera.pos.zoom
    scene.style.transform = `translate3d(${corner.x}px,${corner.y}px,0) scale(${camera.scale})`
    // Keep a finger-sized target on small screens without enlarging the scenery.
    scene.style.setProperty('--token-hit', m.minTap / camera.scale + 'px')
    const focused = z >= m.levelsZoom
    const near = focused ? nearest() : -1
    if (near !== zone) {
      select(near)
      renderRoad(host)
    }
    host.classList.toggle('zoomed', z > 1.02 || Math.abs(camera.pos.x - m.center[0]) > 80)
    host.classList.toggle('at-shop', zone >= 0)
    if (zone >= 0) {
      const [x, y] = m.shops[zone]
      const pt = camera.project(x, y)
      rail.hidden = false
      const radius = rail.offsetWidth / 2 + 14
      const h = rail.offsetHeight
      const left = Math.min(camera.width - radius, Math.max(radius, pt.x))
      const top = Math.max(h * 1.35, Math.min(camera.height - h * 1.8, pt.y + h * 0.95))
      rail.style.transform = `translate3d(${left}px,${top}px,0) translate(-50%,-50%)`
    } else rail.hidden = true
    host.querySelector<HTMLButtonElement>('[data-act="zoom"][data-id="-"]')!.disabled = z <= 1
    host.querySelector<HTMLButtonElement>('[data-act="zoom"][data-id="+"]')!.disabled = z >= m.zoomMax
    fitSigns(host)
  }
  ui.views.world = {
    label: worldLabel,
    tabOrder(nodes) {
      // Landmarks stay mounted when the camera moves. Only tab to targets the
      // player can actually see, with the current shift and shortcuts first.
      const priority = (el: HTMLElement) =>
        el.closest('.play-flag')
          ? 0
          : el.closest('.estate-shortcuts, .seed-shortcut, .level-rail')
            ? 1
            : el.closest('.estate-canvas')
              ? 3
              : 2
      return nodes
        .filter((el) => {
          const r = el.getBoundingClientRect()
          if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
            return false
          return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
        })
        .sort((a, b) => priority(a) - priority(b))
    },
    html: () => {
      const p = ui.p
      return `<div class="estate-viewport"><div class="estate-canvas" style="width:${m.width}px;height:${m.height}px;--margin:${m.extra}px">
    ${landmarks(p)
      .map((o) => marker(ui, o))
      .join('')}
    <div class="weather"></div>${gardenMotion(p)}${visitors(p)}${postalRewards(p)}
    </div><nav class="level-rail" hidden></nav></div>${hud(p)}`
    },
    mounted: (host) => {
      const ground = landscape()
      host.querySelector('.estate-canvas')!.prepend(ground)
      paintMap(host)
      paintFriends(host)
      paintPeople(host)
      paintPostal(host)
      renderRoad(host)
      const viewport = host.querySelector<HTMLElement>('.estate-viewport')!
      control = bindCamera(viewport, camera, () => show(host))
      void document.fonts.ready.then(() => {
        if (host.isConnected) fitSigns(host)
      })
      host.addEventListener('keydown', (e) => {
        const dx = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0
        const dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
        if (dx || dy) {
          e.preventDefault()
          control?.pan(dx * camera.width * 0.2, dy * camera.height * 0.2)
        } else if (e.key === '+' || e.key === '=') ui.act('zoom', '+')
        else if (e.key === '-') ui.act('zoom', '-')
      })
    },
    unmount: () => {
      control?.stop()
      control = undefined
    },
    back: () => {
      if (ui.screen.classList.contains('zoomed')) control?.fly()
      else ui.act('settings')
    },
  }
  ui.views.map = {
    label: navLabel,
    modal: true,
    html: () => {
      const p = ui.p
      const items = ['@manor:' + phase(p), ...shops.map((key) => '@' + key)]
      return panel(
        navLabel(),
        `<div class="travel-list">${items
          .map((id, j) => {
            const i = j - 1,
              after = Math.max(0, i * rules.chapterSize),
              blocked = p.cleared < after
            const n = i < 0 ? houseLabel() : names()[i]
            const done =
              i < 0
                ? tr('Домой', 'Home')
                : blocked
                  ? img('lock') + ' ' + after
                  : img('star') + chapterStars(p, i) + ' / ' + rules.chapterSize * 3
            return btn('zone', stamp(id) + `<b>${n}</b><small>${done}</small>`, i, 'postcard', n)
          })
          .join('')}</div>
    <div class="choices">${btn('overview', img('map') + returnLabel(), '', 'pill teal')}${btn('go-next', icon('next') + tr('К уровню ', 'To level ') + cap(p.cleared), '', 'pill lime')}</div>`,
        'tour',
      )
    },
    mounted: paintMap,
  }
  ui.views.manor = {
    label: houseLabel,
    modal: true,
    html: () => {
      const p = ui.p,
        n = phase(p),
        next = m.restorations[n + 1]
      const desc = next
        ? tr('Следующее обновление дома после уровня ' + next, 'Next restoration after level ' + next)
        : tr('Усадьба восстановлена', 'Manor restored')
      return panel(
        houseLabel(),
        `<div class="estate-home">${stamp('@manor:' + n)}<div>
     <h2>${tr('Этап ', 'Stage ')}${n + 1} / ${m.restorations.length}</h2><p>${desc}</p>
     <p>${img('star')}${totalStars(p)} / ${campaign.length * 3}</p></div></div>
     <div class="choices">${btn('basket', img('upgrades') + toolsLabel(), '', 'pill lime')}${btn('map', img('map') + tr('Карта', 'Map'), '', 'pill teal')}</div>`,
        'small',
      )
    },
    mounted: paintMap,
  }
  ui.views.working = { modal: true, label: bedsLabel, html: (f) => shopBed(ui.p, Number(f.id)) }
  ui.views.seeds = {
    modal: true,
    label: giftLabel,
    back: () => ui.act('gift-later'),
    mounted: paintFriends,
    html: () =>
      panel(
        giftLabel(),
        `<div class="seed-portrait">${friendArt('lea')}${bloomArt(prime)}</div>
   <h2>${varietyName(prime)}</h2>
   <p>${tr('Семена солнечной ромашки из бабушкиного сада! Посади их в теплице. После одной победы ромашка расцветёт.', 'Sunshine daisy seeds from Grandma’s garden! Plant them in the greenhouse. One win and the daisy will bloom.')}</p>
   <div class="choices">${btn('gift-later', tr('Позже', 'Later'), '', 'pill teal')}${btn('gift-now', img('greenhouse') + seedLabel(), '', 'pill lime')}</div>`,
        'small gift-view',
        'gift-later',
      ),
  }
  const world = () => ui.open('world', '', '', 'root')
  const home = () => {
    world()
    if (pendingGift(ui.p)) ui.open('seeds')
  }
  ui.actions.home = () => {
    if (ui.p.run) return
    if (ui.p.payout) {
      delete ui.p.payout
      if (!saved(ui)) return
    }
    home()
  }
  ui.actions.prepareAgain = (id) => {
    world()
    ui.act('prepare', id)
  }
  ui.actions.afterShift = (raw) => {
    const payout = JSON.parse(raw) as Payout
    world()
    if (payout.firstLevel && payout.level % rules.chapterSize === 0)
      return ui.act('memories', String(payout.level))
    if (payout.free && payout.minimum !== undefined)
      return ui.act(
        'free',
        payout.shop + '.' + (payout.difficulty ?? config.free.minimum.indexOf(payout.minimum)),
      )
    if (pendingGift(ui.p)) return ui.open('seeds')
    if (!payout.free && payout.firstShift && ui.p.cleared < campaign.length)
      ui.act('prepare', String(cap(ui.p.cleared)))
  }
  ui.actions.map = () => ui.open('map')
  ui.actions.manor = () => ui.open('manor')
  ui.actions.locked = (id) => ui.notify(locksAt(Number(id)))
  ui.actions.working = (id) => ui.open('working', id)
  ui.actions.sow = (id) => {
    const changed = ui.p.garden.active[kind(id)] !== id
    if (kind(id) !== Number(ui.top.id) || !setWorking(ui.p, id)) return
    const note = changed ? gardenTask(ui, 'working') : ''
    ui.play('plant')
    ui.change()
    if (note) ui.notify(note)
  }
  ui.actions.varieties = (id) => ui.open('colors', 'album:' + id, ui.p.garden.active[Number(id)])
  ui.actions.basket = () => ui.act('upgrades', String(zone < 0 || zone > offset(ui.p) ? offset(ui.p) : zone))
  ui.actions.seeds = () => {
    if (notPlanted(ui.p)) ui.open('seeds')
  }
  ui.actions['gift-later'] = () => {
    if (!notPlanted(ui.p)) return
    ui.p.giftDeferred = true
    if (saved(ui)) ui.until('world')
  }
  ui.actions['gift-now'] = () => {
    if (!notPlanted(ui.p)) return
    ui.p.giftDeferred = true
    if (!saved(ui)) return
    const slot = garden.potsAfter.findIndex(
      (after, i) => after <= ui.p.cleared && !ui.p.garden.pots.some((x) => x.slot === i),
    )
    ui.open('greenhouse', prime, slot >= 0 ? String(slot) : '', 'replace')
  }
  ui.actions['go-next'] = () => ui.act('zone', String(offset(ui.p)))
  ui.actions.zone = (id) => {
    const i = Number(id)
    if (ui.top.page !== 'world') ui.until('world')
    if (i < 0) {
      control?.fly({ x: m.home[0], y: m.home[1] + m.zoneOffset, zoom: m.zoneZoom })
      return
    }
    const [x, y] = m.shops[i]
    const dx = i === 0 ? m.zoneOffsetX : i === 1 ? -m.zoneOffsetX : 0
    control?.fly({ x: x + dx, y: y - m.zoneOffset, zoom: m.zoneZoom })
    if (i > offset(ui.p)) ui.notify(locksAt(i * rules.chapterSize))
  }
  ui.actions.overview = () => {
    if (ui.top.page !== 'world') ui.until('world')
    control?.fly()
  }
  ui.actions.zoom = (sign) => control?.zoom(sign === '+' ? m.step : 1 / m.step)
  const turn = (d: number) => {
    const n = from + d * m.localSteps
    if (zone >= 0 && n > zone * rules.chapterSize && n <= (zone + 1) * rules.chapterSize) {
      from = n
      renderRoad(ui.screen)
      fitSigns(ui.screen)
    }
  }
  ui.actions.earlier = () => turn(-1)
  ui.actions.later = () => turn(1)
  return {
    home,
    reset: () => {
      camera.reset()
      select(-1)
    },
  }
}
const glints = [
  [2230, 375],
  [2190, 549],
  [167, 423],
  [2315, 725],
  [1128, 905],
  [1254, 949],
  [842, 575],
  [1231, 885],
  [1557, 458],
]
const restored = [
  [252, 828],
  [668, 754],
  [390, 1233],
  [948, 596],
  [1135, 586],
  [1650, 681],
  [1974, 952],
  [2184, 774],
  [1710, 921],
  [889, 836],
  [1551, 1024],
  [938, 511],
  [1270, 340],
  [1522, 358],
  [1123, 1138],
]
function gardenMotion(p: Bloom) {
  const total = totalStars(p)
  const glitter = glints.map(
    ([x, y], j) => `<i class="glitter" style="left:${x}px;top:${y}px;animation-delay:-${j * 0.33}s"></i>`,
  )
  const shrubs = ['daisy.white', 'daisy.coral', 'tulip.red', 'iris.violet', 'camellia.red']
  const newBeds = restored
    .slice(0, m.starRestoration.filter((s) => s <= total).length)
    .map(
      ([x, y], i) =>
        `<i class="rose-bush" aria-hidden="true" style="left:${x}px;top:${y}px;z-index:${y}"><canvas data-shrub="${shrubs[i % shrubs.length]}"></canvas></i>`,
    )
  const flight = [
    [315, 761],
    [2052, 465],
    [1230, 790],
    [740, 950],
    [1435, 240],
    [1516, 935],
  ].map(
    ([x, y], i) =>
      `<i class="butterfly flutter-${i % 3}" style="left:${x}px;top:${y}px;animation-delay:-${i * 1.68}s"></i>`,
  )
  return [...glitter, ...newBeds, ...flight].join('')
}
