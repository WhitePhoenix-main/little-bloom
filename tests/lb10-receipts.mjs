import assert from 'node:assert/strict'
import { tsImport } from 'tsx/esm/api'
import { inBrowser } from './lb10-browser.mjs'
import data from '../BALANCE.json' with { type: 'json' }

// Collect real model payouts (no handmade receipts). Render each through the
// normal journal in separate browser contexts with both languages.
const use = (name) => tsImport('../src/lb10/' + name + '.ts', import.meta.url)
const { fresh, restoreBloom } = await use('profile')
const { plant, harvest } = await use('garden')
const { startShift, finishShift } = await use('session')
const { friendBonuses } = await use('friends')
const { planFor } = await use('plan')
const { serve, purchase } = await tsImport('./lb10-pace.ts', import.meta.url)
const { encodeBloom, bloomSlots } = await tsImport('../src/journal.ts', import.meta.url)
const paid = []
let p = fresh()
const queue = ['daisy.yellow', 'tulip.pink', 'daisy.red', 'tulip.white', 'daisy.pink', 'lavender.pink']
for (const row of data.bloom.campaign) {
  for (const [part, shift] of row.shifts.entries()) {
    if (queue.length && plant(p, queue[0]) === 'planted') queue.shift()
    assert.ok(startShift(p, planFor(p, row.level, part, friendBonuses(p))))
    serve(p.run, 0.75)
    const result = finishShift(p)
    assert.ok(result)
    if (
      result.albumChoices ||
      result.milestones ||
      result.rewards.some((x) => x.kind === 'album') ||
      (row.level === 10 && result.firstLevel)
    ) {
      paid.push({ id: shift.id, record: encodeBloom(p), result })
    }
    for (const pot of p.garden.pots.slice()) if (!pot.left) assert.equal(harvest(p, pot.serial), pot.id)
    purchase(p, row.chapter - 1, 'all')
    p = restoreBloom(structuredClone(p))
  }
}
assert.ok(['L25-S3', 'L50-S3', 'L55-S3'].every((id) => paid.some((x) => x.id === id)))
await inBrowser(
  async (api) => {
    for (const lang of ['ru', 'en']) {
      for (const { id, record, result } of paid) {
        const size = [844, 390]
        const c = await api.open({
          lang,
          size,
          extra: '&clock=manual',
          before: (page) =>
            page.addInitScript(
              ([key, value]) => {
                if (!localStorage.getItem(key)) localStorage.setItem(key, value)
              },
              [bloomSlots[0], record],
            ),
        })
        await c.at('result')
        const row = await c.top.innerText()
        assert.deepEqual((await c.state()).payout, result)
        if (result.level === 25) {
          assert.match(row, lang === 'ru' ? /Альбом\s*3/ : /Album\s*3/)
          assert.equal(result.sun, 18)
        }
        if (result.level === 10) assert.match(row, lang === 'ru' ? /Селекция/ : /Breeding/)
        if (result.level === 50) assert.match(row, lang === 'ru' ? /Сердца ×6/ : /Hearts ×6/)
        if (result.level === 55)
          assert.match(row, lang === 'ru' ? /усилитель на выбор ×1/ : /choose a booster ×1/)
        for (const [width, height] of [
          [844, 390],
          [1024, 768],
          [568, 320],
        ]) {
          if (width !== 844) await c.page.setViewportSize({ width, height })
          const name = `${id}-${lang}-${width}`
          await c.shot(name, 240)
          await c.audit(name, true)
          const dims = await c.top
            .locator('.panel-body')
            .evaluate((el) => [el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth])
          assert.ok(
            dims.every((n) => n < 2),
            name + ' extra scroll ' + JSON.stringify(dims),
          )
        }
        console.log('verified', id, lang)
        await c.page.close()
      }
    }
  },
  { folder: 'receipts' },
)
