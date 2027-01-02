type VoidFn = () => void
type Ya = {
  environment: { i18n: { lang: string } }
  features: { LoadingAPI: { ready: VoidFn }; GameplayAPI?: { start: VoidFn; stop: VoidFn } }
  on: (event: string, handler: VoidFn) => void
  adv?: {
    showRewardedVideo: (opts: {
      callbacks: { onOpen: VoidFn; onRewarded: VoidFn; onClose: VoidFn; onError: VoidFn }
    }) => void
    showFullscreenAdv?: (opts: {
      callbacks: { onOpen: VoidFn; onClose: (wasShown?: boolean) => void; onError: VoidFn }
    }) => void
  }
}
type Prefs = { muteAudio?: boolean }
type Crazy = {
  init: () => Promise<void>
  game: {
    loadingStart: VoidFn
    loadingStop: VoidFn
    gameplayStart: VoidFn
    gameplayStop: VoidFn
    settings?: Prefs
    addSettingsChangeListener?: (fn: (prefs: Prefs) => void) => void
  }
  ad?: {
    requestAd: (
      kind: 'rewarded' | 'midgame',
      callbacks: { adStarted: VoidFn; adFinished: VoidFn; adError: (error?: { code?: string }) => void },
    ) => void
  }
}
type Poki = {
  init: () => Promise<void>
  gameLoadingFinished: VoidFn
  gameplayStart: VoidFn
  gameplayStop: VoidFn
  rewardedBreak?: (onStart: VoidFn) => Promise<boolean>
}
declare global {
  interface Window {
    YaGames?: { init: () => Promise<Ya> }
    CrazyGames?: { SDK: Crazy }
    PokiSDK?: Poki
  }
}

// No SDK or external scripts in the regular and portable editions. An ad blocker
// or a failed initialization must still leave both shops playable.
export function platform({ legacyAds = true } = {}) {
  const target = document.documentElement.dataset.portal
  let ya: Ya | undefined, crazy: Crazy | undefined, poki: Poki | undefined
  let playing = false,
    blocked = false,
    ready = false,
    interacted = false,
    muted = false,
    watching = false,
    unavailable = false
  let sync: VoidFn = () => {}
  const safely = (fn: VoidFn) => {
    try {
      void Promise.resolve(fn()).catch(() => {})
    } catch {
      /* SDK unavailable */
    }
  }
  function setPause(value: boolean) {
    blocked = value
    sync()
  }
  function settings(p: Prefs) {
    muted = p.muteAudio === true
    sync()
  }
  let cancelLoad: VoidFn | undefined
  async function connect() {
    if (target !== 'yandex' && target !== 'poki' && target !== 'crazygames' && target !== 'crazygames-basic')
      return
    const available =
      target === 'yandex' ? window.YaGames : target === 'poki' ? window.PokiSDK : window.CrazyGames?.SDK
    if (!available) {
      const sdk = document.getElementById('portal-sdk')
      if (!sdk) return
      // A late script must not start a new SDK session after local play has begun.
      const loaded = await new Promise<boolean>((resolve) => {
        const finish = (ok: boolean) => {
          sdk.removeEventListener('load', success)
          sdk.removeEventListener('error', failure)
          cancelLoad = undefined
          resolve(ok)
        }
        const success = () => finish(true)
        const failure = () => finish(false)
        cancelLoad = failure
        sdk.addEventListener('load', success)
        sdk.addEventListener('error', failure)
      })
      if (!loaded) return
    }
    if (target === 'yandex') return { ya: await window.YaGames!.init() }
    if (target === 'poki') {
      const poki = window.PokiSDK!
      await poki.init()
      return { poki }
    }
    const crazy = window.CrazyGames!.SDK
    await crazy.init()
    return { crazy }
  }
  async function start() {
    if (!target) return
    let timeout = 0
    try {
      const data = await Promise.race([
        connect(),
        new Promise<undefined>((resolve) => {
          timeout = window.setTimeout(() => {
            cancelLoad?.()
            resolve(undefined)
          }, 6000)
        }),
      ])
      if (!data) return
      ;({ ya, crazy, poki } = data)
      if (ya) {
        ya.on('game_api_pause', () => setPause(true))
        ya.on('game_api_resume', () => setPause(false))
      }
      if (crazy) {
        safely(() => crazy!.game.loadingStart())
        settings(crazy.game.settings ?? {})
        crazy.game.addSettingsChangeListener?.(settings)
      }
    } catch {
      /* Keep the local game available. */
    } finally {
      cancelLoad?.()
      clearTimeout(timeout)
    }
  }
  function gameplay(active: boolean) {
    const value = ready && !blocked && !watching && active && (!poki || interacted)
    if (playing === value) return
    playing = value
    const event = playing ? 'gameplayStart' : 'gameplayStop'
    safely(() => ya?.features.GameplayAPI?.[playing ? 'start' : 'stop']())
    safely(() => crazy?.game[event]())
    safely(() => poki?.[event]())
  }
  const enabled = () =>
    legacyAds &&
    !unavailable &&
    !watching &&
    !blocked &&
    !!(ya?.adv?.showRewardedVideo || poki?.rewardedBreak || (target === 'crazygames' && crazy?.ad?.requestAd))
  function watch(grant: VoidFn): Promise<boolean> {
    if (!enabled()) return Promise.resolve(false)
    watching = true
    sync()
    return new Promise<boolean>((resolve) => {
      let done = false,
        credited = false
      // Only a request that never opened can time out. Once visible, the SDK
      // owns the overlay and only its terminal signal may release the game.
      const timeout = window.setTimeout(() => finish(false), 20000)
      function opened() {
        clearTimeout(timeout)
      }
      function credit() {
        if (done || credited) return
        credited = true
        grant()
      }
      function finish(success: boolean) {
        if (done) return
        clearTimeout(timeout)
        if (success) credit()
        done = true
        watching = false
        sync()
        resolve(credited)
      }
      const fail = () => finish(false)
      try {
        if (ya?.adv)
          ya.adv.showRewardedVideo({
            callbacks: { onOpen: opened, onRewarded: credit, onClose: fail, onError: fail },
          })
        else if (poki?.rewardedBreak) poki.rewardedBreak(opened).then((ok) => finish(ok === true), fail)
        else if (crazy?.ad)
          crazy.ad.requestAd('rewarded', {
            adStarted: opened,
            adFinished: () => finish(true),
            adError: (e) => {
              if (e?.code === 'adsDisabled') unavailable = true
              fail()
            },
          })
        else fail()
      } catch {
        fail()
      }
    })
  }
  return {
    initialized: start(),
    // Both providers share the game bootstrap. A basic launch, failed init
    // or an unrelated portal cannot supply a video provider.
    adProvider<T>(providers: { yandex: (sdk: Ya) => T; crazygames: (sdk: Crazy) => T }): T | undefined {
      if (target === 'yandex' && ya) return providers.yandex(ya)
      if (target === 'crazygames' && crazy) return providers.crazygames(crazy)
    },
    language: () => ya?.environment?.i18n?.lang ?? (target ? navigator.language : 'ru'),
    ready(onChange: VoidFn) {
      sync = onChange
      safely(() => ya?.features.LoadingAPI.ready())
      safely(() => crazy?.game.loadingStop())
      safely(() => poki?.gameLoadingFinished())
      ready = true
      sync()
    },
    input() {
      if (!interacted) {
        interacted = true
        sync()
      }
    },
    muted: () => muted,
    paused: () => blocked || watching,
    gameplay,
    enabled,
    watch,
  }
}
