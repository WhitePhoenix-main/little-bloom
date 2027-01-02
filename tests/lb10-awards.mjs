import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import assert from 'node:assert/strict'
async function twoParts(open) {
  const ctx = await open({ size: [844, 390], fixture: 'level-9', extra: '&ads=duplicate&clock=manual' })
  const { page, hit, find, state, audit, shot, reload, at } = ctx
  const user = player(ctx)
  await hit('prepare', 10)
  for (let i = 0; i < 3; i++) {
    await hit('launch')
    await user.win()
    if ((await state()).cleared === 10) break
    assert.equal(await find('ad-double').count(), 0)
    await hit('more')
  }
  await audit('level 10 first reward', true)
  await shot('first-level-10')
  const before = await state()
  await hit('ad-double')
  await page.waitForFunction(() => window.bloom.p.payout?.doubled && !window.bloom.busy)
  await reload()
  await at('result')
  await audit('level 10 saved reward', true)
  const after = await state()
  assert.equal(after.coins - before.coins, after.payout.doubled)
  assert.equal(await find('ad-double').count(), 0)
  console.log('actual delta', after.coins - before.coins, after.payout.doubled, after.ads.used)
  await shot('level-10-doubled')
  await page.close()
}

async function rotateAfterPlay(open) {
  const size = [844, 390]
  const ctx = await open({ size, fixture: 'level-5', extra: '&ads=success&clock=manual' })
  const { page, hit, at, state, shot } = ctx
  await hit('prepare', 6)
  await hit('launch')
  await player(ctx).win()
  // Start just past the cooldown without keeping Chrome open another ten minutes.
  await page.evaluate(async () => {
    const { config } = await import('/src/lb10/catalog.ts')
    window.bloom.p.ads.active = config.ads.firstSeconds
    window.bloom.save()
  })
  await hit('more')
  await page.locator('#ad-break').waitFor({ state: 'visible' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => document.querySelector('#rotate').open && !window.bloom.busy)
  const wait = await state()
  assert.equal(wait.ads.breaks, 1)
  assert.ok(wait.payout)
  await shot('portrait-after-video')
  await page.setViewportSize({ width: size[0], height: size[1] })
  await at('prepare')
  assert.equal((await state()).payout, undefined)
  await shot('resumed-after-video')
  await page.close()
  console.log('Orientation pause preserved the active receipt and resumed to the next level')
}

await inBrowser(
  async ({ open }) => {
    await twoParts(open)
    await rotateAfterPlay(open)
    for (const size of [
      [844, 390],
      [1024, 768],
      [1440, 810],
      [1920, 1080],
    ]) {
      const c = await open({
        size,
        lang: size[0] === 1024 || size[0] === 1920 ? 'en' : 'ru',
        fixture: 'studio',
        extra: '&ads=duplicate&clock=manual',
      })
      const { page, hit, find, state, audit, shot, reload, at } = c
      await hit('flowers', 'daisy.white')
      await hit('color', 'daisy.coral')
      await hit('to-house')
      await hit('plant')
      await audit('Paid or test', true)
      await shot('accelerate-' + size[0])
      const before = await state()
      await hit('quicken', 1)
      await hit('quicken', 0)
      assert.equal(await find('quicken').count(), 1)
      await audit('One left', true)
      await shot('last-shift-' + size[0])
      await hit('ad-greenhouse')
      await page.waitForFunction(() => window.bloom.p.garden.pots[0]?.left === 0 && !window.bloom.busy)
      await reload()
      await at('greenhouse')
      assert.equal((await state()).sun, before.sun - 3)
      assert.equal((await state()).garden.pots[0].left, 0)
      console.log('5→2→1→0', size)
      await page.close()
    }
  },
  { folder: 'verify' },
)
