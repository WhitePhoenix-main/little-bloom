import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import {
  at,
  deliver,
  find,
  frame,
  journal,
  launch,
  loaded,
  press,
  release,
  releaseQuery,
  screen,
  withRelease,
  wrap,
} from './lb10-offline.mjs'

// A private route serves both the HTML and the entire SDK response from
// memory. The context is offline. No request may fall through to a network.
const root = 'http://127.0.0.1:8137/index.html' + releaseQuery
const sdkUrls = {
  yandex: new URL('/sdk.js', root).href,
  crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  'crazygames-basic': 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
}

function standIn(target, mode) {
  const calls = [],
    events = {},
    ads = []
  const probe = (window.portalProbe = { calls, events, ads })
  const signal = (name) => () => calls.push(name)
  const start = signal('start'),
    stop = signal('stop')
  const ready = () => {
    probe.ready = {
      loaded: document.querySelector('#loading').hidden,
      page: document.querySelector('#bloom>.screen:last-child')?.dataset.page,
    }
    calls.push('ready')
  }
  const init = async () => {
    calls.push('init')
    if (mode === 'reject') throw Error('Local SDK rejection')
    if (mode === 'timeout') return new Promise(() => {})
  }
  const never = () => {
    ads.push('unexpected')
    throw Error('Release attempted to show an ad')
  }
  if (target === 'yandex') {
    window.YaGames = {
      init: async () => {
        await init()
        return {
          environment: { i18n: { lang: 'en' } },
          features: { LoadingAPI: { ready }, GameplayAPI: { start, stop } },
          on: (name, fn) => {
            events[name] = fn
          },
          adv: { showRewardedVideo: never, showFullscreenAdv: never },
        }
      },
    }
  } else if (target === 'poki') {
    window.PokiSDK = {
      init,
      gameLoadingFinished: ready,
      gameplayStart: start,
      gameplayStop: stop,
      rewardedBreak: never,
    }
  } else {
    window.CrazyGames = {
      SDK: {
        init,
        ad: { requestAd: never },
        game: {
          loadingStart: signal('loading'),
          loadingStop: ready,
          gameplayStart: start,
          gameplayStop: stop,
          settings: { muteAudio: false },
          addSettingsChangeListener: (fn) => {
            events.settings = fn
          },
        },
      },
    }
  }
}
const read = (page) =>
  page.evaluate(() => {
    const { calls, ads, ready } = window.portalProbe
    return { calls, ads, ready }
  })
async function noFiles(page) {
  await at(page, 'recovery')
  assert.equal((await find(page, 'save-import').count()) + (await find(page, 'save-export').count()), 0)
  assert.doesNotMatch(await screen(page).innerText(), /download|load file|скачать|загрузить файл/i)
}
async function observeSound(page) {
  const cdp = await page.context().newCDPSession(page)
  const states = []
  for (const name of ['WebAudio.contextCreated', 'WebAudio.contextChanged'])
    cdp.on(name, ({ context }) => states.push(context.contextState))
  await cdp.send('WebAudio.enable')
  const wait = async (value) => {
    for (let i = 0; i < 30 && states.at(-1) !== value; i++) await page.waitForTimeout(80)
    assert.equal(states.at(-1), value, 'AudioContext sequence ' + states.join(' → '))
  }
  return { states, wait }
}

await withRelease('portals', async ({ create, dir, report }) => {
  const files = await readdir(release)
  const targets = ['yandex', 'crazygames', 'crazygames-basic', 'poki'].filter((t) =>
    files.includes('Little-Bloom-' + t + '.zip'),
  )
  assert.ok(targets.includes('yandex') && targets.includes('crazygames'))
  report.source = 'Local SDK doubles, offline context, no real ads'
  report.archives = []
  report.scenarios = []
  for (const target of targets) {
    const archive = await readFile(release + '/Little-Bloom-' + target + '.zip')
    const members = unzipSync(archive)
    assert.deepEqual(Object.keys(members), ['index.html'])
    const html = Buffer.from(members['index.html'])
    assert.ok(html.includes('data-portal="' + target + '"'))
    report.archives.push({
      target,
      bytes: archive.length,
      sha256: createHash('sha256').update(archive).digest('hex'),
    })
    const modes = ['ok']
    if (target === 'yandex' || target === 'crazygames') modes.push('reject')
    if (target === 'yandex') modes.push('timeout', 'late-script')
    if (target === 'crazygames') modes.push('no-storage')
    for (const mode of modes) {
      const size = { width: 1024, height: 768 }
      const page = await create({ offline: true, viewport: size })
      const { states, wait } = await observeSound(page)
      const log = { target, mode, sdkRequests: 0, states }
      report.scenarios.push(log)
      // Hold the entire script until the local game is visible. This differs
      // from timeout, where the script loads and SDK.init() never settles.
      const lateScript = mode === 'late-script' ? Promise.withResolvers() : null
      await page.route('**/*', async (route) => {
        const url = route.request().url()
        if (url === root) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
        if (url === sdkUrls[target]) {
          log.sdkRequests++
          if (lateScript) await lateScript.promise
          const body =
            '(' + standIn.toString() + ')(' + JSON.stringify(target) + ',' + JSON.stringify(mode) + ')'
          return route.fulfill({ contentType: 'text/javascript', body })
        }
        report.errors.push('Unexpected request ' + url.slice(0, 120))
        return route.abort()
      })
      const unavailable = mode === 'no-storage'
      const connected = mode !== 'reject' && mode !== 'timeout' && !lateScript
      if (unavailable)
        await page.addInitScript(() =>
          Object.defineProperty(window, 'localStorage', {
            get() {
              throw new DOMException('Denied', 'SecurityError')
            },
          }),
        )
      try {
        await page.goto(root, { waitUntil: lateScript ? 'commit' : 'load' })
        await loaded(page)
        if (lateScript) {
          await at(page, 'world')
          assert.equal(await page.evaluate(() => typeof window.portalProbe), 'undefined')
          log.worldBeforeSDK = true
        }
      } finally {
        lateScript?.resolve()
      }
      if (lateScript) {
        await page.waitForLoadState('load')
        await page.waitForFunction(() => !!window.portalProbe)
      }
      assert.equal(log.sdkRequests, 1)
      const startup = await read(page)
      const init = connected
        ? ['init', ...(target.startsWith('crazy') ? ['loading'] : []), 'ready']
        : lateScript
          ? []
          : ['init']
      assert.deepEqual(startup.calls, init)
      if (connected) assert.deepEqual(startup.ready, { loaded: true, page: 'world' })
      assert.equal(
        await page.locator('html').getAttribute('lang'),
        target === 'yandex' && connected ? 'en' : 'ru',
      )
      if (unavailable) {
        await noFiles(page)
        await page.locator('[data-save-state="unavailable"]').waitFor()
        await frame(page, dir, target + '-' + mode)
        await press(page, 'save-dismiss')
      } else {
        await at(page, 'world')
        assert.equal((await journal(page)).snapshot.cleared, 0)
        await press(page, 'settings')
        await press(page, 'saves')
        await noFiles(page)
        if (mode === 'ok') await frame(page, dir, target + '-saves')
        await press(page, 'save-dismiss')
        await at(page, 'settings')
        await press(page, 'back')
      }
      await launch(page)
      await wait('running')
      if (connected) assert.deepEqual((await read(page)).calls, [...init, 'start'])
      await press(page, 'pause')
      await at(page, 'pause')
      if (connected) assert.deepEqual((await read(page)).calls, [...init, 'start', 'stop'])
      await press(page, 'back')
      await at(page, 'counter')
      if (connected) assert.deepEqual((await read(page)).calls, [...init, 'start', 'stop', 'start'])
      if (target === 'yandex' && mode === 'ok') {
        await wrap(page)
        await page.evaluate(() => window.portalProbe.events.game_api_pause())
        assert.equal(await page.locator('#bloom').evaluate((n) => n.inert), true)
        const frozen = (await journal(page)).snapshot.run
        assert.equal(frozen.tray.job, 'paper')
        await wait('suspended')
        await page.setViewportSize({ width: 768, height: 1024 })
        await page.locator('#rotate:modal').waitFor()
        await page.setViewportSize(size)
        await page.locator('#rotate').waitFor({ state: 'hidden' })
        await page.waitForTimeout(1800)
        assert.equal(await page.locator('#bloom').evaluate((n) => n.inert), true)
        assert.deepEqual((await journal(page)).snapshot.run, frozen)
        assert.ok(await page.locator('.sb-board.sb-working').isVisible())
        await frame(page, dir, 'yandex-system-pause')
        await page.evaluate(() => window.portalProbe.events.game_api_resume())
        await wait('running')
        await deliver(page, 1)
        for (const n of [2, 3]) {
          await wrap(page)
          await deliver(page, n)
        }
        const result = (await journal(page)).snapshot
        assert.equal(result.coins, 30)
        assert.equal(result.payout.served, 3)
        assert.equal(result.payout.doubled, undefined)
        await frame(page, dir, 'yandex-result')
        log.rotationDuringPause = true
      }
      if (target.startsWith('crazy') && mode === 'ok') {
        await page.evaluate(() => window.portalProbe.events.settings({ muteAudio: true }))
        await wait('suspended')
        assert.equal(await page.locator('#bloom').evaluate((n) => n.inert), false)
        await page.evaluate(() => window.portalProbe.events.settings({ muteAudio: false }))
        await wait('running')
        await frame(page, dir, target + '-counter')
      }
      const result = await read(page)
      assert.deepEqual(result.ads, [])
      if (!connected) assert.deepEqual(result.calls, init)
      const transitions = result.calls.filter((s) => s === 'start' || s === 'stop')
      transitions.forEach((v, i) => assert.equal(v, i % 2 ? 'stop' : 'start'))
      Object.assign(log, result, { passed: true })
      console.log(target, mode, '·', result.calls.join(' → ') || 'no SDK calls', '· no ad requests')
      await page.close()
    }
  }
})
