import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'
// Real RAF, ordinary input, no variable delta, no injected game clock or stock.
// Fixed reading and pointing delays are a test profile, not a human playtest.
const samples = [
  [1, 0],
  [10, 620],
  [26, 620],
  [55, 620],
  [75, 620],
]
const rows = []
await inBrowser(
  async ({ open, folder }) => {
    for (const [level, delay] of samples) {
      const ctx = await open({
        size: [1440, 810],
        fixture: level > 1 ? 'level-' + (level - 1) : '',
        reduced: false,
      })
      const { page, at, state, hit, find, shot } = ctx
      assert.equal(await page.evaluate(() => typeof window.stepBloom), 'undefined')
      await at('world')
      await hit('prepare', level)
      await at('prepare')
      const begin = performance.now()
      await hit('launch')
      await at('counter')
      const p = (await state()).run
      const first = await page.evaluate(() => ({
        time: performance.now(),
        elapsed: window.bloom.p.run.elapsed,
        visible: document.visibilityState,
        focus: document.hasFocus(),
      }))
      assert.equal(first.visible, 'visible')
      assert.equal(first.focus, true)
      const delivered = []
      let actions = 0
      async function tap(act, id) {
        if (delay) await page.waitForTimeout(delay)
        await hit(act, id)
        actions++
      }
      async function material(group, value) {
        for (let i = 0; i < 5; i++) {
          if (await find(group, value).count()) {
            await tap(group, value)
            return
          }
          await tap('nextMaterial', group)
        }
        assert.fail('Missing ' + group + ' ' + value)
      }
      const run = () =>
        page.evaluate(() => {
          const r = window.bloom.p.run
          return r && { status: r.status, tray: r.tray, guests: r.guests, buckets: r.buckets, score: r.score }
        })
      async function waitForJob() {
        await page.waitForFunction(() => !window.bloom.p.run?.tray.job)
      }
      for (;;) {
        const r = await run()
        if (!r || r.status !== 'playing') break
        const guest = r.guests.find((g) => !g.special)
        assert.ok(guest && delivered.length <= 100)
        const order = guest.orders[0],
          b = order.bouquet
        if (delay) await page.waitForTimeout(delay)
        const required = [...b.bySlot]
        while (required.length) {
          const live = await run()
          const i = required.findIndex((id) => live.buckets.find((x) => x.id === id)?.stock > 0)
          if (i < 0) {
            await page.waitForFunction(
              (ids) => window.bloom.p.run?.buckets.some((c) => ids.includes(c.id) && c.stock > 0),
              required,
            )
            continue
          }
          await tap('stem', required.splice(i, 1)[0])
        }
        await material('paper', b.paper)
        await waitForJob()
        if (!(await run()).tray.ribbon) {
          await material('ribbon', b.ribbon)
          await waitForJob()
        }
        if (b.charm && (await run()).tray.charm !== b.charm) await material('charm', b.charm)
        if (!delivered.length) await shot('first-' + level)
        await tap('order', order.id)
        const after = await run()
        if (after) assert.equal(after.score.served, r.score.served + 1)
        delivered.push(order.id)
      }
      await at('result')
      const end = performance.now(),
        r = (await state()).payout
      assert.equal(r.level, level)
      assert.equal(r.served, p.plan.guests.flatMap((g) => g.orders).length)
      assert.ok(r.success)
      const wall = (end - begin) / 1000
      assert.ok(r.elapsed <= wall + 0.5)
      rows.push({
        level,
        delayMs: delay,
        served: r.served,
        actions,
        gameSec: Number(r.elapsed.toFixed(2)),
        wallSec: Number(wall.toFixed(2)),
        targetSec: p.plan.targetSeconds,
      })
      await writeFile(folder + '/live.json', JSON.stringify(rows, null, 2))
      console.log(rows.at(-1))
      await page.close()
    }
  },
  { folder: 'live' },
)
