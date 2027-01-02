import test from 'node:test'
import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import { readFileSync, readdirSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { bloomSlots, bloomVersion, encodeBloom, slots } from '../src/journal'
import { saveBouquet } from '../src/lb10/bouquet'
import { createRun } from '../src/lb10/counter'
import { counterFixture, studioFixture } from '../src/lb10/fixtures'
import { pavilionStock, renamePavilion } from '../src/lb10/pavilion'
import { shopTill } from '../src/lb10/shopSales'
import { importProfile, openBloom } from '../src/lb10/storage'
import type { UI } from '../src/lb10/ui'
import { platform } from '../src/platform'

const sources = {
  yandex: '/sdk.js',
  crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  'crazygames-basic': 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
}
type Target = keyof typeof sources
const targets = Object.keys(sources) as Target[]
const cases = ['present', 'load', 'error', 'timeout', 'reject', 'init-timeout', 'empty'] as const
const nextTask = () => new Promise<void>((resolve) => setImmediate(resolve))

for (const portal of targets)
  for (const mode of cases)
    test(`P8 · ${portal} SDK startup · ${mode}`, async () => {
      const script = new EventTarget()
      const events: string[] = []
      const handlers: Record<string, (prefs?: { muteAudio: boolean }) => void> = {}
      const on = (name: string, fn: () => void) => {
        assert.equal(handlers[name], undefined)
        handlers[name] = fn
      }
      const log = (label: string) => () => {
        events.push(label)
      }
      let expire: (() => void) | undefined
      let complete: (() => void) | undefined
      const wait = new Promise<void>((resolve) => {
        complete = resolve
      })
      const sdk = {
        async init() {
          events.push('init')
          if (mode === 'reject') throw Error('offline')
          if (mode === 'init-timeout') await wait
          return {
            on,
            environment: { i18n: { lang: 'en' } },
            features: {
              LoadingAPI: { ready: log('ready') },
              GameplayAPI: { start: log('start'), stop: log('stop') },
            },
          }
        },
        game: {
          loadingStart: log('loading'),
          loadingStop: log('ready'),
          gameplayStart: log('start'),
          gameplayStop: log('stop'),
          settings: { muteAudio: true },
          addSettingsChangeListener: (fn: () => void) => on('settings', fn),
        },
        gameLoadingFinished: log('ready'),
        gameplayStart: log('start'),
        gameplayStop: log('stop'),
      }
      const win = {
        setTimeout(fn: () => void, ms: number) {
          assert.equal(ms, 6000)
          expire = fn
          return 0
        },
      }
      function publish() {
        Object.assign(
          win,
          portal === 'yandex'
            ? { YaGames: sdk }
            : portal === 'poki'
              ? { PokiSDK: sdk }
              : { CrazyGames: { SDK: sdk } },
        )
      }
      const listeners = () => ['load', 'error'].map((type) => getEventListeners(script, type).length)
      if (mode === 'present') publish()
      else Object.assign(win, portal === 'poki' ? { YaGames: {} } : { PokiSDK: {} })
      const doc = { documentElement: { dataset: { portal } }, getElementById: () => script }
      Object.assign(globalThis, { window: win, document: doc })
      try {
        const host = platform({ legacyAds: false })
        assert.deepEqual(listeners(), mode === 'present' ? [0, 0] : [1, 1])
        if (mode === 'timeout') expire!()
        else if (mode === 'error') script.dispatchEvent(new Event('error'))
        else if (mode !== 'present') {
          if (mode !== 'empty') publish()
          script.dispatchEvent(new Event('load'))
          if (mode === 'init-timeout') {
            await nextTask()
            assert.deepEqual(events, ['init'])
            expire!()
          }
        }
        await host.initialized
        assert.deepEqual(listeners(), [0, 0])
        // A late script or a late promise must neither start a second SDK session
        // nor attach a pause, audio or advertisement provider to the local game.
        publish()
        script.dispatchEvent(new Event('load'))
        script.dispatchEvent(new Event('error'))
        complete!()
        await nextTask()
        const ok = mode === 'present' || mode === 'load'
        const crazy = portal.startsWith('crazy')
        const expected = ok || mode === 'reject' || mode === 'init-timeout' ? ['init'] : []
        if (ok && crazy) expected.push('loading')
        assert.deepEqual(events, expected)
        assert.deepEqual(
          Object.keys(handlers),
          !ok || portal === 'poki' ? [] : crazy ? ['settings'] : ['game_api_pause', 'game_api_resume'],
        )
        assert.equal(
          host.adProvider({ yandex: () => 'yandex', crazygames: () => 'crazygames' }),
          ok && (portal === 'yandex' || portal === 'crazygames') ? portal : undefined,
        )
        assert.equal(host.enabled(), false)
        assert.equal(host.muted(), ok && crazy)
        assert.equal(host.paused(), false)
        host.gameplay(true)
        assert.deepEqual(events, expected)
        host.ready(() => host.gameplay(true))
        if (ok) expected.push('ready', ...(portal === 'poki' ? [] : ['start']))
        assert.deepEqual(events, expected)
        host.input()
        host.input()
        host.gameplay(true)
        if (ok && portal === 'poki') expected.push('start')
        if (ok && portal === 'yandex') {
          assert.equal(host.language(), 'en')
          handlers.game_api_pause()
          handlers.game_api_pause()
          assert.equal(host.paused(), true)
          handlers.game_api_resume()
          handlers.game_api_resume()
          assert.equal(host.paused(), false)
          expected.push('stop', 'start')
        }
        if (ok && crazy) {
          handlers.settings({ muteAudio: false })
          assert.equal(host.muted(), false)
        }
        host.gameplay(false)
        host.gameplay(false)
        if (ok) expected.push('stop')
        assert.deepEqual(events, expected)
      } finally {
        Reflect.deleteProperty(globalThis, 'window')
        Reflect.deleteProperty(globalThis, 'document')
      }
    })

test('P8 · recipe and shop names survive a file transfer as text in every name-bearing counter and shop control', async () => {
  // Rendering these templates needs no DOM. Only stylesheets require Vite.
  const hooks = registerHooks({
    load(url, context, next) {
      if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true }
      return next(url, context)
    },
  })
  try {
    const { installStudio } = await import('../src/lb10/studio')
    const { priceTag } = await import('../src/lb10/pricingView')
    const { installPavilion } = await import('../src/lb10/pavilionView')
    const { installStock } = await import('../src/lb10/stockView')
    const { installDecor } = await import('../src/lb10/pavilionDecor')
    const { installFree } = await import('../src/lb10/freeView')
    const { details, makeShelves, listOfCards } = await import('../src/lb10/shopView')
    const name = `<b>A & "B"'</b>`
    const escaped = '&lt;b&gt;A &amp; &quot;B&quot;&#39;&lt;/b&gt;'
    const source = studioFixture()
    source.display.draft!.value.name = name
    assert.equal(saveBouquet(source.display, source.garden.known), 'saved')
    assert.ok(renamePavilion(source, name))
    const { bouquet } = source.display.entries[0]
    source.display.draft = { value: structuredClone(bouquet), from: 'display', selected: 0 }
    const p = importProfile(encodeBloom(source))
    const recipe = p.display.entries[0].bouquet
    assert.deepEqual([p.pavilion.name, recipe.name, p.display.draft!.value.name], [name, name, name])
    const ui = { p, actions: {}, views: {}, stack: [] } as unknown as UI
    installStudio(ui)
    installPavilion(ui)
    installStock(ui)
    installDecor(ui)
    installFree(ui, () => false)
    const html = (page: string, id = '', pick = '') => ui.views[page].html({ page, id, pick, scroll: {} })
    const run = createRun(counterFixture(p, recipe))
    const guest = run.guests[0]
    // Both price buttons expose a tooltip and an accessible name. Check
    // those two separately from the editor's input and preview.
    const editor = html('editor')
    const price = /<button [^>]*data-act="pricing"[^>]*>/
    for (const text of [editor, priceTag(recipe)]) {
      const button = text.match(price)?.[0]
      assert.ok(button)
      assert.ok(button.match(/aria-label="([^"]+)"/)?.[1].endsWith(' · ' + escaped))
      assert.ok(button.match(/title="([^"]+)"/)?.[1].endsWith(' · ' + escaped))
      assert.equal(button.split(escaped).length - 1, 2)
    }
    const cards: [string, number][] = [
      [editor.replace(price, ''), 2],
      [html('pavilion'), 1],
      [html('stock', recipe.id, pavilionStock(p).join('|')), 1],
      [html('rename-shop', '', p.pavilion.name), 1],
      [html('shop-decor', '', 'all'), 3],
      [html('free', 'own', '1'), 1],
      [listOfCards(guest), 2],
      [details(run, makeShelves(run, p), guest.orders[0].id, shopTill(run, p)), 1],
    ]
    for (const [text, copies] of cards) {
      assert.ok(!text.includes('<b>A &'))
      assert.equal(text.split(escaped).length - 1, copies)
    }
  } finally {
    hooks.deregister()
  }
})

test('P8 · concurrent first migration, separate-origin file copy and partial removal retain a recoverable branch', () => {
  for (const name of ['shops58-v16', 'pilot50-part3']) {
    const legacy = readFileSync('tests/fixtures/lb10/legacy-' + name + '.json', 'utf8').trim()
    const source = name.startsWith('pilot')
      ? 'little-bloom:campaign5:' + (JSON.parse(legacy).seq % 2)
      : slots[0]
    const records = new Map([[source, legacy]])
    const storage = {
      getItem: (key: string) => records.get(key) ?? null,
      setItem: (key: string, text: string) => {
        records.set(key, text)
      },
    }
    const first = openBloom(storage)
    const second = openBloom(storage)
    assert.ok(first.migrated && second.migrated)
    assert.ok(first.journal.save(first.profile))
    first.profile.coins--
    assert.ok(first.journal.save(first.profile))
    const committed = new Map(records)
    assert.equal(second.journal.save(second.profile, true), false)
    assert.equal(second.journal.status, 'conflict')
    assert.equal(second.journal.useTemporaryProfile(true), false)
    assert.deepEqual(records, committed)
    assert.equal(openBloom(storage).profile.coins, first.profile.coins)
    const copy = importProfile(encodeBloom(second.profile))
    const remote = new Map<string, string>()
    const destination = {
      getItem: (key: string) => remote.get(key) ?? null,
      setItem: (key: string, text: string) => {
        remote.set(key, text)
      },
    }
    assert.ok(openBloom(destination).journal.save(copy))
    assert.deepEqual(openBloom(destination).profile, second.profile)
    assert.equal(records.get(source), legacy)
    assert.deepEqual(records, committed)
    const reader = openBloom(storage)
    records.delete(bloomSlots[0])
    assert.equal(reader.journal.save(copy), false)
    assert.equal(reader.journal.status, 'conflict')
    assert.equal(openBloom(storage).profile.coins, first.profile.coins)
    records.set(bloomSlots[0], JSON.stringify({ version: bloomVersion + 1 }))
    const guarded = openBloom(storage)
    assert.equal(guarded.journal.status, 'newer')
    assert.equal(guarded.journal.save(copy, true), false)
    assert.equal(guarded.profile.coins, first.profile.coins)
    assert.equal(guarded.migrated, false)
    assert.equal(records.get(source), legacy)
  }
})

// The source-only suite also runs before Vite has built anything.
// Opt in to the byte-level package check with LB_BUILD=dist or a complete copy.
const release = process.env.LB_BUILD
if (release)
  test('P8 · packaged web, portable and four portal payloads share only the intended release resources', () => {
    const read = (file: string) => readFileSync(join(release, file), 'utf8')
    const web = read('index.html')
    const portable = read('Little-Bloom.html')
    const notice = read('NOTICE.txt')
    assert.ok(notice.length > 0 && portable.includes(notice.replaceAll('--', '—')))
    const files = readdirSync(join(release, 'assets'))
    const js = files.filter((file) => file.endsWith('.js'))
    assert.ok(js.length && !files.some((file) => file.endsWith('.map')))
    const urls = (html: string) => [...html.matchAll(/\b(?:src|srcset|href)="([^"#]+)"/g)].map((m) => m[1])
    const links = urls(web)
    assert.ok(links.some((link) => link.endsWith('.js')) && links.some((link) => link.endsWith('.css')))
    for (const link of links)
      assert.ok(
        link.startsWith('data:image/') ||
          (link.startsWith('./assets/') && files.includes(link.slice('./assets/'.length))),
        link.slice(0, 100),
      )
    const shell = portable.replace(/<script type="module">[\s\S]*?<\/script>/g, '')
    assert.ok(shell.length < portable.length && urls(shell).every((link) => link.startsWith('data:')))
    const css = [...shell.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('')
    // Quoted SVG data URIs may themselves contain url(%23gradient) references.
    const literals = css.replace(/\\["']/g, '_')
    const resources = [...literals.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/g)].map(
      (m) => m[1] ?? m[2] ?? m[3],
    )
    assert.ok(resources.length)
    for (const link of resources) assert.ok(link.startsWith('data:'), link.slice(0, 100))
    for (const text of [web, portable, ...js.map((file) => read('assets/' + file))]) {
      for (const token of [
        'window.qa',
        'window.bloom',
        'stepBloom',
        'mockBloom',
        'previewShift',
        'studio-sale',
        'sessionStorage',
        'sourceMappingURL',
        'classic.html',
        '@vite/client',
        'import.meta.env.DEV',
        'id="portal-sdk"',
        'data-portal="',
        'https://sdk.crazygames.com/',
        'https://game-cdn.poki.com/',
      ]) {
        assert.ok(!text.includes(token), 'Unexpected release marker ' + token)
      }
    }
    for (const target of targets) {
      const files = unzipSync(readFileSync(join(release, 'Little-Bloom-' + target + '.zip')))
      assert.deepEqual(Object.keys(files), ['index.html'])
      const html = Buffer.from(files['index.html']).toString('utf8')
      const tag = '<script async id="portal-sdk" src="' + sources[target] + '"></script>'
      const marker = ' data-portal="' + target + '"'
      assert.ok(html.includes(tag) && html.includes(marker), target)
      assert.ok(html.replace(tag, '').replace(marker, '') === portable, 'Unexpected differences in ' + target)
    }
  })
