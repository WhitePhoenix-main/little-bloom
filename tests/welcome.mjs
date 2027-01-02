import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

// Track the entrance separately from the local movement of the face and paws.
function watchFriends(dialog) {
  const report = {
    moved: {},
    sides: [],
    glances: {},
    order: [],
    holds: [],
    neckTravel: 0,
    blinked: false,
    frames: 0,
    invalid: '',
  }
  const tracks = []
  for (const pair of dialog.querySelectorAll('.welcome-friends')) {
    const join = pair.getAnimations().find((a) => a.animationName === 'welcome-join')
    if (join) report.sides.push(Math.sign(parseFloat(getComputedStyle(pair).translate)))
  }
  for (const friend of dialog.querySelectorAll('[data-friend]')) {
    // Compare the same point under the chin in the two painted layers.
    // Convert back to portrait units so the check also works after a resize.
    const neck = friend.querySelector('[data-neck]')
    const coat = friend.querySelector('[data-coat]')
    const chin = new DOMPoint(0, -64)
    const kind = friend.dataset.friend
    const eyes = [...friend.querySelectorAll('[data-socket]')].map((socket) => ({
      pupil: socket.querySelector('[data-pupil]'),
      lash: socket.querySelector('[data-lash]'),
      lid: socket.querySelector('[data-lid]'),
    }))
    report.glances[kind] = 'button'
    let contactStart
    tracks.push((now) => {
      const joint = chin.matrixTransform(neck.getCTM()).matrixTransform(coat.getCTM().inverse())
      report.neckTravel = Math.max(report.neckTravel, Math.hypot(joint.x, joint.y - chin.y))
      const distances = eyes.map(({ pupil, lash }) => {
        const eye = lash.getScreenCTM()
        const iris = pupil.getScreenCTM()
        return Math.hypot(iris.e - eye.e, iris.f - eye.f) / Math.hypot(eye.a, eye.b)
      })
      if (distances.every((d) => d < 0.1) && eyes.every(({ lid }) => lid.dataset.shut === '0')) {
        if (report.glances[kind] !== 'player') {
          report.order.push(kind)
          contactStart = now
        }
        report.glances[kind] = 'player'
      } else if (report.glances[kind] === 'player') {
        if (contactStart !== undefined) {
          report.holds.push(Math.round(now - contactStart))
          contactStart = undefined
        }
        if (distances.every((d) => d > 7)) report.glances[kind] = 'returned'
      }
    })
    for (const part of ['neck', 'ear', 'lip', 'pupil', 'paw']) {
      const key = friend.dataset.friend + ' ' + part
      const nodes = [...friend.querySelectorAll('[data-' + part + ']')]
      if (!nodes.length) throw Error('Missing ' + key)
      const attribute = part === 'lip' ? 'd' : 'transform'
      report.moved[key] = null
      let first
      tracks.push(() => {
        if (report.moved[key]) return
        const values = nodes.map((node) => node.getAttribute(attribute))
        if (values.some((value) => !value || /NaN|Infinity/.test(value))) report.invalid ||= key
        const current = values.join('|')
        first ??= current
        report.moved[key] = current !== first
      })
    }
  }
  const sample = (now) => {
    if (!dialog.open) return
    for (const track of tracks) track(now)
    if (Object.values(report.glances).filter((g) => g === 'player').length > 1) report.invalid = 'overlap'
    report.frames++
    report.blinked ||= !!dialog.querySelector('[data-lid][data-shut]:not([data-shut="0"])')
    if (!report.done) requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
  return report
}

async function checkFriends(probe, animated) {
  await probe.evaluate((report) => {
    report.done = true
  })
  const { moved, sides, glances, order, holds, neckTravel, blinked, frames, invalid } =
    await probe.jsonValue()
  await probe.dispose()
  assert.equal(invalid, '', 'invalid pose')
  assert.ok(frames > 1, 'sampled multiple frames')
  assert.equal(blinked, animated, 'blinking')
  assert.deepEqual(Object.values(glances), Array(4).fill(animated ? 'returned' : 'button'))
  assert.deepEqual([...order].sort(), animated ? ['0', '1', '2', '3'] : [])
  assert.equal(holds.length, order.length)
  if (animated) console.log('Eye contact in order of appearance (ms)', holds)
  assert.deepEqual(sides, animated ? [-1, 1] : [], 'pairs arrive from opposite sides')
  assert.ok(neckTravel < 4, 'chin moved too far from the collar: ' + neckTravel)
  console.log('Peak chin displacement in portrait units', neckTravel.toFixed(2))
  assert.equal(Object.keys(moved).length, 4 * 5)
  for (const [part, changed] of Object.entries(moved)) assert.equal(changed, animated, 'friend ' + part)
  return order
}

// Keep the bytes in Chrome after the dialog closes. Only compare the front
// portrait, excluding gifts and the counter's extra sheets for turning.
async function rememberPortraits(dialog) {
  const read = async (actor) => {
    const href = actor.querySelector('image[id$="-sheet"]')?.getAttribute('href')
    if (!href) throw Error('Missing portrait')
    const response = await fetch(href)
    if (!response.ok) throw Error('Missing portrait file')
    const bytes = new Uint8Array(await response.arrayBuffer())
    const header = new TextDecoder().decode(bytes.subarray(0, 12))
    if (!header.startsWith('RIFF') || header.slice(8) !== 'WEBP') throw Error('Invalid WebP portrait')
    return bytes.toBase64()
  }
  const portraits = new Map()
  for (const actor of dialog.querySelectorAll('[data-friend]'))
    portraits.set(actor.dataset.friend, await read(actor))
  if (new Set(portraits.values()).size !== 4) throw Error('Expected four distinct welcome portraits')
  return async () => {
    const kinds = []
    for (const actor of document.querySelectorAll('main.counter .counter-guest')) {
      const { kind } = actor.dataset
      if ((await read(actor)) !== portraits.get(kind)) throw Error('Different portrait for guest ' + kind)
      kinds.push(kind)
    }
    return kinds.sort()
  }
}

const dir = 'qa/welcome/'
await mkdir(dir, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    locale: 'ru-RU',
    hasTouch: true,
    viewport: { width: 1280, height: 1066 },
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(12000)
  const welcome = page.locator('#welcome[open]')
  const claim = page.locator('#welcome-claim')
  const map = page.locator('main:not([inert])')
  const state = () =>
    page.evaluate(() => {
      const { game, profile } = window.qa
      return {
        coins: game.coins,
        dew: game.dew,
        daisies: profile.shift.state.stock[0],
        sun: profile.sunshine,
      }
    })
  const empty = { coins: 0, dew: 0, daisies: 0, sun: 0 }
  const { gift } = balance.welcome
  const shot = (name) => page.screenshot({ path: dir + name + '.png' })
  const eyesOpen = () =>
    page.waitForFunction(() => document.querySelectorAll('#welcome [data-lid][data-shut="0"]').length === 8)
  const open = async (path, track = false) => {
    await page.goto(url + path, { waitUntil: 'domcontentloaded' })
    const probe = track && (await welcome.evaluateHandle(watchFriends))
    await claim.waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.locator('#welcome img').evaluateAll((icons) => Promise.all(icons.map((icon) => icon.decode())))
    assert.ok(await page.locator('main').evaluate((main) => main.inert))
    assert.ok(await page.evaluate(() => window.qa.game.paused))
    return probe
  }
  const size = async (name, width, height) => {
    await page.setViewportSize({ width, height })
    await page.locator('.forest-picture').evaluate((img) => img.decode())
    // Let ResizeObserver update the aim, including when continuous animation is off.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    // Sample all eight directions in a pause between glances.
    await page.waitForFunction(() => {
      const dialog = document.querySelector('#welcome')
      const box = dialog.querySelector('#welcome-claim').getBoundingClientRect()
      const sockets = [...dialog.querySelectorAll('[data-socket]')]
      return (
        sockets.length === 8 &&
        sockets.every((socket) => {
          const eye = socket.querySelector('[data-lash]').getScreenCTM()
          const pupil = socket.querySelector('[data-pupil]').getScreenCTM()
          if (Math.hypot(pupil.e - eye.e, pupil.f - eye.f) < 7 * Math.hypot(eye.a, eye.b)) return false
          const angle = Math.atan2(pupil.f - eye.f, pupil.e - eye.e)
          const target = Math.atan2(box.top + box.height / 2 - eye.f, box.left + box.width / 2 - eye.e)
          return Math.cos(angle - target) > 0.99
        })
      )
    })
    const fit = await welcome.evaluate((dialog) => {
      const rect = (selector) => dialog.querySelector(selector).getBoundingClientRect()
      const heading = rect('.welcome-heading')
      const items = rect('#welcome-items')
      const action = rect('#welcome-claim')
      const visible = (box) =>
        box.x >= 0 && box.right <= innerWidth && box.y >= 0 && box.bottom <= innerHeight
      const eyes = Array.from(dialog.querySelectorAll('[data-lash]'), (eye) => eye.getBoundingClientRect())
      const clear = (box, area) =>
        box.right <= area.left || box.left >= area.right || box.bottom <= area.top || box.top >= area.bottom
      return (
        eyes.length === 8 &&
        eyes.every((eye) => visible(eye) && clear(eye, action) && clear(eye, items)) &&
        [heading, items, action].every(visible) &&
        heading.bottom < items.top &&
        items.bottom < action.top &&
        Array.from(dialog.querySelectorAll('li img')).every(
          (img) =>
            img.clientWidth > 0 &&
            img.clientHeight > 0 &&
            Number.parseFloat(getComputedStyle(img).padding) === 0,
        )
      )
    })
    assert.ok(fit, name + ' layout')
    if (name === 'welcome') await eyesOpen()
    await shot(name)
  }
  const motion = await open('?qa&welcome', true)
  const time = await page.evaluate(() => window.qa.game.time)
  assert.equal(await welcome.locator('[data-friend]').count(), 4)
  assert.equal(await welcome.locator('.friend-gift').count(), 2)
  assert.equal(await welcome.locator('li').count(), 4)
  assert.equal(await welcome.locator('.welcome-confetti i').count(), balance.welcome.confettiCount)
  assert.equal(await claim.innerText(), 'Нажми, чтобы получить')
  await claim.evaluate(async (button) => {
    const intro = button.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity)
    await Promise.all(intro.map((a) => a.finished))
  })
  await size('welcome', 1280, 1066)
  async function watchOpening(probe) {
    try {
      await page.waitForFunction(
        (p) =>
          p.invalid ||
          (p.blinked &&
            Object.values(p.moved).every(Boolean) &&
            Object.values(p.glances).every((g) => g === 'returned')),
        probe,
        { timeout: 35000 },
      )
    } catch (error) {
      await checkFriends(probe, true)
      throw error
    }
    return checkFriends(probe, true)
  }
  const first = await watchOpening(motion)
  await eyesOpen()
  await page.screenshot({ path: dir + 'friends.png', clip: { x: 0, y: 480, width: 1280, height: 586 } })
  await size('phone', 844, 390)
  await size('wide', 1440, 810)
  await size('small', 568, 320)
  await size('tiny', 640, 360)
  await size('tablet', 1024, 768)
  await size('near-square', 880, 800)
  await size('landscape', 932, 430)
  await size('compact', 640, 480)
  assert.equal(await page.evaluate(() => window.qa.game.time), time)
  assert.deepEqual(await state(), empty)
  // A deferred gift can be shown again in this tab. Observe the actual pupils both times.
  await page.keyboard.press('Escape')
  await map.waitFor()
  const next = await watchOpening(await open('?qa&welcome', true))
  assert.notEqual(first[0], next[0])
  console.log('Glance order before and after reopening', first, next)
  assert.deepEqual(await state(), empty)
  // The dialog owns even a tap over the start button. A second tap cannot launch a shift.
  const play = await page.locator('#start-shift').boundingBox()
  for (let i = 0; i < 2; i++) await page.touchscreen.tap(play.x + play.width / 2, play.y + play.height / 2)
  await map.waitFor()
  assert.ok(await page.evaluate(() => window.qa.profile.shift.preparing && !window.qa.game.paused))
  assert.deepEqual(await state(), gift)
  await page.setViewportSize({ width: 1280, height: 1066 })
  await shot('collected')
  await page.reload()
  await map.waitFor()
  assert.equal(await welcome.count(), 0)
  assert.deepEqual(await state(), gift)
  await page.locator('#prepare-garden').tap()
  await page.locator('#dew').tap()
  await page.locator('#garden-stock button').first().tap()
  assert.ok(await page.evaluate(() => window.qa.game.beds[0].dew))
  assert.equal((await state()).dew, gift.dew - 1)
  // The preview owns a separate session. Escape leaves its gift available at the next launch.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => localStorage.setItem('little-bloom:settings', JSON.stringify({ language: 'en' })))
  const preview = '?qa&welcome&preview=welcome'
  const still = await open(preview, true)
  assert.deepEqual(await state(), empty)
  assert.equal(await claim.innerText(), 'Tap to collect')
  assert.equal(await welcome.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  await page.waitForFunction((probe) => probe.frames > 1, still)
  await checkFriends(still, false)
  await size('english', 844, 390)
  // Changing the system setting in the open dialog must not replay the entrance.
  const stillNeck = await welcome.locator('[data-neck]').first().getAttribute('transform')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(
    (before) => document.querySelector('#welcome [data-neck]').getAttribute('transform') !== before,
    stillNeck,
  )
  const inPlace = await welcome.evaluate((dialog) =>
    [...dialog.querySelectorAll('.welcome-friends')].every((pair) => !pair.getAnimations().length),
  )
  assert.ok(inPlace)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.keyboard.press('Escape')
  await map.waitFor()
  assert.deepEqual(await state(), empty)
  await open(preview)
  const compare = await welcome.evaluateHandle(rememberPortraits)
  await page.keyboard.press('Enter')
  await map.waitFor()
  assert.deepEqual(await state(), gift)
  // The opening level has one seat. Reach the first four-seat shift before
  // comparing all four welcome portraits with their counter counterparts.
  await page.evaluate(async () => {
    const { playForest } = await import('/tests/play-forest.ts')
    const { profile, advance } = window.qa
    while (profile.shift.part.seats < 4) {
      playForest(profile)
      if (!profile.shift.next(profile.game, true)) throw Error('Missing four-seat shift')
    }
    advance(0)
  })
  await page.locator('#start-shift').tap()
  await page.locator('main.counter .counter-guest').nth(3).waitFor({ state: 'attached' })
  assert.deepEqual(await compare.evaluate((check) => check()), ['0', '1', '2', '3'])
  await compare.dispose()
  await page.goto(url + '?qa&welcome')
  await map.waitFor()
  assert.deepEqual(await state(), { ...gift, dew: gift.dew - 1 })
  assert.deepEqual(errors, [])
  console.log(
    browser.version(),
    '9 sizes, 4 separate glances and returns, 8 pupils facing the claim button, gestures, faces, 4 matching WebP portraits, paused map, touch, reload, watering, preview, Escape, Enter, English, reduced motion OK',
  )
} finally {
  await browser?.close()
  await server.close()
}
