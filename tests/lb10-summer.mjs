import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import tables from '../BALANCE.json' with { type: 'json' }

// No fixture, window.bloom.act, preview buttons or edits to the save. Start from
// the two exact journal entries earned by qa:campaign on this machine.
const { storage } = JSON.parse(await readFile('qa/lb10/campaign/finish.json', 'utf8'))
const { canonical } = tables.bloom.bouquet
const white = 'daisy.white'
const coral = 'daisy.coral'
const peach = 'daisy.peach'
const pink = 'daisy.pink'
const orange = 'tulip.orange'
const tulip = 'tulip.red'
const lavender = 'lavender.violet'
const title = 'Летнее утро'
const log = { plants: [], shifts: [], shots: [] }

await inBrowser(
  async ({ open, root, browser, folder }) => {
    assert.equal(storage.origins.length, 1)
    storage.origins[0].origin = new URL(root).origin
    const context = await browser.newContext({
      storageState: storage,
      viewport: { width: 1440, height: 810 },
      locale: 'ru-RU',
      deviceScaleFactor: 1,
      reducedMotion: 'no-preference',
    })
    const ctx = await open({ context, lang: 'ru', extra: '&clock=manual' })
    const { top, page, state, hit, at, find, reload, shot } = ctx
    const { win, read, tick } = player(ctx)
    page.setDefaultTimeout(18000)
    const capture = async (label, ms = 410) => {
      await shot(label, ms)
      log.shots.push(label)
    }
    // Keep exact, checksummed journal bytes for local motion checks against
    // the standalone build. No cookies, profile edits or QA commands in it.
    async function checkpoint(label, verify) {
      const { origins } = await context.storageState()
      assert.equal(origins.length, 1)
      const saved = origins[0].localStorage
        .filter(({ name }) => ['little-bloom:17:a', 'little-bloom:17:b'].includes(name))
        .map(({ value }) => ({ raw: value, entry: JSON.parse(value) }))
        .sort((a, b) => b.entry.revision - a.entry.revision)[0]
      assert.equal(saved.entry.version, 17)
      verify(saved.entry.snapshot)
      await writeFile(folder + '/scene-' + label + '.json', saved.raw)
    }
    const start = await state()
    await at('world')
    assert.deepEqual(
      [start.cleared, start.wins, start.attempts, start.garden.known.length],
      [75, 144, 144, 9],
    )
    assert.equal(start.display.entries.length, 1)
    assert.equal(start.display.entries[0].bouquet.name, 'Лепестки рассвета')
    assert.equal(start.garden.pots.length, 0)
    await capture('estate')
    const house = async () => {
      await at('world')
      await hit('garden')
      await hit('greenhouse')
      await at('greenhouse')
    }
    const plant = async (id, cost, duration) => {
      const prev = await state()
      if (id !== coral) {
        await house()
        await hit('catalogue')
        await hit('species', tables.bloom.garden.species.indexOf(id.split('.')[0]))
        await hit('color', id)
      }
      await at('recipe')
      const flowers = await top
        .locator('.equation [data-bloom]')
        .evaluateAll((nodes) => nodes.map((x) => x.dataset.bloom))
      assert.equal(flowers.at(-1), id)
      assert.ok(flowers.slice(0, -1).every((x) => prev.garden.known.includes(x)))
      if (id === coral) {
        assert.deepEqual(flowers, [peach, tulip, coral])
        assert.equal(await top.locator('.parent .mark').count(), 2)
        assert.match(await top.locator('.recipe-meta').innerText(), /3[\s\S]+5 /)
        await capture('recipe')
      }
      await hit('to-house', id)
      await at('greenhouse')
      if (id === coral) await capture('greenhouse')
      await hit('plant', id)
      const now = await state()
      const pot = now.garden.pots.find((x) => x.id === id)
      assert.equal(pot.left, duration)
      assert.equal(prev.sun - now.sun, cost)
      log.plants.push({ flowers, cost, duration, serial: pot.serial })
      if (id === coral) {
        assert.equal(now.display.draft.pending, coral)
        await capture('growing')
      }
      await hit('home')
      await at('world')
    }
    const harvest = async (id, fromResult = false) => {
      if (fromResult) {
        await at('result')
        await hit('ripe')
      } else await house()
      await at('greenhouse')
      const prev = await state()
      const pot = prev.garden.pots.find((x) => x.id === id)
      assert.equal(pot.left, 0)
      if (fromResult)
        await checkpoint('garden', (p) => {
          assert.ok(p.payout)
          assert.deepEqual(p.garden.pots, prev.garden.pots)
          assert.equal(p.display.draft.value.name, title)
        })
      if (!fromResult) await hit('pot', pot.slot)
      await hit('harvest', pot.serial)
      await at('crop')
      const now = await state()
      assert.equal(now.garden.known.length, prev.garden.known.length + 1)
      assert.equal(now.garden.known.at(-1), id)
      if (fromResult) {
        await capture('crop')
        await hit('return-draft')
        await at('colors')
      } else {
        await hit('back')
        await hit('home')
        await at('world')
      }
    }
    const replay = async (level, final = false) => {
      await at('world')
      const before = await state()
      await hit('map')
      await hit('zone', 0)
      await at('world')
      await top.locator('.level-rail:not([hidden])').waitFor()
      while (await find('earlier').isEnabled()) await hit('earlier')
      await hit('prepare', level)
      await at('prepare')
      await hit('launch')
      await at('counter')
      const { run } = await state()
      assert.equal(run.plan.level, level)
      const count = await win()
      const after = await state()
      const receipt = after.payout
      assert.equal(after.wins, before.wins + 1)
      assert.equal(receipt.firstLevel, false)
      assert.equal(receipt.firstShift, false)
      assert.equal(receipt.served, count)
      for (const p of before.garden.pots) {
        const q = after.garden.pots.find((x) => x.serial === p.serial)
        assert.equal(q.left, Math.max(0, p.left - 1))
      }
      const bud = after.garden.pots.find((x) => x.id === coral)
      log.shifts.push({ attempt: after.attempts, shift: run.plan.id, count, left: bud?.left })
      console.log(
        run.plan.id,
        'harvest in',
        after.garden.pots.map((p) => [p.id, p.left]),
      )
      if (bud?.left === 1) {
        await reload()
        await at('result')
        await tick(120)
        assert.deepEqual(await state(), after)
        await capture('fourth-win')
      }
      if (!final) {
        await hit('end-home')
        await at('world')
      }
    }

    // Peach needs a second parent species. The campaign already unlocked the
    // pink peony and yellow chrysanthemum, so no gift, advert or other path is required.
    // The story peony supplies the pigment but does not consume the pink lesson.
    await plant(pink, 0, 1)
    await plant(orange, 3, 2)
    await replay(1)
    await harvest(pink)
    await replay(2)
    await harvest(orange)
    await plant(peach, 3, 3)
    for (const l of [1, 2, 3]) await replay(l)
    await harvest(peach)
    await reload()
    await at('world')
    await hit('pavilion')
    await at('pavilion')
    await hit('display')
    await at('display')
    await hit('invest', 'display')
    await hit('invest-buy', 'display')
    await hit('back')
    await hit('new-design')
    await at('editor')
    await top.locator('input').fill(title)
    for (const [i, id] of [white, tulip, lavender].entries()) {
      await hit('flowers', '')
      await hit('species', i)
      await hit('color', id)
      await hit('choose', id)
      if (i < 2) await hit('plus', id)
    }
    await hit('accent', lavender)
    for (const style of ['waterfall', 'crown', 'classic', 'cloud']) {
      await hit('shape', style)
      const value = (await state()).display.draft.value
      assert.deepEqual(value.bySlot, canonical.bySlot)
      assert.equal(value.main, lavender)
      assert.equal(value.shape, style)
      await capture('shape-' + style)
    }
    assert.equal((await top.locator('.price .currency').innerText()).trim(), '35')
    const draft = (await state()).display.draft.value
    assert.deepEqual([draft.name, draft.paper, draft.ribbon, draft.charm], [title, 'cream', 'red', null])
    await checkpoint('studio', (p) => assert.deepEqual(p.display.draft.value, draft))
    await hit('flowers', white)
    await at('colors')
    await capture('colors')
    await hit('color', coral)
    await plant(coral, 3, 5)
    await reload()
    await at('world')
    assert.deepEqual((await state()).display.draft.value, draft)
    for (const level of [1, 2, 3, 4, 5]) await replay(level, level === 5)
    assert.equal(new Set(log.shifts.slice(-5).map((x) => x.shift)).size, 5)
    await harvest(coral, true)
    assert.deepEqual((await state()).display.draft.value, draft)
    await capture('return')
    await hit('choose', coral)
    await at('editor')
    await capture('coral')
    await hit('commit')
    await at('display')
    const shop = (await state()).display
    const entry = shop.entries.find((e) => e.bouquet.name === title)
    const id = entry.bouquet.id
    assert.deepEqual(entry.bouquet.bySlot, [lavender, tulip, tulip, coral, coral])
    assert.equal(entry.sales, 0)
    assert.equal(shop.draft, undefined)
    await capture('saved')
    assert.equal(await top.locator('button.close').count(), 1, 'No way back to the garden from the showcase')

    await hit('feature', id)
    await hit('assortment', id)
    await hit('apply-stock')
    await at('display')
    await hit('back')
    await at('greenhouse')
    await hit('home')
    await at('world')
    await reload()
    await at('world')
    const ready = await state()
    assert.equal(ready.payout, undefined)
    assert.equal(ready.display.featured, id)
    assert.deepEqual(ready.display.entries.at(-1), entry)
    await hit('pavilion')
    await hit('free')
    await hit('difficulty', 1)
    await hit('event', 'flora')
    await capture('free')
    await hit('launch-free')
    await at('counter')
    const plan = (await state()).run.plan
    assert.deepEqual(plan.buckets.map((b) => b.id).sort(), [tulip, coral, lavender].sort())
    const orders = plan.guests.flatMap((g) => g.orders)
    const matching = orders.filter((o) => o.signature === id)
    assert.ok(
      matching.length,
      'Flora day should bring at least one request for the featured bouquet with this seed',
    )
    for (const o of matching) assert.deepEqual(o.bouquet, entry.bouquet)
    const index = orders.indexOf(matching[0])
    const paid = await win({
      [index]: {
        beforePick: async (target) => {
          const before = await read()
          await reload()
          await at('counter')
          assert.deepEqual(await read(), before)
          await checkpoint('counter', (p) => {
            const order = p.run.guests.flatMap((g) => g.orders).find((o) => o.id === target.id)
            assert.equal(order.signature, id)
            assert.deepEqual(order.bouquet, entry.bouquet)
            assert.equal(p.run.tray.stems.length, 0)
          })
          await hit('order', target.id)
          await at('ticket')
          await capture('ticket')
          await hit('back')
          await at('counter')
          assert.deepEqual(await read(), before)
        },
        stems: () => capture('order', 710),
        paper: async (r) => {
          await tick(r.tray.left / 2)
          const half = await read()
          await reload()
          await at('counter')
          assert.deepEqual(await read(), half)
          await capture('paper')
        },
        beforeGive: () => capture('ready'),
        afterGive: () => capture('hand-off', 145),
      },
    })
    await capture('free-receipt')
    const result = await state()
    const sold = result.display.entries.find((e) => e.bouquet.id === id)
    assert.equal(result.payout.served, paid)
    assert.equal(sold.sales, matching.length)
    assert.equal(result.payout.signatures, sold.sales)
    assert.ok(sold.revenue > 0)
    assert.equal(result.ads.credited, 0)
    await reload()
    await at('result')
    assert.deepEqual(await state(), result)
    await hit('end-home')
    await hit('pavilion')
    await hit('display')
    await capture('sales')
    await hit('back')
    await at('pavilion')
    const data = {
      browser: browser.version(),
      source: 'qa/lb10/campaign/finish.json',
      ...log,
      orders: orders.length,
      sales: sold.sales,
      revenue: sold.revenue,
      day: plan.id,
      attempt: result.attempts,
    }
    await writeFile(folder + '/report.json', JSON.stringify(data, null, 2))
    await writeFile(
      folder + '/earned.json',
      JSON.stringify({ storage: await context.storageState(), sales: sold.sales, attempt: result.attempts }),
    )
    console.log(
      'After 75 · 4 discoveries, 10 replay shifts, 5 different wins with coral, publication and sale',
      sold.sales,
      '×',
      sold.revenue / sold.sales,
      'coins, persisted',
    )
    await context.close()
  },
  { folder: 'summer' },
)
