import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'

// Two clean instances of the same shift. Only one reselects its controls.
// Compare every ordered card after launch, not just the preview's total.
async function openLake(open, lang, repeat) {
  const size = lang === 'ru' ? [568, 320] : [844, 390]
  const { at, page, top, state, hit, shot, audit, reload } = await open({
    size,
    lang,
    fixture: 'level-50',
    extra: '&clock=manual',
  })
  await at('world')
  await hit('free')
  await at('free')
  const selected = (action) =>
    top.locator('[data-act="' + action + '"][aria-pressed="true"]').getAttribute('data-id')
  const current = async () => ({
    shop: await selected('free-shop'),
    difficulty: await selected('difficulty'),
    event: await selected('event'),
    count: await top.locator('[data-act="day-info"] span').first().innerText(),
  })
  const before = await current()
  assert.equal(before.shop, 'lake')
  assert.equal(before.difficulty, '1')
  assert.ok(before.event)
  const preview = (n) => (lang === 'ru' ? `Для наград нужно 6 из ${n}` : `Deliver 6 of ${n} for rewards`)
  if (repeat) {
    for (const [action, id] of [
      ['event', before.event],
      ['difficulty', '1'],
      ['free-shop', 'lake'],
    ]) {
      await hit(action, id)
      assert.deepEqual(await current(), before)
    }
    await hit('event', 'flora')
    const flora = await current()
    assert.equal(flora.count, preview(22))
    await hit('free-shop', 'forest')
    await hit('free-shop', 'lake')
    await hit('difficulty', '0')
    await hit('difficulty', '1')
    assert.deepEqual(await current(), flora)
    await hit('event', before.event)
    assert.deepEqual(await current(), before)
    await shot('selected-' + lang)
    await audit('Free preview ' + lang)
  }
  assert.equal((await state()).attempts, 92)
  await hit('launch-free')
  await at('counter')
  const { run } = await state()
  assert.equal(run.attempt, 93)
  assert.equal(run.plan.day.event, before.event)
  assert.equal(run.plan.required, 6)
  assert.equal(before.count, preview(run.plan.guests.flatMap((g) => g.orders).length))
  await reload()
  // The journal serializes JSON. Empty optional booster fields are absent after restart.
  const resumed = (await state()).run.plan
  assert.equal(resumed.active, run.plan.active)
  assert.equal(resumed.prep, run.plan.prep)
  assert.deepEqual(resumed, JSON.parse(JSON.stringify(run.plan)))
  await page.close()
  return run.plan
}

await inBrowser(
  async ({ open }) => {
    for (const lang of ['ru', 'en']) {
      const initial = await openLake(open, lang, false)
      const reselected = await openLake(open, lang, true)
      assert.deepEqual(reselected, initial)
    }
  },
  { folder: 'free-choice' },
)
