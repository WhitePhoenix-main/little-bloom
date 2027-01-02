import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright-core'
import { classicDist } from './legacy-server.mjs'
import { pressHud } from './hud.mjs'
import { arrangeOrder, tieOrder } from './assemble.mjs'
import balance from '../BALANCE.json' with { type: 'json' }

const root = 'http://127.0.0.1:8137/index.html'
const startupOnly = process.argv.includes('--loading')
const out = startupOnly ? 'qa/loading/portals' : 'qa/counter/portals'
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
    stop = log('stop')
  function ready() {
    window.probe.atReady = {
      loaded: document.querySelector('#loading').hidden,
      welcome: !!document.querySelector('#welcome[open]'),
      portrait: matchMedia('(orientation: portrait)').matches,
    }
    calls.push('ready')
  }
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
const firstPhase = balance.campaign.forest.levels[0].phases[0]
const firstLevel = firstPhase.orders.length
// Wait out tips on two orders to test video offers without a free three-star boost.
async function expireTips(page) {
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 1000))
  try {
    for (let frame = 0; frame < (firstPhase.tipSec + 1) * 4; frame++) await page.clock.fastForward(250)
  } finally {
    await page.clock.resume()
  }
}
async function sellBouquet(page, served, freeStar) {
  const click = (id) => page.locator(id).click()
  if (served === 1) {
    await click('.bloom-step.today')
    await click('#florist-book [data-action=play]')
    if (await page.isVisible('#pot-0[data-action=plant]')) await click('#pot-0')
  }
  const count = firstPhase.orders[served - 1].need[0]
  const ticket = page.locator('#tickets .ticket[data-action=choose]:not(.approaching)').first()
  await ticket.waitFor()
  const slot = Number((await ticket.getAttribute('id')).slice('ticket-'.length))
  await page.waitForFunction(
    (count) => Number(document.querySelector('#pot-0[data-action=select] .quantity')?.textContent) >= count,
    count,
  )
  await arrangeOrder(page, click, slot, Array(count).fill(0))
  await page.locator('#ticket-' + slot + '[data-action=tie]').waitFor()
  if (served > 1 && !freeStar) await expireTips(page)
  if (await page.isVisible('#rare-request')) {
    await click('#rare-request')
    await click('[data-forest=decline]')
  }
  await tieOrder(page, click, slot)
  await click('#ticket-' + slot + '[data-action=give]')
  assert.equal(await page.textContent('#shift .day-track b'), served + '/' + firstLevel)
  if (served === 1) {
    assert.equal(Number(await page.textContent('#money')), 0)
    assert.ok(await page.isHidden('#combo'))
  }
  if (served === firstLevel) await click('#collapse')
  return count
}
async function starWithoutAds(page, log) {
  assert.equal(await page.locator('.prize .lit').count(), balance.shifts.starsPerSunshine)
  assert.ok(await page.isHidden('#sun-time'))
  await page.locator('#settings').click()
  const reward = page.locator('#reward')
  assert.match(await reward.innerText(), /Speed up|Ускорить/)
  await reward.click()
  await activity(page, true)
  await page.locator('main.counter #sun-time.running').waitFor()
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
  const before = await ad(page, 1)
  // The saved shop and all its timers must stay still for a full autosave interval.
  await page.waitForTimeout(2350)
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
  assert.ok(await page.isHidden('#welcome[open]'))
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
  await page.locator('#loading[hidden]').waitFor({ state: 'attached', timeout: 24000 })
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
  const portrait = startupOnly && mode === 'mock'
  const log = { target, mode, locale, expected, ads, sdkRequests: 0, passed: false }
  report.scenarios.push(log)
  const page = await browser.newPage({
    locale,
    viewport: portrait ? { width: 600, height: 960 } : { width: 960, height: 600 },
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
      missing ? [] : ['init', ...(target.startsWith('crazy') ? ['loading'] : []), 'ready'],
    )
    log.startup = initial
    if (!missing) {
      log.atReady = await page.evaluate(() => window.probe.atReady)
      assert.deepEqual(log.atReady, { loaded: true, welcome: !noStorage, portrait })
    }
    if (portrait) {
      await page.locator('#rotate:modal').waitFor()
      assert.ok(await page.locator('#welcome').evaluate((dialog) => dialog.inert))
      await page.setViewportSize({ width: 960, height: 600 })
      await page.locator('#welcome[open]:not([inert])').waitFor()
      assert.deepEqual(await calls(page), initial, 'rotation repeated ready or started gameplay')
    }
    assert.equal(await page.locator('#loading [role=progressbar]').getAttribute('aria-valuenow'), '100')
    const welcome = page.locator('#welcome[open]')
    if (noStorage) {
      assert.ok(await welcome.isHidden(), 'the save warning takes priority')
    } else {
      await welcome.waitFor()
      assert.ok(await page.locator('main').evaluate((main) => main.inert))
      if (startupOnly) {
        const claim = page.locator('#welcome-claim')
        await claim.waitFor()
        assert.deepEqual(await calls(page), initial, 'the gift must pause gameplay')
        await claim.click()
      } else {
        // Ad eligibility must be tested without a free sunshine charge.
        await page.keyboard.press('Escape')
      }
      await welcome.waitFor({ state: 'hidden' })
      await page.locator('main:not([inert])').waitFor()
      if (!missing) await activity(page, true)
      log.afterWelcome = await calls(page)
      assert.deepEqual(log.afterWelcome, missing ? [] : [...initial, 'start'])
      if (startupOnly) {
        const { snapshot } = await journal(page)
        log.gift = {
          coins: snapshot.forest.coins,
          daisies: snapshot.shifts.forest.stock[0],
          dew: snapshot.forest.dew,
          sun: snapshot.welcomeSun,
        }
        assert.deepEqual(log.gift, balance.welcome.gift)
      } else {
        assert.equal(await page.textContent('#money'), '0')
        assert.equal(await page.textContent('#forest-power b'), '0')
      }
    }
    assert.equal(await page.locator('main').evaluate((main) => main.inert), false)
    if (!noStorage) await pressHud(page, '#wallet')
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
      await page.setViewportSize({ width: 600, height: 960 })
      await page.locator('#rotate:modal').waitFor()
      await activity(page, false)
      await page.keyboard.press('Escape')
      assert.ok(await page.isVisible('#rotate:modal'))
      await page.evaluate(() => window.probe.events.game_api_pause())
      await page.setViewportSize({ width: 960, height: 600 })
      await page.locator('#rotate').waitFor({ state: 'hidden' })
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
    if (startupOnly) {
      log.passed = true
      console.log(target, mode, 'startup OK')
      return
    }
    log.offerChecks = []
    const minimum = balance.sunshine.offerAfterSales
    const freeStar = !ads
    let stems = 0
    for (let sales = 0; sales <= firstLevel; sales++) {
      if (sales > 0) stems += await sellBouquet(page, sales, freeStar)
      await page.locator('#settings').click()
      if (!missing) await activity(page, false)
      const offered = await page.locator('#reward').count()
      assert.equal(
        offered,
        Number((ads && stems >= minimum) || (freeStar && sales === firstLevel)),
        'reward visibility at ' + sales + ' sales',
      )
      if (!noStorage) {
        const { snapshot } = await journal(page)
        assert.equal(snapshot.forest.bouquetStems, sales === firstLevel ? stems : 0)
        assert.equal(snapshot.shifts.forest.served, sales)
      }
      log.offerChecks.push({ sales, stems, offered: !!offered })
      if (sales < firstLevel) {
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
    assert.equal(await page.locator('#reward').count(), Number(ads || freeStar))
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
    const archive = await readFile(classicDist + '/Little-Bloom-' + target + '.zip')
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
