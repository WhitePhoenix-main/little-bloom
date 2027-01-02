import assert from 'node:assert/strict'
import { inBrowser, sizes } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import data from '../BALANCE.json' with { type: 'json' }
const { garden, rules, world } = data.bloom
const collection = process.argv.includes('--collection'),
  views = process.argv.includes('--views')
const ids = ['rainbow', 'family', ...garden.colors, ...garden.specialHarmony]
const whole = async (ctx, label, shot = true) => {
  const { top, audit } = ctx
  await audit(label, true)
  const clipped = await top.evaluate((el) =>
    [
      ...el.querySelectorAll(
        '.panel-body,.garden-card strong,.harmony-card small,.work-card strong,.fount-stats,.grow-sample strong',
      ),
    ].flatMap((b) => {
      const dx = b.scrollWidth - b.clientWidth,
        dy = b.scrollHeight - b.clientHeight
      return dx > 2 || dy > 2 ? [[b.className, dx, dy]] : []
    }),
  )
  assert.deepEqual(clipped, [], label + ' ' + JSON.stringify(clipped))
  if (shot) await ctx.shot(label, 90)
}
async function overview(open) {
  for (const size of sizes)
    for (const lang of ['ru', 'en']) {
      const ctx = await open({ size, lang, fixture: 'level-55' })
      const { hit, at, page, state } = ctx
      const verify = (key) => whole(ctx, key + '-' + lang + '-' + size.join('x'))
      await hit('garden')
      await at('garden')
      await verify('garden')
      await hit('work-garden')
      await at('workGarden')
      await verify('work')
      await hit('working', 7)
      await at('working')
      await hit('back')
      await hit('back')
      await hit('breeding')
      await verify('workshop')
      await hit('pair-mode', 'copy')
      await verify('transfer')
      await hit('pair-idea')
      await hit('pick-parent', 0)
      await at('colors')
      await hit('back')
      await hit('back')
      await hit('album')
      await verify('album')
      await hit('friends')
      await at('friends')
      await hit('back')
      await at('album')
      await hit('catalogue')
      await at('colors')
      await hit('back')
      await hit('harmonies')
      await at('harmonies')
      for (let i = 0; i < Math.ceil(ids.length / world.harmonyPage); i++) {
        await verify('harmony-' + i)
        if (i === 2) {
          await hit('harmony-entry', i * world.harmonyPage + 3)
          await verify('unseen')
          await hit('back')
        }
        await hit('leaf-through', 1)
      }
      await hit('back')
      await hit('back')
      await hit('fountain')
      await at('fountain')
      await verify('sun')
      await hit('decor')
      await at('decor')
      await verify('beds')
      await hit('harmonies')
      await hit('harmony-entry', 0)
      await verify('detail')
      await hit('arrange')
      await at('decor')
      await verify('arranged')
      assert.equal((await state()).garden.filled.length, 1)
      await hit('trade')
      await verify('trade')
      if (size[0] === 844) {
        await page.setViewportSize({ width: 390, height: 844 })
        await page.waitForFunction(() => document.querySelector('#rotate').open && window.bloom.locked)
        await ctx.shot('turn-' + lang)
        await page.setViewportSize({ width: 844, height: 390 })
        await page.waitForFunction(() => !window.bloom.locked)
        await at('trade')
      }
      console.log(
        'F · garden, all album pages, tutorial, transfer, planter and fountain',
        lang,
        size.join('x'),
      )
      await page.close()
    }
}
async function breeding(open) {
  const ctx = await open({ size: [844, 390], fixture: 'level-10', extra: '&clock=manual' })
  const { hit, at, top, state, reload, shot, page } = ctx
  const initial = await state()
  const { win } = player(ctx)
  await hit('garden')
  await hit('breeding')
  const result = () => top.locator('.solution .bloom').getAttribute('data-bloom')
  assert.equal(await result(), 'daisy.pink')
  await hit('reverse')
  assert.equal(await result(), 'tulip.pink')
  await hit('pick-parent', 0)
  await hit('species', 0)
  await hit('color', 'daisy.white')
  await hit('choose')
  await at('breeding')
  assert.equal(await top.locator('.solution .bloom').count(), 0)
  await hit('pick-parent', 0)
  await hit('species', 1)
  await hit('choose')
  await hit('pair-house')
  await at('greenhouse')
  assert.deepEqual(
    await top.locator('.equation [data-bloom]').evaluateAll((nodes) => nodes.map((el) => el.dataset.bloom)),
    ['tulip.red', 'daisy.white', 'tulip.pink'],
  )
  await shot('tutorial')
  await hit('plant')
  assert.equal((await state()).sun, initial.sun)
  await reload()
  await at('world')
  await hit('garden')
  await hit('breeding')
  await hit('pick-parent', 0)
  await hit('species', 0)
  await hit('choose')
  await hit('pick-parent', 1)
  await hit('species', 1)
  await hit('choose')
  assert.equal(await result(), 'daisy.pink')
  await shot('same-shade')
  await hit('pair-house')
  await at('greenhouse')
  assert.equal(await ctx.find('plant').count(), 0)
  await hit('home')
  for (let i = 0; i < garden.mixShifts.pink; i++) {
    await at('world')
    await hit('prepare', 11 + i)
    await hit('launch')
    await at('counter')
    await win()
    if (!i) {
      await reload()
      assert.equal((await state()).garden.pots[0].left, 1)
    }
    if (i < garden.mixShifts.pink - 1) await hit('end-home')
  }
  await hit('ripe')
  await hit('harvest')
  await hit('back')
  await hit('home')
  const before = await state()
  assert.ok(before.garden.known.includes('tulip.pink'))
  assert.equal(before.garden.active[1], 'tulip.red')
  await hit('garden')
  await hit('breeding')
  await hit('pair-mode', 'copy')
  for (const [idx, s, id] of [
    [0, 0, 'daisy.white'],
    [1, 1, 'tulip.pink'],
  ]) {
    await hit('pick-parent', idx)
    await hit('species', s)
    await hit('color', id)
    await hit('choose')
  }
  assert.equal(await result(), 'daisy.pink')
  await hit('pair-house')
  await shot('transfer-confirm')
  const wallet = (await state()).sun
  await hit('plant')
  const planted = await state()
  assert.equal(planted.sun, wallet - garden.transfer[0])
  assert.equal(planted.garden.pots[0].left, garden.transfer[1])
  await hit('quicken', 0)
  await hit('harvest')
  await hit('use-crop')
  await hit('home')
  await reload()
  assert.equal((await state()).garden.active[0], 'daisy.pink')
  await hit('garden')
  await hit('decor')
  for (const [idx, s, id] of [
    [0, 0, 'daisy.white'],
    [1, 0, 'daisy.pink'],
    [2, 1, 'tulip.pink'],
  ]) {
    await hit('pick-bed', idx)
    await hit('species', s)
    await hit('color', id)
    await hit('choose')
    await at('decor')
  }
  await shot('by-hand')
  const then = await state()
  assert.equal(then.garden.filled.length, 1)
  await hit('clear-bed', 0)
  await hit('pick-bed', 2)
  await hit('species', 0)
  await hit('color', 'daisy.white')
  await hit('choose')
  assert.equal((await state()).sun, then.sun)
  console.log('F · two shifts, no cost for tutorial, transfer, active variety and manual planter')
  await page.close()
}
async function arrangements(open) {
  const ctx = await open({ size: [1440, 810], fixture: 'album' })
  const { page, at, hit, shot, state, reload, find } = ctx
  const start = await state()
  assert.equal(start.garden.known.length, 117)
  await hit('garden')
  await hit('album')
  await shot('full-album')
  await hit('harmonies')
  for (let i = 0; i < ids.length; i++) {
    if (i) await hit('harmonies')
    for (let j = 0; j < Math.floor(i / world.harmonyPage); j++) await hit('leaf-through', 1)
    await hit('harmony-entry', i)
    await hit('aim', i % garden.bedsAfter.length)
    await at('harmonyDetail')
    if (i === ids.length - 1) await shot('three-legends')
    await hit('arrange')
    await at('decor')
    const p = await state()
    assert.ok(p.garden.harmonies.includes(ids[i]), ids[i])
    assert.equal(new Set(p.garden.beds.flat()).size, p.garden.beds.flat().length)
    if (i % 5 === 0) await whole(ctx, 'complete-bed-' + i)
  }
  await hit('see-bed', 0)
  const before = await state()
  assert.equal(before.garden.harmonies.length, 23)
  assert.equal(before.garden.filled.length, 6)
  assert.equal(before.sun, start.sun + rules.sunPerBed * 6)
  await hit('trade')
  await hit('swap-beds', 1)
  const after = await state()
  assert.equal(after.sun, before.sun)
  assert.equal(after.garden.record, before.garden.record)
  assert.deepEqual(after.garden.beds[1], before.garden.beds[0])
  await hit('pick-bed', 0)
  const id = after.garden.beds[0][0]
  await hit('species', garden.species.indexOf(id.split('.')[0]))
  await hit('color', id)
  await hit('choose')
  await at('relocate')
  await shot('move')
  await hit('back')
  await at('colors')
  await hit('choose')
  await hit('relocate')
  const swapped = await state()
  assert.equal(swapped.garden.beds[1][0], id)
  assert.deepEqual(swapped.garden.beds[0][0], after.garden.beds[1][0])
  await hit('fountain')
  await shot('fountain-record')
  await reload()
  await at('world')
  assert.deepEqual((await state()).garden, swapped.garden)
  await hit('garden')
  await hit('album')
  await shot('all-harmonies')
  await hit('back')
  await hit('breeding')
  assert.equal(await find('pair-idea').count(), 0)
  assert.ok(await find('pair-house').isDisabled())
  console.log(
    'F · 117-variety fixture, 23 arrangements, 6 first fills, swap, relocate, reload, record',
    swapped.garden.record,
  )
  await page.close()
}
await inBrowser(
  async ({ open }) => {
    if (!views) {
      await breeding(open)
      await arrangements(open)
    }
    if (!collection) await overview(open)
  },
  { folder: 'garden' },
)
