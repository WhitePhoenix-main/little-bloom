import { chromium } from 'playwright-core'
import { createServer } from './legacy-server.mjs'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import balance from '../BALANCE.json' with { type: 'json' }

const folder = 'qa/forest-chapter/'
const levels = balance.campaign.forest.levels
const sizes = [
  [1280, 720],
  [800, 360],
  [1024, 768],
  [844, 390],
]
await mkdir(folder, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    locale: 'ru-RU',
    hasTouch: true,
    isMobile: true,
  })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const step = (dt) => page.evaluate((dt) => window.qa.advance(dt), dt)
  const tap = (id) => page.locator(id).tap()
  const action = (id) => tap('[data-forest="' + id + '"]')
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: folder + name + '.png', animations: 'disabled' })
  }
  const resize = async ([width, height]) => {
    await page.setViewportSize({ width, height })
    await step(0)
  }
  const finished = () =>
    page.evaluate(async () => {
      const { serveStep } = await import('/tests/serve-step.ts')
      const { profile, advance } = window.qa
      const { shift: s, game } = profile
      for (let i = 0; i < 600 && !s.preparing && !s.done; i++) {
        if (s.visit) {
          s.visit.open = true
          s.decide(game, false)
          advance(0)
          continue
        }
        if (game.paused || s.blocked)
          throw Error('Stopped ' + JSON.stringify([s.story.id, s.state.run.phase, s.round]))
        profile.tick(0.44)
        if (!s.blocked && serveStep(profile, { sow: false, cut: false }) === 'sold') advance(0)
      }
      advance(0)
      if (!s.done && !s.preparing) throw Error('Stalled on ' + s.story.id)
      return s.completed
    })
  const hit = async (selector) => {
    const issues = await page.locator(selector).evaluateAll((els) =>
      els.flatMap((el) => {
        const r = el.getBoundingClientRect()
        if (!r.width || !r.height) return []
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        return el.contains(top) ? [] : [el.id + ' under ' + (top?.id || top?.className)]
      }),
    )
    assert.deepEqual(issues, [])
  }
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa', { timeout: 30000 })
  await page.waitForFunction(() => window.qa?.game && !window.qa.game.paused, null, { timeout: 30000 })
  await step(0)
  await shot('map')
  for (const l of levels) {
    const id = l.id
    await step(46)
    if (id === 2) {
      await tap('.bloom-step.won[data-stage="0"]')
      await tap('[data-action="replay"]')
      await shot('replay')
      await tap('[data-action="resume-route"]')
      assert.equal(await page.evaluate(() => window.qa.profile.shift.story.id), 2)
    }
    if (id === 6 || id === 7) {
      await tap('#prepare-garden')
      await tap('#hybrid-garden')
      if (id === 6) {
        await action('seed-0')
        await action('parent-tulip')
        await action('parent-daisy')
        await action('plant')
      } else {
        await shot('garden')
        await action('cut')
      }
      await action('close')
      await tap('#garden-note')
      await step(30)
    }
    for (const [index, part] of l.phases.entries()) {
      await step(42)
      const name = 'level-' + String(id).padStart(2, '0') + (l.phases.length > 1 ? '-' + (index + 1) : '')
      if (l.phases.length > 1 || id === 1 || id === 15 || id === 24) {
        await tap('#forest-stock-open')
        await shot(name + '-plan')
        await tap('#forest-close')
      }
      // Seed the visit generator only. No inventory, ratings or progress are injected.
      if ([1, 7, 24].includes(id)) {
        await page.evaluate(() => {
          const s = window.qa.profile.shift
          const sp = s.story.special
          for (let seed = 0; seed < 100000; seed++) {
            const rand = (n) => (Math.imul(n, 1664525) + 1013904223) >>> 0
            const u = rand(seed)
            if (u / 2 ** 32 < sp.probabilityPerSec && (rand(u) / 2 ** 32) * 100 < sp.weights.coral) {
              s.state.chapter.seed = seed
              return
            }
          }
          throw Error('Visit seed')
        })
      }
      if (id === 1) await page.locator('#start-shift').press('Enter')
      else await page.locator('#start-shift').click()
      if ([1, 7, 10, 15, 20, 24, 25].includes(id)) {
        await step(balance.counter.walkIn + balance.counter.stagger * (part.seats - 1) + 0.15)
        assert.equal(await page.locator('.ticket:visible').count(), part.seats)
        await shot(name)
      }
      if (id === 24) {
        for (const lang of ['ru', 'en']) {
          if (lang === 'en') {
            await tap('#settings')
            await tap('#en')
            await tap('#resume')
          }
          for (const size of sizes) {
            await resize(size)
            await shot('counter-' + lang + '-' + size[0])
            await hit(
              '#dew, #settings, .ticket, #rare-request, #part-progress, #pad-0, #fittings button, #supply button',
            )
            assert.equal(
              await page.evaluate(() => {
                const bars = ['#part-progress', '#rare-request'].map((id) =>
                  document.querySelector(id).getBoundingClientRect(),
                )
                return [...document.querySelectorAll('.slip, #dew, #settings')].some((item) => {
                  const r = item.getBoundingClientRect()
                  return (
                    r.width &&
                    bars.some(
                      (b) => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top,
                    )
                  )
                })
              }),
              false,
              'Order covered on ' + size,
            )
            await tap('#rare-request')
            await shot('decline-' + lang + '-' + size[0])
            await hit('[data-forest=decline]')
            await action('fold')
          }
        }
        await resize(sizes[0])
        await tap('#settings')
        await tap('#ru')
        await tap('#resume')
      }
      if ([1, 7, 24].includes(id)) {
        await tap('#rare-request')
        const stats = () =>
          page.evaluate(() => {
            const { game, shift: s } = window.qa.profile
            return [game.coins, s.round.ms, s.state.chapter.rare[0].stock]
          })
        const before = await stats()
        await step(34)
        assert.deepEqual(await stats(), before)
        if (id === 7) {
          for (let i = 0; i < 3; i++) await action('serve-' + i)
          await shot('sale')
          await page.evaluate(() => {
            const b = document.querySelector('[data-forest="serve-3"]')
            b.click()
            b.click()
          })
          assert.deepEqual(await stats(), [
            before[0] + balance.campaign.forest.hybrids[0].price,
            before[1],
            0,
          ])
        } else {
          await action('decline')
          assert.deepEqual(await stats(), before)
        }
      }
      if (id === 1) await shot('first-order')
      if (id === 25 && index === 2) {
        await step(part.required.maxActiveSec + 1)
        if (await page.isVisible('[data-forest=decline]')) await action('decline')
        await shot('retry')
        await action('retry')
        await step(5)
        await tap('#start-shift')
        await step(1.05)
      }
      const n = await finished()
      assert.equal(n, index === l.phases.length - 1 ? id : id - 1)
    }
    if (id === 25) await shot('wedding')
    if (id % 5 === 0) console.log(id + ' levels cleared')
    await tap('#next-shift')
  }
  await page.waitForSelector('#preparation:not(.forest)')
  assert.deepEqual(await page.evaluate(() => [window.qa.profile.location, window.qa.game.coins]), [1, 60])
  await shot('pier')
  await tap('#open-map')
  await tap('[data-shop="0"]')
  await page.waitForFunction(() => window.qa.profile.location === 0)
  if (await page.isVisible('#free-shift')) await tap('#free-shift')
  await shot('return')
  const cleared = await page.evaluate(() => window.qa.profile.cleared(0))
  await tap('.bloom-step.won[data-stage="24"]')
  await tap('[data-action="replay"]')
  await tap('[data-action="resume-route"]')
  await tap('.bloom-step.won[data-stage="23"]')
  await tap('[data-action="replay"]')
  await tap('[data-action="play"]')
  await step(1.2)
  if (await page.isVisible('#rare-request')) {
    await tap('#rare-request')
    await action('decline')
  }
  await tap('#part-progress')
  await tap('.quit-attempt')
  const timer = await page.evaluate(() => window.qa.profile.shift.round.ms)
  await step(10)
  assert.equal(await page.evaluate(() => window.qa.profile.shift.round.ms), timer)
  await action('cancel')
  assert.deepEqual(
    await page.evaluate(() => [
      window.qa.profile.cleared(0),
      window.qa.profile.shift.preparing,
      window.qa.profile.shift.attempting,
    ]),
    [cleared, true, false],
  )
  assert.equal(await page.innerText('#plan-title'), 'Смена 1')
  assert.deepEqual(errors, [])
  console.log(
    browser.version(),
    '25 levels, garden, both visit outcomes, 4 layouts × RU/EN, retry, pier and return OK',
  )
} finally {
  await browser?.close()
  await server.close()
}
