import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
const variety = 'daisy.coral'
await inBrowser(
  async ({ open }) => {
    const ctx = await open({ fixture: 'studio', reduced: false, extra: '&clock=manual' })
    const { page, top, state, hit, shot, reload, at, find, audit } = ctx
    const { tick, read, win, assemble } = player(ctx)
    await at('editor')
    const original = (await state()).display.draft.value
    await top.locator('input').fill('Летнее утро')
    await hit('flowers', 'daisy.white')
    await hit('color', variety)
    await hit('to-house')
    const wallet = (await state()).sun
    await find('plant').dblclick()
    await reload()
    await at('greenhouse')
    assert.equal((await state()).sun, wallet - 3)
    const initial = (await state()).wins
    // A real failed shift can never bloom a plant or pay sales.
    await hit('rehearse')
    await at('counter')
    await tick(600)
    await at('failed')
    assert.equal((await state()).garden.pots[0].left, 5)
    assert.equal((await state()).wins, initial)
    await shot('failed')
    await hit('retry')
    await at('prepare')
    assert.equal(await top.evaluate(() => window.bloom.top.id),'1.0')
    await hit('launch','1.0')
    await at('counter')
    for (let i = 1; i <= 5; i++) {
      if (i > 1) await hit('rehearse')
      if (i === 1) {
        await hit('pause')
        await at('pause')
        await tick(120)
        assert.equal((await read()).elapsed, 0)
        await page.keyboard.press('Escape')
        const pre = await read()
        await hit('order', pre.guests[0].orders[0].id)
        await at('ticket')
        await tick(120)
        assert.deepEqual(await read(), pre)
        await hit('back')
      }
      const delivered = await win()
      assert.equal(delivered, 3)
      const p = await state()
      assert.equal(p.wins, initial + i)
      assert.equal(p.garden.pots[0].left, 5 - i)
      if (i === 4) {
        await reload()
        await at('result')
        await tick(180)
        assert.deepEqual(await state(), p)
        await shot('fourth-shift')
      }
      await hit('more')
      await at('greenhouse')
    }
    await shot('ready')
    await hit('harvest')
    await at('crop')
    await shot('crop')
    await hit('return-draft')
    await at('colors')
    assert.deepEqual((await state()).display.draft.value, original)
    await hit('choose', variety)
    await shot('coral', 450)
    await hit('commit')
    const entry = (await state()).display.entries[0]
    assert.deepEqual(entry.bouquet.bySlot, ['lavender.violet', 'tulip.red', 'tulip.red', variety, variety])
    assert.equal(entry.bouquet.name, 'Летнее утро')
    assert.equal(entry.sales, 0)
    await hit('previewShift')
    await at('counter')
    await shot('order', 450)
    const order = (await read()).guests[0].orders[0]
    assert.deepEqual(order.bouquet, entry.bouquet)
    assert.equal(order.signature, entry.bouquet.id)
    await hit('order', order.id)
    await shot('ticket')
    await hit('back')
    await assemble(order, {
      stems: () => shot('stems', 450),
      paper: async (r) => {
        await tick(r.tray.left / 2)
        const halfway = await read()
        await reload()
        assert.deepEqual(await read(), halfway)
        await shot('paper', 200)
      },
      beforeGive: () => shot('finished', 500),
    })
    const before = (await state()).coins
    await hit('guest', 1)
    await shot('hand-off', 160)
    await at('result')
    await audit('signature sale')
    await shot('paid', 550)
    const after = await state()
    assert.equal(after.coins - before, 35)
    assert.equal(after.display.entries[0].sales, 1)
    assert.equal(after.display.entries[0].revenue, 35)
    await reload()
    assert.deepEqual(await state(), after)
    await hit('more')
    await at('display')
    await shot('display')
    await page.close()
    console.log(
      'B → C · 1 defeat, 5 full wins (15 deliveries), 1 harvest, both daisies coral, sale ×1 for 35, reload during wrapping and after payment OK',
    )
    const full = await open({ fixture: 'orders', size: [844, 390], extra: '&clock=manual' })
    const driver = player(full)
    const all = (await driver.read()).guests
    assert.deepEqual(
      all.map((g) => g.orders.length),
      [2, 1, 3],
    )
    await full.shot('orders-mobile')
    // Issue orders in a deliberately irregular sequence and attempt a wrong handoff.
    const sequence = [
      all[2].orders[1],
      all[0].orders[0],
      all[2].orders[0],
      all[1].orders[0],
      all[0].orders[1],
      all[2].orders[2],
    ]
    for (const [index, o] of sequence.entries()) {
      await driver.sell(
        o,
        index
          ? {}
          : {
              beforeGive: async (r) => {
                await full.hit('guest', 1)
                const wrong = await driver.read()
                assert.equal(wrong.score.errors, 1)
                assert.deepEqual(wrong.tray, r.tray)
                assert.equal(wrong.score.revenue, 0)
              },
            },
      )
    }
    await full.at('result')
    assert.equal((await full.state()).payout.served, 6)
    await full.shot('orders-paid-mobile')
    console.log('C · 2+1+3 on touch, wrong handoff, arbitrarily paged materials and free delivery order OK')
  },
  { folder: 'journey' },
)
