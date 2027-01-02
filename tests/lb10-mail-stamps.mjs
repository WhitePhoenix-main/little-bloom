import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'

// Real counter orders are used to earn the stamps. Only the local date and
// the shift timer are controlled. Each date contains at least two objectives
// achievable by a full clean replay of the first shift, leaving the garden
// and its assortment unchanged throughout the test.
const dates = [
  3, 4, 10, 16, 24, 28, 40, 45, 52, 59, 64, 76, 80, 88, 94, 100, 101, 108, 112, 115, 124, 136, 148, 157, 160,
  164, 171, 172, 178, 184, 192, 196, 208, 213, 220, 227,
]
const localDay = async (page, offset) => {
  const epoch = await page.evaluate((n) => new Date(2027, 0, 2 + n, 8).getTime(), offset)
  await page.clock.setFixedTime(new Date(epoch))
}
const inventory = (p) => Object.values(p.boosters).reduce((a, b) => a + b, 0)
await inBrowser(
  async ({ open }) => {
    const s = await open({
      size: [1024, 768],
      touch: false,
      fixture: 'level-5',
      lang: 'ru',
      extra: '&clock=manual',
      before: (p) => localDay(p, dates[0]),
    })
    const { page, at, top, hit, state, shot, find, reload, audit } = s
    page.setDefaultTimeout(25000)
    const { win } = player(s)
    if ((await top.getAttribute('data-page')) === 'seeds') await hit('gift-later')
    await at('world')
    const baseline = await state()
    const check = Math.min(dates.length, Number(process.argv[2]) || dates.length)
    for (const [index, n] of dates.slice(0, check).entries()) {
      const complete = index + 1
      await localDay(page, n)
      await hit('map')
      await at('map')
      await hit('zone', '0')
      await at('world')
      await find('earlier').waitFor()
      if (await find('earlier').isEnabled()) await hit('earlier')
      const button = top.locator('.level-medal[data-act="prepare"][data-id="1"]')
      await button.click()
      await at('prepare')
      await hit('launch', '1.0')
      await win()
      const paid = await state()
      assert.equal(
        paid.mail.activeDays,
        complete,
        'stamp ' + complete + ' on test date ' + n + ' ' + JSON.stringify(paid.mail.tasks),
      )
      assert.equal(paid.mail.claimed, false, 'earning a stamp does not claim the login gift')
      assert.equal(paid.sun - baseline.sun, complete)
      assert.equal(inventory(paid) - inventory(baseline), Math.floor(complete / 4))
      await hit('end-home')
      await at('world')
      const gifts = Math.min(8, Math.floor(complete / 4))
      assert.equal(await top.locator('.post-landmark').count(), gifts)
      if ([1, 3, 4, 9, 16, 32, 36].includes(complete)) {
        await reload()
        await at('world')
        assert.equal((await state()).mail.activeDays, complete)
        await hit('map')
        await at('map')
        await hit('zone', '-1')
        await at('world')
        if ([4, 32].includes(complete)) await shot('estate-' + complete, 500)
        await hit('mail')
        await at('mail')
        await hit('mailTab', 'tasks')
        await audit('task payout')
        if ([1, 9].includes(complete)) await shot('tasks-won-' + complete)
        await hit('mailTab', 'parcels')
        await audit('parcel payout')
        assert.equal(await top.locator('.post-object .mark').count(), gifts)
        assert.equal(await top.locator('.post-stamp.stamped').count(), complete % 4)
        await shot('stamp-' + complete)
        await hit('back')
        await at('world')
        assert.ok(await find('mail').count())
        console.info('Active days', complete, 'decorations', gifts, 'parcels', Math.floor(complete / 4))
      }
    }
    await page.close()
  },
  { folder: 'mail' },
)
