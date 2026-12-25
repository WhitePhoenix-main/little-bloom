import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import balance from '../../BALANCE.json' with { type: 'json' }

const { walkIn, stagger } = balance.counter
const viewport = { width: 1280, height: 1066 }
const clip = { x: 0, y: 165, width: viewport.width, height: 287 }
const names = ['bunny', 'raccoon', 'bear', 'leya']

// Draw each layer separately. A negative distance reveals an overlap that
// would be hidden if the guest and the bubble were sampled in one image.
async function mask(page, selector) {
  const image = await page.screenshot({
    clip,
    animations: 'disabled',
    style: `
      html, body { background: black !important }
      body * { visibility: hidden !important }
      .counter-guest [data-figure], .order-bubble::before { filter: none !important }
      ${selector}, ${selector} * { visibility: visible !important }
      ${selector} { filter: brightness(0) invert(1) !important }`,
  })
  return image.toString('base64')
}

async function scan({ guests, cards, clip }) {
  async function pixels(data) {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0)
    return ctx.getImageData(0, 0, image.width, image.height).data
  }
  const [actors, bubbles] = await Promise.all([pixels(guests), pixels(cards)])
  const centre = (node) => {
    const rect = node.getBoundingClientRect()
    return Math.round(rect.left + rect.width / 2)
  }
  const seats = Array.from(document.querySelectorAll('.counter-guest'), (node) => {
    const { lane, kind } = node.dataset
    const order = document.querySelector('.ticket[data-lane="' + lane + '"]')
    return { lane: Number(lane), kind: Number(kind), guest: centre(node), card: centre(order) }
  }).sort((a, b) => a.guest - b.guest)

  // Split guest silhouettes at the centres of cards, and cards at the
  // centres of guests. Both measurements use the actual painted contours.
  return seats.map(({ lane, kind, guest, card }, i) => {
    const previous = seats[i - 1]
    let left = Infinity,
      right = Infinity,
      leftFace = Infinity,
      rightFace = Infinity
    for (let y = 0; y < clip.height; y++) {
      const start = y * clip.width
      const edge = (data, x, end, sign) => {
        while (x !== end && data[4 * (start + x)] < 128) x += sign
        return x === end ? sign * Infinity : x
      }
      const a = edge(actors, previous?.card ?? 0, card, 1)
      const b = edge(actors, card - 1, (previous?.card ?? 0) - 1, -1)
      const before = previous ? edge(bubbles, guest - 1, previous.guest - 1, -1) : -1
      const after = edge(bubbles, guest, seats[i + 1]?.guest ?? clip.width, 1)
      left = Math.min(left, a - before - 1)
      right = Math.min(right, after - b - 1)
      // Below y=375 the neckwear and pointer become part of the silhouette.
      if (clip.y + y <= 375) {
        leftFace = left
        rightFace = right
      }
    }
    return { lane, kind, left, right, leftFace, rightFace }
  })
}

export async function checkOrders(days = 4) {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ channel: 'chrome' })
    console.log(
      'Chrome',
      browser.version(),
      '1280 × 1066, horizontal gap ranges in px. Left of lane 2 is the screen edge.',
    )
    const seen = new Set()
    for (let day = 0; day < days; day++) {
      const page = await browser.newPage({ viewport, locale: 'ru-RU', reducedMotion: 'no-preference' })
      const step = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
      await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=mail')
      await page.waitForSelector('#start-shift')
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate((day) => {
        window.qa.profile.shift.state.day = day
      }, day)
      await step(3.5)
      await page.locator('#start-shift').click()
      for (const dt of [0, walkIn - 0.09, stagger, stagger, stagger, 0.35]) await step(dt)
      assert.equal(await page.locator('.ticket:visible').count(), 4)
      await page.screenshot({ path: 'qa/guests/order-fit-' + day + '.png', animations: 'disabled' })
      const cards = await mask(page, '.ticket')
      const poses = []
      for (const dt of [0, 0.45, 0.6, 0.75, 1, 1.5, 2.1, 3.8, 4, 10]) {
        if (dt) await step(dt)
        const guests = await mask(page, '.counter-guests')
        const rows = await page.evaluate(scan, { guests, cards, clip })
        assert.equal(rows.length, 4)
        for (const [i, row] of rows.entries()) {
          const label = names[row.kind] + ' lane ' + row.lane + ', pose ' + poses.length
          assert.ok(row.right >= 0, 'Order overlaps its guest: ' + label)
          assert.ok(row.left >= 10, 'Neighbour or screen edge too close: ' + label)
          const next = rows[i + 1]
          if (next) assert.ok(next.left >= row.right + 3, 'Order is ambiguous: ' + label)
        }
        if (day === 0) {
          const [, bunny, raccoon] = rows
          assert.equal(bunny.kind, 0)
          assert.equal(raccoon.kind, 1)
          assert.ok(raccoon.leftFace >= bunny.rightFace + 4 && raccoon.left >= 12)
        }
        if (poses.length === 7) {
          await page.screenshot({
            path: 'qa/guests/order-wait-' + day + '.png',
            animations: 'disabled',
            clip,
          })
        }
        poses.push(rows)
      }
      console.table(
        poses[0].map(({ lane, kind }, i) => {
          seen.add(lane + ':' + kind)
          const range = (key) => {
            const values = poses.map((pose) => pose[i][key])
            assert.ok(values.every(Number.isFinite), 'Missing card or guest')
            return Math.min(...values) + '..' + Math.max(...values)
          }
          return {
            day,
            lane,
            guest: names[kind],
            ownFace: range('rightFace'),
            own: range('right'),
            leftFace: range('leftFace'),
            left: range('left'),
          }
        }),
      )
      await page.close()
    }
    assert.equal(seen.size, days * 4, 'Tested all requested guest and seat combinations')
  } finally {
    await browser?.close()
    await server.close()
  }
}

if (import.meta.main) await checkOrders()
