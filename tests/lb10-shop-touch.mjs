// Measure actual hit targets including transparent button extents and their neighbours.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'

await inBrowser(
  async ({ open, folder, browser }) => {
    const extra = '&clock=manual'
    const sizes = [
      [568, 320],
      [640, 360],
      [667, 375],
      [844, 390],
      [1024, 768],
    ]
    const g = await open({ size: sizes[0], lang: 'ru', fixture: 'level-62', extra, reduced: false })
    const { page, at, top, find, hit, shot, audit } = g
    const { tick, read } = player(g)
    page.setDefaultTimeout(18000)
    await at('world')
    await hit('prepare', 63)
    await at('prepare')
    await hit('launch')
    await at('counter')
    await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
    await tick(3.4)
    const settle = () =>
      page.evaluate(async () => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const playing = document
          .getAnimations()
          .filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === 1)
        await Promise.all(playing.map((a) => a.finished.catch(() => {})))
      })
    await settle()
    const results = { browser: browser.version(), sizes: {} }
    const tapAt = async (action, id, dx = 0, dy = 0) => {
      const button = find(action, id).first()
      const box = await button.boundingBox()
      const x = Math.round(box.x + box.width / 2 + dx)
      const y = Math.round(box.y + box.height / 2 + dy)
      await page.touchscreen.tap(x, y)
    }
    const inspect = () =>
      top.evaluate((host) => {
        const controls = [...host.querySelectorAll('button:enabled')]
        return controls.map((n) => {
          const r = n.getBoundingClientRect()
          const x = r.left + r.width / 2,
            y = r.top + r.height / 2
          const hits = (i, j) => n.contains(document.elementFromPoint(i, j))
          const span = (dx, dy) => {
            let t = 0.5
            while (t < 300 && hits(x + t * dx, y + t * dy)) t++
            return t - 0.5
          }
          const axes = [span(-1, 0) + span(1, 0), span(0, -1) + span(0, 1)]
          const box = [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10)
          const center = hits(x, y)
          const label = n.dataset.act + '-' + n.dataset.id
          let misses = 0,
            under = 0
          if (n.matches('.sb-pager button,.sb-pause,.sb-browse,.sb-close,.sb-undo')) {
            for (let i = 0; i < 36; i++) {
              const a = (2 * Math.PI * i) / 36
              if (!hits(x + Math.cos(a) * 18, y + Math.sin(a) * 18)) misses++
            }
          }
          if (n.matches('.sb-pager [data-id="charm"]')) {
            for (let i = -22; i <= 22; i += 2)
              for (let j = 0; j <= 22; j += 2) {
                if (i * i + j * j > 22 * 22) continue
                if (document.elementFromPoint(x + i, y + j)?.closest('.sb-stem')) under++
              }
          }
          return { label, center, box, axes, misses, under }
        })
      })
    function check(items, key) {
      const problems = items.filter((c) => !c.center || c.misses || c.under)
      const small = items.filter((c) => c.axes.some((v) => v < 36))
      console.log(key, 'controls', items.length, 'misses', problems, 'small', small)
      assert.deepEqual(problems, [], key)
      assert.deepEqual(small, [], key + ' hit target below 36 CSS pixels')
    }
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await settle()
      const m = (results.sizes[width] = {})
      const key = 'touch-' + width
      m.counter = await inspect()
      await shot(key)
      await audit(key, true)
      check(m.counter, key)
      for (const kind of ['charm', 'paper', 'ribbon']) {
        const current = () => top.locator('[data-shelf="' + kind + '"] .sb-pager span').innerText()
        const initial = await current()
        await tapAt('prevMaterial', kind, 0, 17)
        assert.notEqual(await current(), initial)
        await settle()
        await tapAt('nextMaterial', kind, 0, 17)
        assert.equal(await current(), initial)
        await settle()
      }
      assert.deepEqual((await read()).tray.stems, [])
      if (width === 844 || width === 568) {
        const [x, y] = width === 844 ? [245, 308] : [154, 259]
        await page.touchscreen.tap(x, y)
        await settle()
        await shot(key + '-edge')
        assert.deepEqual((await read()).tray.stems, [])
        const previous = await top.locator('[data-shelf="charm"] .sb-pager span').innerText()
        if (previous !== '1/2') await hit('nextMaterial', 'charm')
        await settle()
      }
      await hit('order', 9)
      await at('ticket')
      await settle()
      const bounds = await page.evaluate(() => {
        const detail = document.querySelector('.sb-detail').getBoundingClientRect()
        const worktop = Math.min(
          ...[...document.querySelectorAll('.sb-tray,.sb-slot,.sb-pick')].map(
            (n) => n.getBoundingClientRect().top,
          ),
        )
        const exposed = [...document.querySelectorAll('.sb-ticket')].filter((n) => {
          if (getComputedStyle(n).visibility === 'hidden') return false
          const r = n.getBoundingClientRect()
          return (
            r.top < detail.top - 0.1 ||
            r.bottom > detail.bottom + 0.1 ||
            r.left < detail.left ||
            r.right > detail.right
          )
        }).length
        return { bottom: detail.bottom, worktop, exposed }
      })
      assert.equal(bounds.exposed, 0, 'No cut-off orders behind the ticket')
      assert.ok(bounds.bottom <= bounds.worktop + 0.1, 'Detail stays above all work surfaces')
      m.detail = bounds
      m.ticket = await inspect()
      await shot(key + '-detail')
      await audit(key + '-detail', true)
      check(m.ticket, key + '-detail')
      await tapAt('browse', 1, 0, 17)
      await settle()
      assert.equal(await page.evaluate(() => String(window.bloom.top.id)), '1')
      await tapAt('back', undefined, 0, 17)
      await at('counter')
      await settle()
      const reachable = (await inspect()).filter((v) => v.label.startsWith('order-') && v.center)
      assert.equal(reachable.length, 6, 'All six orders return after closing the detail')
      await hit('stem', 'peony.pink')
      await settle()
      assert.deepEqual((await read()).tray.stems, ['peony.pink'])
      m.undo = await inspect()
      await audit(key + '-undo', true)
      check(m.undo, key + '-undo')
      await tapAt('undo', undefined, 0, 17)
      await settle()
      assert.deepEqual((await read()).tray.stems, [])
      await writeFile(folder + '/targets.json', JSON.stringify(results, null, 2))
    }
    await page.close()
  },
  { folder: 'shop' },
)
