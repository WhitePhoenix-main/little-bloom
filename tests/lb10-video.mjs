// Chrome end-to-end for Mock Ads only. No portal initialization or live traffic.
// Campaign receipts and pots are created by playing. A branch restores that
// validated checkpoint, then uses only real mouse or touch input and clocks.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { createServer } from 'vite'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import data from '../BALANCE.json' with { type: 'json' }

const { ads: rules, counter } = data.bloom
const extra = '&clock=manual&ads=success'
const settings = {
  fountain: ['level-9', 'ad-fountain', 'fountain'],
  greenhouse: ['studio', 'ad-greenhouse', 'greenhouse'],
  boost: ['level-10', 'boostVideo', 'boosters', 'cookie'],
  continue: ['level-5', 'ad-continue', 'failed'],
  double: ['level-5', 'ad-double', 'result'],
  interstitial: ['level-5', 'more', 'result'],
}
const places = Object.keys(settings)
const modes = ['unavailable', 'closed', 'error', 'timeout', 'pending', 'duplicate', 'success']
const time = new Date(2027, 0, 14, 14, 0)
const table = []
const nativeSamples = []
const l6 = {}

async function game(open, fixture, lang = 'ru', size = [844, 390]) {
  const c = await open({ size, lang, fixture, extra, before: async (page) => page.clock.install({ time }) })
  c.page.setDefaultTimeout(15500)
  return { ...c, touch: size[0] <= 1024, lang }
}

async function launch(c, level) {
  await c.at('world')
  await c.hit('prepare', level)
  await c.at('prepare')
  await c.hit('launch')
  await c.at('counter')
  await c.ready()
  assert.equal(await c.top.locator('.film-offer,.boost-video').count(), 0)
  assert.equal(await c.page.locator('#ad-break').isVisible(), false)
}
async function initial(c, place) {
  if (place === 'greenhouse') {
    await c.at('editor')
    await c.hit('flowers', 'daisy.white')
    await c.hit('color', 'daisy.coral')
    await c.hit('to-house')
    await c.at('greenhouse')
    await c.hit('plant')
    assert.equal((await c.state()).garden.pots[0].left, 5)
  }
  if (place === 'continue') {
    await launch(c, 6)
    await c.hit('pause')
    await c.at('pause')
    const paused = (await c.state()).ads.active
    await player(c).tick(900)
    assert.equal((await c.state()).ads.active, paused, 'pause must not count towards advertising time')
    await c.hit('back')
    await player(c).tick(1000)
    await c.at('failed')
    assert.ok((await c.state()).run.failure)
  }
  if (place === 'double' || place === 'interstitial') {
    if (!l6.receipt) {
      await launch(c, 6)
      await player(c).win()
      l6.receipt = await c.state()
      assert.equal(l6.receipt.payout.level, 6)
      assert.ok(l6.receipt.payout.firstLevel)
      assert.equal(l6.receipt.ads.serial, 0)
    }
    const seed = structuredClone(l6.receipt)
    seed.ads.active = rules.firstSeconds
    return seed
  }
  return c.state()
}
async function location(c, place) {
  if (place === 'fountain') {
    await c.at('world')
    await c.hit('garden')
    await c.at('garden')
    await c.hit('fountain')
  } else if (place === 'boost') {
    await c.at('world')
    await c.hit('prepare', 11)
    await c.at('prepare')
    await c.hit('boosters', 'prep')
  }
  await c.at(settings[place]?.[2] ?? place)
  await c.ready()
}
async function branch(c, seed, place) {
  // Never invent a receipt or skip save validation in the test. Reloading
  // before each independent branch also exercises the ordinary recovery path.
  const ok = await c.page.evaluate(async (checkpoint) => {
    const { restoreBloom } = await import('/src/lb10/profile.ts')
    const ui = window.bloom
    ui.p = restoreBloom(JSON.parse(JSON.stringify(checkpoint)))
    return ui.save()
  }, seed)
  assert.equal(ok, true, 'checkpoint')
  await c.reload()
  await location(c, place)
}
const control = (c, place) => c.find(settings[place][1], settings[place][3]).first()
async function sweep(c, place) {
  const n = control(c, place)
  await n.waitFor()
  await c.audit(place + ' with test ad')
  const box = await n.boundingBox()
  const gap = await n.evaluate((el) => ({
    dw: el.scrollWidth - el.clientWidth,
    dh: el.scrollHeight - el.clientHeight,
  }))
  assert.ok(gap.dw <= 2 && gap.dh <= 2, place + ' clipped ' + JSON.stringify(gap))
  assert.ok(box.width > 0 && box.height > 0)
  const point = [box.x + box.width / 2, box.y + box.height / 2]
  return () => (c.touch ? c.page.touchscreen.tap(...point) : c.page.mouse.click(...point))
}
const marks = (p) =>
  Object.entries(p.marks)
    .filter(([id]) => id.startsWith('L' + String(p.payout.level).padStart(2, '0') + '-'))
    .map(([, row]) => row)
const base = (p) => marks(p).reduce((sum, m) => sum + m.paid + (m.bonus ?? 0), 0)
function check(before, after, place, mode) {
  const granted = mode === 'duplicate' || mode === 'success'
  const got = (k) => granted && k === place
  const mid = place === 'interstitial'
  const opened = mode !== 'unavailable'
  const done = mode !== 'pending'
  const serial = before.ads.serial + Number(opened)
  assert.equal(after.ads.serial, serial, place + ' request id')
  assert.equal(after.ads.credited, granted && !mid ? serial : before.ads.credited)
  assert.equal(after.ads.breaks, before.ads.breaks + Number(got('interstitial')))
  assert.equal(after.ads.active, before.ads.active)
  assert.equal(after.coins, before.coins + (got('double') ? base(before) : 0))
  assert.equal(after.sun, before.sun + (got('fountain') ? rules.fountainSun : 0))
  assert.deepEqual(after.boosters, before.boosters)
  assert.equal(after.boosterChoices, before.boosterChoices)
  assert.equal(after.wins, before.wins)
  assert.equal(after.attempts, before.attempts)
  for (const key of Object.keys(rules.daily))
    assert.equal(after.ads.used[key], before.ads.used[key] + Number(got(key)), place + ' daily ' + key)
  if (place === 'fountain') assert.equal(after.garden.energy, before.garden.energy)
  if (place === 'greenhouse') {
    const pot = after.garden.pots[0]
    assert.equal(pot.serial, before.garden.pots[0].serial)
    assert.equal(pot.left, before.garden.pots[0].left - (granted ? rules.greenhouseShifts : 0))
    assert.equal(!!pot.video, granted)
    assert.deepEqual(after.display.draft, before.display.draft)
  }
  if (place === 'boost') {
    if (granted)
      assert.deepEqual(after.ads.boost, { id: 'cookie', attempt: before.attempts + 1, shift: 'L11-S1' })
    else assert.deepEqual(after.ads.boost, before.ads.boost)
  }
  if (place === 'continue') {
    const r = after.run
    assert.equal(r.elapsed, before.run.elapsed)
    assert.deepEqual(r.score, before.run.score)
    assert.equal(r.continued, granted)
    assert.equal(r.status, granted ? 'playing' : 'failed')
    if (granted) {
      if (before.run.failure === 'time') assert.equal(r.limit, before.run.limit + counter.continueSeconds)
      else if (before.run.failure === 'lost')
        assert.equal(r.maxLost, before.run.maxLost + counter.continueMisses)
      else assert.equal(r.additional.length, counter.continueGuests)
    }
  }
  if (place === 'double') {
    assert.deepEqual(after.payout.rewards, before.payout.rewards)
    assert.equal(after.payout.doubled, granted ? base(before) : undefined)
    assert.equal(after.payout.coins, before.payout.coins + (granted ? base(before) : 0))
    assert.equal(!!marks(after).at(-1).doubled, granted)
  }
  if (mid) {
    assert.equal(after.ads.prompt, opened ? before.attempts : before.ads.prompt)
    assert.equal(!!after.payout, !done)
    if (granted) assert.deepEqual(after.ads.lastBreak, { active: before.ads.active, wins: before.wins })
  }
}

async function show(c, place, mode) {
  const { page, shot, state, lang } = c
  const press = await sweep(c, place)
  const before = await state()
  if (place === 'greenhouse')
    assert.equal(Number(await control(c, place).getAttribute('data-id')), before.garden.pots[0].serial)
  const overlay = page.locator('#ad-break')
  assert.equal(await overlay.isVisible(), false)
  await page.evaluate((m) => window.mockBloom.set(m), mode === 'pending' ? 'success' : mode)
  if (mode === 'unavailable') {
    // Driver availability changed after the offer was painted.
    await press()
    await page.waitForTimeout(110)
  } else {
    // Freeze callback delivery, not the application. This keeps the test
    // deterministic even on a busy machine or a slow browser compositor.
    const now = await page.evaluate(() => Date.now())
    await page.clock.pauseAt(new Date(now + 2500))
    await press()
    await page.clock.runFor(90)
    assert.equal(await overlay.isVisible(), true, place + ' ' + mode + ' break missing')
    assert.match(await overlay.innerText(), lang === 'ru' ? /Тестовая реклама/ : /Test ad/)
    const active = await page.evaluate(() => [
      window.bloom.busy,
      window.bloom.locked,
      window.bloom.root.inert,
    ])
    assert.deepEqual(active, [true, true, true])
    await press()
    await page.keyboard.press('Escape')
    await player(c).tick(40)
    const pending = await state()
    assert.equal(pending.ads.serial, before.ads.serial + 1)
    assert.equal(pending.ads.credited, before.ads.credited)
    assert.equal(pending.ads.active, before.ads.active)
    assert.equal(pending.sun, before.sun)
    assert.equal(pending.coins, before.coins)
    assert.equal(pending.run?.elapsed, before.run?.elapsed)
    assert.equal(await overlay.isVisible(), true)
    if (mode === 'duplicate') await shot('during-' + place)
    if (mode === 'pending') {
      // Detach the old document with the confirmation still in the queue.
      await page.reload({ waitUntil: 'commit' })
      await page.clock.resume()
      await c.ready()
      await location(c, place)
      await page.clock.fastForward(rules.mockDelayMs + 20)
    } else {
      await page.clock.fastForward(rules.mockDelayMs + 20)
      await page.clock.resume()
    }
  }
  if (place === 'interstitial' && mode !== 'pending')
    await page.waitForFunction(() => window.bloom.top.page !== 'result')
  if (place === 'continue' && ['duplicate', 'success'].includes(mode)) await c.at('counter')
  await c.ready()
  assert.equal(await overlay.isVisible(), false)
  const after = await state()
  check(before, after, place, mode)
  if (mode === 'duplicate') await shot('after-' + place)
  table.push({
    place,
    mode,
    serial: after.ads.serial,
    credited: after.ads.credited,
    breaks: after.ads.breaks,
  })
  console.log(
    place,
    mode,
    'serial',
    after.ads.serial,
    'credited',
    after.ads.credited,
    'breaks',
    after.ads.breaks,
  )
  return { before, after }
}
async function replay(c, place, { before, after }) {
  await c.reload()
  const recovered = await c.state()
  check(before, recovered, place, 'success')
  assert.equal(recovered.ads.credited, after.ads.credited)
  if (place === 'interstitial') return
  if (place === 'continue') {
    await c.at('counter')
    assert.equal(await c.top.locator('.film-offer').count(), 0)
    await player(c).tick(1000)
    await c.at('failed')
    assert.equal(await c.find('ad-continue').count(), 0)
    return
  }
  await location(c, place)
  if (place === 'fountain') {
    for (let i = 1; i < rules.daily.fountain; i++) await show(c, place, 'success')
    assert.equal((await c.state()).sun, before.sun + rules.fountainSun * rules.daily.fountain)
    assert.equal(await c.find('ad-fountain').count(), 0)
    await c.page.clock.setSystemTime(new Date(2027, 0, 15, 4, 0, 1))
    await c.reload()
    await location(c, place)
    assert.equal(await c.find('ad-fountain').count(), 1)
    return
  }
  assert.equal(await c.find(settings[place][1]).count(), 0)
  if (place === 'boost') {
    await c.hit('back')
    await c.hit('launch')
    await c.at('counter')
    await c.ready()
    const run = await c.state()
    assert.equal(run.run.plan.prep, 'cookie')
    assert.equal(run.sun, before.sun)
  }
  if (place === 'double') {
    await c.hit('more')
    await c.at('prepare')
    const profile = await c.state()
    assert.equal(profile.ads.serial, after.ads.serial, 'voluntary ad blocks a following midgame ad')
  }
}
async function matrix(open, place, lang = 'ru') {
  const c = await game(open, settings[place][0], lang)
  const seed = await initial(c, place)
  for (const mode of modes) {
    if (mode === 'unavailable' || place === 'interstitial' || mode === 'success') await branch(c, seed, place)
    if (mode === 'unavailable') await c.shot('offer-' + place)
    if (mode === 'duplicate') {
      const storage = await c.page.evaluate(() => Object.fromEntries(Object.entries(sessionStorage)))
      nativeSamples.push({
        place,
        storage,
        fixture: settings[place][0],
        action: settings[place][1],
        id: settings[place][3],
      })
    }
    const pair = await show(c, place, mode)
    if (mode === 'unavailable' && place !== 'interstitial') {
      const url = new URL(c.page.url())
      for (const flag of ['unavailable', 'success']) {
        url.searchParams.set('ads', flag)
        await c.page.goto(url.href)
        await c.ready()
        await location(c, place)
        if (flag === 'unavailable')
          assert.equal(await c.find(settings[place][1]).count(), 0, place + ' offline offer')
      }
    }
    if (mode === 'pending' && place === 'interstitial') {
      await c.hit('more')
      await c.at('prepare')
      assert.equal(
        (await c.state()).ads.serial,
        pair.after.ads.serial,
        'do not repeat a reserved break after reload',
      )
    }
    if (mode === 'duplicate') await replay(c, place, pair)
  }
  await c.page.close()
}

async function boundaries(open) {
  const c = await game(open, 'level-4', 'en', [1024, 768])
  const { state, hit, page, at, shot } = c
  const p = await state()
  p.ads.active = rules.firstSeconds
  await branch(c, p, 'world')
  await launch(c, 5)
  const { win } = player(c)
  await win()
  const part = await state()
  assert.equal(part.payout.stars, 0)
  assert.equal(await c.find('ad-double').count(), 0)
  await hit('more')
  await at('prepare')
  assert.equal((await state()).ads.serial, 0, 'no break between parts')
  await hit('launch')
  await at('counter')
  await c.ready()
  await win()
  const level = await state()
  assert.equal(level.payout.level, 5)
  assert.ok(level.ads.active >= 600 && level.payout.stars > 0)
  assert.ok(base(level) > level.payout.base + level.payout.bonus)
  await hit('more')
  await at('seeds')
  assert.equal((await state()).ads.serial, 0, 'no break in the first five levels')
  await branch(c, level, 'double')
  await shot('two-shifts-reward')
  await show(c, 'double', 'success')
  assert.equal((await state()).coins - level.coins, base(level))
  // The same completed level is restored before each clock boundary.
  if (!l6.receipt) {
    const first = await game(open, 'level-5')
    await initial(first, 'interstitial')
    await first.page.close()
  }
  const tests = [
    ['599.99s', 599.99, 0, 3, 150, null, false],
    ['600s', 600, 0, 3, 150, null, true],
    ['two shifts', 600, 0, 2, 150, null, false],
    ['next break after three', 600, 1, 3, 150, null, false],
    ['next break after four', 600, 1, 4, 150, null, true],
    ['149.99s', 600, 1, 4, 149.99, null, false],
    ['179.99s after reward', 600, 0, 3, 150, 179.99, false],
    ['180s after reward', 600, 0, 3, 150, 180, true],
  ]
  const observed = []
  for (const [name, active, breaks, wins, gap, elapsed, allowed] of tests) {
    const seed = structuredClone(l6.receipt)
    const checkpoint = await page.evaluate(() => Date.now() + 60000)
    const a = seed.ads
    a.active = active
    a.serial = a.breaks = breaks
    a.lastBreak = { wins: seed.wins - wins, active: active - gap }
    if (elapsed !== null) {
      a.serial++
      a.rewardAt = checkpoint - Math.round(elapsed * 1000)
    }
    await branch(c, seed, 'interstitial')
    const press = await sweep(c, 'interstitial')
    await page.clock.pauseAt(new Date(checkpoint))
    await press()
    assert.equal(await page.locator('#ad-break').isVisible(), allowed, name)
    await page.clock.fastForward(rules.mockDelayMs + 20)
    await page.clock.resume()
    await at('prepare')
    const after = await state()
    assert.equal(after.ads.breaks, breaks + Number(allowed), name)
    assert.equal(after.ads.serial, a.serial + Number(allowed), name)
    observed.push({ name, allowed })
  }
  const available = structuredClone(l6.receipt)
  available.ads.active = rules.firstSeconds
  for (const method of ['Escape', 'end-home']) {
    await branch(c, available, 'interstitial')
    if (method === 'Escape') await page.keyboard.press('Escape')
    else await hit('end-home')
    await page.waitForFunction(() => window.bloom.top.page !== 'result')
    assert.equal((await state()).ads.serial, 0, method + ' must not trigger a break')
  }
  await page.close()
  const locked = await game(open, 'level-8')
  await location(locked, 'fountain')
  assert.equal(await locked.find('ad-fountain').count(), 0, 'fountain is not available before level 10')
  await locked.page.close()
  for (const [level, reason] of [
    [5, 'time'],
    [14, 'served'],
  ]) {
    const scene = await game(open, 'level-' + (level - 1), level === 5 ? 'en' : 'ru', [1440, 810])
    await launch(scene, level)
    const { tick, sell, read } = player(scene)
    if (level === 5) {
      // Service the earliest customers slowly enough for the timer, but
      // quickly enough to keep the separate departure allowance intact.
      for (const t of [23, 41, 60, 80]) {
        await tick(t - (await read()).elapsed)
        const target = (await read()).guests.find((g) => !g.special)
        await sell(target.orders[0])
      }
    }
    await tick(1000)
    await scene.at('failed')
    assert.equal((await scene.state()).run.failure, reason)
    await scene.shot('continue-' + reason)
    const pair = await show(scene, 'continue', 'success')
    await replay(scene, 'continue', pair)
    await scene.page.close()
  }
  console.log(
    'No reward doubling between parts. Level 5 paid both parts once. Break restrictions OK',
    observed,
  )
  return observed
}

// Playwright's controlled targets can both remain "visible" after a tab switch.
// For visibility events, use an independent headless Chrome with no DevTools
// connection. No account data is read. Every scene gets an isolated QA journal.
async function backgroundExercise() {
  const result = []
  const send = (value) => fetch('/ad-output', { method: 'POST', body: JSON.stringify(value) })
  const wait = async (ready) => {
    const start = performance.now()
    while (!ready()) {
      if (performance.now() - start > 16000) throw Error('Scene did not settle')
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
  }
  try {
    const { samples } = await (await fetch('/ad-input')).json()
    for (const sample of samples) {
      const { place, storage, fixture, action, id } = sample
      sessionStorage.clear()
      for (const [key, value] of Object.entries(storage)) sessionStorage.setItem(key, value)
      const frame = document.createElement('iframe')
      frame.width = '1024'
      frame.height = '768'
      frame.src = '/index.html?qa&fixture=' + fixture + '&clock=manual&ads=duplicate'
      const loaded = new Promise((r) => (frame.onload = r))
      document.body.append(frame)
      await loaded
      const w = frame.contentWindow,
        d = frame.contentDocument
      const find = (action, id) =>
        d.querySelector(
          '#bloom>.screen:last-child [data-act="' +
            action +
            '"]' +
            (id === undefined ? '' : '[data-id="' + id + '"]'),
        )
      const hit = (action, id) => {
        const node = find(action, id)
        if (!node) throw Error(place + ' missing ' + action + ' on ' + w.bloom.top.page)
        node.click()
      }
      w.focus()
      await wait(() => w.bloom?.top && !w.bloom.locked && d.hasFocus())
      if (place === 'fountain') {
        hit('garden')
        hit('fountain')
      }
      if (place === 'boost') {
        hit('prepare', 11)
        hit('boosters', 'prep')
      }
      await wait(() => find(action, id) && !w.bloom.locked)
      const overlay = d.querySelector('#ad-break')
      const read = () => {
        const { p, locked, busy, root } = w.bloom
        return {
          page: w.bloom.top.page,
          hasPayout: !!p.payout,
          hidden: d.hidden,
          locked,
          busy,
          inert: root.inert,
          serial: p.ads.serial,
          credited: p.ads.credited,
          breaks: p.ads.breaks,
          active: p.ads.active,
          elapsed: p.run?.elapsed,
          continued: p.run?.continued,
          boost: p.ads.boost?.id,
          coins: p.coins,
          sun: p.sun,
          pot: p.garden.pots[0]?.left,
        }
      }
      const before = read()
      const row = { place, before }
      const start = performance.now()
      const shown = new Promise((resolve) => {
        d.addEventListener('visibilitychange', function changed() {
          if (d.hidden) {
            row.coverMs = Math.round(performance.now() - start)
            row.covered = read()
            w.stepBloom(120)
            row.afterTick = read()
          } else if (row.covered) {
            // Removing the frame later also hides its document. Preserve the
            // first real cover/return pair rather than the unload event.
            d.removeEventListener('visibilitychange', changed)
            row.returnMs = Math.round(performance.now() - start)
            row.visible = read()
            resolve()
          }
        })
      })
      const observer = new MutationObserver(() => {
        if (overlay.hidden) {
          row.callbackMs = Math.round(performance.now() - start)
          row.closed = read()
          if (d.hidden) {
            w.stepBloom(120)
            row.afterCloseTick = read()
          }
        }
      })
      observer.observe(overlay, { attributes: true, attributeFilter: ['hidden'] })
      hit(action, id)
      row.start = read()
      if (!row.start.busy || overlay.hidden) throw Error('Missing overlay at ' + place)
      if (!window.open('/ad-cover', '_blank')) throw Error('Blocked temporary tab')
      await shown
      w.focus()
      await wait(() => !w.bloom.locked && d.hasFocus() && overlay.hidden)
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      row.resumed = read()
      result.push(row)
      observer.disconnect()
      frame.remove()
    }
    await send({ result })
  } catch (error) {
    await send({ error: String(error), trace: error.stack, result })
  }
}
async function verifyBackground(samples) {
  const done = Promise.withResolvers()
  const server = await createServer({
    cacheDir: 'node_modules/.vite-lb10-video-' + process.pid,
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
    logLevel: 'error',
    plugins: [
      {
        name: 'mock-video-tabs',
        configureServer(vite) {
          vite.middlewares.use((req, res, next) => {
            const path = req.url.split('?')[0]
            const delay = rules.mockDelayMs + 1350
            if (path === '/ad-input') {
              res.setHeader('content-type', 'application/json')
              res.end(JSON.stringify({ samples, delay }))
            } else if (path === '/ad-cover' || path === '/ad-parent') {
              res.setHeader('content-type', 'text/html; charset=utf-8')
              res.end(
                path === '/ad-cover'
                  ? '<script>setTimeout(()=>window.close(),' + delay + ')</script>'
                  : '<!doctype html><body><script>(' + backgroundExercise.toString() + ')()</script>',
              )
            } else if (path === '/ad-output' && req.method === 'POST') {
              let text = ''
              req.on('data', (chunk) => {
                text += chunk
              })
              req.on('end', () => {
                res.end('received')
                try {
                  done.resolve(JSON.parse(text))
                } catch (e) {
                  done.reject(e)
                }
              })
            } else next()
          })
        },
      },
    ],
  })
  await server.listen()
  const temp = resolve(tmpdir())
  const profile = await mkdtemp(join(temp, 'bloom-lb10-video-'))
  const chrome =
    process.env.CHROME_PATH ??
    (process.platform === 'win32'
      ? join(process.env.ProgramFiles || 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')
      : process.platform === 'darwin'
        ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
        : 'google-chrome')
  const child = spawn(
    chrome,
    [
      '--headless',
      '--disable-popup-blocking',
      '--disable-extensions',
      '--no-default-browser-check',
      '--no-first-run',
      '--user-data-dir=' + profile,
      server.resolvedUrls.local[0] + 'ad-parent',
    ],
    { windowsHide: true, stdio: 'ignore' },
  )
  const closed = new Promise((finish) =>
    child.once('close', (code) => {
      done.reject(Error('Chrome exited ' + code))
      finish()
    }),
  )
  child.once('error', done.reject)
  const timer = setTimeout(
    () => done.reject(Error('Chrome visibility test timeout')),
    20000 + 20000 * samples.length,
  )
  let data
  try {
    data = await done.promise
  } finally {
    clearTimeout(timer)
    child.kill()
    await closed
    await server.close()
    if (dirname(resolve(profile)) === temp && /^bloom-lb10-video-[a-zA-Z0-9]+$/.test(basename(profile)))
      await rm(profile, { recursive: true, force: true, maxRetries: 6 })
  }
  await writeFile('qa/lb10/video/visibility.json', JSON.stringify(data, null, 2))
  assert.equal(data.error, undefined, data.trace)
  assert.equal(data.result.length, samples.length)
  for (const row of data.result) {
    const { place, before, start, covered, afterTick, closed, afterCloseTick, resumed } = row
    assert.ok(start.busy && start.inert, place + ' input guard')
    assert.ok(covered?.hidden && covered.locked && covered.inert && covered.busy, place + ' active cover')
    assert.deepEqual(afterTick, covered)
    assert.ok(
      closed?.hidden && closed.locked && closed.inert && !closed.busy,
      place + ' closing in background',
    )
    assert.deepEqual(afterCloseTick, closed)
    assert.ok(!resumed.hidden && !resumed.locked && !resumed.inert && !resumed.busy)
    const expected =
      place === 'interstitial' ? 'prepare' : place === 'continue' ? 'counter' : settings[place][2]
    assert.equal(resumed.page, expected, place + ' return route')
    assert.equal(resumed.hasPayout, place === 'double', place + ' receipt retention')
    assert.ok(
      row.coverMs <= row.callbackMs && row.callbackMs <= row.returnMs,
      place + ' callback must occur under cover',
    )
    assert.equal(resumed.active, before.active)
    assert.equal(resumed.elapsed, before.elapsed)
    assert.equal(resumed.serial, before.serial + 1)
    assert.equal(resumed.credited, place === 'interstitial' ? before.credited : resumed.serial)
    assert.equal(resumed.breaks, before.breaks + Number(place === 'interstitial'))
    assert.equal(resumed.sun, before.sun + (place === 'fountain' ? rules.fountainSun : 0))
    assert.equal(resumed.coins, before.coins + (place === 'double' ? base(l6.receipt) : 0))
    if (place === 'boost') assert.equal(resumed.boost, 'cookie')
    if (place === 'continue') assert.ok(resumed.continued)
    if (place === 'greenhouse') assert.equal(resumed.pot, before.pot - rules.greenhouseShifts)
    console.log(place, 'native hidden → callback while hidden → visible, one result')
  }
}

const requested = process.env.LB_VIDEO?.split(',') ?? [...places, 'limits']
await inBrowser(
  async ({ open, folder, browser }) => {
    let thresholds
    for (const place of requested) {
      if (place === 'limits') {
        thresholds = await boundaries(open)
        continue
      }
      assert.ok(places.includes(place), 'unknown place ' + place)
      await matrix(open, place, ['greenhouse', 'boost', 'interstitial'].includes(place) ? 'en' : 'ru')
    }
    await writeFile(
      folder + '/matrix.json',
      JSON.stringify({ platform: 'Mock Ads', chrome: browser.version(), table, thresholds }, null, 2),
    )
  },
  { folder: 'video' },
)
if (nativeSamples.length) await verifyBackground(nativeSamples)
