import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAds, type AdOffer } from '../src/lb10/ads'
import { crazyAds, disabledAds, yandexAds, type AdDriver, type AdKind } from '../src/lb10/adsPlatform'
import { through } from '../src/lb10/fixtures'
import { restoreBloom } from '../src/lb10/profile'
import { planFor } from '../src/lb10/plan'
import { startShift, finishShift } from '../src/lb10/session'
import { serve } from './lb10-pace'

// Contract doubles only. No global SDK, portal account or real advertising.
const bonus = { place: 'fountain' } as const
const mid = { place: 'interstitial' } as const
function fixture(driver: AdDriver, offer: AdOffer = bonus) {
  const p = through(15)
  if (offer.place === 'interstitial') {
    assert.ok(startShift(p, planFor(p)))
    serve(p.run!, 0.5)
    assert.ok(finishShift(p))
    p.ads.active = 800
  }
  const sun = p.sun
  let paused = false,
    saved = restoreBloom(structuredClone(p))
  const ads = createAds({
    driver,
    profile: () => p,
    blocked: () => paused,
    busy: (value) => {
      paused = value
    },
    save: () => {
      saved = restoreBloom(structuredClone(p))
      return true
    },
  })
  const pending = ads.show(offer)
  return { ads, p, sun, pending, saved: () => saved, paused: () => paused }
}

test('G · absent and incomplete platform objects stay disabled without SDK initialization', async () => {
  for (const driver of [disabledAds(), yandexAds(), yandexAds({}), crazyAds(), crazyAds({})]) {
    const f = fixture(driver)
    assert.ok(!f.ads.supported('fountain') && !f.ads.supported('interstitial'))
    assert.equal((await f.pending).result, 'unavailable')
    assert.ok(!f.paused())
    assert.equal(f.p.ads.serial, 0)
  }
  const half = yandexAds({ adv: { showFullscreenAdv: ({ callbacks }) => callbacks.onClose(false) } })
  assert.ok(half.available('midgame') && !half.available('rewarded'))
})

test('G · Yandex onRewarded commits immediately and only once, onClose just releases the overlay', async () => {
  let credit!: () => void, close!: () => void, interrupt!: () => void
  const driver = yandexAds({
    adv: {
      showRewardedVideo: ({ callbacks }) => {
        callbacks.onOpen()
        credit = callbacks.onRewarded
        close = () => callbacks.onClose(true)
        interrupt = callbacks.onError
      },
    },
  })
  const f = fixture(driver)
  assert.ok(f.paused())
  assert.equal(f.saved().sun, f.sun)
  credit()
  credit()
  assert.equal(f.saved().sun, f.sun + 2)
  assert.ok(f.paused())
  close()
  interrupt()
  credit()
  assert.deepEqual(await f.pending, { id: 1, result: 'rewarded' })
  assert.equal(f.saved().sun, f.sun + 2)
  assert.ok(!f.paused())
})

test('G · even Yandex onClose(true) alone gives no voluntary reward, including late onRewarded', async () => {
  for (const error of [false, true]) {
    const f = fixture(
      yandexAds({
        adv: {
          showRewardedVideo: ({ callbacks }) => {
            callbacks.onOpen()
            if (error) callbacks.onError()
            callbacks.onClose(true)
            callbacks.onRewarded()
          },
        },
      }),
    )
    assert.equal((await f.pending).result, error ? 'error' : 'closed')
    assert.equal(f.saved().sun, f.sun)
    assert.equal(f.p.ads.used.fountain, 0)
  }
})

test('G · Yandex fullscreen counts only wasShown and does not retry the same result screen', async () => {
  for (const shown of [false, true]) {
    const f = fixture(
      yandexAds({
        adv: {
          showFullscreenAdv: ({ callbacks }) => {
            callbacks.onOpen()
            callbacks.onClose(shown)
            callbacks.onClose(true)
          },
        },
      }),
      mid,
    )
    assert.equal((await f.pending).result, shown ? 'shown' : 'closed')
    assert.equal(f.saved().ads.breaks, Number(shown))
    assert.equal(f.saved().ads.lastBreak.active, shown ? 800 : 0)
    assert.equal(f.saved().sun, f.sun)
    assert.equal(f.ads.can(mid), false)
  }
})

test('G · CrazyGames v3 requests use all three callbacks and only adFinished earns a reward', async () => {
  for (const offer of [bonus, mid]) {
    const calls: AdKind[] = []
    const driver = crazyAds({
      ad: {
        requestAd: (kind, callbacks) => {
          calls.push(kind)
          assert.deepEqual(Object.keys(callbacks).sort(), ['adError', 'adFinished', 'adStarted'])
          callbacks.adStarted()
          callbacks.adFinished()
          callbacks.adFinished()
          callbacks.adError({ code: 'adblock' })
        },
      },
    })
    const f = fixture(driver, offer)
    const reward = offer.place === 'fountain'
    assert.equal((await f.pending).result, reward ? 'rewarded' : 'shown')
    assert.deepEqual(calls, [reward ? 'rewarded' : 'midgame'])
    assert.equal(f.saved().sun, f.sun + Number(reward) * 2)
    assert.equal(f.saved().ads.breaks, Number(!reward))
    assert.ok(!f.paused())
    assert.ok(driver.available('midgame') && driver.available('rewarded'))
  }
})

for (const code of ['adsDisabled', 'adblock', 'unfilled', 'adCooldown', 'other'])
  test('G · CrazyGames ' + code + ' never credits or prevents resuming', async () => {
    const driver = crazyAds({
      ad: {
        requestAd: (_kind, callbacks) => {
          callbacks.adError({ code })
          callbacks.adFinished()
        },
      },
    })
    const f = fixture(driver)
    assert.equal((await f.pending).result, code === 'other' ? 'error' : 'unavailable')
    assert.equal(f.saved().sun, f.sun)
    assert.ok(!f.paused())
    assert.equal(driver.available('rewarded'), code !== 'adsDisabled' && code !== 'adblock')
    assert.equal(driver.available('midgame'), code !== 'adblock')
  })

test('G · drivers that synchronously throw or reject an asynchronous call leave input free', async () => {
  const exception = () => {
    throw new Error('SDK unavailable')
  }
  for (const driver of [
    yandexAds({ adv: { showRewardedVideo: exception } }),
    crazyAds({ ad: { requestAd: async () => exception() } }),
  ]) {
    const f = fixture(driver)
    assert.equal((await f.pending).result, 'error')
    assert.equal(f.saved().sun, f.sun)
    assert.ok(!f.paused())
  }
})
