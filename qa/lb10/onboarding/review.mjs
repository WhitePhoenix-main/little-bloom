// Run from the repository root. This captures the current UI, with no writes to the
// game profile outside Playwright's temporary browser contexts.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from '../../../tests/lb10-browser.mjs'
import { player } from '../../../tests/lb10-play.mjs'

const options = process.argv.slice(2)
const cases = ['live', 'third', 'five', 'ten', 'pairs', 'crowd', 'queues', 'targets']
for (const name of options) assert.ok(cases.includes(name), 'Unknown scenario ' + name)
await inBrowser(
  async ({ open, browser, folder }) => {
    const extra = '&clock=manual'
    const phone = [844, 390],
      tablet = [1024, 768]
    let evidence
    const save = async (name) => writeFile(folder + '/' + name + '.json', JSON.stringify(evidence, null, 2))
    const cap = async (g, name, ms = 120) => {
      await g.shot(name, ms)
      const entry = await g.top.evaluate((host) => {
        const box = (n) => {
          const v = n.getBoundingClientRect()
          return [v.x, v.y, v.width, v.height].map((x) => Math.round(x * 10) / 10)
        }
        const texts = {}
        for (const name of [
          '.prep-letter',
          '.prep-goal',
          '.prep-base',
          '.prep-prize',
          '.prep-part',
          '.sb-guide',
          '.sb-flash',
          '.sb-lesson',
          '.sb-total',
          '.sb-clock',
          '.sb-level',
          '.sb-customers',
          '.sb-visitor',
          '.sb-order',
          '.sb-parts b',
          '.sb-pager',
          '.sb-hint',
          '.sb-detail',
          '.sb-detail b',
          '.sb-stems',
          '.sb-materials',
          '.sb-amount',
          '.sb-heading',
          '.sb-price',
          '.mark',
          '.result-goals',
          '.pay-total',
          '.prize',
          '.new-seeds',
          'h1',
          'h2',
          'p',
          '.choices',
        ]) {
          const n = host.querySelector(name)
          if (!n || !n.clientWidth) continue
          texts[name] = [Math.round(parseFloat(getComputedStyle(n).fontSize) * 10) / 10, box(n), n.innerText]
        }
        const controls = [...host.querySelectorAll('button:enabled')]
          .filter((n) => n.getBoundingClientRect().width > 0)
          .map((n) => ({
            action: n.dataset.act,
            id: n.dataset.id,
            label: n.getAttribute('aria-label') || n.innerText,
            size: box(n),
          }))
        const r = window.bloom.p.run
        return {
          page: host.dataset.page,
          view: [innerWidth, innerHeight],
          text: host.innerText,
          texts,
          controls,
          shift: r
            ? {
                id: r.plan.id,
                elapsed: +r.elapsed.toFixed(2),
                required: r.plan.required,
                maxLost: r.maxLost,
                limit: r.limit,
                score: r.score,
                guests: r.guests.map((g) => g.orders.length),
              }
            : undefined,
        }
      })
      evidence.screens[name] = entry
      console.log(name, entry.page, entry.shift?.elapsed ?? '', entry.shift?.score?.served ?? '')
    }
    async function prepare(g, n) {
      if ((await g.top.getAttribute('data-page')) === 'world') await g.hit('prepare', n)
      await g.at('prepare')
    }
    async function start(g) {
      await g.hit('launch')
      await g.at('counter')
      await g.page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
    }

    async function measure(g, key) {
      evidence.measures ??= {}
      const m = await g.top.evaluate((host) => {
        const dig = (x) => Math.round(x * 10) / 10
        const get = (css, node = host) => [...node.querySelectorAll(css)]
        const box = (node) => {
          const r = node.getBoundingClientRect()
          return [r.width, r.height].map(dig)
        }
        const metrics = {}
        for (const css of [
          '.sb-ticket',
          '.sb-order',
          '.sb-patience',
          '.sb-parts b',
          '.sb-parts canvas',
          '.sb-order .bouquet',
          '.sb-pin canvas',
          '.sb-trim canvas',
          '.sb-pause',
          '.sb-bell',
          '.sb-pager button',
          '.sb-charm.sb-pick',
          '.sb-paper.sb-pick',
          '.sb-ribbon.sb-pick',
          '.sb-stem',
          '.sb-level',
          '.sb-clock',
          '.sb-total',
          '.sb-pager span',
          '.sb-tray',
        ]) {
          const nodes = get(css).filter((n) => n.getBoundingClientRect().width > 0)
          if (!nodes.length) continue
          const sizes = nodes.map(box),
            font = dig(parseFloat(getComputedStyle(nodes[0]).fontSize))
          metrics[css] = {
            count: nodes.length,
            min: [Math.min(...sizes.map((s) => s[0])), Math.min(...sizes.map((s) => s[1]))],
            max: [Math.max(...sizes.map((s) => s[0])), Math.max(...sizes.map((s) => s[1]))],
            font,
          }
        }
        const measureArt = (canvas, other) => {
          const w = canvas.width,
            h = canvas.height
          const r = canvas.getBoundingClientRect()
          const scale = Math.min(r.width / w, r.height / h)
          if (other && (other.width !== w || other.height !== h)) return
          const pixels = (c) => c.getContext('2d').getImageData(0, 0, w, h).data
          const a = pixels(canvas),
            b = other && pixels(other)
          let x1 = w,
            y1 = h,
            x2 = -1,
            y2 = -1,
            n = 0
          for (let p = 0; p < a.length; p += 4) {
            if (a[p + 3] < 128) continue
            if (
              b &&
              Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]) <= 120
            )
              continue
            const x = (p >> 2) % w,
              y = ((p >> 2) / w) | 0
            x1 = Math.min(x1, x)
            y1 = Math.min(y1, y)
            x2 = Math.max(x2, x)
            y2 = Math.max(y2, y)
            n++
          }
          return { css: [dig((x2 - x1 + 1) * scale), dig((y2 - y1 + 1) * scale)], area: dig(n * scale ** 2) }
        }
        const cards = get('.sb-order').map((node) => {
          const { x, y, width, height } = node.getBoundingClientRect()
          let hits = 0
          const samples = [0.08, 0.25, 0.5, 0.75, 0.92]
          for (const a of samples)
            for (const b of samples) {
              const under = document.elementFromPoint(x + width * a, y + height * b)
              if (node.contains(under)) hits++
            }
          const canvas = node.querySelector('canvas.bouquet')
          return {
            id: node.dataset.id,
            label: node.getAttribute('aria-label'),
            target: box(node),
            hits,
            art: measureArt(canvas),
          }
        })
        const diff = get('.sb-strip[data-size="2"]').map((node) => {
          const [a, b] = get('canvas.bouquet', node)
          return measureArt(a, b)
        })
        return { metrics, cards, diff }
      })
      evidence.measures[key] = m
      console.log(
        key,
        'hits',
        m.cards.map((c) => c.hits),
        'target',
        m.cards.map((c) => c.target),
        'art',
        m.cards.map((c) => c.art.css),
        'pair diffs',
        m.diff,
      )
      await g.audit(key, true)
      const { read } = player(g)
      const ready = await read()
      const opened = []
      for (const c of m.cards) {
        await g.hit('order', c.id)
        await g.at('ticket')
        assert.equal(await g.page.evaluate(() => String(window.bloom.top.id)), c.id)
        await g.audit(key + '-ticket-' + c.id, true)
        opened.push(c.id)
        if (c === m.cards.at(-1)) await cap(g, key + '-detail', 260)
        await g.hit('back')
        await g.at('counter')
      }
      assert.equal((await read()).elapsed, ready.elapsed)
      m.opened = opened
    }

    for (const name of options.length ? options : cases) {
      evidence = { browser: browser.version(), screens: {} }
      if (name === 'live') {
        const g = await open({ size: phone, lang: 'ru', reduced: false })
        const { page, hit, at, state } = g
        page.setDefaultTimeout(25000)
        await at('world')
        assert.equal(await page.evaluate(() => typeof window.stepBloom), 'undefined')
        await cap(g, '00-first-map', 500)
        const begun = Date.now()
        evidence.times = []
        for (const n of [1, 2, 3]) {
          await prepare(g, n)
          await cap(g, '0' + n + '-a-plan', 380)
          await start(g)
          await cap(g, '0' + n + '-b-counter', 490)
          let index = 0,
            guard = 0
          const { read } = player(g)
          while (++guard < 40) {
            await page.waitForFunction(() => {
              const r = window.bloom.p.run
              return !r || r.status !== 'playing' || r.guests.length > 0
            })
            const r = await read()
            if (!r || r.status !== 'playing') break
            const first = r.guests[0]
            const o = first.orders[0],
              b = o.bouquet
            if (n === 1 && index === 0) {
              await hit('order', o.id)
              await at('ticket')
              await cap(g, '01-c-ticket')
              await hit('back')
            }
            if (n === 2 && index === 0) {
              await hit('order', o.id)
              await at('ticket')
              await cap(g, '02-c-ticket')
              await hit('back')
            }
            if (n === 3 && index === 0) {
              await hit('pause')
              await at('pause')
              await cap(g, '03-c-pause')
              await hit('back')
            }
            if (n === 2 && index === 1) await cap(g, '02-f-red', 330)
            if (n === 3 && index === 5) await cap(g, '03-d-minimum', 290)
            for (const id of b.bySlot) {
              await page.waitForFunction(
                (id) => window.bloom.p.run.buckets.find((x) => x.id === id).stock > 0,
                id,
              )
              await page.waitForTimeout(300)
              await hit('stem', id)
            }
            if (n === 1 && index === 0) await cap(g, '01-d-paper', 400)
            await page.waitForTimeout(300)
            await hit('paper', b.paper)
            await page.waitForFunction(() => !window.bloom.p.run.tray.job)
            if (n === 1 && index === 0) await cap(g, '01-e-ribbon')
            if (n === 2 && index === 0) {
              await cap(g, '02-d-two-ribbons')
              await hit('ribbon', 'red')
              await cap(g, '02-e-wrong', 220)
            }
            await page.waitForTimeout(360)
            await hit('ribbon', b.ribbon)
            await page.waitForFunction(() => !window.bloom.p.run.tray.job)
            if (n === 1 && index === 0) await cap(g, '01-f-give')
            await page.waitForTimeout(305)
            await hit('guest', first.id)
            index++
            if (n === 1 && index === 1) await cap(g, '01-g-second', 390)
            if (n === 3 && index === 6) await cap(g, '03-e-goal', 530)
            if (index === 1) await save('live')
          }
          await at('result')
          await cap(g, '0' + n + '-z-result', 300)
          evidence.times.push({
            level: n,
            elapsed: (await state()).payout.elapsed,
            wall: (Date.now() - begun) / 1000,
          })
          console.log(
            'live level',
            n,
            (await state()).payout.elapsed,
            'game sec / total wall',
            (Date.now() - begun) / 1000,
          )
          await save('live')
          if (n !== 3) await hit('more')
        }
        await page.close()
      }
      if (name === 'third') {
        const g = await open({ size: phone, lang: 'ru', fixture: 'level-2', extra, reduced: false })
        await prepare(g, 3)
        await start(g)
        const { win } = player(g)
        await win({
          5: { afterGive: async () => await cap(g, '03-held-goal', 1050) },
          6: { afterGive: async () => await cap(g, '03-extra', 180) },
        })
        await save('third')
        await g.page.close()
      }
      if (name === 'five') {
        const g = await open({ size: phone, lang: 'ru', fixture: 'level-4', extra, reduced: false })
        const { page, at, state, hit, reload } = g
        const { tick, read, win, sell } = player(g)
        page.setDefaultTimeout(20000)
        await prepare(g, 5)
        await cap(g, '05-a-morning')
        await start(g)
        await tick(8.7)
        await cap(g, '05-b-counter', 520)
        await hit('pause')
        await cap(g, '05-c-pause')
        await hit('back')
        await win()
        await cap(g, '05-d-first-result')
        const paid = await state()
        await hit('more')
        await at('prepare')
        await cap(g, '05-e-evening')
        await start(g)
        const first = (await read()).guests[0].orders[0]
        await sell(first)
        await page.waitForTimeout(900)
        await tick(200)
        await at('failed')
        await cap(g, '05-f-failed')
        const failed = await state()
        assert.equal(paid.coins, failed.coins)
        assert.equal(paid.wins, failed.wins)
        await save('five')
        await reload()
        await at('failed')
        await cap(g, '05-g-reentry')
        await hit('retry')
        await at('prepare')
        await cap(g, '05-h-retry')
        await start(g)
        assert.equal((await state()).run.plan.id, 'L05-S2')
        await win()
        await cap(g, '05-i-second-result')
        await hit('more')
        await at('seeds')
        await cap(g, '05-j-gift')
        await hit('gift-later')
        await at('world')
        await reload()
        await at('world')
        await cap(g, '05-k-deferred', 600)
        await save('five')
        await hit('seeds')
        await hit('gift-now')
        await at('greenhouse')
        await cap(g, '05-l-plant')
        await hit('plant', 'daisy.yellow')
        await cap(g, '05-m-planted', 420)
        const serial = (await state()).garden.pots[0].serial
        await hit('home')
        await at('world')
        await cap(g, '05-n-growing', 350)
        await prepare(g, 6)
        await cap(g, '06-a-plan')
        await start(g)
        await win()
        await cap(g, '06-b-ready')
        await hit('ripe')
        await at('greenhouse')
        await cap(g, '06-c-harvest')
        await hit('harvest', serial)
        await at('crop')
        await cap(g, '06-d-crop')
        await hit('use-crop', 'daisy.yellow')
        await cap(g, '06-e-active', 310)
        await hit('home')
        await at('world')
        await cap(g, '06-f-map', 400)
        await hit('working', '0')
        await cap(g, '06-g-bed')
        await hit('varieties', '0')
        await cap(g, '06-h-colors')
        await save('five')
        await page.close()
      }
      if (name === 'ten') {
        const g = await open({ size: phone, lang: 'ru', fixture: 'level-9', extra, reduced: false })
        const { page, at, state, hit } = g
        const { tick, read, win } = player(g)
        page.setDefaultTimeout(18000)
        await at('world')
        await hit('seeds')
        await hit('gift-now')
        await at('greenhouse')
        await hit('plant', 'daisy.yellow')
        const serial = (await state()).garden.pots[0].serial
        await hit('home')
        await at('world')
        await prepare(g, 10)
        await cap(g, '10-a-morning')
        await start(g)
        await tick(6)
        await cap(g, '10-b-counter', 520)
        await hit('order', (await read()).guests[0].orders[0].id)
        await cap(g, '10-c-ticket')
        await hit('back')
        await win()
        await cap(g, '10-d-result')
        await hit('more')
        await at('prepare')
        await cap(g, '10-e-evening')
        await start(g)
        await cap(g, '10-f-charm', 460)
        await win()
        await cap(g, '10-g-finish')
        await save('ten')
        await hit('ripe')
        await hit('harvest', serial)
        await hit('use-crop', 'daisy.yellow')
        await hit('home')
        await at('world')
        await cap(g, '10-h-map', 360)
        await hit('garden')
        await at('garden')
        await cap(g, '10-i-garden')
        await hit('breeding')
        await cap(g, '10-j-breeding')
        await hit('pair-house')
        await cap(g, '10-k-house')
        await save('ten')
        const cost = (await state()).sun
        await hit('plant')
        assert.equal((await state()).sun, cost)
        await cap(g, '10-l-mixed', 360)
        await save('ten')
        await page.close()
      }
      if (name === 'pairs') {
        const g = await open({ size: phone, lang: 'ru', fixture: 'level-58', extra, reduced: false })
        const { page, at, hit } = g
        const { tick, read, win, choose } = player(g)
        page.setDefaultTimeout(18000)
        await prepare(g, 59)
        await cap(g, '59-a-plan')
        await start(g)
        await tick(18.5)
        const guests = (await read()).guests
        console.log(
          'arrivals',
          guests.map((g) => g.orders.length),
        )
        await cap(g, '59-b-mobile', 640)
        await measure(g, '59-b-mobile')
        await page.setViewportSize({ width: 1024, height: 768 })
        await cap(g, '59-c-tablet', 450)
        await measure(g, '59-c-tablet')
        await page.setViewportSize({ width: 844, height: 390 })
        await page.waitForTimeout(300)
        await save('pairs')
        const o = guests[0].orders[0]
        for (const id of o.bouquet.bySlot) await hit('stem', id)
        await choose('paper', o.bouquet.paper)
        await tick((await read()).tray.left + 0.01)
        await hit('order', o.id)
        await cap(g, '59-d-recheck', 170)
        await hit('hint')
        await cap(g, '59-e-hint', 190)
        await choose('ribbon', o.bouquet.ribbon)
        await tick((await read()).tray.left + 0.01)
        await choose('charm', o.bouquet.charm)
        await cap(g, '59-f-ready', 340)
        await hit('order', o.id)
        await cap(g, '59-g-delivery', 465)
        await save('pairs')
        await win()
        await cap(g, '59-h-result')
        await hit('more')
        await at('prepare')
        await cap(g, '59-i-evening')
        await start(g)
        await cap(g, '59-j-night', 410)
        await save('pairs')
        await page.close()
      }
      if (name === 'targets') {
        const g = await open({ size: phone, lang: 'ru', fixture: 'level-62', extra, reduced: false })
        const { page, at, top, hit } = g
        await prepare(g, 63)
        await start(g)
        await player(g).tick(3.4)
        evidence.targets = {}
        for (const [width, height] of [phone, tablet]) {
          await page.setViewportSize({ width, height })
          await page.waitForTimeout(540)
          for (const scen of ['order', 'ticket']) {
            if (scen === 'ticket') {
              await hit('order')
              await at('ticket')
              await page.waitForTimeout(500)
            }
            const m = await top.evaluate((host) =>
              [
                ...host.querySelectorAll(
                  '.sb-order,.sb-pager button,.sb-pause,.sb-browse,.sb-close,.sb-pick',
                ),
              ].map((n) => {
                const r = n.getBoundingClientRect()
                const action = n.dataset.act
                const id = n.dataset.id
                const x = r.left + r.width / 2,
                  y = r.top + r.height / 2
                function free(i, j) {
                  if (i < 0 || j < 0 || i >= innerWidth || j >= innerHeight) return 'edge'
                  const el = document.elementFromPoint(i, j)
                  if (n.contains(el)) return 'hit'
                  return el.closest('button')?.dataset.act || 'space'
                }
                function extent(dx, dy) {
                  let t = 0
                  while (t < 400 && free(x + t * dx, y + t * dy) === 'hit') t++
                  return t
                }
                const real = [extent(-1, 0) + extent(1, 0) - 1, extent(0, -1) + extent(0, 1) - 1]
                const conflict = (w) => {
                  const a = {}
                  for (let i = -w / 2; i < w / 2; i++)
                    for (let j = -w / 2; j < w / 2; j++) {
                      if (Math.hypot(i, j) > w / 2) continue
                      const f = free(x + i, y + j)
                      if (f === 'space' || f === 'hit') continue
                      a[f] = (a[f] || 0) + 1
                    }
                  return a
                }
                return { action, id, real, diam36: conflict(36), diam40: conflict(40) }
              }),
            )
            console.log(
              width,
              scen,
              m.filter((x) => ['prevMaterial', 'nextMaterial', 'browse', 'back', 'pause'].includes(x.action)),
            )
            evidence.targets[width + '-' + scen] = m
            if (scen === 'ticket') await hit('back')
          }
        }
        await save('targets')
        await page.setViewportSize({ width: phone[0], height: phone[1] })

        await page.waitForTimeout(650)
        await top.evaluate((host) => {
          window.touches = []
          host.addEventListener(
            'click',
            (e) => {
              const b = e.target.closest('button')
              window.touches.push([e.clientX, e.clientY, b?.dataset.act, b?.dataset.id])
            },
            true,
          )
        })
        const pos = await g.find('prevMaterial', 'charm').boundingBox()
        console.log(pos)
        const x = Math.round(pos.x + pos.width / 2)
        const y = Math.round(pos.y + pos.height)
        console.log(
          'near',
          await page.evaluate(
            ([x, y]) =>
              Array.from({ length: 11 }, (_, i) => [
                x,
                y - 4 + i,
                document.elementFromPoint(x, y - 4 + i)?.closest('button')?.dataset.act,
              ]),
            [x, y],
          ),
        )
        await page.touchscreen.tap(x, y - 3)
        await cap(g, '63-arrow-inside', 200)
        await page.touchscreen.tap(x, y + 2)
        await cap(g, '63-arrow-below', 200)
        evidence.touches = await page.evaluate(() => window.touches)
        evidence.rect = pos
        evidence.tray = (await player(g).read()).tray
        console.log(evidence.touches, evidence.tray)
        await save('edges')
        await page.close()
      }
      if (name === 'crowd') {
        for (const lang of ['ru', 'en']) {
          const g = await open({ size: phone, lang, fixture: 'level-62', extra, reduced: false })
          const { page } = g
          await prepare(g, 63)
          await start(g)
          await player(g).tick(3.4)
          assert.deepEqual(
            (await player(g).read()).guests.map((g) => g.orders.length),
            [2, 1, 3],
          )
          for (const [width, height] of [phone, tablet]) {
            await page.setViewportSize({ width, height })
            const key = '63-' + lang + '-' + width
            await cap(g, key, 560)
            await measure(g, key)
            await save('crowd')
          }
          await page.close()
        }
      }
      if (name === 'queues') {
        for (const lang of ['ru', 'en']) {
          const g = await open({ size: phone, lang, fixture: 'orders', extra, reduced: false })
          const { page, at } = g
          await at('counter')
          await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
          for (const [width, height] of [phone, tablet]) {
            await page.setViewportSize({ width, height })
            const key = 'queue-' + lang + '-' + width
            await cap(g, key, 560)
            await measure(g, key)
            await save('queues')
          }
          await page.close()
        }
      }
    }
  },
  { folder: 'onboarding' },
)
