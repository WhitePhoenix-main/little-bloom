import assert from 'node:assert/strict'
import { inBrowser, sizes } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'

const extra = '&clock=manual'
async function check(ctx, label) {
  await ctx.audit(label, true)
  const issues = await ctx.top.evaluate((host) => {
    const warnings = []
    for (const node of host.querySelectorAll(
      '.panel-body,.shift-stat,.pause-goal,.shortfall,.result-goals,.choices>.pill',
    )) {
      const { height } = node.getBoundingClientRect()
      if (node.matches('button') && height < 35.9) warnings.push([node.innerText, 'small', height])
      if (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1)
        warnings.push([
          node.innerText,
          'clipped',
          node.scrollWidth,
          node.clientWidth,
          node.scrollHeight,
          node.clientHeight,
        ])
    }
    return warnings
  })
  assert.deepEqual(issues, [], label + ' ' + JSON.stringify(issues))
  await ctx.shot(label)
}

async function start(open, level, size, lang, boost = false) {
  const c = await open({ size, lang, fixture: 'level-' + (level - 1), extra })
  await c.hit('prepare', level)
  if (boost) {
    await c.hit('boosters', 'prep')
    await c.hit('pickBoost', 'clock')
    await c.hit('back')
  }
  await c.hit('launch')
  await c.at('counter')
  return { ...c, ...player(c) }
}

await inBrowser(
  async ({ open }) => {
    // At a one-seat counter the player cannot choose a different guest.
    // Each first failure must explain the next concrete action instead.
    for (const lang of ['ru', 'en']) {
      for (const level of [1, 2]) {
        const c = await start(open, level, [568, 320], lang)
        const before = await c.state()
        assert.equal(before.run.plan.seats, 1)
        await c.tick(400)
        await c.at('failed')
        assert.equal((await c.state()).run.failure, 'lost')
        const tip = await c.top.locator('.try-tip').innerText()
        assert.match(tip, level === 1 ? /ромашка|daisy/i : /колокольчик|bell/i)
        assert.doesNotMatch(tip, /короткой полоской|shortest patience/i)
        const message = await c.top.innerText()
        if (level === 1) assert.match(message, /сколько угодно|often as you like/i)
        else assert.match(message, /Прошлые победы|Previous wins/i)
        await check(c, 'single-' + lang + '-' + level)
        await c.hit('retry')
        await c.hit('launch')
        assert.equal((await c.state()).coins, before.coins)
        assert.equal(await c.win(), before.run.plan.guests.flatMap((g) => g.orders).length)
        await c.page.close()
      }
    }
    for (const lang of ['ru', 'en']) {
      const c = await start(open, 5, [568, 320], lang)
      for (const deadline of [23, 41, 60, 80]) {
        await c.tick(deadline - (await c.read()).elapsed)
        const guest = (await c.read()).guests.find((g) => !g.special)
        await c.sell(guest.orders[0])
      }
      await c.tick(1000)
      await c.at('failed')
      assert.equal((await c.state()).run.failure, 'time')
      assert.match(await c.top.locator('.try-tip').innerText(), /Время остановится|clock stops/i)
      await check(c, 'timeout-' + lang)
      await c.hit('retry')
      await c.hit('launch')
      const paused = await c.read()
      await c.hit('order', paused.guests[0].orders[0].id)
      await c.at('ticket')
      await c.tick(500)
      assert.deepEqual(await c.read(), paused)
      await c.hit('back')
      await c.win()
      await c.page.close()
    }
    for (const [level, size] of [
      [2, sizes[0]],
      [5, sizes[1]],
      [45, sizes[2]],
      [3, sizes[3]],
      [59, [568, 320]],
    ]) {
      for (const lang of ['ru', 'en']) {
        const c = await start(open, level, size, lang, level === 45)
        const n = `${lang}-${size[0]}-${level}`
        if (level === 3) {
          for (let i = 0; i < 6; i++) await c.sell((await c.read()).guests[0].orders[0])
        } else await c.tick(8)
        const { run } = await c.state()
        await c.hit('pause')
        await c.at('pause')
        await c.tick(90)
        assert.deepEqual((await c.state()).run, run, 'Paused timer changed')
        await check(c, 'pause-' + n)
        const text = await c.top.innerText()
        if (level === 3) {
          assert.match(text, /· 6\n/)
          assert.match(text, /· 1\n/)
          assert.equal(await c.top.locator('.on-track').count(), 2)
        }
        if (level === 45) {
          assert.equal(run.limit, 166)
          assert.match(text, /2:38/)
          assert.match(text, /0:08 \/ 2:23/)
          assert.match(text, /2:46/)
        }
        if (level === 2) {
          assert.equal(run.limit, null)
          assert.match(text, /0:08 \/ 0:46/)
          await c.hit('settings')
          await c.at('settings')
          await c.tick(10)
          await c.hit('back')
          await c.at('pause')
          assert.deepEqual((await c.state()).run, run, 'settings changed time')
        }
        await c.hit('back')
        await c.at('counter')
        if (level === 2 || level === 3) {
          // Finish a shift after the soft deadline, with every guest served.
          const actions =
            level === 2 ? Array.from({ length: 5 }, () => ({ beforeGive: () => c.tick(9) })) : []
          await c.win(actions)
          const paid = await c.state()
          assert.ok(paid.payout.actual)
          if (level === 2) {
            assert.equal(paid.payout.goalA, true)
            assert.equal(paid.payout.goalB, false)
            assert.equal(paid.payout.stars, 2)
            assert.equal(await c.top.locator('.result-goals .missed').count(), 1)
          } else {
            assert.equal(paid.payout.served, 7)
            assert.equal(paid.payout.stars, 3)
            assert.equal(await c.top.locator('.result-goals .met').count(), 2)
          }
          await check(c, 'receipt-' + n)
          const detail = await c.top.locator('.result-goals').innerText()
          await c.reload()
          await c.at('result')
          assert.deepEqual((await c.state()).payout, paid.payout)
          assert.equal((await c.state()).coins, paid.coins)
          assert.equal(await c.top.locator('.result-goals').innerText(), detail)
        } else {
          await c.tick(350)
          await c.at('failed')
          await check(c, 'failure-' + n)
          const before = await c.state()
          assert.equal(before.run.failure, level === 59 ? 'served' : 'lost')
          await c.reload()
          await c.at('failed')
          assert.equal((await c.state()).coins, before.coins)
          await c.hit('retry')
          await c.at('prepare')
          await c.hit('launch')
          await c.at('counter')
          const retry = await c.state()
          assert.equal(retry.run.score.lost, 0)
          assert.equal(retry.run.elapsed, 0)
          assert.equal(retry.run.attempt, before.attempts + 1)
          assert.equal(retry.coins, before.coins)
        }
        await c.page.close()
        console.log('verified', n)
      }
    }
    for (const shop of ['own', 'forest']) {
      const c = await open({ size: sizes[0], lang: shop === 'own' ? 'ru' : 'en', fixture: 'level-75', extra })
      await c.hit('free')
      await c.hit('free-shop', shop)
      await c.hit('launch-free')
      await c.at('counter')
      await c.hit('pause')
      await c.at('pause')
      assert.equal(await c.top.locator('.pause-goal').count(), 0)
      assert.equal(await c.top.locator('.pause-rank').count(), shop === 'own' ? 1 : 0)
      await check(c, 'day-' + shop)
      await c.hit('ask-exit')
      await c.hit('abandon')
      await c.at('world')
      await c.page.close()
    }
  },
  { folder: 'feedback' },
)
