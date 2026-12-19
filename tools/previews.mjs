import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { mkdir, stat } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'

// Set up both shots by playing real orders. No saved game or edited balances.
function playToFinalOrder() {
  const { game, advance } = window.qa
  if (game.time || game.sales || game.coins || game.upgrades) throw Error('Expected a new game')
  const last = game.remaining.length - 1
  const items = [...game.beds.keys(), 'speed', 'hire', 'auto']
  for (let n = 0; n < 7200; n++) {
    if (game.order === null && (game.ordersDone.length < last || game.complete)) {
      const id = game.availableOrders[0]
      if (id === last) advance(0) // Render the previous order notification before the clip.
      if (id !== undefined) game.accept(id)
    }
    game.beds.forEach((b, i) => {
      if (b.level && b.phase === 'empty') game.plant(i)
    })
    const key = items.reduce((a, b) => (game.cost(a) <= game.cost(b) ? a : b))
    if (game.coins >= game.cost(key)) {
      if (typeof key === 'number') game.upgrade(key)
      else game.buy(key)
    }
    const target = game.remaining[last].indexOf(2)
    if (game.order === last && target >= 0 && game.remaining[last].every((v, i) => i === target || !v)) {
      if (!game.complete || !game.auto || !game.hired || !game.dew) throw Error('Incomplete shop')
      advance(0)
      return {
        time: game.time,
        sales: game.sales,
        helper: game.helperSales,
        coins: game.coins,
        target,
      }
    }
    game.tick(0.5)
  }
  throw Error('Final order not reached within one hour')
}

function playLake(portrait) {
  const { game, profile, advance } = window.qa
  if (profile.active !== 'lake' || game.time || game.sent) throw Error('Expected a first visit')
  const branches = ['wrap', 'basket', 'retail']
  while (game.time < 3600) {
    if (game.finished) {
      const offer = game.offers.sort((a, b) => b.reward - a.reward)[0]
      if (offer.ready) {
        // In the wider layout wait one delivery so the workers flank the bouquet.
        if (!portrait) game.tick(3.6)
        advance(0)
        return {
          seconds: game.time,
          stars: game.stars,
          sent: game.sent,
          sales: game.sales,
          helper: game.helperSales,
          coins: game.coins,
          offer,
        }
      }
    } else {
      const branch = branches.reduce((a, b) => (game.upgradeCost(a) <= game.upgradeCost(b) ? a : b))
      game.improve(branch)
      const order = game.offers.filter((o) => o.ready).sort((a, b) => b.reward - a.reward)[0]
      if (order && !game.finished) game.send(order.id)
    }
    game.tick(1)
  }
  throw Error('Final voyage not reached')
}

const folder = 'qa/stage4/catalog'
const formats = [
  {
    name: 'poki',
    width: 1080,
    height: 1080,
    fps: 60,
    duration: 5,
    cut: 2.5,
    send: 0.26,
  },
  {
    name: 'landscape',
    width: 1920,
    height: 1080,
    fps: 30,
    duration: 15,
    cut: 8.6,
    send: 3.8,
  },
  {
    name: 'portrait',
    width: 1080,
    height: 1620,
    fps: 30,
    duration: 15,
    cut: 8.6,
    send: 3.8,
  },
]

// The square close-up uses the same orthographic projection and lights.
// Zoom the reward layer around the same point to keep the coin trails aligned.
async function compose(zoom) {
  const { framing } = await import('/src/layout.ts')
  const { w, h } = framing(innerWidth, innerHeight)
  window.qa.graphics.resize(w / zoom, h / zoom)
  document.querySelector('#effects').style.transform = 'scale(' + zoom + ')'
  window.qa.advance(0)
}

async function render(browser, url, { name, width, height, fps, duration, cut, send }) {
  const square = width === height
  const portrait = height > width
  const output = folder + '/' + name + '.mp4'
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url)
  await page.waitForFunction(() => window.qa?.game)
  await page.evaluate(() => document.fonts.ready)
  await page.addStyleTag({
    content: `
    main > :not(canvas):not(#effects), #effects .stock-up { visibility:hidden !important }
    * { cursor:none !important }
  `,
  })
  const forest = await page.evaluate(playToFinalOrder)
  await page.evaluate(
    ({ target, square }) => {
      const { advance, game, graphics } = window.qa
      graphics.setQuality('high')
      advance(1)
      document.querySelector('#dew').click()
      advance(1)
      document.querySelectorAll('#plots .tag')[target].click()
      if (!game.beds[target].dew) throw Error('Expected golden dew')
      if (square) advance(1.7)
      advance(square ? 1.5 : 0.4)
    },
    { target: forest.target, square },
  )
  await page.evaluate(compose, square ? 1.44 : portrait ? 1.18 : 1)
  // Render the actual cover, including the square and portrait versions, at
  // video resolution. No scaled-up bitmap or freeze before the first shot.
  await page.evaluate(
    async (name) => {
      const { covers } = await import('/tools/cover-scene.ts')
      const canvas = document.createElement('canvas')
      canvas.id = 'artwork'
      canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:500;pointer-events:none'
      document.body.append(canvas)
      covers(canvas)(name)
    },
    square ? 'square' : name,
  )
  const encoder = spawn(
    ffmpeg.path,
    [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      String(fps),
      '-vcodec',
      'mjpeg',
      '-i',
      '-',
      '-an',
      '-vcodec',
      'libx264',
      '-threads',
      '4',
      '-preset',
      'fast',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      output,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const result = once(encoder, 'exit')
  let lake
  try {
    for (let n = 0; n < fps * duration; n++) {
      if (n === Math.round(cut * fps)) {
        const deliveries = await page.evaluate(() => {
          const { game } = window.qa
          const state = { sales: game.sales, helper: game.helperSales }
          document.getElementById('rank').click()
          document.getElementById('sail').click()
          return state
        })
        assert.ok(
          deliveries.sales - deliveries.helper > forest.sales - forest.helper,
          'Bear delivery missing',
        )
        if (!square) assert.ok(deliveries.helper > forest.helper, 'Busya delivery missing')
        lake = await page.evaluate(playLake, portrait)
        await page.evaluate(compose, square ? 1.21 : portrait ? 1.18 : 1)
        console.log(name, 'to the lake', deliveries, lake.offer.name)
      }
      if (n === Math.round((cut + send) * fps)) {
        await page.evaluate((id) => {
          document.getElementById('orders').click()
          document.getElementById('send-' + id).click()
        }, lake.offer.id)
      }
      await page.evaluate(
        ({ dt, t }) => {
          const artwork = document.getElementById('artwork')
          if (artwork) {
            const progress = Math.min(1, t / 0.32)
            if (progress === 1) artwork.remove()
            else artwork.style.opacity = String(1 - progress * progress * (3 - 2 * progress))
          }
          window.qa.advance(dt)
        },
        { dt: 1 / fps, t: n / fps },
      )
      const frame = await page.screenshot({ type: 'jpeg', quality: 96 })
      if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain')
    }
    assert.equal(await page.evaluate(() => window.qa.game.sent), lake.sent + 1)
    assert.deepEqual(errors, [])
  } finally {
    encoder.stdin.end()
    await page.close()
  }
  assert.equal((await result)[0], 0)
  const { size } = await stat(output)
  assert.ok(size < 50_000_000)
  console.log(output, width + 'x' + height, fps + ' fps', duration + 's', size + ' bytes')
}

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
})
let browser
try {
  await mkdir(folder, { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
  await Promise.all(formats.map((spec) => render(browser, url, spec)))
} finally {
  await browser?.close()
  await server.close()
}
