// Isolated P8 experiment. No changes to the game or stored accounts.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from '../../../tests/lb10-browser.mjs'
import { player } from '../../../tests/lb10-play.mjs'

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
    const source = process.argv.includes('--source')
    const label = source ? 'actual' : 'prototype'
    const results = { browser: browser.version(), sizes: {} }
    const tapAt = async (action, id, dx = 0, dy = 0) => {
      const button = find(action, id).first()
      const box = await button.boundingBox()
      const x = Math.round(box.x + box.width / 2 + dx)
      const y = Math.round(box.y + box.height / 2 + dy)
      await page.touchscreen.tap(x, y)
    }
    const vertical =
      "\n@media (max-width:780px) {\n .sb-shelf:not([data-shelf='charm']) .sb-pager {\n   grid-template-columns: 1fr;\n   grid-template-rows: 28px 1fr 28px;\n   top:43.9% !important;\n   width:30px !important;\n   height:82px !important;\n   min-width:0;\n }\n}\n"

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
    }
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await settle()
      const m = (results.sizes[width] = {})
      let style
      if (!source) {
        m.before = await inspect()
        await shot('touch-before-' + width)
        style = await page.addStyleTag({ path: folder + '/touch.css' })
        await settle()
      }
      const key = 'touch-' + label + '-' + width
      m.after = await inspect()
      await shot(key)
      await audit(key, true)
      check(m.after, key)
      if (!source && width === 568) {
        const aside = await page.addStyleTag({ content: vertical })
        await shot('touch-vertical-' + width, 250)
        await aside.evaluate((n) => n.remove())
        await settle()
      }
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
      await hit('stem', 'peony.pink')
      await settle()
      assert.deepEqual((await read()).tray.stems, ['peony.pink'])
      m.undo = await inspect()
      await audit(key + '-undo', true)
      check(m.undo, key + '-undo')
      await hit('undo')
      await settle()
      assert.deepEqual((await read()).tray.stems, [])
      if (style) await style.evaluate((n) => n.remove())
      await writeFile(folder + '/touch-' + label + '.json', JSON.stringify(results, null, 2))
    }
    await page.close()
  },
  { folder: 'onboarding' },
)
