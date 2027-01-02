import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
const act = (page, action, id = '') => page.evaluate(([a, id]) => window.bloom.act(a, id), [action, id])
const extra = '&clock=manual'
async function check(s, name) {
  await s.audit(name, true)
  const issues = await s.top.evaluate((host) => {
    const warnings = []
    for (const node of host.querySelectorAll(
      '.boost-grid,.boost-head,.boost-bar,.boost-card,.boost-actions,.boost-tabs,.boost-foot,.prep-details',
    )) {
      if (node.scrollWidth > node.clientWidth + 2 || node.scrollHeight > node.clientHeight + 2)
        warnings.push([
          node.className,
          node.textContent.trim(),
          node.scrollWidth,
          node.clientWidth,
          node.scrollHeight,
          node.clientHeight,
        ])
    }
    for (const btn of host.querySelectorAll('.boost-slot,.boost-actions .pill')) {
      const r = btn.getBoundingClientRect()
      if (r.width < 30 || r.height < 30) warnings.push([btn.dataset.act, 'small', r.width, r.height])
    }
    return warnings
  })
  assert.deepEqual(issues, [], name + ' ' + JSON.stringify(issues))
}
async function timing(open) {
  const s = await open({ size: [844, 390], fixture: 'level-10', extra })
  const { page, at, shot, hit, state, top, find, reload } = s
  await act(page, 'prepare', '11')
  await at('prepare')
  await shot('available-ru-mobile')
  await check(s, 'available')
  const before = await state()
  const original = await top.locator('.prep-goal').last().textContent()
  assert.match(original, /118/)
  await hit('boosters', 'prep')
  await at('boosters')
  await shot('clock-ru-mobile')
  await check(s, 'clock')
  assert.equal(await find('boostVideo').count(), 0)
  await hit('pickBoost', 'clock')
  await hit('pickBoost', 'cookie')
  assert.equal(await top.locator('.boost-card.picked').getAttribute('data-item'), 'cookie')
  await hit('pickBoost', 'cookie')
  assert.equal(await top.locator('.boost-card.picked').count(), 0)
  await hit('pickBoost', 'clock')
  await hit('boostTab', 'active')
  await hit('pickBoost', 'bee')
  await check(s, 'bee picked')
  await page.keyboard.press('Escape')
  await at('prepare')
  await shot('selected-ru-mobile')
  await check(s, 'selected')
  assert.deepEqual(await state(), before, 'browsing spends nothing')
  assert.match(await top.locator('.prep-goal').last().textContent(), /133/)
  await hit('upgrades', '0')
  await at('upgrades')
  await hit('back')
  assert.equal(await top.locator('.boost-slot.lime').count(), 2)
  await hit('launch', '11.0')
  await at('counter')
  assert.equal((await state()).sun, before.sun - 2)
  assert.equal((await state()).run.plan.prep, 'clock')
  assert.equal((await state()).run.plan.active, 'bee')
  await hit('boost')
  await act(page, 'boost')
  assert.equal((await state()).sun, before.sun - 4)
  assert.equal((await state()).run.effectLeft, 10)
  await hit('pause')
  await at('pause')
  await page.evaluate(() => window.stepBloom(60))
  assert.equal((await state()).run.effectLeft, 10)
  await reload()
  assert.equal((await state()).run.activeUsed, true)
  assert.equal((await state()).sun, before.sun - 4)
  await page.close()
}
async function countdown(open) {
  const s = await open({ size: [844, 390], lang: 'en', fixture: 'level-4', extra })
  const { page, at, hit, find, state, top } = s
  await act(page, 'prepare', '5')
  await at('prepare')
  assert.equal(await find('boosters', 'active').count(), 0)
  await hit('boosters', 'prep')
  await hit('pickBoost', 'clock')
  await hit('back')
  await check(s, 'timer')
  assert.match(await top.locator('.prep-timer').textContent(), /108 s/)
  await hit('launch')
  await at('counter')
  assert.equal((await state()).run.limit, 108)
  await page.close()
}
async function adAndGift(open) {
  const s = await open({ size: [1024, 768], lang: 'en', fixture: 'level-55', extra: extra + '&ads=success' })
  const { page, at, shot, hit, state, top, find, reload } = s
  await act(page, 'prepare', '56')
  await at('prepare')
  const before = await state()
  const base = Number(await top.locator('.prep-prize .currency').first().textContent())
  await hit('boosters', 'prep')
  await at('boosters')
  await shot('basket-en-tablet')
  await check(s, 'basket')
  assert.equal(await find('pickBoost', 'clock').count(), 0)
  assert.equal(await find('boostVideo', 'clock').count(), 0)
  assert.equal(await find('boostVideo', 'cookie').count(), 1)
  await hit('pickBoost', 'basket')
  await hit('boostTab', 'active')
  await shot('active-en-tablet')
  await check(s, 'active')
  const beforeAds = await state()
  for (const mode of ['closed', 'error', 'timeout', 'duplicate']) {
    await page.evaluate((mode) => window.mockBloom.set(mode), mode)
    await hit('boostVideo', 'dew')
    await page.waitForFunction(() => !window.bloom.busy)
    if (mode !== 'duplicate') assert.equal((await state()).ads.credited, beforeAds.ads.credited)
  }
  assert.equal((await state()).ads.used.boost, 1)
  assert.equal(await find('boostVideo').count(), 0)
  assert.equal((await state()).boosterChoices, before.boosterChoices)
  await hit('back')
  await at('prepare')
  await shot('selected-en-tablet')
  assert.ok(Number(await top.locator('.prep-prize .currency').first().textContent()) > base)
  assert.equal((await state()).sun, before.sun)
  await reload()
  await act(page, 'prepare', '56')
  await at('prepare')
  assert.equal(
    await top.locator('.boost-slot.lime').count(),
    1,
    'only the rewarded item persists across reload',
  )
  await hit('boosters', 'prep')
  await hit('pickBoost', 'basket')
  await hit('back')
  await hit('launch')
  await at('counter')
  const started = await state()
  assert.equal(started.run.plan.prep, 'basket')
  assert.equal(started.run.plan.active, 'dew')
  assert.equal(started.boosterChoices, before.boosterChoices - 1)
  assert.equal(started.sun, before.sun)
  assert.equal(await find('boost').isDisabled(), true)
  await act(page, 'boost')
  assert.equal((await state()).run.activeUsed, false)
  await hit('stem', started.run.guests[0].orders[0].bouquet.stems[0].id)
  assert.equal(await find('boost').isDisabled(), false)
  await hit('boost')
  const used = await state()
  assert.ok(used.run.activeUsed)
  assert.equal(used.sun, before.sun)
  assert.ok(used.run.buckets.every((b) => b.stock === b.capacity))
  assert.deepEqual(used.boosters, before.boosters)
  await page.close()
}
async function mobileChoices(open, lang) {
  const s = await open({ size: [844, 390], fixture: 'level-74', lang, extra: extra + '&ads=success' })
  const { page, at, shot, hit, state, top, find } = s
  await page.evaluate(() => {
    const p = window.bloom.p
    p.sun = 0
    p.boosterChoices = 0
    p.boosters.cookie = 2
    p.boosters.magic = 2
  })
  await act(page, 'prepare', '75.0')
  await at('prepare')
  await hit('boosters', 'prep')
  await at('boosters')
  await shot('ad-choices-' + lang + '-mobile')
  await check(s, 'mobile ad with stock')
  assert.equal(await find('pickBoost', 'basket').isDisabled(), true)
  assert.equal(await find('boostVideo', 'basket').isEnabled(), true)
  await act(page, 'pickBoost', 'basket')
  assert.equal(await top.locator('.boost-card.picked').count(), 0)
  await hit('pickBoost', 'cookie')
  await hit('boostTab', 'active')
  await check(s, 'mobile ad with active')
  await shot('ad-powers-' + lang + '-mobile')
  await hit('pickBoost', 'magic')
  await hit('back')
  await at('prepare')
  assert.equal(await top.locator('.boost-slot.lime').count(), 2)
  await hit('boosters', 'prep')
  await hit('pickBoost', 'cookie')
  await hit('boostVideo', 'cookie')
  await page.waitForFunction(() => !window.bloom.busy)
  assert.equal(await top.locator('.boost-card.picked').count(), 1)
  await hit('back')
  await hit('launch')
  await at('counter')
  assert.equal((await state()).boosters.cookie, 2, 'free preparation preserves stock')
  assert.equal((await state()).boosters.magic, 2)
  assert.equal((await state()).sun, 0)
  await hit('boost')
  await act(page, 'boost')
  assert.equal((await state()).boosters.magic, 1)
  assert.equal((await state()).run.effectLeft, 10)
  await page.close()
}
async function unavailable(open) {
  const s = await open({ size: [844, 390], fixture: 'level-10', extra: extra + '&ads=unavailable' })
  const { page, at, find, hit, state } = s
  await page.evaluate(() => {
    window.bloom.p.sun = 2
  })
  await act(page, 'prepare', '11')
  await at('prepare')
  await hit('boosters', 'active')
  await at('boosters')
  assert.equal(await find('boostVideo').count(), 0)
  await hit('pickBoost', 'bee')
  await hit('boostTab', 'prep')
  assert.equal(await find('pickBoost', 'clock').isDisabled(), true, 'no double reservation')
  await hit('back')
  await hit('launch')
  assert.equal((await state()).sun, 2)
  await hit('pause')
  await hit('ask-exit')
  await hit('abandon')
  assert.equal((await state()).sun, 2, 'unused active costs nothing')
  await page.close()
}
async function replay(open) {
  const s = await open({ size: [1440, 810], fixture: 'level-75', extra: extra + '&ads=duplicate' })
  const { page, at, shot, hit, state, top, find } = s
  await act(page, 'prepare', '75.0')
  await at('prepare')
  const initial = await state()
  await hit('boosters', 'prep')
  await at('boosters')
  await shot('replay-ru-desktop')
  await check(s, 'replay')
  assert.equal(await find('boostVideo', 'basket').count(), 0)
  assert.equal(await find('pickBoost', 'basket').count(), 0)
  await act(page, 'pickBoost', 'basket')
  await act(page, 'boostVideo', 'basket')
  assert.equal(await top.locator('.boost-card.picked').count(), 0)
  await hit('pickBoost', 'cookie')
  await hit('boostTab', 'active')
  await hit('pickBoost', 'magic')
  await hit('back')
  await at('prepare')
  assert.equal(await top.locator('.boost-slot.lime').count(), 2)
  await hit('prepare', '75.1')
  assert.equal(await top.locator('.boost-slot.lime').count(), 0)
  await hit('prepare', '75.0')
  assert.equal(await top.locator('.boost-slot.lime').count(), 0)
  assert.deepEqual(await state(), initial)
  await page.close()
}
await inBrowser(
  async ({ open }) => {
    for (const lang of ['ru', 'en']) await mobileChoices(open, lang)
    await unavailable(open)
    await timing(open)
    await countdown(open)
    await adAndGift(open)
    await replay(open)
    console.info('Six boosters, manual activation, mock video and replay checks passed')
  },
  { folder: 'prepare/boosts' },
)
