import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright-core'
import balance from '../BALANCE.json' with { type: 'json' }

const root = 'http://127.0.0.1:8137/index.html'
const out = 'qa/stage11/portals'
const sdkURLs = {
  yandex: new URL('/sdk.js', root).href,
  poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
  'crazygames-basic': 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
}
const report = {
  sdk: 'Local test doubles only. No live ads or external traffic.',
  archives: [],
  scenarios: [],
  errors: [],
}

// Executed as the requested SDK script, never injected into the game bundle.
function double(target) {
  const calls = [],
    ads = [],
    events = {}
  window.probe = { calls, ads, events }
  const log = (name) => () => calls.push(name)
  const start = log('start'),
    stop = log('stop'),
    ready = log('ready')
  const register = (ad) => {
    calls.push('request')
    ads.push(ad)
  }
  if (target === 'yandex') {
    window.YaGames = {
      init: async () => {
        calls.push('init')
        return {
          environment: { i18n: { lang: 'ru' } },
          features: { LoadingAPI: { ready }, GameplayAPI: { start, stop } },
          on(name, listener) {
            events[name] = listener
          },
          adv: {
            showRewardedVideo({ callbacks: c }) {
              register({ open: c.onOpen, close: c.onClose, success: c.onRewarded, error: c.onError })
            },
          },
        }
      },
    }
  } else if (target === 'poki') {
    window.PokiSDK = {
      init: async () => {
        calls.push('init')
      },
      gameLoadingFinished: ready,
      gameplayStart: start,
      gameplayStop: stop,
      rewardedBreak: (open) =>
        new Promise((resolve, reject) =>
          register({
            open,
            close: () => resolve(false),
            success: () => resolve(true),
            error: () => reject(Error('No inventory')),
          }),
        ),
    }
  } else {
    window.CrazyGames = {
      SDK: {
        init: async () => {
          calls.push('init')
        },
        game: {
          loadingStart: log('loading'),
          loadingStop: ready,
          gameplayStart: start,
          gameplayStop: stop,
          settings: { muteAudio: false },
          addSettingsChangeListener(fn) {
            events.settings = fn
          },
        },
        // Expose the ad API even for the basic build: that edition must ignore it.
        ad: {
          requestAd(kind, c) {
            if (kind !== 'rewarded') throw Error('Unexpected ad type')
            register({
              open: c.adStarted,
              success: c.adFinished,
              close: () => c.adError({ code: 'cancelled' }),
              error: () => c.adError({ code: 'noFill' }),
              disabled: () => c.adError({ code: 'adsDisabled' }),
            })
          },
        },
      },
    }
  }
}

const journal = (page) =>
  page.evaluate(() => {
    const saves = ['little-bloom:save:a', 'little-bloom:save:b']
      .map((key) => JSON.parse(localStorage.getItem(key)))
      .filter(Boolean)
    return saves.sort((a, b) => b.revision - a.revision)[0]
  })
const calls = (page) => page.evaluate(() => window.probe?.calls ?? [])
async function activity(page, active) {
  await page.waitForFunction(
    (flag) => window.probe.calls.filter((c) => c === 'start' || c === 'stop').at(-1) === flag,
    active ? 'start' : 'stop',
  )
}
async function trigger(page, ...actions) {
  await page.evaluate((actions) => {
    for (const action of actions) window.probe.ads.at(-1)[action]()
  }, actions)
}
// Exercise the real planting, growth, handoff and payout in production.
// The clock advances one frame per step, within the game's 250 ms frame cap.
async function sellDaisy(page, level = 1) {
  const price = balance.beds[0].prices[level - 1]
  const money = async () => Number(await page.locator('#money').textContent())
  const start = await money()
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 1000))
  try {
    await page.locator('#plots .tag').first().click()
    for (let frame = 0; frame < 100; frame++) {
      await page.clock.fastForward(250)
      if (frame % 4 === 3 && (await money()) > start) break
    }
    assert.equal(await money(), start + price, 'a daisy should pay once')
  } finally {
    await page.clock.resume()
  }
}
async function starWithoutAds(page, log) {
  const purchase = async (id) => {
    await page.locator('#improve').click()
    await page.locator('#upgrade-' + id).click()
    await page.locator('#panel').waitFor({ state: 'hidden' })
  }
  await purchase(0)
  const price = balance.beds[1].costs[0]
  while (Number(await page.locator('#money').textContent()) < price) await sellDaisy(page, 2)
  await purchase(1)
  await page.locator('#sun-time').waitFor()
  await page.locator('#settings').click()
  const reward = page.locator('#reward')
  assert.match(await reward.innerText(), /Speed up|Ускорить/)
  await reward.click()
  await activity(page, true)
  const { snapshot } = await journal(page)
  assert.equal(snapshot.claimed, 1)
  assert.equal(snapshot.sunLeft, balance.sunshine.seconds)
  assert.ok(!(await calls(page)).includes('request'), 'free star used the ad SDK')
  log.freeStar = { claimed: snapshot.claimed, seconds: snapshot.sunLeft }
}
async function ad(page, n) {
  await page.locator('#settings').click()
  await activity(page, false)
  const before = await journal(page)
  assert.equal(before.snapshot.sunLeft, 0)
  assert.equal(before.snapshot.claimed, 0)
  await page.locator('#reward').click()
  await page.locator('main[inert]').waitFor()
  assert.equal(await page.evaluate(() => window.probe.ads.length), n)
  await trigger(page, 'open')
  await activity(page, false)
  return before
}
async function rewards(page, log) {
  await page.locator('#plots .tag').first().click()
  const before = await ad(page, 1)
  assert.equal(before.snapshot.forest.beds[0].phase, 'growing')
  const timer = page.locator('#plots .timer .time').first()
  const left = await timer.textContent()
  // Cover a full autosave interval while a stem would otherwise be growing.
  await page.waitForTimeout(2350)
  assert.equal(await timer.textContent(), left)
  assert.deepEqual((await journal(page)).snapshot, before.snapshot)
  await trigger(page, 'close', 'success', 'close')
  await activity(page, true)
  assert.ok(await page.locator('#sun-time').isHidden())
  log.pausedDuringAd = true
  await ad(page, 2)
  await trigger(page, 'error', 'success')
  await activity(page, true)
  assert.ok(await page.locator('#sun-time').isHidden())
  const prior = await ad(page, 3)
  log.noCreditOnCancelOrError = true
  await page.evaluate(() => window.probe.ads[0].success())
  assert.equal((await journal(page)).snapshot.sunLeft, 0, 'stale callback')
  await trigger(page, 'success', 'success', 'close', 'success')
  await activity(page, true)
  await page.locator('#sun-time').waitFor()
  const paid = await journal(page)
  const { seconds, multiplier } = balance.sunshine
  assert.equal(paid.revision - prior.revision, 1, 'repeated callback wrote multiple rewards')
  assert.equal(paid.snapshot.sunLeft, seconds)
  assert.equal(paid.snapshot.claimed, 0)
  assert.deepEqual(paid.snapshot.forest, prior.snapshot.forest)
  await page.waitForFunction(
    (seconds) => Number(document.querySelector('#sun-time').textContent.match(/\d+/)?.[0]) < seconds,
    seconds,
  )
  await page.locator('#settings').click()
  await activity(page, false)
  const after = await journal(page)
  assert.equal(await page.locator('#reward').count(), 0)
  const elapsed = seconds - after.snapshot.sunLeft
  const gameSeconds = (after.snapshot.forest.steps - prior.snapshot.forest.steps) / 120
  assert.ok(elapsed >= 1 && Math.abs(gameSeconds - elapsed * multiplier) < 0.02, 'Incorrect simulation rate')
  await trigger(page, 'success', 'success', 'close')
  assert.deepEqual(await journal(page), after, 'late reward modified the save')
  const lifecycle = await calls(page)
  assert.equal(lifecycle.filter((e) => e === 'request').length, 3)
  log.credit = {
    writes: paid.revision - prior.revision,
    seconds,
    remaining: after.snapshot.sunLeft,
    elapsed,
    gameSeconds,
    rate: gameSeconds / elapsed,
  }
  log.calls = lifecycle
  await page.reload()
  await ready(page, log.target)
  await page.locator('#sun-time').waitFor()
  const restored = await journal(page)
  assert.equal(restored.snapshot.sunLeft, after.snapshot.sunLeft)
  assert.equal(restored.snapshot.claimed, 0)
  assert.equal(await page.locator('html').getAttribute('lang'), log.switched)
  assert.ok(!(await calls(page)).includes('request'))
  await page.locator('#settings').click()
  assert.equal(await page.locator('#reward').count(), 0)
  const resumed = (await journal(page)).snapshot.sunLeft
  assert.ok(resumed > 0 && resumed <= restored.snapshot.sunLeft)
  log.reload = { remaining: resumed, language: log.switched }
}

async function ready(page, target) {
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 24000 })
  assert.equal(await page.locator('html').getAttribute('data-portal'), target)
  assert.equal(await page.evaluate(() => typeof window.qa), 'undefined')
  await page.evaluate(() => document.fonts.ready)
}
async function check(browser, target, html, mode) {
  const missing = mode === 'no-sdk',
    noStorage = mode === 'no-storage'
  const locale = target === 'poki' ? 'ru-RU' : 'en-US'
  const expected = target === 'yandex' && !missing ? 'ru' : locale.slice(0, 2)
  const ads = !missing && target !== 'crazygames-basic'
  const log = { target, mode, locale, expected, ads, sdkRequests: 0, passed: false }
  report.scenarios.push(log)
  const page = await browser.newPage({
    locale,
    viewport: { width: 960, height: 600 },
    offline: true,
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(12000)
  const error = (text) => report.errors.push({ target, mode, text })
  page.on('pageerror', (e) => error(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !(missing && m.text().includes('ERR_BLOCKED_BY_CLIENT'))) error(m.text())
  })
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (url === root) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
    if (url === sdkURLs[target]) {
      log.sdkRequests++
      if (missing) return route.abort('blockedbyclient')
      return route.fulfill({
        contentType: 'application/javascript',
        body: '(' + double.toString() + ')(' + JSON.stringify(target) + ')',
      })
    }
    error('Unexpected resource ' + url)
    return route.abort()
  })
  if (noStorage)
    await page.addInitScript(() =>
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Denied', 'SecurityError')
        },
      }),
    )
  try {
    await page.clock.install()
    await page.goto(root)
    await ready(page, target)
    assert.equal(log.sdkRequests, 1)
    assert.equal(await page.locator('html').getAttribute('lang'), expected)
    const initial = await calls(page)
    assert.deepEqual(
      initial,
      missing
        ? []
        : [
            'init',
            ...(target.startsWith('crazy') ? ['loading'] : []),
            'ready',
            ...(target === 'poki' || noStorage ? [] : ['start']),
          ],
    )
    log.startup = initial
    if (!noStorage) await page.locator('#wallet').click()
    await page.locator('#vault[open]').waitFor()
    if (noStorage) {
      assert.match(await page.locator('#save-status').innerText(), /could not save|не смог сохранить/)
      assert.ok(await page.locator('#vault .save-hint').isHidden())
      log.storageWarning = true
      await page.screenshot({ path: out + '/storage.png' })
    } else if (!missing) await activity(page, false)
    assert.ok((await page.locator('#import').isHidden()) && (await page.locator('#export').isHidden()))
    assert.doesNotMatch(await page.locator('#vault').innerText(), /download|file|скачать|файл/i)
    await page.locator('#dismiss').click()
    if (!missing) await activity(page, true)
    if (target === 'yandex' && !missing) {
      await page.evaluate(() => window.probe.events.game_api_pause())
      await activity(page, false)
      assert.ok(await page.locator('main').evaluate((el) => el.inert))
      await page.evaluate(() => window.probe.events.game_api_resume())
      await activity(page, true)
      log.sdkPause = true
    }
    if (target.startsWith('crazy') && !missing) {
      await page.evaluate(() => {
        window.probe.events.settings({ muteAudio: true })
        window.probe.events.settings({ muteAudio: false })
      })
    }
    log.offerChecks = []
    const minimum = balance.sunshine.offerAfterSales
    for (let sales = 0; sales <= minimum; sales++) {
      if (sales > 0) await sellDaisy(page)
      await page.locator('#settings').click()
      if (!missing) await activity(page, false)
      const offered = await page.locator('#reward').count()
      assert.equal(offered, Number(ads && sales >= minimum), 'ad visibility at ' + sales + ' sales')
      if (!noStorage) assert.equal((await journal(page)).snapshot.forest.sales, sales)
      log.offerChecks.push({ sales, offered: !!offered })
      if (sales < minimum) {
        await page.locator('#resume').click()
        if (!missing) await activity(page, true)
      }
    }
    assert.ok(!(await calls(page)).includes('request'), 'ad started without opting in')
    if (mode === 'mock') await page.screenshot({ path: out + '/' + target + '.png' })
    log.switched = expected === 'ru' ? 'en' : 'ru'
    await page.locator('#' + log.switched).click()
    assert.equal(await page.locator('html').getAttribute('lang'), log.switched)
    assert.equal(
      await page.locator('#prefs-title').textContent(),
      log.switched === 'en' ? 'Settings' : 'Настройки',
    )
    assert.equal(await page.locator('#reward').count(), Number(ads))
    await page.locator('#resume').click()
    if (!missing) await activity(page, true)
    if (mode === 'mock' && ads) await rewards(page, log)
    else {
      if (target === 'crazygames-basic') await starWithoutAds(page, log)
      if (noStorage) {
        await page.locator('#settings').click()
        await page.locator('#reward').click()
        await trigger(page, 'disabled')
        await activity(page, true)
        await page.locator('#settings').click()
        assert.equal(await page.locator('#reward').count(), 0)
        log.disabledRespected = true
      }
      log.calls = await calls(page)
    }
    const transitions = log.calls.filter((e) => e === 'start' || e === 'stop')
    transitions.forEach((value, i) =>
      assert.equal(value, i % 2 ? 'stop' : 'start', 'duplicate gameplay event'),
    )
    log.passed = true
    console.log(target, mode, log.credit ?? 'ok')
  } finally {
    await page.close()
  }
}
let browser
await mkdir(out, { recursive: true })
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  report.browser = browser.version()
  for (const target of Object.keys(sdkURLs)) {
    const archive = await readFile('dist/Little-Bloom-' + target + '.zip')
    const members = unzipSync(archive)
    assert.deepEqual(Object.keys(members), ['index.html'])
    report.archives.push({
      target,
      bytes: archive.length,
      sha256: createHash('sha256').update(archive).digest('hex'),
    })
    const html = Buffer.from(members['index.html'])
    await check(browser, target, html, 'mock')
    if (target !== 'crazygames-basic') await check(browser, target, html, 'no-sdk')
    if (target === 'crazygames') await check(browser, target, html, 'no-storage')
  }
  assert.deepEqual(report.errors, [])
  report.passed = true
} catch (error) {
  report.passed = false
  report.failure = error.stack
  throw error
} finally {
  await browser?.close()
  await writeFile(out + '/results.json', JSON.stringify(report, null, 2) + '\n')
}
