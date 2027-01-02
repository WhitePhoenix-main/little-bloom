import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
const extra = '&clock=manual'
const atDate = async (page, day = 0, hour = 4, minute = 0) => {
  const epoch = await page.evaluate(
    ([day, hour, minute]) => new Date(2027, 0, 2 + day, hour, minute).getTime(),
    [day, hour, minute],
  )
  await page.clock.setFixedTime(new Date(epoch))
}
const act = (page, action, id = '') => page.evaluate(([a, id]) => window.bloom.act(a, id), [action, id])
async function inspect(s, label) {
  await s.audit(label, true)
  const issues = await s.top.evaluate((host) => {
    const warnings = []
    for (const node of host.querySelectorAll(
      '.post-head,.post-tabs,.post-tab,.post-week,.post-message,.post-bottom,.post-title,.post-task,.post-task-list,.post-picks,.post-stages,.post-stage,.post-spotlight,.post-stamps,.post-preview,.post-prizes',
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
    const buttons = [...host.querySelectorAll('button')]
    for (const [i, el] of buttons.entries()) {
      const r = el.getBoundingClientRect()
      if (r.width < 29 || r.height < 29) warnings.push([el.dataset.act, 'small', r.width, r.height])
      for (const other of buttons.slice(i + 1)) {
        const q = other.getBoundingClientRect()
        if (
          Math.min(r.right, q.right) > Math.max(r.left, q.left) + 1 &&
          Math.min(r.bottom, q.bottom) > Math.max(r.top, q.top) + 1
        )
          warnings.push([el.dataset.act, 'overlap', other.dataset.act])
      }
    }
    return warnings
  })
  assert.deepEqual(issues, [], label + ' ' + JSON.stringify(issues))
}
async function home(s) {
  if ((await s.top.getAttribute('data-page')) === 'seeds') await s.hit('gift-later')
  await s.at('world')
}
async function week(open, lang, size) {
  const s = await open({ size, lang, fixture: 'level-55', extra, before: (page) => atDate(page, 0, 3, 59) })
  const { page, at, top, find, hit, state, shot, reload } = s
  const tag = lang + '-' + size[0]
  await home(s)
  assert.equal(await find('mail').locator('.alert-dot').count(), 1)
  await hit('mail')
  await at('mail')
  await shot('calendar-' + tag)
  await inspect(s, 'calendar')
  const before = await state()
  const day = before.mail.day
  assert.equal(before.mail.claimed, false)
  const token = await find('claimDay').getAttribute('data-id')
  await hit('claimDay')
  assert.equal((await state()).coins - before.coins, 60)
  await act(page, 'claimDay', token)
  assert.equal((await state()).coins - before.coins, 60)
  assert.equal(await top.locator('.post-day .mark').count(), 1)
  await hit('mailTab', 'tasks')
  await shot('tasks-' + tag)
  await inspect(s, 'tasks')
  const initial = await state()
  await find('swapTask').first().click()
  const swapped = await state()
  assert.equal(swapped.mail.replaced, true)
  assert.notDeepEqual(swapped.mail.tasks, initial.mail.tasks)
  await act(page, 'swapTask', '1')
  assert.deepEqual((await state()).mail, swapped.mail)
  await hit('mailTab', 'parcels')
  await shot('parcels-' + tag)
  await inspect(s, 'parcels')
  assert.equal(await top.locator('.post-object').count(), 8)
  for (const [index, item] of [
    'sign',
    'birdhouse',
    'basket',
    'garland',
    'wateringCan',
    'butterflies',
    'statue',
    'goldenPost',
  ].entries()) {
    await hit('postPrize', String(index))
    assert.equal(await top.locator('.post-art canvas').getAttribute('data-postal'), item)
    await inspect(s, 'preview ' + item)
  }
  await hit('back')
  await at('world')
  assert.equal(await find('mail').locator('.alert-dot').count(), 0)
  await reload()
  await home(s)
  assert.equal((await state()).mail.replaced, true)
  await hit('mail')
  await at('mail')
  await hit('mailTab', 'calendar')
  for (const [i, n] of [0, 1, 50, 51, 52, 53].entries()) {
    await atDate(page, n)
    await hit('mailTab', 'calendar')
    const p = await state()
    assert.equal(p.mail.day, day + n + 1)
    assert.equal(p.mail.claimed, false)
    assert.equal(p.mail.replaced, false)
    assert.equal(p.mail.history.length, i + 1)
    if (i === 4) {
      assert.equal(await find('claimDay').isDisabled(), true)
      await hit('chooseDay', 'magic')
      await shot('choice-' + tag)
      await inspect(s, 'choice')
    }
    await hit('claimDay')
    const q = await state()
    assert.equal(q.mail.history.length, i + 2)
    assert.equal(q.mail.claimed, true)
  }
  await shot('week-' + tag)
  const week = await state()
  assert.equal(week.coins - before.coins, 360)
  assert.equal(week.sun - before.sun, 2)
  assert.equal(week.boosters.magic - before.boosters.magic, 1)
  assert.equal(week.boosters.cookie - before.boosters.cookie, 1)
  assert.equal(week.boosters.clock - before.boosters.clock, 1)
  await atDate(page, 5)
  await hit('mailTab', 'calendar')
  assert.equal(await find('claimDay').count(), 0)
  assert.deepEqual((await state()).mail, week.mail)
  await atDate(page, 54)
  await hit('mailTab', 'calendar')
  const fresh = (await state()).mail
  assert.equal(fresh.history.length, 0)
  assert.equal(fresh.claimed, false)
  await page.close()
}
async function automaticReset(open) {
  const s = await open({
    size: [844, 390],
    fixture: 'level-10',
    extra,
    before: async (page) => {
      const stamp = await page.evaluate(() => new Date(2027, 0, 2, 3, 59).getTime())
      await page.clock.install({ time: new Date(stamp) })
    },
  })
  const { page, hit, state, top, at, find } = s
  await home(s)
  await hit('mail')
  await at('mail')
  const yesterday = (await state()).mail.day
  const previous = await find('claimDay').getAttribute('data-id')
  await hit('claimDay')
  assert.equal((await state()).mail.claimed, true)
  await page.clock.fastForward(65_000)
  await page.waitForFunction((last) => window.bloom.p.mail.day > last, yesterday)
  const today = await state()
  assert.equal(today.mail.claimed, false)
  assert.equal(await top.locator('.post-day.chosen').getAttribute('data-day'), '2')
  await act(page, 'claimDay', previous)
  assert.deepEqual((await state()).mail, today.mail, 'yesterday button cannot claim today')
  await hit('claimDay')
  assert.equal((await state()).boosters.clock, 1)
  await page.close()
}
async function firstChapter(open) {
  const locked = await open({ size: [844, 390], fixture: 'level-3', extra })
  await act(locked.page, 'mail')
  assert.equal((await locked.state()).mail.day, null)
  await locked.at('world')
  await locked.page.close()
  const s = await open({
    size: [844, 390],
    lang: 'en',
    fixture: 'level-4',
    extra,
    before: (page) => atDate(page, 0),
  })
  const { page, top, state, at, hit, find } = s
  await home(s)
  await hit('mail')
  await at('mail')
  const before = await state()
  for (let n = 0; n < 7; n++) {
    await atDate(page, n)
    await hit('mailTab', 'calendar')
    assert.equal(await find('chooseDay').count(), 0, 'only one booster unlocked')
    assert.equal(await find('claimDay').isDisabled(), false)
    await hit('claimDay')
    assert.equal(await top.locator('.post-day.was-claimed').count(), n + 1)
    await inspect(s, 'first chapter calendar ' + n)
  }
  const after = await state()
  assert.equal(after.boosters.clock - before.boosters.clock, 3)
  assert.equal(after.coins - before.coins, 180)
  assert.equal(after.sun - before.sun, 2)
  await hit('mailTab', 'tasks')
  for (let n = 7; n < 32; n++) {
    await atDate(page, n)
    await hit('mailTab', 'tasks')
    await inspect(s, 'tasks ' + n)
  }
  await page.close()
}
await inBrowser(
  async ({ open }) => {
    await automaticReset(open)
    await firstChapter(open)
    for (const [lang, size] of [
      ['ru', [844, 390]],
      ['en', [844, 390]],
      ['en', [1024, 768]],
      ['ru', [1024, 768]],
      ['ru', [1440, 810]],
      ['en', [1440, 810]],
    ])
      await week(open, lang, size)
    console.info('Weekly login, task swaps and parcel previews passed')
  },
  { folder: 'mail' },
)
