import { tr } from '../i18n'
import { paint } from './art/draw'
import {
  materialName,
  sections,
  tier,
  varietyName,
  type Charm,
  type Material,
  type Paper,
  type Ribbon,
} from './catalog'
import { act, allOrders, canActivate, canGive, refillRate } from './counter'
import { candidates } from './counter-orders'
import { actualScore, clockText, targetMet, withClock } from './goalProgress'
import type { Action, Guest, Outcome, Run, Target } from './order'
import type { UI } from './ui'
import { paintGoods } from './shopDecor'
import { guestImages, paintFriends } from './shopFriends'
import { attachDrag, guardShopPress, Handoffs, Worktop } from './shopMotion'
import { shopTill, type ShopTill } from './shopSales'
import { scenery, type ShopLook } from './shopScenery'
import type { Bloom } from './profile'
import {
  boosterLabel,
  details,
  enterMs,
  listOfCards,
  makeShelves,
  pageSize,
  seat,
  shelf,
  workshop,
  type Shelves,
} from './shopView'
import './shop.css'

const say = (node: Element, value: string | number) => {
  const s = String(value)
  if (node.textContent !== s) node.textContent = s
}
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const message = (reason?: string) =>
  ({
    empty: tr('Сначала возьмите цветы', 'Pick flowers first'),
    stock: tr('Цветы скоро вырастут', 'Flowers are growing'),
    full: tr('Букет уже полный', 'Bouquet is full'),
    paper: tr('Выберите бумагу справа', 'Choose paper on the right'),
    ribbon: tr('Выберите ленту слева', 'Choose ribbon on the left'),
    busy: tr('Идёт упаковка', 'Wrapping in progress'),
    locked: tr('Этот шаг уже готов', 'This step is complete'),
    reserve: tr('Для визита нужны цветы из сада', 'This visitor needs garden flowers'),
    unavailable: tr('Этот заказ уже закрыт', 'This order is closed'),
  })[reason ?? '']
const actions = ['stem', 'paper', 'ribbon', 'charm', 'order', 'guest', 'undo', 'discard'] as const
const find = (root: ParentNode, selector: string) => root.querySelector<HTMLElement>(selector)!
const field = (root: ParentNode, name: string) => find(root, '.sb-' + name)
const keyFor = (g: Guest) => g.orders.map((o) => o.id).join('/')

// Decode before the first timed interaction. On a connection failure retain
// the good images but allow missing ones to be fetched again when online.
const interior = new URL('./art/oak-room.webp', import.meta.url).href
const atlas = new URL('./art/shop-furnishings.webp', import.meta.url).href
const artwork = [
  interior,
  atlas,
  ...guestImages,
  new URL('../art/lock.webp', import.meta.url).href,
  new URL('../art/star.webp', import.meta.url).href,
  new URL('../art/coin.webp', import.meta.url).href,
  new URL('../art/sun.webp', import.meta.url).href,
]
const readyImages = new Map<string, HTMLImageElement>()
const failedImages = new Set<string>()
let pendingImages: Promise<boolean> | undefined
function load(src: string) {
  if (readyImages.has(src)) return Promise.resolve(true)
  return new Promise<boolean>((resolve) => {
    const image = new Image()
    image.onload = async () => {
      if (image.decode) await image.decode().catch(() => {})
      image.onload = image.onerror = null
      readyImages.set(src, image)
      // CSS can retain the original failed resource after Image() retries.
      // Use the successful URL, with a fresh fragment on a retry, so both the
      // atlas and the room are repainted, including subsequently opened views.
      if (failedImages.delete(src) && (src === interior || src === atlas)) {
        document.documentElement.style.setProperty(
          src === interior ? '--sb-room-art' : '--sb-atlas-art',
          `url("${image.src}")`,
        )
      }
      resolve(true)
    }
    image.onerror = () => {
      failedImages.add(src)
      resolve(false)
    }
    image.src = failedImages.has(src) ? src + '#loaded' : src
  })
}
export function shopReady(): Promise<boolean> {
  if (readyImages.size === artwork.length) return Promise.resolve(true)
  return (pendingImages ??= Promise.all(artwork.map(load)).then((results) => {
    pendingImages = undefined
    return results.every(Boolean)
  }))
}

export function installShop(
  ui: UI,
  onAction?: (result: Outcome) => void,
  look?: (profile: Bloom) => ShopLook,
) {
  // Keep one copy of each large image in the portable file. The editor,
  // preloader and all four counters share the decoded resource.
  // Very large data URLs can exceed the browser's limit for a CSS custom
  // property. A regular image declaration accepts the embedded WebP.
  if (interior.startsWith('data:')) {
    document.documentElement.style.setProperty('--sb-room-art', 'none')
    const sheet = document.createElement('style')
    sheet.textContent =
      '.counter,.counter .sb-room,.atelier .interior{background-image:url(' + JSON.stringify(interior) + ')}'
    document.head.append(sheet)
  } else document.documentElement.style.setProperty('--sb-room-art', `url("${interior}")`)
  document.documentElement.style.setProperty('--sb-atlas-art', `url("${atlas}")`)
  void shopReady()
  window.addEventListener('online', () => {
    if (readyImages.size === artwork.length) return
    void shopReady().then((ok) => {
      if (ok && ui.p.run && ui.stack.some((f) => f.page === 'counter')) ui.draw()
    })
  })
  let run: Run, shelves: Shelves
  type Surface = {
    host: HTMLElement
    board: HTMLElement
    worktop: Worktop
    run: Run
    cancel: () => void
    resizeBadge: ReturnType<typeof scenery>
  }
  let surface: Surface | undefined
  let till: ShopTill
  let starTarget: Target | undefined
  let paused = false,
    entered = false,
    signature = '',
    flashUntil = 0,
    preventOpen = 0,
    lastInput = '',
    lastAt = 0
  const flights = new Handoffs()
  const claimPress = guardShopPress(ui.root)
  const living = () => surface?.host.isConnected && surface.run === ui.p.run && run === ui.p.run
  const canPlay = () => living() && !ui.locked && !paused && !surface!.host.inert && run.status === 'playing'
  const flash = (text?: string) => {
    if (!surface || !text) return
    const node = field(surface.board, 'flash')
    say(node, text)
    node.hidden = false
    flashUntil = performance.now() + 1650
  }
  function browse(group: Material, delta: number) {
    if (!canPlay() || !sections.includes(group)) return
    const { board } = surface!
    const row = shelves[group]
    const pages = Math.ceil(row.items.length / pageSize)
    if (pages < 2) return
    row.page = (row.page + delta + pages) % pages
    const part = find(board, `[data-shelf="${group}"]`)
    const active = document.activeElement as HTMLElement | null
    const focus = active?.matches(':focus-visible') && part.contains(active) ? active.dataset.act : undefined
    part.innerHTML = shelf(group, shelves)
    paint(part)
    paintGoods(part)
    if (focus) part.querySelector<HTMLElement>(`[data-act="${focus}"]`)?.focus({ preventScroll: true })
    state()
  }
  function syncGuests() {
    const { board } = surface!
    const seats = field(board, 'seats')
    const active = document.activeElement
    const previousSeat =
      active && seats.contains(active) && active.matches(':focus-visible')
        ? active.closest('[data-seat]')
        : null
    for (const node of seats.querySelectorAll<HTMLElement>('[data-seat]')) {
      if (!run.guests.some((g) => g.id === Number(node.dataset.seat))) {
        node.remove()
      }
    }
    for (const guest of run.guests) {
      let row = seats.querySelector<HTMLElement>(`[data-seat="${guest.id}"]`)
      if (!row) {
        seats.insertAdjacentHTML('beforeend', seat(run, guest))
        row = seats.lastElementChild as HTMLElement
        paint(row)
        paintFriends(row)
        flights.stagger(row)
        ui.play('order')
      } else if (row.dataset.cards && row.dataset.cards !== keyFor(guest)) {
        const ticket = field(row, 'ticket')
        field(row, 'strip').outerHTML = listOfCards(guest)
        paint(ticket)
      }
      row.dataset.cards = keyFor(guest)
      row.classList.toggle('sb-match', canGive(run, guest.id))
      for (const ticket of row.querySelectorAll<HTMLElement>('.sb-order')) {
        const ready = canGive(run, guest.id, Number(ticket.dataset.id))
        if (ticket.classList.contains('sb-match') === ready) continue
        ticket.classList.toggle('sb-match', ready)
        const action = ready ? tr('Отдать букет · ', 'Give bouquet · ') : ''
        ticket.setAttribute('aria-label', action + ticket.title)
      }
    }
    // A handoff can replace the ticket strip or remove the entire seat.
    // Only relocate keyboard focus when its original button actually left.
    if (previousSeat && !active?.isConnected && canPlay()) {
      const next = previousSeat.isConnected
        ? previousSeat.querySelector<HTMLElement>('.sb-order')
        : [...seats.querySelectorAll<HTMLElement>('.sb-order')].find(
            (el) => getComputedStyle(el).visibility === 'visible',
          )
      const bucket = Math.max(
        0,
        run.buckets.findIndex((b) => b.stock > 0),
      )
      const target = next ?? find(board, `.sb-well[data-index="${bucket}"] .sb-stem`)
      target?.focus({ preventScroll: true })
    }
  }
  function step() {
    const { tray: t } = run
    const fits = candidates(run, t, true)
    const b = fits[0]?.bouquet
    if (t.job) return { target: '', label: message('busy')! }
    if (!b && !t.stems.length)
      return { target: '', label: tr('Ждём нового гостя', 'Waiting for the next guest') }
    if (!b)
      return {
        target: 'discard',
        label: tr('Разберите букет и начните заново', 'Return the flowers to start again'),
      }
    const matching = fits.find((o) => o.bouquet.bySlot.length === t.stems.length)?.bouquet
    if (!matching) {
      const id = b.stems.find((s) => t.stems.filter((id) => id === s.id).length < s.count)!.id
      const progress = t.stems.length + '/' + b.bySlot.length
      const bucket = run.buckets.find((item) => item.id === id)
      const first = run.plan.level === 1 && !run.plan.free
      if (bucket && !bucket.stock) {
        const eta = Math.ceil(bucket.left / refillRate(run))
        return {
          target: '',
          label:
            (first
              ? tr('Новая ромашка через ', 'Next daisy in ')
              : tr('Цветы вырастут через ', 'New flowers in ')) +
            eta +
            tr(' с', 's'),
        }
      }
      return {
        target: 'stem',
        id,
        label:
          first && b.bySlot.length === 1
            ? tr('Нажмите на ромашку внизу', 'Tap the daisy below')
            : tr('Нажмите на цветы внизу', 'Tap the flowers below') + ' · ' + progress,
        name: varietyName(id),
      }
    }
    if (!t.paper)
      return {
        target: 'paper',
        id: matching.paper,
        label: message('paper')!,
        name: materialName('paper', matching.paper),
      }
    if (!t.ribbon)
      return {
        target: 'ribbon',
        id: matching.ribbon,
        label: message('ribbon')!,
        name: materialName('ribbon', matching.ribbon),
      }
    if (!t.charm && matching.charm && !run.guests.some((g) => canGive(run, g.id)))
      return {
        target: 'charm',
        id: matching.charm,
        label: tr('Добавьте брошь', 'Add the charm'),
        name: materialName('charm', matching.charm),
      }
    return {
      target: 'guest',
      label: tr('Нажмите на гостя, чтобы отдать букет', 'Tap the guest to hand over the bouquet'),
    }
  }
  function guide() {
    const { board } = surface!
    const guide = field(board, 'guide')
    const { plan, score, tray } = run
    const second = plan.level === 2 && !score.served && !tray.ribbon
    guide.hidden = plan.free === true || (plan.level !== 1 && !second) || run.status !== 'playing'
    for (const el of board.querySelectorAll('.sb-lesson')) el.classList.remove('sb-lesson')
    if (guide.hidden) return
    const hint = second
      ? tray.stems.length
        ? {
            target: 'hint',
            id: '',
            label: tr('Колокольчик подскажет следующий шаг', 'Tap the bell for the next step'),
          }
        : {
            target: 'order',
            id: '',
            label: tr('Откройте заказ. Время остановится', 'Tap an order. Time will pause.'),
          }
      : step()
    say(guide, hint.label)
    if (hint.target) {
      const control = find(board, `[data-act="${hint.target}"]` + (hint.id ? `[data-id="${hint.id}"]` : ''))
      control?.classList.add('sb-lesson')
    }
  }
  function state() {
    const { host, board, worktop } = surface!
    syncGuests()
    const { tray, score, plan } = run
    worktop.refresh(run)
    board.classList.toggle(
      'sb-ready',
      run.guests.some((g) => canGive(run, g.id)),
    )
    board.classList.toggle('sb-filled', !!tray.stems.length)
    board.classList.toggle('sb-working', !!tray.job)
    for (const pick of board.querySelectorAll<HTMLElement>('.sb-pick')) {
      const selected = tray[pick.dataset.act as Material] === pick.dataset.id
      pick.classList.toggle('sb-picked', selected)
      pick.setAttribute('aria-pressed', String(selected))
    }
    const empty = !tray.stems.length
    const undo = field(board, 'undo') as HTMLButtonElement
    undo.disabled = empty || !!tray.paper || tray.special
    const compost = field(board, 'compost') as HTMLButtonElement
    compost.disabled = empty || !!tray.job
    say(field(host, 'wallet b'), till.total())
    say(field(host, 'customers'), plan.guests.length + run.additional.length - score.guests - score.lost)
    const total = plan.free ? plan.guests.reduce((n, g) => n + g.orders.length, 0) : plan.required
    say(field(host, 'total'), Math.min(score.served, total) + '/' + total)
    say(field(host, 'extra'), score.served > total ? '+' + (score.served - total) : '')
    field(host, 'progress').style.setProperty('--done', String(clamp(score.served / Math.max(1, total))))
    guide()
  }
  function timers() {
    const { host, board } = surface!
    for (const row of board.querySelectorAll<HTMLElement>('[data-seat]')) {
      const guest = run.guests.find((g) => g.id === Number(row.dataset.seat))
      if (!guest || guest.special) continue
      const frac = clamp(guest.left / guest.patience)
      const meter = field(row, 'patience')
      meter.style.setProperty('--left', String(frac))
      meter.setAttribute('aria-valuenow', String(Math.round(frac * 100)))
      meter.classList.toggle('sb-hurry', frac < 0.3)
    }
    for (const row of board.querySelectorAll<HTMLElement>('.sb-well')) {
      const bucket = run.buckets[Number(row.dataset.index)]
      const stock = field(row, 'stock b')
      const timer = field(row, 'refill')
      const count = String(bucket.stock)
      if (stock.textContent !== count || !row.dataset.stock) {
        say(stock, count)
        row.dataset.stock = count
        const title = varietyName(bucket.id) + ' · ' + count + '/' + bucket.capacity
        field(row, 'stem').setAttribute('aria-label', title)
      }
      timer.hidden = !bucket.left
      if (bucket.left) {
        assignTime(timer, 1 - bucket.left / bucket.seconds)
        say(timer.querySelector('span')!, Math.ceil(bucket.left / refillRate(run)) + tr(' с', 's'))
      }
    }
    const bar = field(board, 'workbar')
    bar.hidden = !run.tray.job
    if (run.tray.job) assignTime(bar, 1 - run.tray.left / run.tray.duration)
    if (run.limit !== null) say(field(host, 'deadline b'), clockText(run.limit - run.elapsed))
    if (starTarget) {
      const timer = field(host, 'time-goal')
      say(timer.querySelector('b')!, clockText(starTarget.value - run.elapsed))
      const expired = !targetMet(starTarget, actualScore(run, 'time'))
      if (expired && !timer.classList.contains('sb-expired')) {
        timer.classList.add('sb-expired')
        timer.setAttribute(
          'aria-label',
          tr('Время на звезду вышло. Смена продолжается.', 'Star time is up. Keep serving.'),
        )
      }
    }
    if (run.plan.active) {
      const boost = field(host, 'boost') as HTMLButtonElement
      boost.disabled = !canActivate(run)
      boost.classList.toggle('sb-powered', run.effectLeft > 0)
      say(
        boost.querySelector('b')!,
        run.effectLeft > 0 ? Math.ceil(run.effectLeft) + tr(' с', 's') : boosterLabel(run),
      )
    }
    if (flashUntil && performance.now() > flashUntil) {
      field(board, 'flash').hidden = true
      flashUntil = 0
    }
  }
  function assignTime(node: HTMLElement, t: number) {
    node.style.setProperty('--done', String(clamp(t)))
  }
  function materialPage(group: Material, id: string) {
    const row = shelves[group]
    return Math.floor(row.items.indexOf(id) / pageSize)
  }
  function pageNote(group: Material, id: string) {
    const row = shelves[group]
    const page = materialPage(group, id)
    if (page < 0 || page === row.page) return ''
    return ` ·\u00a0${page + 1}/${Math.ceil(row.items.length / pageSize)}`
  }
  function charmLabel(id: string) {
    const name = materialName('charm', id)
    return tr('Брошь «' + name + '»', name + ' charm') + pageNote('charm', id)
  }
  function suggestion(next: ReturnType<typeof step>) {
    if (!next.name) return next.label
    switch (next.target) {
      case 'paper':
        return next.name + tr(' бумага справа', ' paper on the right') + pageNote('paper', next.id)
      case 'ribbon':
        return next.name + tr(' лента слева', ' ribbon on the left') + pageNote('ribbon', next.id)
      case 'charm':
        return charmLabel(next.id)
      default:
        return tr('Подойдёт ', 'Try ') + next.name.toLowerCase()
    }
  }
  function correction(action: Action, reason?: string) {
    if (reason !== 'wrong' && reason !== 'paper' && reason !== 'ribbon') return message(reason)
    // The failed action leaves the tray intact. Suggest a compatible choice
    // without assigning a guest, even if several orders still fit.
    if (action.type === 'give' && run.guests.some((g) => canGive(run, g.id)))
      return tr('Выберите заказ с галочкой и стрелкой', 'Tap an order with a check mark and arrow')
    if (action.type === 'charm' && run.tray.paper) {
      const option = candidates(run, { ...run.tray, charm: null })[0]
      if (option)
        return option.bouquet.charm
          ? charmLabel(option.bouquet.charm)
          : tr('Брошь не нужна', 'No charm needed')
    }
    return suggestion(step())
  }
  function update() {
    if (!living() || paused) return
    const { tray: t, guests, status } = run
    const next = [
      t.stems.join(),
      t.paper,
      t.ribbon,
      t.charm,
      t.job,
      t.special,
      status,
      run.plan.level === 1 && !t.stems.length ? Math.ceil(run.buckets[0].left / refillRate(run)) : 0,
      ...guests.map((g) => keyFor(g)),
    ].join(':')
    if (next !== signature) {
      signature = next
      state()
    }
    timers()
    surface!.worktop.paint(run)
  }
  function perform(action: Action, origin?: { x: number; y: number }) {
    if (!canPlay()) return
    const { board } = surface!
    const guest = action.type === 'give' ? run.guests.find((g) => g.id === action.guest) : undefined
    const errors = run.score.errors
    const before = guest ? till.total() : 0
    const result = act(run, action)
    if (!result.ok) {
      flash(correction(action, result.reason))
      if (guest && result.reason === 'wrong') {
        const row = board.querySelector<HTMLElement>(`[data-seat="${guest.id}"]`)
        if (row) {
          row.classList.remove('sb-doubt')
          void row.offsetWidth
          row.classList.add('sb-doubt')
        }
      }
      if (run.score.errors !== errors) ui.save()
      return
    }
    field(board, 'flash').hidden = true
    if (guest && result.bouquet) {
      preventOpen = performance.now() + enterMs
      flights.hand(board, run, guest, result, till.total() - before, origin)
      ui.play('sale')
    } else if (action.type === 'stem' || action.type === 'reserve') ui.play('pick')
    onAction?.(result)
    ui.save()
    update()
  }
  function input(type: string, id: string, point?: { x: number; y: number }) {
    if (!canPlay()) return
    const now = performance.now()
    const button = type + '-' + id
    const repeated = button === lastInput && now - lastAt < enterMs
    lastAt = now
    lastInput = button
    switch (type) {
      case 'stem':
        if (
          repeated &&
          run.tray.stems.length &&
          !candidates(run, { ...run.tray, stems: [...run.tray.stems, id] }, true).length
        )
          return
        return perform({ type, id })
      case 'paper':
      case 'ribbon':
      case 'charm':
        if (repeated && run.tray[type] === id) return
        if (type === 'paper') return perform({ type, id: id as Paper })
        if (type === 'ribbon') return perform({ type, id: id as Ribbon })
        return perform({ type, id: run.tray.charm === id ? null : (id as Charm) })
      case 'discard':
      case 'undo':
        return perform({ type })
      case 'order':
      case 'guest': {
        const order = type === 'order' ? Number(id) : undefined
        const guest = run.guests.find((g) =>
          order === undefined ? g.id === Number(id) : g.orders.some((o) => o.id === order),
        )
        if (!guest) return
        if (run.tray.stems.length) return perform({ type: 'give', guest: guest.id, order }, point)
        if (now > preventOpen) ui.open('ticket', order ?? guest.orders[0].id)
        return
      }
    }
  }
  function hint() {
    if (!canPlay()) return
    if (!run.tray.stems.length) {
      const first = allOrders(run)[0]
      if (first) ui.open('ticket', first.id)
      return
    }
    const next = step()
    if (next.id && sections.includes(next.target as Material)) {
      const group = next.target as Material
      const row = shelves[group]
      const page = materialPage(group, next.id)
      if (page >= 0 && page !== row.page) browse(group, page - row.page)
    }
    flash(suggestion(next))
  }
  function pause(value: boolean) {
    if (!value && living()) {
      const { board } = surface!
      // Replaying the entrance on resume hides seated guests for one frame.
      // That would drop keyboard focus just restored to an order. A guest
      // waiting on an outgoing delivery still needs the delayed entrance.
      if (paused && entered)
        for (const seat of board.querySelectorAll<HTMLElement>('[data-seat]:not(.sb-waiting)'))
          seat.style.animationName = 'none'
      entered = true
    }
    paused = value
    // A non-modal view (notably import) may replace an already unmounted
    // counter. Keep a paused handoff only if the player can still return.
    if (run !== ui.p.run || !ui.stack.some((f) => f.page === 'counter')) flights.clear()
    flights.pause(value)
    if (value) surface?.cancel()
    const host = surface?.host
    if (host) host.classList.toggle('sb-paused', paused || host.inert)
  }
  ui.views.counter = {
    label: () => tr('Цветочная лавка', 'Flower shop'),
    html: () => {
      if (run !== ui.p.run) {
        run = ui.p.run!
        entered = false
        till = shopTill(run, ui.p)
        const timed = run.plan.goals.find((g) => g?.kind === 'time')
        starTarget = timed && !run.plan.free ? withClock(timed, run.plan) : undefined
        shelves = makeShelves(run, ui.p)
        preventOpen = 0
        lastInput = ''
      }
      return workshop(run, shelves, till.total())
    },
    mounted: (host) => {
      const board = field(host, 'board')
      const resizeBadge = scenery(
        board,
        run.plan.shop,
        tier(ui.p.reputation),
        run.plan.shop === 'own' ? look?.(ui.p) : undefined,
      )
      paintGoods(board)
      paintFriends(board)
      flights.remount(board, run)
      const worktop = new Worktop(field(board, 'bundle') as HTMLCanvasElement)
      const cancel = attachDrag(host, ui, claimPress, (el, point) =>
        input(el.dataset.act!, el.dataset.id ?? '', point),
      )
      surface = { host, board, worktop, run, cancel, resizeBadge }
      signature = ''
      state()
      timers()
      worktop.paint(run)
      host.classList.toggle('sb-paused', paused || host.inert)
    },
    unmount: (host) => {
      if (!surface || surface.host !== host) return
      surface.cancel()
      surface = undefined
    },
    back: () => ui.act('pause'),
  }
  ui.views.ticket = {
    modal: true,
    label: () => tr('Состав заказа', 'Order details'),
    html: (frame) => details(run, shelves, Number(frame.id), till),
    mounted: (screen) => {
      screen.addEventListener('click', (e) => {
        if (e.target === screen) ui.back()
      })
    },
  }
  for (const name of actions) ui.actions[name] = (id) => input(name, id)
  ui.actions.tray = ui.actions.hint = hint
  ui.actions.prevMaterial = (id) => browse(id as Material, -1)
  ui.actions.nextMaterial = (id) => browse(id as Material, 1)
  ui.actions.browse = (id, el) => {
    // The target order id changes on every page. Keep the same direction.
    const keyboard = el.matches('.sb-browse:focus-visible')
    const side = el.classList.contains('sb-left') ? 'left' : 'right'
    ui.open('ticket', id, '', 'replace')
    if (keyboard) find(ui.screen, '.sb-browse.sb-' + side)?.focus({ preventScroll: true })
  }
  for (const type of ['decline', 'reserve'] as const)
    ui.actions[type] = () => {
      ui.back()
      perform({ type })
    }
  let resizeFrame = 0
  window.addEventListener('resize', () => {
    surface?.cancel()
    cancelAnimationFrame(resizeFrame)
    resizeFrame = requestAnimationFrame(() => {
      if (!living()) return
      surface?.resizeBadge?.()
    })
  })
  return { update, pause, delivering: () => flights.delivering() }
}
