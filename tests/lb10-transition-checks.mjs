import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

// Run only on a temporary local Vite origin. Each test owns a fresh Chrome context.
const size = [1024, 768]
const extra = '&clock=manual'
async function openShift(open, touch = false, context) {
  const game = await open({ size, touch, extra, context })
  game.page.setDefaultTimeout(20000)
  await game.hit('prepare', 1)
  await game.hit('launch')
  await game.page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  return game
}
async function turn(page, portrait) {
  await page.setViewportSize({ width: portrait ? size[1] : size[0], height: portrait ? size[0] : size[1] })
  await page.waitForFunction(
    (portrait) => document.querySelector('#rotate').open === portrait && window.bloom.root.inert === portrait,
    portrait,
  )
}
const inMemory = async (g) => JSON.parse(JSON.stringify(await g.state()))
async function pointers({ open }) {
  const problems = []
  for (const touch of [false, true]) {
    const g = await openShift(open, touch),
      { page, find } = g
    const box = async (action) => {
      const b = await find(action).first().boundingBox()
      return [Math.floor(b.x + b.width / 2), Math.floor(b.y + b.height / 2)]
    }
    const cdp = touch ? await page.context().newCDPSession(page) : null
    const point = (type, [x, y] = []) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y, id: 0 }] })
    const start = async () => {
      const origin = await box('stem')
      if (touch) await point('touchStart', origin)
      else {
        await page.mouse.move(...origin)
        await page.mouse.down()
      }
    }
    const move = async (action) => {
      const target = await box(action)
      if (touch) await point('touchMove', target)
      else await page.mouse.move(...target, { steps: 3 })
    }
    const cases = ['turn', 'dragTurn', 'dropTurn', 'dragPause', ...(touch ? ['cancel'] : [])]
    for (const id of cases) {
      const initial = await inMemory(g)
      await start()
      if (id !== 'turn') {
        await move('tray')
        await page.locator('.sb-finger').waitFor()
      }
      if (id === 'dragPause') {
        await page.keyboard.press('Escape')
        await g.at('pause')
        await page.keyboard.press('Escape')
        await g.at('counter')
      } else if (id !== 'cancel') {
        await turn(page, true)
        await page.evaluate(() => window.stepBloom(120))
        await turn(page, false)
      }
      if (id === 'cancel') await point('touchCancel')
      else {
        await move(id === 'dropTurn' ? 'tray' : 'stem')
        if (touch) await point('touchEnd')
        else await page.mouse.up()
      }
      // A synthesized click can arrive one paint after touchend.
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      )
      assert.equal(await page.locator('.sb-dragging,.sb-finger,.sb-over').count(), 0)
      const now = await inMemory(g)
      if (now.run.tray.stems.length !== initial.run.tray.stems.length) {
        problems.push((touch ? 'touch' : 'mouse') + '/' + id)
        await g.hit('undo')
        await page.evaluate(() => window.stepBloom(8))
      } else assert.deepEqual(now, initial, id + ' must preserve the tray, timers and payment')
    }
    await g.hit('stem', 'daisy.white')
    assert.deepEqual(
      (await inMemory(g)).run.tray.stems,
      ['daisy.white'],
      'first deliberate tap after cancellation',
    )
    await page.close()
  }
  assert.deepEqual(
    problems,
    [],
    'A cancelled tap or drag delivered a compatibility click · ' + problems.join(', '),
  )
  console.log('Chrome · cancelled gestures across portrait, pause and pointercancel, then one real tap')
}

// A click can survive the release of pointer capture and arrive after
// the portrait dialog has already closed. Avoid relying on click simulation.
async function holdAcrossRotation(g, action, id) {
  const { page, find } = g
  const b = await find(action, id).first().boundingBox()
  const before = await inMemory(g)
  const visible = await page.evaluate(() => window.bloom.top.page)
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  await turn(page, true)
  await turn(page, false)
  await page.mouse.up()
  await g.at(visible)
  assert.deepEqual(await inMemory(g), before, action + ' was cancelled in portrait')
}
async function map({ open }) {
  const g = await open({ size, touch: true, extra })
  const { page, at, hit, find } = g
  const cdp = await page.context().newCDPSession(page)
  const transform = () => page.locator('.estate-canvas').evaluate((el) => el.style.transform)
  const globalListeners = async () => {
    const counts = {}
    for (const name of ['window', 'document', 'document.querySelector("#bloom")']) {
      const { result } = await cdp.send('Runtime.evaluate', { expression: name })
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId })
      await cdp.send('Runtime.releaseObject', { objectId: result.objectId })
      counts[name] = listeners
        .map((l) => l.type)
        .filter((type) =>
          ['blur', 'visibilitychange', 'pagehide', 'pointerup', 'pointercancel', 'bloom:interrupt'].includes(
            type,
          ),
        )
        .sort()
    }
    return counts
  }
  await at('world')
  const baseline = await globalListeners()
  const initial = await transform()
  for (const act of ['manor', 'settings', 'prepare']) await holdAcrossRotation(g, act)
  for (const i of [0, 1, 2]) {
    await holdAcrossRotation(g, 'zone', i)
    assert.equal(await transform(), initial)
  }
  // Keyboard input is valid without a pointerdown, including immediately
  // after suppressing an old physical click. Tab stays inside the top dialog.
  await find('settings').focus()
  await page.keyboard.press('Enter')
  await at('settings')
  const buttons = g.top.locator('button:enabled:visible')
  await buttons.last().focus()
  await page.keyboard.press('Tab')
  assert.ok(await buttons.first().evaluate((el) => el === document.activeElement))
  await page.keyboard.press('Shift+Tab')
  assert.ok(await buttons.last().evaluate((el) => el === document.activeElement))
  await page.keyboard.press('Escape')
  await at('world')
  for (let i = 0; i < 4; i++) {
    await hit('settings')
    await at('settings')
    await page.keyboard.press('Escape')
    await at('world')
  }
  assert.deepEqual(await globalListeners(), baseline, 'camera leaked a window or document listener')
  await hit('zoom', '+')
  await page.mouse.move(512, 325)
  await page.mouse.down()
  await page.mouse.move(486, 360, { steps: 5 })
  assert.ok(await page.locator('.estate-viewport').evaluate((el) => el.matches(':active')))
  await turn(page, true)
  await turn(page, false)
  const afterTurn = await transform()
  await page.mouse.move(620, 395, { steps: 6 })
  await page.mouse.up()
  assert.equal(await transform(), afterTurn, 'drag resumed after orientation changed')
  const pinch = (type, points = []) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
  await pinch('touchStart', [
    [475, 342],
    [564, 405],
  ])
  await pinch('touchMove', [
    [455, 330],
    [584, 415],
  ])
  const zoomed = await transform()
  assert.notEqual(zoomed, afterTurn, 'two fingers must still zoom')
  await turn(page, true)
  await turn(page, false)
  const stopped = await transform()
  await pinch('touchMove', [
    [383, 273],
    [608, 460],
  ])
  await pinch('touchEnd')
  assert.equal(await transform(), stopped, 'pinch resumed after orientation changed')
  await hit('settings')
  await at('settings')
  await page.close()
  console.log('Chrome · cancelled estate buttons, pan, pinch, keyboard and stable global listener counts')
}

async function exportBackup(g) {
  const started = g.page.waitForEvent('download')
  await g.hit('save-export')
  const download = await started
  const stream = await download.createReadStream()
  const parts = []
  for await (const part of stream) parts.push(part)
  const text = Buffer.concat(parts).toString('utf8')
  await download.delete()
  const restored = await g.page.evaluate(async (text) => {
    const { importProfile } = await import('/src/lb10/storage.ts')
    return importProfile(text)
  }, text)
  assert.deepEqual(restored, JSON.parse(text).snapshot)
  return text
}
async function selectFile(g, source) {
  const picker = g.page.waitForEvent('filechooser')
  await g.hit('save-import')
  await (
    await picker
  ).setFiles({ name: 'Sample.json', mimeType: 'application/json', buffer: Buffer.from(source) })
}
const slots = (page) =>
  page.evaluate(() => ['little-bloom:17:a', 'little-bloom:17:b'].map((key) => localStorage.getItem(key)))
async function interruptImport({ open }) {
  const g = await openShift(open)
  const { hit, page, find, at } = g
  await hit('stem', 'daisy.white')
  await hit('paper', 'cream')
  await page.evaluate(() => window.stepBloom(0.35))
  const running = await inMemory(g)
  await hit('pause')
  await hit('ask-exit')
  await holdAcrossRotation(g, 'abandon')
  await page.keyboard.press('Escape')
  await at('pause')
  await hit('settings')
  await hit('saves')
  await at('recovery')
  const checkpoints = await slots(page)
  const backup = await exportBackup(g)
  assert.deepEqual(JSON.parse(backup).snapshot, running)
  // Missing fields in an otherwise well-formed file must be rejected even
  // when the envelope and its checksum are internally consistent.
  const [bad, foreign] = await page.evaluate(async () => {
    const { encodeBloom } = await import('/src/journal.ts')
    const { through } = await import('/src/lb10/fixtures.ts')
    const partial = structuredClone(window.bloom.p)
    delete partial.run.tray
    return [encodeBloom(partial), encodeBloom(through(28))]
  })
  await selectFile(g, bad)
  await g.top.locator('.save-message').waitFor()
  assert.deepEqual(await slots(page), checkpoints)
  await selectFile(g, foreign)
  await find('save-confirm').waitFor()
  await holdAcrossRotation(g, 'save-confirm')
  assert.deepEqual(await slots(page), checkpoints)
  await hit('save-cancel')
  await page.evaluate(() => {
    const real = File.prototype.text
    File.prototype.text = function () {
      File.prototype.text = real
      return new Promise((resolve) => {
        window.allowFile = () => resolve(real.call(this))
      })
    }
  })
  await selectFile(g, foreign)
  await page.waitForFunction(() => window.allowFile)
  await hit('save-cancel')
  await selectFile(g, backup)
  await find('save-confirm').waitFor()
  await page.evaluate(async () => {
    window.allowFile()
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    window.stepBloom(120)
  })
  assert.deepEqual(await inMemory(g), running)
  await hit('save-confirm')
  await at('counter')
  await g.ready()
  assert.deepEqual(await inMemory(g), running, 'cancelled read must not replace the chosen profile')
  await page.evaluate(() => window.stepBloom(0.12))
  assert.ok((await inMemory(g)).run.tray.left < running.run.tray.left)
  await page.close()
  console.log(
    'Chrome · cancelled exit, malformed save, interrupted replacement, delayed file read and resumed wrapping',
  )
}

async function partialRemoval({ open, browser }) {
  const context = await browser.newContext({
    viewport: { width: size[0], height: size[1] },
    reducedMotion: 'reduce',
  })
  const g = await openShift(open, false, context)
  const { hit, page, find, at } = g
  await hit('stem', 'daisy.white')
  await hit('paper', 'cream')
  await page.evaluate(() => window.stepBloom(0.35))
  await hit('pause')
  await hit('settings')
  await hit('saves')
  const original = await exportBackup(g)
  const tuple = await slots(page)
  const newest = JSON.parse(tuple[0]).revision > JSON.parse(tuple[1]).revision ? 0 : 1
  assert.deepEqual(JSON.parse(tuple[newest]).snapshot, JSON.parse(original).snapshot)
  await selectFile(g, original)
  await find('save-confirm').waitFor()
  const foreign = await page.context().newPage()
  // Use the bare origin for storage, without booting another game.
  await foreign.goto(new URL('/BALANCE.json', page.url()).href)
  await foreign.evaluate(
    (index) => localStorage.removeItem(['little-bloom:17:a', 'little-bloom:17:b'][index]),
    1 - newest,
  )
  await g.top.locator('[data-save-state=conflict]').waitFor()
  assert.equal(await find('save-confirm').count(), 0)
  assert.equal(await find('save-now').count(), 0)
  await page.keyboard.press('Escape')
  await at('recovery')
  assert.deepEqual(JSON.parse(await exportBackup(g)).snapshot, JSON.parse(original).snapshot)
  await foreign.close()
  const remaining = await slots(page)
  assert.equal(remaining[newest], tuple[newest])
  assert.equal(remaining[1 - newest], null)
  await g.reload()
  await at('counter')
  assert.deepEqual(await inMemory(g), JSON.parse(original).snapshot)
  await context.close()
  console.log(
    'Chrome · conflicting deletion while confirming import, export of local draft and one-slot recovery',
  )
}

async function interstitial({ open, browser }) {
  const context = await browser.newContext({
    viewport: { width: size[0], height: size[1] },
    reducedMotion: 'reduce',
  })
  const g = await open({ size, touch: false, extra: extra + '&ads=success', context })
  const { page, at, hit } = g
  page.setDefaultTimeout(20000)
  await page.evaluate(async (seconds) => {
    const { through } = await import('/src/lb10/fixtures.ts')
    const ui = window.bloom
    ui.p = through(5)
    ui.p.ads.active = seconds
    if (!ui.save()) throw Error('Missing start checkpoint')
  }, balance.bloom.ads.firstSeconds)
  await g.reload()
  await hit('prepare', 6)
  await hit('launch')
  await g.ready()
  await player(g).win()
  const paid = await inMemory(g)
  assert.equal(paid.payout.level, 6)
  for (const conflict of [false, true]) {
    if (conflict) {
      assert.ok(
        await page.evaluate((data) => {
          window.bloom.p = data
          return window.bloom.save()
        }, paid),
      )
      await g.reload()
    }
    await at('result')
    // Hold just the callback, keeping CSS media queries and native focus live.
    await page.evaluate(() => {
      window.mockBloom.request = (kind, notify) => {
        if (kind !== 'midgame') throw Error('expected midgame')
        notify('open')
        window.finishMock = () => {
          notify('shown')
          notify('shown')
        }
      }
    })
    await hit('more')
    await page.locator('#ad-break:not([hidden])').waitFor()
    await turn(page, true)
    await page.evaluate(() => window.finishMock())
    await page.waitForFunction(() => !window.bloom.busy)
    assert.equal(await page.evaluate(() => window.bloom.top.page), 'result')
    const waiting = await inMemory(g)
    assert.deepEqual(waiting.payout, paid.payout)
    assert.equal(waiting.ads.breaks, paid.ads.breaks + 1)
    assert.equal(waiting.ads.serial, paid.ads.serial + 1)
    const checkpoint = await slots(page)
    if (conflict) {
      const another = await context.newPage()
      await another.goto(new URL('/BALANCE.json', page.url()).href)
      await another.evaluate(() => localStorage.removeItem('little-bloom:17:b'))
      await page.waitForFunction(() => window.bloom.protected)
      await another.close()
    }
    await turn(page, false)
    if (conflict) {
      await at('recovery')
      assert.equal(await g.top.locator('[data-save-state]').getAttribute('data-save-state'), 'conflict')
      assert.deepEqual(await inMemory(g), waiting)
      assert.deepEqual(await slots(page), [checkpoint[0], null])
    } else {
      await at('prepare')
      const resumed = await inMemory(g)
      assert.equal(resumed.payout, undefined)
      assert.deepEqual(resumed.ads, waiting.ads)
      assert.equal(resumed.coins, paid.coins)
    }
  }
  await context.close()
  console.log('Chrome · deferred midgame close in portrait, duplicate callback and conflict before resume')
}

async function focus({ root, browser }) {
  const page = await browser.newPage({ viewport: { width: 1144, height: 810 }, reducedMotion: 'reduce' })
  const issues = []
  page.on('pageerror', (err) => issues.push(err.message))
  await page.route(root + 'focus-host', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><style>body{margin:0}iframe{border:0}</style><iframe name="game" src="/index.html?qa&clock=manual" width="1024" height="768"></iframe><button>Other</button>',
    }),
  )
  await page.goto(root + 'focus-host')
  page.setDefaultTimeout(15000)
  const frame = page.frame({ name: 'game' })
  await frame.locator('.play-flag button').waitFor()
  const enter = async () => {
    await page.evaluate(() => window.frames[0].focus())
    await frame.waitForFunction(() => document.hasFocus())
  }
  const leave = async () => {
    await page.locator('body>button').focus()
    await frame.waitForFunction(() => !document.hasFocus() && !document.hidden)
  }
  const pointer = async (action) => {
    const b = await frame
      .locator('.screen:last-child [data-act="' + action + '"]')
      .first()
      .boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
  }
  const action = (act) =>
    frame
      .locator('.screen:last-child [data-act="' + act + '"]')
      .first()
      .click()
  await enter()
  await pointer('prepare')
  await leave()
  await enter()
  await page.mouse.up()
  assert.equal(await frame.evaluate(() => window.bloom.top.page), 'world')
  await action('prepare')
  await action('launch')
  await frame.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  await pointer('stem')
  await page.mouse.move(512, 414, { steps: 4 })
  await frame.locator('.sb-finger').waitFor()
  await leave()
  await frame.locator('.counter.sb-paused').waitFor()
  await frame.evaluate(() => window.stepBloom(120))
  await enter()
  await page.mouse.up()
  const read = () => frame.evaluate(() => window.bloom.p.run)
  const before = await read()
  assert.equal(before.elapsed, 0)
  assert.equal(before.tray.stems.length, 0)
  await action('stem')
  await action('paper')
  await frame.evaluate(() => window.stepBloom(0.35))
  const wrapping = await read()
  assert.equal(wrapping.tray.job, 'paper')
  await leave()
  await frame.evaluate(() => window.stepBloom(120))
  assert.deepEqual(await read(), wrapping)
  await enter()
  await frame.evaluate(() => window.stepBloom(0.25))
  assert.ok(Math.abs((await read()).tray.left - wrapping.tray.left + 0.25) < 1e-8)
  await page.close()
  assert.deepEqual(issues, [])
  console.log('Chrome · visible iframe loses and regains focus during estate press, drag and wrapping')
}

async function portalPause({ open }) {
  const before = async (page) => {
    await page.addInitScript(() => {
      if (document.documentElement) document.documentElement.dataset.portal = 'yandex'
      else
        new MutationObserver((_, observer) => {
          if (!document.documentElement) return
          document.documentElement.dataset.portal = 'yandex'
          observer.disconnect()
        }).observe(document, { childList: true })
      window.api = {}
      window.YaGames = {
        init: async () => ({
          environment: { i18n: { lang: 'ru' } },
          features: { LoadingAPI: { ready() {} } },
          on(name, callback) {
            window.api[name] = callback
          },
        }),
      }
    })
  }
  const g = await open({ size, touch: false, extra, before })
  const { page, at, find, hit } = g
  await at('world')
  const pause = () =>
    page.evaluate(() => {
      window.api.game_api_pause()
      if (!window.bloom.locked) throw Error('Missing SDK pause')
      window.stepBloom(120)
    })
  const resume = () => page.evaluate(() => window.api.game_api_resume())
  const press = async (name) => {
    const r = await find(name).first().boundingBox()
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
    await page.mouse.down()
    await pause()
    await resume()
    await page.mouse.up()
  }
  await press('prepare')
  assert.equal(await page.evaluate(() => window.bloom.top.page), 'world')
  await hit('zoom', '+')
  await page.mouse.move(512, 325)
  await page.mouse.down()
  await page.mouse.move(485, 362, { steps: 4 })
  await pause()
  await resume()
  const pos = () => page.locator('.estate-canvas').evaluate((el) => el.style.transform)
  const prior = await pos()
  await page.mouse.move(611, 393, { steps: 4 })
  await page.mouse.up()
  assert.equal(await pos(), prior, 'SDK paused the interrupted camera drag')
  await hit('prepare', 1)
  await hit('launch')
  await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  await press('stem')
  const run = (await inMemory(g)).run
  assert.deepEqual(run.tray.stems, [])
  assert.equal(run.elapsed, 0)
  await hit('stem', 'daisy.white')
  assert.deepEqual((await inMemory(g)).run.tray.stems, ['daisy.white'])
  await page.close()
  console.log(
    'Chrome · mocked SDK interrupts held map/shift controls and camera drag without blur or rotation',
  )
}

async function malformedPreferences({ open }) {
  const g = await open({
    size,
    touch: false,
    lang: 'ru',
    extra,
    before: (page) =>
      page.addInitScript(() => {
        if (!localStorage.getItem('little-bloom:settings'))
          localStorage.setItem('little-bloom:settings', JSON.stringify('oops'))
      }),
  })
  const { page, at, hit } = g
  for (const value of ['oops', []]) {
    if (Array.isArray(value)) {
      await page.evaluate(() => localStorage.setItem('little-bloom:settings', '[]'))
      await g.reload()
    }
    await at('world')
    const before = await slots(page)
    await hit('settings')
    await hit('language')
    await hit('music')
    await hit('effects')
    const preferences = await page.evaluate(() => JSON.parse(localStorage.getItem('little-bloom:settings')))
    assert.deepEqual(preferences, { language: 'en', music: false, effects: false })
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en')
    assert.deepEqual(await slots(page), before)
  }
  await page.close()
  console.log('Chrome · invalid settings JSON value and array both accept language and audio changes')
}

async function repairQuota({ open }) {
  const original = ['{', '[]']
  async function guarded(records, lang) {
    return open({
      size: [844, 390],
      lang,
      extra,
      before: (page) =>
        page.addInitScript((rows) => {
          for (const [i, key] of ['little-bloom:17:a', 'little-bloom:17:b'].entries())
            localStorage.setItem(key, rows[i])
          window.overQuota = true
          window.writes = 0
          const raw = Storage.prototype.setItem
          Storage.prototype.setItem = function (key, value) {
            if (key.startsWith('little-bloom:17:')) {
              window.writes++
              if (window.overQuota) throw new DOMException('Full', 'QuotaExceededError')
            }
            return raw.call(this, key, value)
          }
        }, records),
    })
  }
  const damaged = await guarded(original, 'ru')
  const { page, hit, find, at } = damaged
  await at('recovery')
  const source = await page.evaluate(async () => {
    const { through } = await import('/src/lb10/fixtures.ts')
    const { encodeBloom } = await import('/src/journal.ts')
    return encodeBloom(through(28))
  })
  for (const mode of ['cancel', 'import']) {
    await selectFile(damaged, source)
    await hit('save-confirm')
    await find('save-temporary').waitFor()
    assert.equal(await find('save-confirm').count(), 0)
    assert.ok(await page.evaluate(() => window.bloom.protected))
    assert.equal((await inMemory(damaged)).cleared, 0)
    await page.evaluate(() => window.bloom.act('save-confirm'))
    await at('recovery')
    assert.deepEqual(await slots(page), original)
    if (mode === 'cancel') {
      await damaged.audit('temporary corrupt import', true)
      await damaged.shot('corrupt-import-quota')
      await page.keyboard.press('Escape')
      await find('save-import').waitFor()
      assert.equal(await find('save-temporary').count(), 0)
    }
  }
  await hit('save-temporary')
  assert.equal((await inMemory(damaged)).cleared, 28)
  assert.equal(await page.evaluate(() => window.bloom.journal.status), 'temporary')
  await page.evaluate(() => {
    window.overQuota = false
    window.bloom.act('saves')
  })
  assert.equal(await find('save-now').count(), 0)
  assert.equal(JSON.parse(await exportBackup(damaged)).snapshot.cleared, 28)
  assert.equal(await page.evaluate(() => window.bloom.save()), false)
  assert.equal(await page.evaluate(() => window.writes), 2)
  assert.deepEqual(await slots(page), original)
  await page.close()
  const reset = await guarded(original, 'en')
  await reset.hit('save-reset')
  await reset.hit('save-confirm')
  await reset.find('save-temporary').waitFor()
  await reset.audit('temporary corrupt restart', true)
  await reset.shot('corrupt-new-game-quota')
  await reset.hit('save-temporary')
  await reset.at('world')
  await reset.page.evaluate(() => {
    window.overQuota = false
  })
  await reset.hit('prepare', 1)
  await reset.hit('launch')
  await reset.ready()
  await reset.hit('stem', 'daisy.white')
  assert.equal((await inMemory(reset)).run.tray.stems.length, 1)
  assert.equal(await reset.page.evaluate(() => window.writes), 1)
  assert.deepEqual(await slots(reset.page), original)
  await reset.page.close()
  const changed = await guarded(original, 'en')
  await changed.hit('save-reset')
  await changed.hit('save-confirm')
  await changed.find('save-temporary').waitFor()
  await changed.page.evaluate((record) => {
    window.overQuota = false
    localStorage.setItem('little-bloom:17:b', record)
  }, source)
  await changed.hit('save-temporary')
  await changed.top.locator('[data-save-state=conflict]').waitFor()
  assert.equal(await changed.find('save-temporary').count(), 0)
  assert.deepEqual(await slots(changed.page), [original[0], source])
  await changed.page.close()
  const newer = [source, JSON.stringify({ version: 999 })]
  const future = await guarded(newer, 'en')
  await future.top.locator('[data-save-state=newer]').waitFor()
  for (const act of ['save-import', 'save-reset', 'save-confirm', 'save-temporary', 'save-now']) {
    assert.equal(await future.find(act).count(), 0)
    await future.page.evaluate((name) => window.bloom.act(name), act)
  }
  assert.equal(await future.page.evaluate(() => window.bloom.journal.useTemporaryProfile(true)), false)
  assert.equal(JSON.parse(await exportBackup(future)).snapshot.cleared, 28)
  assert.equal(await future.page.evaluate(() => window.writes), 0)
  assert.deepEqual(await slots(future.page), newer)
  await future.page.close()
  console.log(
    'Chrome · explicit temporary repair on quota, imported and blank profiles, conflict and newer protection',
  )
}
const tests = {
  pointers,
  map,
  interruptImport,
  partialRemoval,
  interstitial,
  focus,
  portalPause,
  malformedPreferences,
  repairQuota,
}
const requested = process.env.LB_TRANSITIONS?.split(',') ?? Object.keys(tests)
await inBrowser(
  async (ctx) => {
    for (const id of requested) {
      assert.ok(Object.hasOwn(tests, id), 'Unknown transition ' + id)
      await tests[id](ctx)
    }
  },
  { folder: 'transitions' },
)
