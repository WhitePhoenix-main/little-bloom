import test from 'node:test'
import assert from 'node:assert/strict'
import { platform } from '../src/platform'
import { portalDriver, type AdSignal } from '../src/lb10/adsPlatform'

type VideoCallbacks = { onOpen(): void; onClose(shown?: boolean): void }
type RewardCallbacks = VideoCallbacks & { onRewarded(): void }

for (const target of [undefined, 'yandex', 'crazygames', 'crazygames-basic', 'unreachable']) {
  test('G · SDK bootstrap and video bridge · ' + (target ?? 'web'), async () => {
    const calls: string[] = []
    const init = async () => {
      calls.push('crazy init')
      if (target === 'unreachable') throw Error('offline')
    }
    const sdk = {
      setTimeout,
      YaGames: {
        init: async () => {
          calls.push('ya init')
          return {
            on: () => {},
            adv: {
              showRewardedVideo({ callbacks: c }: { callbacks: RewardCallbacks }) {
                calls.push('ya reward')
                c.onOpen()
                c.onRewarded()
                c.onClose()
              },
              showFullscreenAdv({ callbacks: c }: { callbacks: VideoCallbacks }) {
                calls.push('ya full')
                c.onOpen()
                c.onClose(true)
              },
            },
          }
        },
      },
      CrazyGames: {
        SDK: {
          init,
          game: { loadingStart() {} },
          ad: {
            requestAd(kind: string, c: { adStarted(): void; adFinished(): void }) {
              calls.push(kind)
              c.adStarted()
              c.adFinished()
            },
          },
        },
      },
    }
    const doc = {
      documentElement: { dataset: { portal: target === 'unreachable' ? 'crazygames' : target } },
      getElementById: () => null,
    }
    Object.assign(globalThis, { window: sdk, document: doc })
    try {
      const host = platform({ legacyAds: false })
      assert.equal(portalDriver(host, true).name, 'disabled')
      await host.initialized
      const initCalls = target ? [target === 'yandex' ? 'ya init' : 'crazy init'] : []
      assert.deepEqual(calls, initCalls)
      assert.equal(host.enabled(), false)
      assert.equal(await host.watch(() => assert.fail('wrong driver')), false)
      const off = portalDriver(host)
      assert.equal(off.available('rewarded'), false)
      await off.request('midgame', (x) => assert.equal(x, 'unavailable'))
      assert.deepEqual(calls, initCalls)
      // Enabled only in this test, with in-memory stand-ins for both SDKs.
      const adapter = portalDriver(host, true)
      if (target === 'yandex' || target === 'crazygames') {
        assert.equal(adapter.name, target)
        const events: AdSignal[] = []
        for (const format of ['rewarded', 'midgame'] as const) {
          assert.equal(adapter.available(format), true)
          await adapter.request(format, (s) => events.push(s))
        }
        assert.deepEqual(events, ['open', 'reward', 'closed', 'open', 'shown'])
        assert.deepEqual(calls, [
          ...initCalls,
          ...(target === 'yandex' ? ['ya reward', 'ya full'] : ['rewarded', 'midgame']),
        ])
      } else {
        assert.equal(adapter.name, 'disabled')
        assert.deepEqual(calls, initCalls)
      }
    } finally {
      Reflect.deleteProperty(globalThis, 'document')
      Reflect.deleteProperty(globalThis, 'window')
    }
  })
}
