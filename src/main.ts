import './style.css'
import { nurseryView } from './nursery-view'
import { nurseryUI } from './nursery-ui'
import { streamView } from './stream-view'
import { streamUI } from './stream-ui'
import { mailView } from './mail-view'
import { mailUI } from './mail-ui'
import { craftView } from './craft-view'
import { craftUI } from './craft-ui'
import { parkView } from './park-view'
import { parkUI } from './park-ui'
import { festivalView } from './festival-view'
import { festivalUI } from './festival-ui'
import { platform } from './platform'
import { soundscape } from './audio'
import { flowerName, language, tr } from './i18n'
import { preferences, options } from './settings'
import { controls, blooms, get, icons } from './ui'
import { flightUI } from './trail-ui'
import { trailView } from './trail-view'
import { lakeLabel, workshop } from './workshop'
import { Lake, lakeBalance } from './lake'
import { openProfile, saveMenu } from './save-ui'
import { lakeScene } from './scene/lake'
import { parcel } from './scene/parcel'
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
import { wish } from './scene/wish'
import { meadow } from './scene/meadow'

const portal = platform()
const audio = soundscape()
await portal.initialized
const prefs = preferences(portal.language())
audio.set(prefs.music, prefs.effects)
const canvas = document.querySelector('canvas')!
const loading = document.getElementById('loading')!
const stage = (() => {
  try {
    return studio(canvas)
  } catch (e) {
    loading.innerText = tr(
      'Для игры нужен WebGL 2. Проверьте аппаратное ускорение браузера.',
      'WebGL 2 is required. Check hardware acceleration in your browser.',
    )
    throw e
  }
})()
stage.setQuality(prefs.quality)
let frame = framing(innerWidth, innerHeight)
let layout = arrange(frame.portrait)
const session = openProfile(layout)
let profile = session.profile
let game = profile.game
const actors = new Group()
const speech = wish()
const life = meadow()
const busya = bee()
const ornaments = decor()
const prizes = gifts()
const shipment = parcel()
actors.add(speech.root, life.root, busya.root, ornaments.root, prizes.root, shipment.root)
const scenes = new Map<boolean, Group>()
const shores = new Map<boolean, ReturnType<typeof lakeScene> & { update: () => void }>()
const bear = animal('bear')
const plots = game.beds.map((_, i) => growBed(i))
const rabbits = [animal('rabbit'), animal('rabbit')]
const raccoons = [animal('raccoon'), animal('raccoon')]
const cast = [...rabbits, ...raccoons]
actors.add(bear.root, ...plots.map((b) => b.root), ...cast.map((a) => a.root))
const updateActors = batch(actors, true)
stage.scene.add(actors)

const money = document.querySelector<HTMLElement>('#money')!
let ui: ReturnType<typeof controls>
let saves: ReturnType<typeof saveMenu>
let view: ReturnType<typeof trailView> | undefined
let drag: number | null = null,
  touched = -1
const flying = () => !!profile.trail?.active
const watering = () => !!profile.stream?.active
const sailing = () => !!profile.mail?.active
const crafting = () => !!profile.craft?.active
const inPark = () => !!profile.park?.active
const celebrating = () => !!profile.festival?.active
let stageShow: ReturnType<typeof festivalView> | undefined
function festivalSync(save = true) {
  if (!celebrating() || !stageShow) return
  const f = profile.festival!
  director.render()
  stageShow.show(f.frame(director.selection()))
  stageShow.resize()
  audio.festival(f.program + (f.mode === 'plan' ? 0 : 3))
  if (!id || game.paused) draw()
  if (save) saves.checkpoint(true)
}
function visitFestival() {
  if (!profile.celebrate()) return
  enter()
  saves.checkpoint(true)
  audio.play('star')
}
const director = festivalUI(
  () => profile.festival!,
  festivalSync,
  () => saves.checkpoint(true),
  visitFestival,
  (s) => audio.play(s),
  () => !celebrating() || game.paused,
)
let district: ReturnType<typeof parkView> | undefined
function parkSync() {
  if (!inPark() || !district) return
  grounds.render()
  district.show(profile.park!, grounds.walking())
  district.resize()
  // Interactive play already draws on the next animation frame. Manual
  // stepping and paused previews still need a synchronous frame.
  if (!id || game.paused) draw()
  saves.checkpoint(true)
}
const grounds = parkUI(
  () => profile.park!,
  parkSync,
  syncPause,
  visitPark,
  (s) => audio.play(s),
  () => !inPark() || celebrating() || game.paused,
  visitFestival,
)
function visitPark() {
  if (!profile.seasons()) return
  enter()
  saves.checkpoint(true)
  audio.play('star')
}
let lane: ReturnType<typeof craftView> | undefined
const workbench = craftUI(
  () => profile.craft!,
  (station, action) => {
    lane!.show(profile.craft!, station, action)
    lane!.resize()
    draw()
    saves.checkpoint(true)
  },
  syncPause,
  visitCraft,
  (s) => audio.play(s),
  () => !crafting() || inPark() || game.paused,
  visitPark,
)
function visitCraft() {
  if (!profile.street()) return
  enter()
  saves.checkpoint(true)
  audio.play('upgrade')
}
let ocean: ReturnType<typeof mailView> | undefined
const post = mailUI(
  () => profile.mail!,
  (before) => {
    ocean!.show(profile.mail!, before)
    ocean!.resize()
    draw()
    saves.checkpoint(true)
  },
  syncPause,
  visitPost,
  (s) => audio.play(s),
  () => !sailing() || crafting() || game.paused,
  visitCraft,
)
function visitPost() {
  if (!profile.islands()) return
  enter()
  saves.checkpoint(true)
  audio.play('ship')
}
const growing = () => !!profile.nursery?.active
let creek: ReturnType<typeof streamView> | undefined
const irrigation = streamUI(
  () => profile.stream!,
  (event) => {
    creek!.show(profile.stream!, event)
    creek!.resize()
    draw()
    saves.checkpoint(true)
  },
  syncPause,
  visitStream,
  (s) => audio.play(s),
  () => !watering() || sailing() || game.paused,
  visitPost,
)
function visitStream() {
  if (!profile.terraces()) return
  enter()
  saves.checkpoint(true)
  audio.play('ship')
}
let glass: ReturnType<typeof nurseryView> | undefined
const laboratory = nurseryUI(
  () => profile.nursery!,
  (animate, inspect) => {
    glass!.show(profile.nursery!, profile.trail!, animate, inspect)
    glass!.resize()
    draw()
    saves.checkpoint(true)
  },
  syncPause,
  visitLab,
  (s) => audio.play(s),
  () => !growing() || watering() || game.paused,
  visitStream,
)
function visitLab() {
  if (!profile.glasshouse()) return
  enter()
  saves.checkpoint(true)
  audio.play('ship')
}
const flight = flightUI(
  () => profile.trail!,
  (layoutChanged) => {
    if (layoutChanged) {
      view!.show(profile.trail!)
      view!.resize()
    }
    draw()
    saves.checkpoint(true)
  },
  syncPause,
  visitGarden,
  (sound) => audio.play(sound),
  () => !flying() || growing() || game.paused,
  visitLab,
)
function visitGarden() {
  if (!profile.garden()) return
  enter()
  saves.checkpoint(true)
  audio.play('ship')
}
function notify(text: string) {
  if (celebrating()) director.notify(text)
  else if (inPark()) grounds.notify(text)
  else if (crafting()) workbench.notify(text)
  else if (sailing()) post.notify(text)
  else if (watering()) irrigation.notify(text)
  else if (growing()) laboratory.notify(text)
  else if (flying()) flight.notify(text)
  else ui.notify(text)
}
let delightedAt = -10
let previousPurchases = 0,
  previousStars = 0,
  previousDew = 0
function countPurchases() {
  return game instanceof Lake ? game.improvements : game.upgrades
}
function stars() {
  return game instanceof Lake ? game.stars : game.rank
}
function change() {
  const purchased = countPurchases() > previousPurchases
  const ranked = stars() > previousStars
  if (purchased || ranked) {
    delightedAt = game.time
    audio.play(ranked ? 'star' : 'upgrade')
    if (game instanceof Lake && purchased) invest(layout.stall)
    if (ranked && !reduced.matches)
      get('settings').animate?.(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }],
        { duration: 500 },
      )
  } else if (previousDew > game.dew) audio.play('water')
  previousPurchases = countPurchases()
  previousStars = stars()
  previousDew = game.dew
  draw()
  saves.checkpoint(true)
}
function enter() {
  game = profile.game
  audio.lake(game instanceof Lake, flying())
  if (!celebrating()) audio.festival(-1)
  busya.decorate(profile.trail?.pin ?? -1, profile.trail?.gold(profile.trail.pin) ?? false)
  delightedAt = -10
  previousPurchases = countPurchases()
  previousStars = stars()
  previousDew = game.dew
  document.documentElement.lang = language()
  document.title = tr('Little Bloom · Цветочная лавка', 'Little Bloom · Flower Shop')
  canvas.setAttribute(
    'aria-label',
    game instanceof Lake
      ? tr(
          'Нажмите на грядку, чтобы переключаться между сбором и продажей.',
          'Tap a bed to switch between storing and selling flowers.',
        )
      : tr(
          'Посадите цветы на грядке. Медвежонок сам отнесёт их покупателю.',
          'Tap a bed to plant flowers. Little Bear will deliver them.',
        ),
  )
  get('close').setAttribute('aria-label', tr('Закрыть', 'Close'))
  get('rank').setAttribute(
    'aria-label',
    game instanceof Lake
      ? tr('Маршруты причала', 'Pier routes')
      : tr('Уровень лавки и приглашение', 'Shop level and invitation'),
  )
  hover = -1
  last = 0
  effects.clear()
  shipment.clear()
  get('effects').replaceChildren()
  get('panel').hidden = true
  get('toast').hidden = true
  drag = null
  canvas.style.cursor = ''
  const main = document.querySelector('main')!
  main.classList.toggle('harbor', game instanceof Lake && !flying())
  main.classList.toggle('flying', flying())
  main.classList.toggle('breeding', growing() && !watering())
  main.classList.toggle('irrigating', watering() && !sailing())
  main.classList.toggle('sailing', sailing() && !crafting())
  main.classList.toggle('crafting', crafting() && !inPark())
  main.classList.toggle('at-park', inPark() && !celebrating())
  main.classList.toggle('at-festival', celebrating())
  main.classList.remove('park-tour', 'fest-show', 'fest-credits')
  get('glasshouse').hidden = true
  get('nursery').hidden = !growing() || watering()
  get('terraces').hidden = !watering() || sailing()
  get('mail').hidden = !sailing() || crafting()
  get('craft').hidden = !crafting() || inPark()
  get('park').hidden = !inPark() || celebrating()
  get('festival').hidden = !celebrating()
  actors.visible = !flying()
  get('garden-link').hidden = get('flight').hidden = true
  get('wallet').setAttribute(
    'aria-label',
    celebrating()
      ? tr('Звёзды фестиваля и сохранение', 'Festival stars and save')
      : inPark()
        ? tr('Звёзды парка и сохранение', 'Park stars and save')
        : crafting()
          ? tr('Звёзды мастерских и сохранение', 'Workshop stars and save')
          : sailing()
            ? tr('Звёзды почты и сохранение', 'Mail stars and save')
            : watering()
              ? tr('Звёзды террас и сохранение', 'Terrace stars and save')
              : growing()
                ? tr('Коллекция и сохранение', 'Collection and saved game')
                : flying()
                  ? tr('Звёзды и сохранение', 'Stars and saved game')
                  : tr('Монеты и сохранение', 'Coins and saved game'),
  )
  if (celebrating()) {
    view?.hide()
    glass?.hide()
    creek?.hide()
    ocean?.hide()
    lane?.hide()
    district?.hide()
    canvas.setAttribute(
      'aria-label',
      tr(
        'Фестиваль цветения. Выберите программу или экспонат.',
        'Bloom Festival. Pick a programme or an exhibit.',
      ),
    )
    stageShow ??= festivalView(stage)
    director.setup()
    festivalSync(false)
    resize()
    return
  }
  stageShow?.hide()
  if (inPark()) {
    view?.hide()
    glass?.hide()
    creek?.hide()
    ocean?.hide()
    lane?.hide()
    canvas.setAttribute(
      'aria-label',
      tr(
        'Парк четырёх сезонов. Выберите объект и место.',
        'Four Seasons Park. Choose an object and a location.',
      ),
    )
    district ??= parkView(stage)
    grounds.setup()
    district.show(profile.park!, false)
    resize()
    return
  }
  district?.hide()
  if (crafting()) {
    view?.hide()
    glass?.hide()
    creek?.hide()
    ocean?.hide()
    canvas.setAttribute(
      'aria-label',
      tr('Улица мастерских. Выберите дом и изделие.', 'Workshop Lane. Pick a shop and a product.'),
    )
    lane ??= craftView(stage)
    workbench.setup()
    lane.show(profile.craft!, workbench.selected())
    resize()
    return
  }
  lane?.hide()
  if (sailing()) {
    view?.hide()
    glass?.hide()
    creek?.hide()
    canvas.setAttribute(
      'aria-label',
      tr('Почта островов. Выберите груз и порт назначения.', 'Island Post. Select cargo and a port.'),
    )
    ocean ??= mailView(stage)
    post.setup()
    ocean.show(profile.mail!)
    resize()
    return
  }
  ocean?.hide()
  if (watering()) {
    view?.hide()
    glass?.hide()
    canvas.setAttribute(
      'aria-label',
      tr(
        'Задайте подачу воды сверху. Чтобы повернуть желоб, нажмите на грядку.',
        'Set the top gates. Tap a bed to turn the chute.',
      ),
    )
    creek ??= streamView(stage)
    irrigation.setup()
    creek.show(profile.stream!)
    resize()
    return
  }
  creek?.hide()
  if (growing()) {
    view?.hide()
    canvas.setAttribute(
      'aria-label',
      tr(
        'Оранжерея. Выберите два цветка и признак для скрещивания.',
        'Greenhouse. Choose parents and a trait to cross.',
      ),
    )
    glass ??= nurseryView(stage)
    laboratory.setup()
    glass.show(profile.nursery!, profile.trail!)
    resize()
    return
  }
  glass?.hide()
  if (flying()) {
    get('flight').hidden = false
    canvas.setAttribute(
      'aria-label',
      tr(
        'Проведите Бусю через все цветы к улью. Управляйте касаниями или стрелками.',
        'Guide Busya through all flowers to the hive. Tap tiles or use arrow keys.',
      ),
    )
    view ??= trailView(stage)
    flight.setup()
    view.show(profile.trail!)
    resize()
    return
  }
  view?.hide()
  get('garden-link').innerHTML = icons.hire + tr('В сад', 'Garden')
  get('garden-link').onclick = visitGarden
  ui =
    game instanceof Lake
      ? workshop(
          game,
          change,
          travel,
          (need, amount) => {
            audio.play('ship')
            shipment.send(need, game.time)
            burst(layout.queue[0], amount)
          },
          visitGarden,
        )
      : controls(
          game,
          change,
          (i, bought) => {
            const at = i < 0 ? layout.stall : layout.beds[i].at
            if (bought) invest(at)
            else burst(at, 0)
          },
          !!profile.lake,
          travel,
        )
  resize()
}
function travel() {
  const first = !profile.lake
  if (!profile.travel(layout)) return
  enter()
  saves.checkpoint(true)
  audio.play('star')
  if (first)
    ui.notify(
      tr('Бонус за открытие · +', 'Opening bonus · +') +
        lakeBalance.bonus +
        tr(' монет. Собирайте букеты!', ' coins. Make bouquets!'),
    )
  else
    ui.notify(
      game instanceof Lake ? tr('Озёрный причал', 'Lakeside Pier') : tr('Лесная лавка', 'Forest Shop'),
    )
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

const labels = balance.beds.map(({ seconds }, i) => {
  const button = document.createElement('button')
  button.className = 'tag'
  button.onclick = () => plant(i)
  document.querySelector('#plots')!.append(button)
  let previous = ''
  return () => {
    const name = flowerName(i)
    const bed = game.beds[i],
      at = layout.beds[i].at
    if (game instanceof Lake) {
      const key = ['lake', language(), game.storing(i), game.stock[i], game.capacity, game.price(i)].join()
      if (previous !== key) {
        previous = key
        button.hidden = button.disabled = false
        button.style.visibility = ''
        lakeLabel(game, i, button)
      }
      if (i === game.demand) {
        const remaining = '×' + lakeBalance.demandMultiplier + ' · ' + game.demandLeft + tr(' с', ' s')
        const small = button.querySelector('small')!
        if (small.textContent !== remaining) small.textContent = remaining
      }
      move(button, project(at, frame.portrait ? 0.19 : innerWidth < 910 ? 0.235 : 2.025))
      return
    }
    const busy = bed.phase !== 'empty',
      closed = !bed.level,
      cost = game.cost(i)
    const picking = [game.bear, game.helper].some(
      (a) => a.phase === 'pick' && a.target === i && a.progress < 1,
    )
    const water = busy && (ui.watering() || bed.dew)
    const above =
      busy &&
      !frame.portrait &&
      innerWidth >= 910 &&
      (i === 2 || (game.beds[2].phase !== 'empty' && (i === 1 || game.beds[1].phase !== 'empty')))
    const pos = project(at, above ? 2.025 : 0.235)
    const face = project(game.bear, 2.1)
    const overlap = Math.hypot(pos.x - face.x, pos.y - face.y) < (1.17 * innerWidth) / frame.w
    button.hidden = (!water && bed.phase === 'ready') || (picking && !busy)
    button.disabled = busy && (!water || bed.dew)
    const canBuy = game.coins >= cost
    const key = [
      language(),
      closed,
      bed.phase,
      water,
      bed.dew,
      bed.level,
      canBuy,
      cost,
      game.sales === 0,
    ].join()
    if (key !== previous) {
      previous = key
      const value = game.price(i)
      button.removeAttribute('aria-pressed')
      button.title = closed
        ? tr('Открыть · ', 'Unlock · ') + name
        : water
          ? tr('Золотая роса · ', 'Golden Dew · ') + name
          : busy
            ? name
            : tr('Посадить · ', 'Plant · ') +
              name +
              ' · ' +
              seconds +
              tr(' с · ', ' s · ') +
              value +
              tr(' монет', ' coins')
      button.setAttribute('aria-label', button.title)
      button.className = 'tag'
      if (closed) {
        button.classList.add('open', 'closed')
        if (canBuy) button.classList.add('afford')
        button.innerHTML = isFinite(cost)
          ? tr('Открыть ', 'Unlock ') + '<i class="coin"></i>' + cost
          : tr('После тюльпанов', 'After tulips')
      } else if (water) {
        button.classList.add('water')
        const total = value * balance.dew.multiplier
        button.innerHTML =
          (bed.dew ? '×' + balance.dew.multiplier : tr('Полить', 'Water')) +
          ' <i class="coin"></i>' +
          total +
          (bed.phase === 'growing' ? ' <span class="time"></span>' : '')
      } else if (busy) {
        button.classList.add('timer')
        button.innerHTML = '<span class="bar"><b></b></span><span class="time"></span>'
      } else
        button.innerHTML =
          '<span class="plus">+</span>' +
          (game.sales === 0 ? tr('Посадить', 'Plant') : '<i class="coin"></i>' + value)
    }
    if (bed.phase === 'growing') {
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
  const bedYaw = yawForFrame(frame.portrait)
  const at = layout.beds[index].at
  const dx = edge ? bedWidth * 0.48 : 0
  return project({ x: at.x + dx * Math.cos(bedYaw), z: at.z - dx * Math.sin(bedYaw) }, 0.47)
}
function hit(x: number, y: number) {
  const bedYaw = yawForFrame(frame.portrait)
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
  if (game.paused || flying()) return
  if (ui.use(i)) {
    draw()
    return
  }
  if (i >= 0 && game.plant(i)) {
    hover = -1
    canvas.style.cursor = ''
    audio.play('plant')
    burst(layout.beds[i].at, 0)
    change()
  }
}
function swipe(i: number) {
  // The finger remains at the entrance. Do not treat further movement there
  // as a new route (or as an undo) on the far side of the portal.
  if (flight.step(i) === 'portal') drag = null
}
canvas.addEventListener('pointerdown', (e) => {
  if (!flying() || growing() || game.paused || !e.isPrimary || e.button !== 0) return
  drag = e.pointerId
  canvas.setPointerCapture(e.pointerId)
  touched = view!.hit(e.clientX, e.clientY)
  swipe(touched)
})
canvas.addEventListener('lostpointercapture', (e) => {
  if (drag === e.pointerId) drag = null
})
canvas.addEventListener('pointerup', (e) => {
  if (flying()) {
    if (drag === e.pointerId) drag = null
    return
  }
  if (e.isPrimary && e.button === 0) plant(hit(e.clientX, e.clientY))
})
canvas.addEventListener('pointermove', (e) => {
  if (flying()) {
    if (growing() || drag !== e.pointerId || game.paused) return
    const to = view!.hit(e.clientX, e.clientY)
    if (to < 0 || to === touched) return
    const t = profile.trail!
    const n = t.level.size,
      from = t.tile
    touched = to
    // Sample skipped straight segments on fast touch swipes. Never cut a corner
    // or pull the bee back over the board following an automatic portal jump.
    const stride = from % n === to % n ? n : Math.floor(from / n) === Math.floor(to / n) ? 1 : 0
    if (!stride || t.path.includes(to)) {
      swipe(to)
      return
    }
    for (let i = from; i !== to;) {
      i += Math.sign(to - from) * stride
      swipe(i)
      if (t.tile !== i) break
    }
    return
  }
  const i = hit(e.clientX, e.clientY)
  hover = game.beds[i]?.phase === 'empty' || (i >= 0 && (ui.watering() || game instanceof Lake)) ? i : -1
  canvas.style.cursor = hover < 0 ? '' : 'pointer'
})
canvas.addEventListener('pointerleave', () => {
  hover = -1
})

const effects = new Set<(t: number) => boolean>()
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function invest(at: Vec) {
  if (reduced.matches) return
  const source = get('wallet').getBoundingClientRect()
  const x = source.left + 24,
    y = source.top + source.height / 2
  const aim = project(at, at === layout.stall ? 1.58 : 0.72)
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
function burst(at: Vec, amount: number, stored?: number) {
  const t0 = game.time
  const layer = document.querySelector('#effects')!
  const origin = project(at, amount || stored !== undefined ? 2.54 : 0.62)
  const dest = document.querySelector('#wallet')!.getBoundingClientRect()
  for (let i = 0; i < (reduced.matches ? 1 : 8); i++) {
    const digit = (amount || stored !== undefined) && i === 0
    const coin = amount && i > 4
    const el = document.createElement('span')
    el.className = digit ? 'payout' : coin ? 'coin' : 'spark'
    if (digit) {
      if (stored !== undefined) {
        el.classList.add('stock-up')
        el.innerHTML = blooms[stored] + '+1'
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
      const x = origin.x + (coin ? (dest.left + 23 - origin.x) * q * q : digit ? 0 : Math.cos(theta) * 64 * q)
      const y =
        origin.y +
        (coin
          ? (dest.top + 23 - origin.y) * q * q - 68 * Math.sin(q * Math.PI)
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
function draw(dt = 0) {
  if (celebrating()) {
    if (!dt || !director.modal()) stageShow!.draw(dt)
    return
  }
  if (inPark()) {
    district!.draw(dt)
    return
  }
  if (crafting()) {
    lane!.draw(dt)
    return
  }
  if (sailing()) {
    if (post.update(dt)) {
      ocean!.show(profile.mail!)
      ocean!.resize()
    }
    ocean!.draw(dt)
    return
  }
  if (watering()) {
    if (irrigation.update(dt)) {
      creek!.show(profile.stream!)
      creek!.resize()
    }
    creek!.draw(dt)
    return
  }
  if (growing()) {
    laboratory.update(dt)
    glass!.draw(dt)
    return
  }
  if (flying()) {
    flight.update()
    view!.draw(profile.trail!, flight.hint(), dt)
    return
  }
  const { bear: b, time, customers } = game
  const joy = Math.max(0, Math.min(1, (time - delightedAt) / 1.18))
  bear.pose(b, b, time, false, joy === 1 ? 0 : Math.sin(Math.PI * joy) ** 2, frame.portrait)
  busya.root.visible = game.hired
  if (game.hired) busya.pose(game.helper, time)
  ornaments.root.visible = prizes.root.visible = life.root.visible = !(game instanceof Lake)
  if (game instanceof Lake) {
    const shore = shores.get(frame.portrait)!
    shore.pose(game.stars, time)
    shore.update()
    shipment.pose(time, frame.portrait)
  } else {
    shipment.root.visible = false
    ornaments.pose(game.rank, game.auto, time)
    prizes.pose(game.gifts, frame.portrait, time)
    life.pose(time, frame.portrait)
  }
  speech.pose(game, layout.queue[0], frame.portrait)
  cast.forEach((a) => (a.root.visible = false))
  customers.forEach((c, i) => {
    const pool = c.kind === 'rabbit' ? rabbits : raccoons
    const actor = pool.find((a) => !a.root.visible)!
    actor.root.visible = true
    actor.pose(c, game.helper.phase === 'give' ? game.helper : b, time, i === 0)
  })
  plots.forEach((p, i) => p.pose(game.beds[i], b, time, hover === i, game.helper))
  if (money.textContent !== String(game.coins)) money.textContent = String(game.coins)
  ui.update()
  settings.update()
  labels.forEach((update) => update())
  for (const run of effects) if (!run(time)) effects.delete(run)
  updateActors()
  stage.draw()
}
function resize() {
  drag = null
  frame = framing(innerWidth, innerHeight)
  layout = arrange(frame.portrait)
  game.setLayout(layout)
  if (flying()) {
    scenes.forEach((g) => (g.visible = false))
    shores.forEach((s) => (s.actors.visible = s.backdrop.visible = false))
    if (celebrating()) stageShow!.resize()
    else if (inPark()) district!.resize()
    else if (crafting()) lane!.resize()
    else if (sailing()) ocean!.resize()
    else if (watering()) creek!.resize()
    else if (growing()) glass!.resize()
    else view!.resize()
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
function advance(dt: number) {
  if (flying()) {
    draw(game.paused ? 0 : dt)
    return
  }
  const done = game.ordersDone.length
  const events = profile.tick(dt)
  previousDew = game.dew
  if (game.ordersDone.length > done) {
    audio.play('order')
    delightedAt = game.time
  } else if (events.length) {
    const sale = events.find((e) => e.type === 'sale')
    audio.play(sale ? (sale.amount ? 'sale' : 'store') : 'pick')
  }
  for (const event of events) {
    if (event.type === 'sale')
      burst(layout.queue[0], event.amount, event.amount === 0 ? event.bed : undefined)
  }
  if (!game.paused) saves.checkpoint(events.length > 0)
  draw()
}

let last = 0,
  id = 0
function animate(now: number) {
  if (!game.paused) {
    advance(last ? Math.min(0.25, (now - last) / 1000) : 0)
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
  if (celebrating()) return director.key(e)
  if (inPark()) return grounds.key(e)
  if (crafting()) return workbench.key(e)
  if (sailing()) {
    post.key(e)
    return
  }
  if (watering()) {
    irrigation.key(e)
    return
  }
  if (growing()) {
    laboratory.key(e)
    return
  }
  if (flying()) {
    flight.key(e)
    return
  }
  if (e.key === 'Escape' && !game.paused) {
    ui.close()
    draw()
  }
})
window.addEventListener('resize', resize)
let savePaused = document.hidden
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
  const blocked = portal.paused()
  document.querySelector('main')!.inert = blocked
  game.paused =
    savePaused ||
    document.hidden ||
    settings.paused() ||
    flight.paused() ||
    laboratory.paused() ||
    irrigation.paused() ||
    post.paused() ||
    workbench.paused() ||
    grounds.paused() ||
    blocked
  if (game.paused) {
    drag = null
    last = 0
    settings.interrupt()
  }
  audio.mute(game.paused || portal.muted() || !document.hasFocus())
  portal.gameplay(!game.paused)
}
function handleInput() {
  if (portal.paused()) return
  portal.input()
  audio.unlock()
}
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
game.paused = document.hidden
enter()
saves = saveMenu(
  session.journal,
  () => profile,
  () => layout,
  (incoming) => {
    profile = incoming
    enter()
  },
  notify,
  (paused) => {
    savePaused = paused
    syncPause()
  },
)
loading.hidden = true
portal.ready(syncPause)
if (import.meta.env.DEV && new URLSearchParams(location.search).has('qa')) {
  Object.assign(window, {
    qa: {
      graphics: stage,
      parkSync,
      festivalSync,
      advance,
      get game() {
        return game
      },
      get profile() {
        return profile
      },
      point,
      tile: (i: number) => view!.point(i),
      live,
    },
  })
} else live(true)
