import './style.css'
import { Outlet, shopName } from './campaign'
import { outletControls } from './outlet-ui'
import { shopMap } from './map-ui'
import { floristBook } from './florist-book'
import { setShopTheme } from './scene/theme'
import { platform } from './platform'
import { soundscape } from './audio'
import { language, tr } from './i18n'
import { preferences, options } from './settings'
import { controls, artFor, flowerFor, get } from './ui'
import { workshop } from './workshop'
import { gardenUI } from './garden-ui'
import { chapterUI } from './forest-ui'
import { preparationUI } from './preparation-ui'
import { Lake, lakeBalance } from './lake'
import { openProfile, saveMenu } from './save-ui'
import { lakeScene } from './scene/lake'
import { shiftUI } from './shift-ui'
import { shopCounter } from './scene/counter'
import type { Visit } from './counter'
import './counter.css'
import './counter-room.css'
import './counter-hud.css'
import type { Delivery } from './shifts'
import { bee } from './scene/bee'
import { decor } from './scene/decor'
import { gifts } from './scene/gifts'
import { Group } from 'three'
import { balance, type Vec } from './sim'
import { arrange, bedDepth, bedWidth, bedYaw as yawForFrame, framing, pitch } from './layout'
import { batch, studio } from './scene/lighting'
import { animal } from './scene/animals'
import { growBed } from './scene/beds'
import { createStall } from './scene/stall'
import { garden } from './scene/garden'
import { meadow } from './scene/meadow'
import { loadingScreen } from './loading'
import { welcomeScreen } from './welcome'

const preview = new URLSearchParams(location.search)
const qa = import.meta.env.DEV && preview.has('qa')
const portrait = matchMedia('(orientation: portrait)')
const rotate = document.querySelector<HTMLDialogElement>('#rotate')!
rotate.oncancel = (event) => event.preventDefault()
const loading = loadingScreen(qa)
const portal = platform()
const audio = soundscape()
loading.progress('module')
await portal.initialized
const prefs = preferences(portal.language())
document.documentElement.lang = language()
loading.language()
audio.set(prefs.music, prefs.effects)
const canvas = document.querySelector<HTMLCanvasElement>('main > canvas')!
const stage = (() => {
  try {
    return studio(canvas)
  } catch (e) {
    loading.error(
      tr(
        'Для игры нужен WebGL 2. Проверьте аппаратное ускорение браузера.',
        'WebGL 2 is required. Check hardware acceleration in your browser.',
      ),
    )
    throw e
  }
})()
stage.setQuality(prefs.quality)
let frame = framing(innerWidth, innerHeight)
let layout = arrange(frame.portrait)
const session = openProfile(layout)
loading.progress('profile')
let profile = session.profile
let game = profile.game
const world = new Group()
const counter = shopCounter(world)
const actors = new Group()
world.add(actors)
const main = document.querySelector('main')!
const cameraButton = get('camera')
let inGarden = import.meta.env.DEV && preview.get('preview') === 'forest' && preview.get('view') === 'garden'
let atCounter = false
const stock = gardenUI(cameraButton, (i) => plant(i))
const plan = preparationUI(
  () => cameraButton.click(),
  () => {
    if (!profile.shift.start(game)) return
    ui.close()
    audio.play('store')
    change()
  },
  change,
)
const life = meadow()
const busya = bee()
const ornaments = decor()
const prizes = gifts()
actors.add(life.root, busya.root, ornaments.root, prizes.root)
const scenes = new Map<boolean, Group>()
const shores = new Map<boolean, ReturnType<typeof lakeScene> & { update: () => void }>()
const bear = animal('bear')
const plots = game.beds.map((_, i) => growBed(i))
actors.add(bear.root, ...plots.map((b) => b.root))
let updateActors = batch(world, true)
stage.scene.add(world)
loading.progress('models')

const money = document.querySelector<HTMLElement>('#money')!
let ui: ReturnType<typeof controls>
let saves: ReturnType<typeof saveMenu>
function notify(text: string) {
  ui.notify(text)
}
let delightedAt = -10
let previousPurchases = 0,
  previousStars = 0,
  previousDew = 0
function countPurchases() {
  const upgrades = game instanceof Lake ? game.improvements : game.upgrades + game.basketLevel
  return upgrades + profile.shift.state.trays.length - 1
}
function stars() {
  return game instanceof Lake ? game.stars : game.rank
}
function change() {
  profile.shift.refill(game)
  const purchased = countPurchases() > previousPurchases
  const ranked = stars() > previousStars
  if (purchased || ranked) {
    delightedAt = game.time
    audio.play(ranked ? 'star' : 'upgrade')
    if ((game instanceof Lake || game instanceof Outlet) && purchased) invest(layout.stall)
    if (ranked && !reduced.matches)
      get('settings').animate?.(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }],
        { duration: 500 },
      )
  } else if (previousDew > game.dew) audio.play('water')
  previousPurchases = countPurchases()
  previousStars = stars()
  previousDew = game.dew
  if (
    (purchased && atCounter) ||
    main.classList.contains('planning') !== (!inGarden && profile.shift.preparing)
  )
    resize()
  else draw()
  saves.checkpoint(true)
}
function enter() {
  game = profile.game
  plan.invalidate()
  audio.lake(game instanceof Lake)
  const mapLabel = tr('Карта лавок', 'Shop map')
  get('open-map').setAttribute('aria-label', mapLabel)
  get('open-map').title = mapLabel
  get('open-map').querySelector('span')!.textContent = tr('Карта', 'Map')
  delightedAt = -10
  previousPurchases = countPurchases()
  previousStars = stars()
  previousDew = game.dew
  document.documentElement.lang = language()
  document.title = tr('Little Bloom · Цветочная лавка', 'Little Bloom · Flower Shop')
  get('close').setAttribute('aria-label', tr('Закрыть', 'Close'))
  get('rank').setAttribute(
    'aria-label',
    game instanceof Lake
      ? tr('Маршруты причала', 'Pier routes')
      : game instanceof Outlet
        ? shopName(profile.location)
        : tr('Ранг лесной лавки', 'Forest Shop rank'),
  )
  hover = -1
  last = 0
  effects.clear()
  get('effects').replaceChildren()
  get('panel').hidden = true
  get('toast').hidden = true
  canvas.style.cursor = ''
  main.classList.toggle('harbor', game instanceof Lake)
  main.classList.toggle('outlet', game instanceof Outlet)
  get('wallet').setAttribute('aria-label', tr('Монеты и сохранение', 'Coins and saved game'))
  profile.shift.refill(game)
  profile.shift.migrateTrays(game)
  ui =
    game instanceof Outlet
      ? outletControls(game, profile.shift, change)
      : game instanceof Lake
        ? workshop(
            game,
            profile.shift,
            change,
            () => go(0),
            (recipe) => {
              if (!(game instanceof Lake)) return false
              const result = profile.shift.dispatch(game, recipe, profile.tipBoost)
              if (!result) return false
              deliver(result)
              return true
            },
            openMap,
          )
        : controls(
            game,
            profile.shift,
            change,
            (i, bought) => {
              const at = i < 0 ? layout.stall : layout.beds[i].at
              if (bought) invest(at)
              else burst(at, 0)
            },
            !!profile.lake,
            () => profile.unlocked(1),
            () => go(1),
          )
  resize()
}
function openMap() {
  ui.close()
  map.open()
}
function go(i: number) {
  const first = i === 1 && !profile.lake
  const collected = i === 0 ? profile.collected : 0
  if (!profile.go(i, layout, true)) return
  inGarden = false
  enter()
  saves.checkpoint(true)
  audio.play('star')
  ui.notify(shopName(i) + (first ? ' · +' + lakeBalance.bonus : collected ? ' · +' + collected : ''))
}
function project({ x, z }: Vec, y = 0) {
  const ratio = innerWidth / frame.w
  return {
    x: innerWidth / 2 + x * ratio,
    y: innerHeight / 2 + (z * Math.sin(pitch) - y * Math.cos(pitch)) * ratio,
  }
}
function move(el: HTMLElement, p: { x: number; y: number }, scale = 1) {
  el.style.transform = 'translate3d(' + p.x + 'px,' + p.y + 'px,0) translate(-50%,-50%) scale(' + scale + ')'
}

const labels = balance.beds.map((_, i) => {
  const button = document.createElement('button')
  button.className = 'tag'
  button.onclick = () => plant(i)
  document.querySelector('#plots')!.append(button)
  let previous = ''
  return () => {
    const name = flowerFor(i, profile.shift.outlet)
    const blooms = artFor(profile.shift.outlet)
    const seconds = Number(game.growSeconds(i).toFixed(2))
    const bed = game.beds[i],
      at = layout.beds[i].at
    const busy = bed.phase !== 'empty',
      closed = !bed.level,
      cost = game.cost(i)
    const picking = [game.bear, game.helper].some(
      (a) => a.phase === 'pick' && a.target === i && a.progress < 1,
    )
    const cut = !ui.watering() && profile.shift.canCut(game, i)
    const full = !closed && !profile.shift.hasRoom(game, i)
    const water = !full && busy && !cut && (ui.watering() || bed.dew)
    const above =
      !full &&
      busy &&
      !frame.portrait &&
      innerWidth >= 910 &&
      i !== 2 &&
      game.beds[2].phase !== 'empty' &&
      (i === 1 || game.beds[1].phase !== 'empty')
    const pos = project(at, above ? 2.025 : 0.235)
    const face = project(game.bear, 2.1)
    const overlap = Math.hypot(pos.x - face.x, pos.y - face.y) < (1.17 * innerWidth) / frame.w
    button.hidden = (!full && !cut && !water && bed.phase === 'ready') || (picking && !busy)
    button.disabled = full || (!cut && busy && (!water || bed.dew))
    const canBuy = game.coins >= cost
    const key = [
      language(),
      profile.location,
      seconds,
      game.price(i),
      closed,
      bed.phase,
      water,
      cut,
      bed.dew,
      bed.level,
      canBuy,
      cost,
      full,
    ].join()
    if (key !== previous) {
      previous = key
      button.removeAttribute('aria-pressed')
      button.title =
        (full
          ? tr('Запас полон', 'Stock full')
          : cut
            ? tr('Срезать', 'Cut')
            : closed
              ? tr('Открыть', 'Unlock')
              : water
                ? tr('Полить', 'Water')
                : busy
                  ? tr('Растёт', 'Growing')
                  : tr('Посадить', 'Plant')) +
        ' · ' +
        name
      button.setAttribute('aria-label', button.title)
      button.className = 'tag'
      if (closed) {
        button.classList.add('open', 'closed')
        if (canBuy) button.classList.add('afford')
        button.innerHTML = isFinite(cost)
          ? tr('Открыть ', 'Unlock ') + '<i class="coin"></i>' + cost
          : tr('После тюльпанов', 'After tulips')
      } else if (full) {
        button.classList.add('stocked')
        button.innerHTML = blooms[i] + '✓ ' + profile.shift.available(game, i) + '/' + game.capacity
      } else if (cut) {
        button.classList.add('snip')
        button.innerHTML = blooms[i] + tr('Срезать', 'Cut')
      } else if (water) {
        button.classList.add('water')
        button.innerHTML =
          (bed.dew ? '×' + balance.dew.multiplier : tr('Полить', 'Water')) +
          blooms[i] +
          (bed.phase === 'growing' ? ' <span class="time"></span>' : '')
      } else if (busy) {
        button.classList.add('timer')
        button.innerHTML = '<span class="bar"><b></b></span><span class="time"></span>'
      } else button.innerHTML = '<span class="plus">+</span>' + blooms[i] + tr('Посадить', 'Plant')
    }
    if (bed.phase === 'growing' && !full) {
      button.style.setProperty('--fill', 100 * bed.progress + '%')
      const timer = button.querySelector('.time')!
      const time = Math.ceil(bed.remaining) + tr(' с', ' s')
      if (timer.textContent !== time) timer.textContent = time
    }
    button.style.visibility = overlap && !busy ? 'hidden' : ''
    if (busy && overlap) pos.x = Math.max(54, pos.x - (0.78 * innerWidth) / frame.w)
    move(button, pos)
  }
})

function point(index: number, edge = false) {
  if (atCounter) return counterPoint(index, edge)
  const bedYaw = yawForFrame(frame.portrait)
  const at = layout.beds[index].at
  const dx = edge ? bedWidth * 0.48 : 0
  return project({ x: at.x + dx * Math.cos(bedYaw), z: at.z - dx * Math.sin(bedYaw) }, 0.47)
}
function hit(x: number, y: number) {
  const bedYaw = yawForFrame(frame.portrait)
  if (atCounter) return -1
  // Sample the ray through the depth of the wooden box, including its front lip.
  const X = (x / innerWidth - 0.5) * frame.w
  const Z = ((y / innerHeight - 0.5) * frame.h + 0.47 * Math.cos(pitch)) / Math.sin(pitch)
  for (const [i, { at }] of layout.beds.entries()) {
    for (const belowTop of [0, 0.16, 0.32, 0.46]) {
      const dx = X - at.x,
        dz = Z - at.z - belowTop / Math.tan(pitch)
      const a = dx * Math.cos(bedYaw) - dz * Math.sin(bedYaw)
      const b = dx * Math.sin(bedYaw) + dz * Math.cos(bedYaw)
      if (Math.abs(a) <= bedWidth / 2 + 0.05 && Math.abs(b) <= bedDepth / 2 + 0.084) return i
    }
    const sign = project(at, 1.04)
    if (
      Math.abs(x - sign.x) < (innerWidth / frame.w) * 0.556 &&
      Math.abs(y - sign.y) < (innerWidth / frame.w) * 0.516
    )
      return i
  }
  return -1
}
let hover = -1
function plant(i: number) {
  if (game.paused) return
  if (i >= 0 && game.beds[i]?.level && ui.watering() && !profile.shift.canEnrich(game, i)) {
    notify(
      tr(
        'Для двойного урожая освободите место в корзине.',
        'Use some flowers to make room for a double harvest.',
      ),
    )
    return
  }
  if (ui.use(i)) {
    draw()
    return
  }
  const before = i >= 0 ? profile.shift.available(game, i) : 0
  if (profile.shift.cut(game, i)) {
    audio.play('pick')
    burst(layout.beds[i].at, 0, i, undefined, profile.shift.available(game, i) - before)
    change()
  } else if (i >= 0 && profile.shift.hasRoom(game, i) && game.plant(i)) {
    hover = -1
    canvas.style.cursor = ''
    audio.play('plant')
    burst(layout.beds[i].at, 0)
    change()
  }
}
function deliver({ amount, bonus }: Delivery) {
  audio.play(bonus ? 'star' : 'ship')
  delightedAt = game.time
  const guest = counter.queue.visits.find((v) => profile.shift.wasServed(v.ticket))
  burst(layout.counter, amount, undefined, guest)
}
canvas.addEventListener('pointerup', (e) => {
  if (e.isPrimary && e.button === 0) plant(hit(e.clientX, e.clientY))
})
canvas.addEventListener('pointermove', (e) => {
  const i = hit(e.clientX, e.clientY)
  hover =
    game.beds[i]?.phase === 'empty' ||
    profile.shift.canCut(game, i) ||
    (i >= 0 && (ui.watering() || game instanceof Lake))
      ? i
      : -1
  canvas.style.cursor = hover < 0 ? '' : 'pointer'
})
canvas.addEventListener('pointerleave', () => {
  hover = -1
})

const effects = new Set<(t: number) => boolean>()
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function moneyPoint() {
  const target = get('wallet').querySelector('.coin')!.getBoundingClientRect()
  return { x: target.left + target.width / 2, y: target.top + target.height / 2 }
}
function invest(at: Vec) {
  if (reduced.matches) return
  const { x, y } = moneyPoint()
  const aim = atCounter ? counterEffect(at) : project(at, at === layout.stall ? 1.58 : 0.72)
  const start = game.time
  for (let i = 0; i < 3; i++) {
    const el = document.createElement('span')
    el.className = 'coin'
    get('effects').append(el)
    effects.add((t) => {
      const q = Math.min(1, Math.max(0, (t - start - 0.07 * i) / 0.46))
      if (q === 1) {
        el.remove()
        if (i === 2) burst(at, 0)
        return false
      }
      const arc = Math.sin(q * Math.PI)
      move(el, { x: x + (aim.x - x) * q + arc * 36, y: y + (aim.y - y) * q * q - arc * 18 }, arc * 0.82)
      el.style.transform += ' rotate(' + q * 300 + 'deg)'
      return true
    })
  }
}
function counterPoint(i: number, edge = false) {
  const f = counter.view
  const unit = innerHeight / f.h
  return {
    x: innerWidth / 2 + ((i - 1) * f.spacing + (edge ? 0.4 * f.pot : 0)) * unit,
    y: innerHeight * f.base - f.pot * unit * 0.86,
  }
}
function counterEffect(at: Vec, guest?: Visit) {
  const i = layout.beds.findIndex((b) => b.at === at)
  if (i >= 0) return counterPoint(i)
  if (guest) {
    // In landscape the receipt and payment share the departing guest's card.
    const f = counter.view
    const { lane, kind } = guest
    const { x, orderOffset } = f.seats[lane][kind]
    const offset = f.sideOrders ? orderOffset : -Math.sign(x) * Math.min(f.lane * 0.78, f.customer * 1.1)
    return {
      x: innerWidth * (0.5 + (x + offset) / f.w),
      y: innerHeight * f.edge,
    }
  }
  return { x: innerWidth * 0.874, y: innerHeight * 0.58 }
}
function burst(at: Vec, amount: number, stored?: number, guest?: Visit, stems = 1) {
  const t0 = game.time
  const layer = document.querySelector('#effects')!
  const origin = atCounter
    ? counterEffect(at, guest)
    : project(at, amount || stored !== undefined ? 2.54 : 0.62)
  const dest = moneyPoint()
  // The customer is still smiling when the payout starts. Rise beside
  // the guest first, then cross the top of the shop to the wallet.
  const besideGuest = atCounter && guest !== undefined
  for (let i = 0; i < (reduced.matches ? 1 : 8); i++) {
    const digit = (amount || stored !== undefined) && i === 0
    const coin = amount && i > 4
    const el = document.createElement('span')
    el.className = digit ? 'payout' : coin ? 'coin' : 'spark'
    if (digit) {
      if (stored !== undefined) {
        el.classList.add('stock-up')
        el.innerHTML = artFor(profile.shift.outlet)[stored] + '+' + stems
      } else el.innerHTML = '<i class="coin"></i>+' + amount
    }
    layer.append(el)
    effects.add((t) => {
      const age = Math.max(0, t - t0 - (coin ? (i - 4) * 0.105 : 0))
      const q = age / (digit ? 1.1 : coin ? 0.706 : 0.594)
      if (q >= 1) {
        el.remove()
        return false
      }
      const theta = i * 2.399
      const across = besideGuest ? q * q * q : q * q
      const x = origin.x + (coin ? (dest.x - origin.x) * across : digit ? 0 : Math.cos(theta) * 64 * q)
      const y =
        origin.y +
        (coin
          ? besideGuest
            ? (dest.y - origin.y) * q * (2 - q)
            : (dest.y - origin.y) * q * q - 68 * Math.sin(q * Math.PI)
          : digit
            ? -61 * q
            : Math.sin(theta) * 46 * q - 19 * q)
      move(
        el,
        { x, y: reduced.matches ? origin.y : y },
        digit ? Math.min(1, 0.58 + q * 7) : Math.sin(q * Math.PI) * (coin ? 0.95 : 0.76),
      )
      el.style.opacity = String(Math.min(1, (1 - q) * 4))
      return true
    })
  }
}
function drawGarden() {
  const { bear: b, time } = game
  const joy = Math.max(0, Math.min(1, (time - delightedAt) / 1.18))
  bear.pose(b, b, time, false, joy === 1 ? 0 : Math.sin(Math.PI * joy) ** 2, frame.portrait)
  busya.root.visible = game.hired
  if (game.hired) busya.pose(game.helper, time)
  ornaments.root.visible = prizes.root.visible = life.root.visible = !(game instanceof Lake)
  if (game instanceof Lake) {
    const shore = shores.get(frame.portrait)!
    shore.pose(game.stars, time)
    shore.update()
  } else {
    ornaments.pose(game.rank, game.auto, time, game instanceof Outlet ? game.installed : undefined)
    prizes.pose(game.gifts, frame.portrait, time)
    life.pose(time, frame.portrait)
  }
  stock.update(profile)
  plots.forEach((p, i) => p.pose(game.beds[i], b, time, hover === i, game.helper, profile.shift.state.cut[i]))
}
function draw() {
  const time = game.time
  const planning = !atCounter && !inGarden
  counter.queue.sync(profile, !atCounter || reduced.matches)
  if (planning) plan.update(profile)
  else if (atCounter) counter.pose(profile, reduced.matches)
  else drawGarden()
  const digits = String(game.coins)
  if (money.textContent !== digits) {
    money.textContent = digits
    money.style.setProperty('--digits', String(digits.length))
    get('panel-cash').querySelector('b')!.textContent = digits
    if (digits.length > 4) money.dataset.size = digits.length > 6 ? 'huge' : 'wide'
    else delete money.dataset.size
  }
  ui.update()
  florist.update()
  forestUI.update(inGarden)
  settings.update()
  if (inGarden) labels.forEach((update) => update())
  for (const run of effects) if (!run(time)) effects.delete(run)
  // The storefront covers the canvas. Crops still grow in advance().
  if (planning) return
  updateActors()
  stage.draw(atCounter)
}
function resize() {
  atCounter = !inGarden && !profile.shift.preparing
  main.classList.toggle('planning', !inGarden && profile.shift.preparing)
  frame = framing(innerWidth, innerHeight)
  layout = arrange(frame.portrait)
  game.setLayout(layout)
  updateActors = setShopTheme(Math.max(-1, profile.location - 2), world, scenes) ?? updateActors
  main.classList.toggle('counter', atCounter)
  stock.switchView(atCounter)
  actors.visible = !atCounter
  counter.root.visible = atCounter
  get('plots').hidden = atCounter
  get('worktop').hidden = !atCounter
  get('supply').setAttribute('aria-label', tr('Стойка с бумагой и лентами', 'Paper and ribbon rack'))
  get('fittings').setAttribute(
    'aria-label',
    tr('Инструменты лавки · перенесите на поднос', 'Shop tools · drag to a tray'),
  )
  const label = !inGarden
    ? tr('Сад', 'Garden')
    : profile.shift.preparing
      ? tr('К смене', 'Plan')
      : tr('Прилавок', 'Counter')
  get('orders').title = profile.shift.outlet
    ? tr('Рецепты', 'Recipes')
    : game instanceof Lake
      ? tr('Букеты на рейс', 'Send Bouquets')
      : tr('Заказы соседей', 'Neighbors’ Orders')
  get('orders').setAttribute('aria-label', get('orders').title)
  cameraButton.title = label
  cameraButton.setAttribute('aria-label', label)
  cameraButton.querySelector('span')!.textContent = label
  canvas.setAttribute(
    'aria-label',
    atCounter
      ? tr(
          'Цветы перед вами. Собирайте букеты на подносах и отдавайте гостям.',
          'Arrange flowers on the trays and serve your guests.',
        )
      : tr(
          'Выращивайте цветы и улучшайте сад. Урожай попадает в запас для букетов.',
          'Grow flowers and upgrade the garden. Harvests supply your bouquets.',
        ),
  )
  if (atCounter) {
    scenes.forEach((g) => (g.visible = false))
    shores.forEach((s) => (s.actors.visible = s.backdrop.visible = false))
    const f = counter.arrange(profile)
    stage.resize(f.w, f.h, f.angle, 0, (f.edge - 0.5) * f.h)
    settings.resize()
    draw()
    return
  }
  ornaments.root.position.set(layout.stall.x, 0, layout.stall.z)
  ornaments.root.rotation.y = -0.45
  const atLake = game instanceof Lake
  if (atLake && !shores.has(frame.portrait)) {
    const shore = lakeScene(frame.portrait)
    batch(shore.backdrop, false)
    const update = batch(shore.actors, true)
    shores.set(frame.portrait, { ...shore, update })
    stage.scene.add(shore.backdrop, shore.actors)
  }
  if (!atLake && !scenes.has(frame.portrait)) {
    const backdrop = garden(frame.portrait)
    const stall = createStall()
    stall.rotation.y = -0.45
    stall.position.set(layout.stall.x, 0, layout.stall.z)
    backdrop.add(stall)
    batch(backdrop, false)
    scenes.set(frame.portrait, backdrop)
    stage.scene.add(backdrop)
  }
  scenes.forEach((g, portrait) => (g.visible = !atLake && portrait === frame.portrait))
  shores.forEach(
    (s, portrait) => (s.actors.visible = s.backdrop.visible = atLake && portrait === frame.portrait),
  )
  plots.forEach((p, i) => {
    const { at } = layout.beds[i]
    p.root.position.set(at.x, 0, at.z)
    p.root.rotation.y = yawForFrame(frame.portrait)
  })
  stage.resize(frame.w, frame.h)
  settings.resize()
  draw()
}
cameraButton.onclick = () => {
  if (game.paused) return
  ui.close()
  inGarden = !inGarden
  effects.clear()
  get('effects').replaceChildren()
  resize()
}
function advance(dt: number) {
  if (portrait.matches || forestUI.confirming()) return
  const done = game.ordersDone.length
  const events = profile.tick(dt, atCounter)
  previousDew = game.dew
  if (game.ordersDone.length > done) {
    audio.play('order')
    delightedAt = game.time
  } else if (events.some((e) => e.type === 'pick' && e.stems)) audio.play('pick')
  for (const event of events)
    if (event.type === 'pick' && event.stems)
      burst(layout.beds[event.bed].at, 0, event.bed, undefined, event.stems)
  if (!game.paused) saves.checkpoint(events.length > 0)
  if (atCounter && profile.shift.preparing) resize()
  else draw()
}

let last = 0,
  id = 0
function animate(now: number) {
  if (!game.paused && counter.warmup(profile, atCounter && !reduced.matches)) {
    stage.draw(atCounter)
    // Discard the cold paint time instead of consuming it on the first step.
    last = 0
    id = requestAnimationFrame(animate)
    return
  }
  if (!game.paused) {
    const dt = last ? Math.min(0.25, (now - last) / 1000) : 0
    advance(atCounter && !reduced.matches ? counter.queue.frameStep(game.time, dt) : dt)
    settings.frame(now)
  }
  last = now
  id = requestAnimationFrame(animate)
}
function live(active: boolean) {
  cancelAnimationFrame(id)
  last = 0
  id = active ? requestAnimationFrame(animate) : 0
}
document.addEventListener('visibilitychange', () => {
  last = 0
})
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return
  if (portrait.matches) e.preventDefault()
  else if (!game.paused) {
    ui.close()
    draw()
  }
})
window.addEventListener('resize', () => {
  if (!portrait.matches) resize()
})
let savePaused = document.hidden
let welcome: HTMLDialogElement | undefined
const map = shopMap(() => profile, syncPause, go)
const book = floristBook(
  () => profile,
  syncPause,
  change,
  go,
  () => audio.play('star'),
)
get('open-map').onclick = openMap
const forestUI = chapterUI(() => profile, change)
const florist = shiftUI(
  () => profile,
  plant,
  change,
  deliver,
  syncPause,
  () => ui,
  () => audio.play('store'),
  go,
  openMap,
  book.open,
  forestUI.confirmCancel,
  counter,
)
const settings = options(
  prefs,
  stage,
  audio,
  portal,
  () => profile,
  syncPause,
  () => {
    enter()
    saves.relabel()
  },
  () => saves.checkpoint(true),
  notify,
)
function syncPause() {
  const blocked = !loading.screen.hidden || portal.paused() || portrait.matches
  main.inert = blocked || !!welcome?.open
  if (welcome) welcome.inert = blocked
  // Native dialogs (including a late save warning) sit above every z-index.
  // Keep the underlying dialog open so the player returns to the same action.
  if (!portrait.matches) {
    if (rotate.open) rotate.close()
  } else if (saves && document.activeElement !== rotate) {
    if (rotate.open) rotate.close()
    rotate.showModal()
  }
  game.paused =
    savePaused ||
    document.hidden ||
    settings.paused() ||
    florist.paused() ||
    map.paused() ||
    book.paused() ||
    main.inert
  if (game.paused) {
    last = 0
    settings.interrupt()
  }
  audio.mute(game.paused || portal.muted() || !document.hasFocus())
  portal.gameplay(!game.paused)
}
function handleInput() {
  if (!loading.screen.hidden || portal.paused() || portrait.matches) return
  portal.input()
  audio.unlock()
}
portrait.addEventListener('change', syncPause)
window.addEventListener('focus', syncPause)
window.addEventListener('blur', () => audio.mute(true))
window.addEventListener('pointerdown', handleInput, true)
window.addEventListener('keydown', handleInput, true)
window.addEventListener(
  'click',
  (e) => {
    if ((e.target as Element).closest('button') && !game.paused) audio.play('tap')
  },
  true,
)
window.addEventListener('contextmenu', (e) => e.preventDefault())
game.paused = document.hidden || portrait.matches
const showWelcome = (!qa || preview.has('welcome')) && !inGarden
const portraitsReady = showWelcome && profile.welcomeGift ? counter.prepareWelcome() : undefined
enter()
// The illustrated map covers the canvas. Warm its shaders without drawing a hidden garden.
if (!atCounter && !inGarden) {
  if (qa || document.hidden) stage.draw()
  else await stage.prepare()
}
loading.progress('frame')
await portraitsReady
await loading.finish()
saves = saveMenu(
  session.journal,
  () => profile,
  () => layout,
  (incoming) => {
    profile = incoming
    inGarden = false
    profile.shift.prepare()
    enter()
  },
  notify,
  (paused) => {
    savePaused = paused
    syncPause()
  },
)
// A storage warning takes precedence. An active shift resumes directly at the counter.
if (showWelcome && !saves.paused()) {
  welcome = welcomeScreen(profile, change, () => {
    welcome = undefined
    syncPause()
    if (!profile.welcomeGift) audio.play('star')
  })
}
portal.ready(syncPause)
// Only the first guest needs a turn sheet while the player is still on the map.
if (profile.shift.preparing && !portrait.matches) counter.prepareOpening(profile, !reduced.matches)
if (qa) {
  Object.assign(window, {
    qa: {
      graphics: stage,
      advance,
      get game() {
        return game
      },
      get profile() {
        return profile
      },
      point,
      live,
    },
  })
} else live(true)
