import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
const activity = (page, action, id) =>
  page.evaluate(
    ([act, item]) => {
      window.bloom.act(act, item)
    },
    [action, id],
  )
const extra = '&clock=manual'
function warnings(host) {
  const issues = []
  for (const node of host.querySelectorAll(
    '.prep-goal,.prep-base,.prep-letter,.prep-focus,.prep-rule,.prep-guide p,.gear-effect,.gear-tab,.gear-card,.prep-prize,.prep-foot,.gear-heading,.gear-rank,.prep-parts,.prep-line,.prep-details,.prep-part,.gear-grid,.gear-tabs,.gear-locked,h3',
  )) {
    if (node.scrollWidth > node.clientWidth + 2 || node.scrollHeight > node.clientHeight + 2)
      issues.push([
        node.className,
        node.textContent.trim(),
        node.scrollWidth,
        node.clientWidth,
        node.scrollHeight,
        node.clientHeight,
      ])
  }
  const label = host.querySelector('h1')
  const close = host.querySelector('.close')
  if (host.dataset.page === 'goalGuide') {
    const box = host.querySelector('.prep-guide').getBoundingClientRect()
    if (box.bottom > innerHeight || label.getBoundingClientRect().top < 0) issues.push(['guide', 'clipped'])
    if (host.querySelectorAll('.prep-rule').length < 2) issues.push(['guide', 'missing goals'])
    for (const p of host.querySelectorAll('.prep-rule p'))
      if (!p.innerText.trim() || /undefined|NaN/.test(p.innerText)) issues.push(['hint', p.innerText])
  }
  if (label && close && label.getBoundingClientRect().right > close.getBoundingClientRect().left)
    issues.push([label.textContent, 'title'])
  const buttons = [...host.querySelectorAll('button')]
  for (const [i, button] of buttons.entries()) {
    const rect = button.getBoundingClientRect()
    if (rect.y < 0 || rect.x < 0 || rect.right > innerWidth || rect.bottom > innerHeight)
      issues.push([button.dataset.act, 'outside'])
    for (const other of buttons.slice(i + 1)) {
      const r = other.getBoundingClientRect()
      if (
        Math.min(rect.bottom, r.bottom) - Math.max(rect.top, r.top) > 1 &&
        Math.min(rect.right, r.right) - Math.max(rect.left, r.left) > 1
      )
        issues.push([button.dataset.act, other.dataset.act, 'overlap'])
    }
  }
  return issues
}
async function inspect(scene, label) {
  await scene.audit(label, true)
  const issues = await scene.top.evaluate(warnings)
  assert.deepEqual(issues, [], label + ' ' + JSON.stringify(issues))
}
async function mobile(open) {
  const scene = await open({ size: [844, 390], fixture: 'level-10', extra })
  const { page, at, shot, hit, state, find, reload, top } = scene
  await activity(page, 'prepare', '12')
  assert.notEqual(await top.getAttribute('data-page'), 'prepare')
  await activity(page, 'prepare', '11')
  await at('prepare')
  await shot('brief-ru-mobile')
  await inspect(scene, 'brief')
  assert.match(await top.locator('.prep-focus').innerText(), /Лаванда/)
  assert.equal(await top.locator('.prep-timer').count(), 0)
  await hit('goalGuide')
  await at('goalGuide')
  assert.equal(await top.locator('.prep-rule.chosen').count(), 2)
  assert.match(await top.locator('.prep-rule p').last().innerText(), /118 с.+победить/)
  await inspect(scene, 'single shift with a soft deadline')
  await shot('goal-single-ru-mobile')
  await page.keyboard.press('Escape')
  await at('prepare')
  await hit('upgrades', '0')
  await at('upgrades')
  await shot('buckets-ru-mobile')
  await inspect(scene, 'buckets')
  assert.equal(await find('shopGear', '1').isDisabled(), true)
  const wallet = (await state()).coins
  await hit('gearSection', '1')
  await shot('beds-ru-mobile')
  await inspect(scene, 'beds')
  const cost = Number(await find('buyGear', 'bed.0.1').textContent())
  await hit('buyGear', 'bed.0.1')
  assert.equal((await state()).gear.bed[0], 2)
  assert.equal((await state()).coins, wallet - cost)
  await activity(page, 'buyGear', 'bed.0.1')
  assert.equal((await state()).coins, wallet - cost, 'duplicate taps are harmless')
  await hit('gearSection', '2')
  await shot('ribbons-ru-mobile')
  await inspect(scene, 'wrapping')
  await hit('gearSection', '3')
  await shot('helpers-ru-mobile')
  await inspect(scene, 'helpers')
  await hit('back')
  await at('prepare')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#rotate[open]').waitFor()
  await activity(page, 'launch', '11.0')
  assert.equal(!!(await state()).run, false, 'portrait input lock')
  await page.setViewportSize({ width: 844, height: 390 })
  await at('prepare')
  await reload()
  assert.equal((await state()).gear.bed[0], 2, 'purchase persists')
  await activity(page, 'prepare', '11')
  await hit('launch', '11.0')
  await at('counter')
  assert.equal((await state()).run.plan.id, 'L11-S1')
  assert.equal((await state()).run.plan.buckets[0].seconds, 3.5)
  await page.close()
}
async function timer(open) {
  const scene = await open({ size: [844, 390], fixture: 'level-4', lang: 'en', extra })
  const { page, at, shot, hit, state, find, top } = scene
  await activity(page, 'prepare', '5')
  await at('prepare')
  await shot('timer-en-mobile')
  await inspect(scene, 'morning')
  const timer = await top.locator('.prep-timer').textContent()
  assert.equal(await find('prepare', '5.1').isDisabled(), true)
  await hit('goalGuide')
  await at('goalGuide')
  await inspect(scene, 'first timed shift')
  await shot('goal-quick-en-mobile')
  const hints = await top.locator('.prep-rule p').allTextContents()
  assert.match(hints[0], /at least 50% patience/)
  assert.match(hints[1], /mistake.+leaving breaks the streak/)
  assert.equal(await top.locator('.prep-rule.met').count(), 0)
  await hit('back')
  await at('prepare')
  assert.equal(await find('prepare', '5.1').isDisabled(), true)
  await activity(page, 'prepare', '5.1')
  assert.equal(await find('launch', '5.0').count(), 1)
  await hit('launch', '5.0')
  await at('counter')
  const run = (await state()).run
  assert.equal(timer, run.plan.limit + ' s')
  await page.close()
}
async function replayTimer(open) {
  const scene = await open({ size: [844, 390], lang: 'en', fixture: 'level-75', extra })
  const { page, at, shot, hit, top, state } = scene
  // A replay fixture has won both shifts. Only the morning star was earned.
  await page.evaluate(() => {
    const p = window.bloom.p
    p.marks['L30-S2'].a = false
    p.boosters.clock = 1
    p.boosters.bee = 1
  })
  await activity(page, 'prepare', '30.1')
  await at('prepare')
  assert.equal(await top.locator('.prep-parts .pic-star').count(), 1)
  assert.equal(await top.locator('.prep-parts [aria-current] .i-check').count(), 1)
  assert.equal(await top.locator('.prep-stars .bright').count(), 2)
  assert.match(await top.locator('.prep-timer').innerText(), /142 s/)
  const before = await state()
  await hit('boosters', 'prep')
  await hit('pickBoost', 'clock')
  await hit('boostTab', 'active')
  await hit('pickBoost', 'bee')
  await hit('back')
  await at('prepare')
  assert.match(await top.locator('.prep-timer').innerText(), /157 s/)
  assert.match(await top.locator('.prep-goal').last().innerText(), /135 s/)
  await shot('goal-clock-brief-en-mobile')
  await hit('goalGuide')
  await at('goalGuide')
  await inspect(scene, 'boosted replay')
  await shot('goal-clock-en-mobile')
  assert.equal(await top.locator('.prep-rule.met').count(), 1)
  assert.equal(await top.locator('.prep-rule.chosen small').innerText(), 'Try again')
  assert.match(await top.locator('.prep-rule.chosen p').innerText(), /135 s.+157 s/)
  await hit('back')
  await at('prepare')
  assert.equal(await top.locator('.boost-slot.lime').count(), 2)
  assert.deepEqual(await state(), before, 'guide never spends a booster or rewrites a result')
  await hit('launch', '30.1')
  await at('counter')
  const after = await state()
  assert.equal(after.run.plan.prep, 'clock')
  assert.equal(after.run.plan.active, 'bee')
  assert.equal(after.sun, before.sun)
  assert.equal(after.boosters.clock, 0)
  assert.equal(after.boosters.bee, 1)
  assert.equal(after.run.limit, 157)
  assert.equal(after.run.plan.goals[0].value, 120, 'bonus is applied once, outside the stored target')
  await page.close()
}
async function finale(open) {
  const scene = await open({ size: [1024, 768], fixture: 'level-75', lang: 'en', extra })
  const { page, at, shot, hit, top } = scene
  await activity(page, 'prepare', '75.0')
  await at('prepare')
  for (const part of [0, 1, 2]) {
    if (part) await hit('prepare', '75.' + part)
    await shot('final-' + part + '-en-tablet')
    await inspect(scene, 'final ' + part)
    assert.equal(await top.locator('.bright').count(), 3)
  }
  await hit('upgrades', '2')
  await at('upgrades')
  for (const i of [1, 0, 1, 2]) {
    await hit('shopGear', String(i))
    await inspect(scene, 'shop ' + i)
    if (i === 2) await shot('buckets-en-tablet')
  }
  await hit('gearSection', '3')
  await inspect(scene, 'estate')
  await shot('estate-en-tablet')
  await hit('back')
  await at('prepare')
  await hit('finale', '75.2')
  await at('editor')
  await page.close()
}
async function first(open, lang) {
  const scene = await open({ size: [844, 390], fixture: 'level-74', extra, lang })
  const { page, at, shot, hit, find, top } = scene
  await page.evaluate(async () => {
    const { campaign } = await import('/src/lb10/catalog.ts')
    const p = window.bloom.p
    for (const s of campaign.at(-1).shifts.slice(0, 2)) {
      p.marks[s.id] = { a: true, b: false, paid: s.firstWinTargetCoins, seconds: s.targetSeconds }
      p.attempts++
      p.wins++
    }
  })
  await activity(page, 'prepare', '75')
  await at('prepare')
  assert.equal(await find('launch', '75.2').count(), 1)
  assert.equal(await top.locator('.prep-prize .pic-sun').count(), 1)
  await shot('final-first-' + lang + '-mobile')
  await inspect(scene, 'first final')
  await hit('upgrades', '2')
  await at('upgrades')
  await hit('gearSection', '3')
  await inspect(scene, 'all helpers')
  await shot('estate-' + lang + '-mobile')
  await page.keyboard.press('Escape')
  await at('prepare')
  await page.setViewportSize({ width: 667, height: 375 })
  await inspect(scene, 'small phone final')
  await hit('upgrades', '2')
  await at('upgrades')
  await hit('gearSection', '3')
  await inspect(scene, 'small phone helpers')
  await hit('back')
  await at('prepare')
  await page.close()
}
async function all(open, lang, size) {
  const scene = await open({ size, fixture: 'level-75', lang, extra })
  const { page, at, shot } = scene
  await activity(page, 'prepare', '75.2')
  await at('prepare')
  await inspect(scene, 'replay')
  if (size[0] === 844) await shot('replay-' + lang + '-mobile')
  const keys = await page.evaluate(async () => {
    const { campaign } = await import('/src/lb10/catalog.ts')
    return campaign.flatMap((row) => row.shifts.map((s, i) => [row.level + '.' + i, s.id]))
  })
  assert.equal(keys.length, 144)
  const issues = []
  for (const [route, id] of keys) {
    await activity(page, 'prepare', route)
    const list = await scene.top.evaluate(warnings)
    if (list.length) issues.push([id, list[0]])
    if (route === '25.2' && size[0] === 1440) await shot('wedding-' + lang + '-desktop')
    await activity(page, 'goalGuide')
    const guide = await scene.top.evaluate(warnings)
    if (guide.length) issues.push([id, guide[0]])
    if (route === '65.0' && size[0] === 844) {
      await shot('goal-shape-' + lang + '-mobile')
      const hints = await scene.top.locator('.prep-rule p').allTextContents()
      assert.equal(hints.length, 3)
      assert.match(hints[0], lang === 'ru' ? /Облако.+Водопад.+Корона/ : /Cloud.+Waterfall.+Crown/)
      assert.equal(await scene.top.locator('.prep-rule.met').count(), 3)
    }
    await activity(page, 'back')
  }
  console.info('Shift layouts', keys.length, lang, size, 'issues', issues.length, issues.slice(0, 4))
  assert.deepEqual(issues.slice(0, 3), [])
  await page.close()
}
async function ranks(open) {
  const scene = await open({ size: [844, 390], fixture: 'level-75', extra })
  const { page, at, shot, state, find, hit } = scene
  await page.evaluate(() => {
    window.bloom.p.coins = 0
  })
  await activity(page, 'upgrades', '0')
  await at('upgrades')
  assert.equal(await find('buyGear', 'bucket.0.1').isDisabled(), true)
  await activity(page, 'buyGear', 'bucket.0.1')
  assert.equal((await state()).coins, 0)
  const paid = await page.evaluate(() => {
    const ui = window.bloom
    ui.p.coins = 37800
    let paid = 0
    for (const i of [0, 1, 2]) {
      ui.act('upgrades', String(i))
      for (const section of ['0', '1', '2', '3']) {
        if (i > 0 && section === '3') continue
        ui.act('gearSection', section)
        for (let k = 0; k < 32; k++) {
          const choice = ui.screen.querySelector('button[data-act=buyGear]:enabled')
          if (!choice) break
          const price = Number(choice.textContent)
          const before = ui.p.coins
          choice.click()
          if (ui.p.coins !== before - price) throw Error('wrong price')
          paid++
        }
        if (
          ui.screen.querySelectorAll('.gear-max').length !== ui.screen.querySelectorAll('.gear-card').length
        )
          throw Error('max not reached')
      }
    }
    return paid
  })
  assert.equal(paid, 99)
  assert.equal((await state()).coins, 0)
  await hit('gearSection', '3')
  await inspect(scene, 'max')
  await shot('estate-max-mobile')
  await page.close()
}
await inBrowser(
  async ({ open }) => {
    for (const lang of ['ru', 'en']) await first(open, lang)
    await mobile(open)
    await timer(open)
    await replayTimer(open)
    await finale(open)
    await ranks(open)
    for (const lang of ['ru', 'en'])
      for (const size of [
        [844, 390],
        [1024, 768],
        [1440, 810],
        [1920, 1080],
      ])
        await all(open, lang, size)
    console.info('Preparation, all upgrades and chapter replay passed')
  },
  { folder: 'prepare' },
)
