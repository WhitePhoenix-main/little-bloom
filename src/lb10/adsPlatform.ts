import { config } from './catalog'
import type { platform } from '../platform'

// Deliberate build-time integration point. Neither a URL nor the presence of
// a global SDK constitutes permission to turn advertising on.
export function portalDriver(portal: Pick<ReturnType<typeof platform>, 'adProvider'>, enabled = false) {
  if (!enabled) return disabledAds()
  return portal.adProvider<AdDriver>({ yandex: yandexAds, crazygames: crazyAds }) ?? disabledAds()
}

export type AdKind = 'rewarded' | 'midgame'
export type AdSignal = 'open' | 'reward' | 'shown' | 'closed' | 'error' | 'unavailable' | 'timeout'
type Notify = (signal: AdSignal) => void
export interface AdDriver {
  name: 'disabled' | 'mock' | 'yandex' | 'crazygames'
  available(kind: AdKind): boolean
  request(kind: AdKind, notify: Notify): void | Promise<void>
}

export function disabledAds(): AdDriver {
  return {
    name: 'disabled',
    available: () => false,
    request: (_kind, notify) => notify('unavailable'),
  }
}

export const mockResults = ['success', 'closed', 'error', 'timeout', 'unavailable', 'duplicate'] as const
export type MockResult = (typeof mockResults)[number]
export function mockAds(mode: MockResult = 'success', delayMs = config.ads.mockDelayMs) {
  return {
    name: 'mock',
    set(value: MockResult) {
      mode = value
    },
    available: () => mode !== 'unavailable',
    request(kind, notify) {
      const current = mode
      const finish = () => {
        if (current === 'timeout' || current === 'error' || current === 'unavailable') return notify(current)
        if (current === 'closed') return notify('closed')
        if (kind === 'rewarded') {
          notify('reward')
          if (current === 'duplicate') notify('reward')
        }
        notify(kind === 'rewarded' ? 'closed' : 'shown')
        if (current === 'duplicate') {
          notify(kind === 'rewarded' ? 'reward' : 'shown')
          notify('closed')
          notify('error')
        }
      }
      if (current === 'success' || current === 'duplicate' || (current === 'closed' && kind === 'rewarded'))
        notify('open')
      if (delayMs > 0) setTimeout(finish, delayMs)
      else finish()
    },
  } satisfies AdDriver & { set(value: MockResult): void }
}

// Only the portal bootstrap may initialize a real SDK. No global lookup, script
// loading, second init or automatic fallback to another ad network here.
type Callback = () => void
type YaCallbacks = { onOpen: Callback; onClose: (wasShown?: boolean) => void; onError: Callback }
type Yandex = {
  adv?: {
    showRewardedVideo?(opts: { callbacks: YaCallbacks & { onRewarded: Callback } }): void | Promise<void>
    showFullscreenAdv?(opts: { callbacks: YaCallbacks }): void | Promise<void>
  }
}
export function yandexAds(sdk?: Yandex): AdDriver {
  return {
    name: 'yandex',
    available: (kind) =>
      typeof (kind === 'rewarded' ? sdk?.adv?.showRewardedVideo : sdk?.adv?.showFullscreenAdv) === 'function',
    request(kind, notify) {
      const adv = sdk?.adv
      const onOpen = () => notify('open')
      const onError = () => notify('error')
      if (kind === 'rewarded' && adv?.showRewardedVideo)
        return adv.showRewardedVideo({
          callbacks: {
            onOpen,
            onError,
            onRewarded: () => notify('reward'),
            onClose: () => notify('closed'),
          },
        })
      if (kind === 'midgame' && adv?.showFullscreenAdv)
        return adv.showFullscreenAdv({
          callbacks: {
            onOpen,
            onError,
            onClose: (shown) => notify(shown === true ? 'shown' : 'closed'),
          },
        })
      notify('unavailable')
    },
  }
}

type Crazy = {
  ad?: {
    requestAd(
      kind: AdKind,
      callbacks: {
        adStarted: Callback
        adFinished: Callback
        adError: (error?: { code?: string }) => void
      },
    ): void | Promise<void>
  }
}
export function crazyAds(sdk?: Crazy): AdDriver {
  const disabled = new Set<AdKind>()
  return {
    name: 'crazygames',
    available: (kind) => !disabled.has(kind) && typeof sdk?.ad?.requestAd === 'function',
    request(kind, notify) {
      if (disabled.has(kind) || !sdk?.ad?.requestAd) return notify('unavailable')
      let done = false
      return sdk.ad.requestAd(kind, {
        adStarted: () => {
          if (!done) notify('open')
        },
        adFinished: () => {
          if (done) return
          done = true
          if (kind === 'rewarded') notify('reward')
          notify(kind === 'rewarded' ? 'closed' : 'shown')
        },
        adError: (error) => {
          if (done) return
          done = true
          const code = error?.code
          if (code === 'adblock') {
            disabled.add('midgame')
            disabled.add('rewarded')
          }
          if (code === 'adsDisabled') disabled.add(kind)
          notify(
            code === 'adblock' || code === 'adsDisabled' || code === 'unfilled' || code === 'adCooldown'
              ? 'unavailable'
              : 'error',
          )
        },
      })
    },
  }
}
