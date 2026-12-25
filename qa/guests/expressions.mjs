import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { arrangeOrder, tieOrder } from '../../tests/assemble.mjs'
import { readPose } from './pose.mjs'
import balance from '../../BALANCE.json' with { type: 'json' }

// Run from the project root. Every image is a direct crop of the playing surface.
const names = ['Зайка', 'Енот', 'Мишка', 'Лея']
const moments = ['Встреча', 'Ожидание', 'Первый цветок', 'Спасибо!']
const frames = names.map(() => [])
const crop = { width: 280, height: 324 }
const { walkIn, stagger, turnaround, handoff, guests } = balance.counter

function checkGrip({ paws: [left, right], knot }, pose) {
  assert.ok(left.x < knot.x && right.x > knot.x, pose + ' paws on opposite sides of the bow')
  assert.ok(right.x - left.x > 70 && right.x - left.x < 90, pose + ' grip width')
  assert.ok(Math.abs((left.x + right.x) / 2 - knot.x) < 0.3, pose + ' off-centre grip')
  assert.ok(Math.abs((left.y + right.y) / 2 + 2 - knot.y) < 0.3, pose + ' wrong grip height')
}

function checkReaction(kind, ready, held) {
  const start = held[0]
  if (kind === 0) {
    const top = held.reduce((a, b) => (a.y < b.y ? a : b))
    const rise = start.y - top.y
    assert.ok(rise > 10 && rise < 19 && held.at(-1).y - top.y > 8, 'Bunny hops and settles, rise ' + rise)
    assert.ok(Math.abs(start.knot.y - top.knot.y - rise) < 2, 'Bouquet follows the hop')
  } else if (kind === 1) {
    assert.ok(
      held.some(
        (f) =>
          Math.abs(f.x - ready.x) > 7 &&
          Math.abs(f.knot.angle - start.knot.angle) > 7 &&
          Math.abs(f.lids[0] - f.lids[1]) > 0.95,
      ),
      'Raccoon leans and turns the bouquet while winking',
    )
  } else if (kind === 2) {
    assert.ok(
      held.every((f) => Math.max(...f.lids) < 0.5),
      'Bear laughs with open eyes',
    )
    // Measure the rendered lip contour. Count each sustained opening once.
    const mouth = held.map((f) => f.mouth)
    const high = Math.max(...mouth),
      low = Math.min(...mouth)
    const threshold = (low + high) / 2
    const laughs = mouth.filter((h, i) => h > threshold && (!i || mouth[i - 1] <= threshold))
    assert.ok(high - low > 10 && laughs.length === 2, 'Two distinct laughs, mouth heights ' + mouth)
  } else {
    assert.ok(
      held.some(
        (f) =>
          Math.abs(f.tilt) > 6 &&
          Math.min(...f.lids) > 0.95 &&
          start.cheekDistance - f.cheekDistance > 4 &&
          start.knot.y - f.knot.y > 3,
      ),
      'Lea tilts her head with eyes closed and draws the flowers to her cheek',
    )
  }
}

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    locale: 'ru-RU',
    viewport: { width: 1380, height: 1650 },
    reducedMotion: 'no-preference',
  })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const step = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const resize = async (viewport) => {
    await page.setViewportSize(viewport)
    // Let the browser dispatch resize before rendering at the same game time.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve(window.qa.advance(0)))),
    )
  }
  const press = async (target) => {
    await page.locator(target).click()
    await step(0)
  }
  async function capture(kind, moment) {
    const guest = page.locator(`.counter-guest[data-kind="${kind}"]`)
    const box = await guest.boundingBox()
    assert.equal(await guest.evaluate((el) => el.classList.contains('departing')), moment === 3)
    const pose = names[kind] + ' / ' + moments[moment]
    const state = await guest.evaluate(readPose, { scale: guests.artScale })
    const { paws } = state
    assert.equal(paws.length, 2, pose + ' paw count')
    const [left, right] = paws
    if (moment === 0) {
      // This snapshot can catch either beat of the greeting. sizes.mjs
      // follows the whole movement, including the bear's low bow.
      assert.ok(
        paws.every((p) => p.y >= guests.paws.restY[kind] - 22 && p.y <= guests.paws.restY[kind] + 3),
        pose + ' paws stay near the counter',
      )
      assert.ok(left.x < 0 && right.x > 0 && right.x - left.x >= 72, pose + ' paws stay apart')
    } else if (moment === 1) {
      assert.ok(
        paws.every((p) => p.y > 303 && p.y < 309),
        pose + ' resting height',
      )
    } else if (moment === 3) {
      checkGrip(state, pose)
    }
    // The opening follows the painted eye contour and stays fixed during a
    // blink. Check closure on the animated lid, independently of the pupil.
    const eyes = await guest.locator('[data-head] [data-socket]').evaluateAll((sockets) =>
      sockets.map((socket) => {
        const opening = socket.querySelector('[data-opening]')
        const pupil = socket.querySelector('[data-pupil]')
        const shut = Number(socket.querySelector('[data-lid]').dataset.shut)
        const centre = new DOMPoint()
          .matrixTransform(pupil.getScreenCTM())
          .matrixTransform(socket.getScreenCTM().inverse())
        return { shut, inside: opening.isPointInFill(centre) }
      }),
    )
    assert.equal(eyes.length, 2, pose)
    // Lea winks when greeting. Bunny and Lea close both eyes in thanks,
    // the raccoon winks and the bear keeps both eyes open.
    const closed = moment === 3 ? [2, 1, 0, 2][kind] : Number(kind === 3 && moment === 0)
    assert.equal(eyes.filter((eye) => eye.shut >= 0.99).length, closed, pose + ' closed eyes')
    for (const [i, eye] of eyes.entries()) {
      assert.ok(eye.shut >= 0 && eye.shut <= 1, pose + ' invalid lid ' + i)
      if (eye.shut >= 0.99) continue
      assert.ok(eye.shut < 0.5, pose + ' unexpected squint ' + i)
      assert.ok(eye.inside, pose + ' pupil outside eye ' + i)
    }
    // Allow room for the wide cheeks and the paws resting on the counter.
    const desk = await page.locator('.flower-desk').boundingBox()
    const clip = {
      x: Math.round(box.x + box.width / 2) - crop.width / 2,
      y: Math.round(desk.y) + 12 - crop.height,
      ...crop,
    }
    const png = await page.screenshot({ clip, animations: 'disabled' })
    frames[kind][moment] = png.toString('base64')
  }
  async function meet(kinds, delay) {
    await step(delay + walkIn + guests.greeting * 0.37)
    for (const kind of kinds) await capture(kind, 0)
    await step(guests.greeting * 0.87)
    for (const kind of kinds) await capture(kind, 1)
  }
  async function receive(kind, slot) {
    const guest = page.locator('.counter-guest[data-kind="' + kind + '"]')
    const sample = (dt) => guest.evaluate(readPose, { dt, scale: guests.artScale })
    const ready = await sample(0)
    let previous = ready
    const held = []
    let frame = 0
    async function advance(dt, caught) {
      const current = await sample(dt)
      const label = names[kind] + ' handoff frame ' + frame++
      assert.equal(current.paws.length, 2, label)
      for (const [i, paw] of current.paws.entries()) {
        const last = previous.paws[i]
        assert.equal(paw.cut, ready.paws[i].cut, label + ' altered artwork')
        const movement = Math.hypot(paw.x - last.x, paw.y - last.y)
        const turn = Math.abs(paw.angle - last.angle)
        assert.ok(
          movement < (dt ? 5 : 0.1) && turn < (dt ? 6 : 0.1),
          label + ' paw jump ' + [i, movement, turn],
        )
      }
      if (caught) {
        checkGrip(current, label)
        held.push(current)
      }
      previous = current
    }

    await press('#ticket-' + slot)
    await advance(0, false) // The layer transfer itself must leave both paws in place.
    // Subdivide each interval separately to land on contact, the portrait
    // and the first step away exactly, without rounding to whole frames.
    const flight = Math.ceil(60 * handoff)
    for (let i = 1; i <= flight; i++) await advance(handoff / flight, i === flight)
    const half = guests.thanks / 2
    const steps = Math.ceil(60 * half)
    for (let i = 1; i <= steps * 2; i++) {
      await advance(half / steps, true)
      if (i === steps) {
        await capture(kind, 3)
        // Rotate at the peak of the reaction without advancing the game clock.
        const original = page.viewportSize()
        for (const [view, width, height] of [
          ['phone', 390, 844],
          ['wide', 844, 390],
        ]) {
          await resize({ width, height })
          checkGrip(await sample(0), names[kind] + ' / ' + view)
          await page.screenshot({
            path: 'qa/guests/thanks-' + view + '-' + kind + '.png',
            animations: 'disabled',
          })
        }
        await resize(original)
      }
    }
    checkReaction(kind, ready, held)
  }

  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?qa&tools&preview=mail`)
  await page.waitForSelector('#start-shift')
  await page.evaluate(() => document.fonts.ready)
  await step(3.5)
  await press('#start-shift')
  await page.evaluate(() =>
    Promise.all(Array.from(document.querySelectorAll('.shop-front img'), (i) => i.decode())),
  )
  await meet([0, 1], stagger)
  for (const kind of names.keys()) {
    const slot = await page.evaluate(
      (id) => window.qa.profile.shift.state.tickets.findIndex((t) => t.guest === id),
      kind,
    )
    assert.ok(slot >= 0)
    let first = true
    await arrangeOrder(
      page,
      async (id) => {
        await press(id)
        if (first && id.endsWith('[data-action=place]')) {
          first = false
          await step(guests.reaction * 0.4)
          await capture(kind, 2)
        }
      },
      slot,
    )
    assert.equal(first, false)
    await step(balance.shifts.wrapSeconds)
    await tieOrder(page, press, slot)
    await step(guests.reaction)
    await receive(kind, slot)
    if (kind < 2) await meet([kind + 2], turnaround - handoff - guests.thanks)
  }
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 4)
  assert.deepEqual(errors, [])

  const board = await browser.newPage({
    viewport: { width: 148 + moments.length * crop.width, height: 104 + names.length * crop.height },
  })
  const rows = frames.map(
    (row, i) =>
      '<b>' + names[i] + '</b>' + row.map((png) => '<img src="data:image/png;base64,' + png + '">').join(''),
  )
  await board.setContent(`<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:16px;display:grid;grid-template-columns:76px repeat(${moments.length},${crop.width}px);gap:10px;
      background:#fff8ec;color:#633216;text-align:center;align-items:center;font:20px/32px "Segoe UI",sans-serif}
    strong{color:#057569}img{border-radius:14px;box-shadow:0 2px 6px #84432030}
  </style><div></div>${moments.map((s) => '<strong>' + s + '</strong>').join('')}${rows.join('')}`)
  await board.evaluate(() => Promise.all(Array.from(document.images, (img) => img.decode())))
  await board.screenshot({ path: 'qa/guests/expressions.png' })
  // Compare the resting pose with the supplied portraits, keeping the
  // actual shop, lighting and desk visible in every crop.
  await board.setViewportSize({
    width: 32 + names.length * crop.width + (names.length - 1) * 10,
    height: crop.height + 74,
  })
  await board.evaluate((cols) => {
    const portraits = Array.from(document.querySelectorAll('img')).filter((_, i) => i % cols === 1)
    const labels = Array.from(document.querySelectorAll('b'))
    document.body.style.gridTemplateColumns = 'repeat(' + portraits.length + ',1fr)'
    document.body.replaceChildren(...portraits, ...labels)
  }, moments.length)
  await board.screenshot({ path: 'qa/guests/resting.png' })
  console.log('Chrome', browser.version(), 'four customers, four live expressions each')
} finally {
  await browser?.close()
  await server.close()
}
