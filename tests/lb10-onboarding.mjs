// Run after any wall-clock measurements with node tests/lb10-onboarding.mjs [2 5 8 11 31 51].
// Fixtures set the starting level. All choices use the live UI. Only game time advances manually.
import assert from 'node:assert/strict'
import data from '../BALANCE.json' with { type: 'json' }
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'

const sizes = [[568, 320], [844, 390], [1024, 768]]
const levels = [2, 5, 8, 11, 31, 51]
// Resume a stopped matrix at the first unfinished case without repeating earlier profiles.
const args = process.argv.slice(2)
const from = args.find((s) => s.startsWith('--from='))?.slice(7)
const selected = args.filter((s) => !s.startsWith('--from=')).map(Number)
assert.ok(selected.every(n => levels.includes(n)), 'Pass only level numbers ' + levels.join(', '))

// Page numbers here are what a player reads in the expanded ticket, starting at one.
// In level 31, only the plant is new. The first hidden ribbon is on ticket two.
const route = {
  2: [{ first: 'daisy.white' }],
  5: [{ first: 'daisy.white' }],
  8: [{ first: 'daisy.white', charm: ['leaf', '', 'Лист', 'Leaf'] }],
  11: [{ first: 'lavender.violet', paper: ['lilac', '2/2', 'Сиреневая', 'Lilac'] }],
  31: [
    { first: 'forgetmenot.blue', paper: ['sky', '1/2', 'Голубая', 'Sky'] },
    { ribbon: ['blue', '2/2', 'Голубая', 'Blue'] },
    { paper: ['lilac', '2/2', 'Сиреневая', 'Lilac'] },
  ],
  51: [
    { first: 'peony.pink', paper: ['wine', '3/3', 'Бордовая', 'Burgundy'], ribbon: ['blue', '2/3', 'Голубая', 'Blue'] },
    { paper: ['pearl', '2/3', 'Жемчужная', 'Pearl'] },
    { charm: ['butterfly', '2/2', 'Бабочка', 'Butterfly'] },
  ],
}

async function hittable(button) {
  assert.ok(await button.isEnabled(), 'Expected enabled control')
  assert.ok(await button.isVisible(), 'Expected visible control')
  const hit = await button.evaluate((node) => {
    const { left, right, top, bottom } = node.getBoundingClientRect()
    return node.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
  })
  assert.ok(hit, 'Covered control ' + (await button.getAttribute('aria-label')))
}

async function inspect(ctx, tag) {
  const issues = await ctx.top.evaluate((root) => {
    const errors = []
    const visible = (query) => [...root.querySelectorAll(query)].filter(n => n.getBoundingClientRect().width)
    const notes = visible('.sb-guide,.sb-flash')
    const objects = visible('.sb-ticket,.sb-stem,.sb-bell,.sb-slot,.sb-tray,.sb-pager,.sb-wallet,.sb-level,.sb-clock,.sb-status,.sb-boost,.sb-pause')
    for (const n of [...notes, ...visible('.sb-materials > span,.sb-stems > span')]) {
      const a = n.getBoundingClientRect()
      if (a.x < -1 || a.right > innerWidth + 1 || a.y < -1 || a.bottom > innerHeight + 1)
        errors.push(['outside viewport', n.innerText])
      if (n.scrollWidth > n.clientWidth + 2 || n.scrollHeight > n.clientHeight + 2)
        errors.push(['clipped', n.innerText])
      if (!notes.includes(n)) continue
      for (const other of [...objects, ...notes]) {
        if (n === other) continue
        const b = other.getBoundingClientRect()
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (w > 2 && h > 2) errors.push([n.innerText, other.className, Math.round(w), Math.round(h)])
      }
    }
    return errors
  })
  assert.deepEqual(issues, [], tag + ' ' + JSON.stringify(issues))
}

async function launch(ctx) {
  await ctx.hit('launch')
  await ctx.at('counter')
  await ctx.page.locator('#bloom:not([inert]) > .counter:not(.sb-paused)').waitFor()
  await ctx.page.waitForTimeout(430)
}

async function details(ctx, order, openWithBell, proof) {
  const before = await ctx.read()
  assert.deepEqual(before.tray.stems, [])
  if (openWithBell) await ctx.hit('hint')
  else await ctx.hit('order', order.id)
  await ctx.at('ticket')
  await ctx.tick(150)
  assert.deepEqual(await ctx.read(), before, 'Ticket view must freeze clock, patience, stock and queue')
  const materials = ctx.top.locator('.sb-materials > span')
  const printed = {}
  let index = 0
  for (const s of ['paper', 'ribbon', 'charm']) {
    if (!order.bouquet[s]) continue
    const row = materials.nth(index++)
    const page = row.locator('small')
    const number = (await page.count()) ? await page.innerText() : ''
    const label = (await row.innerText()).replace(number, '').trim()
    assert.ok(label, 'Missing ' + s + ' name')
    printed[s] = { label, number }
  }
  await inspect(ctx, proof)
  if (proof) await ctx.shot(proof)
  await ctx.hit('back')
  await ctx.at('counter')
  await ctx.page.locator('#bloom:not([inert]) > .counter:not(.sb-paused)').waitFor()
  await ctx.tick(0.25)
  assert.ok((await ctx.read()).elapsed > before.elapsed, 'Closing a ticket must resume the counter')
  return printed
}

async function serveTicket(ctx, level, index, lang, prefix) {
  const { top, page, hit, read, find, tick, shot } = ctx
  const verify = route[level][index]
  const order = (await read()).guests.find(g => !g.special).orders[0]
  const b = order.bouquet
  if (verify.first) assert.ok(b.bySlot.includes(verify.first))
  const ru = lang === 'ru'
  const tag = prefix + '-order-' + (index + 1)
  await hittable(find('hint'))
  assert.equal(await find('hint').getAttribute('aria-label'), ru ? 'Подсказка' : 'Hint')
  await hittable(find('order', order.id))
  const guide = top.locator('.sb-guide')
  if (level === 2) {
    assert.equal(await guide.innerText(), ru ? 'Откройте заказ. Время остановится' : 'Tap an order. Time will pause.')
    assert.ok(await find('order', order.id).evaluate(el => el.classList.contains('sb-lesson')))
    await inspect(ctx, tag)
    await shot(tag + '-invite')
  }
  const names = await details(ctx, order, index > 0, tag + '-details')
  if (level === 2) {
    assert.deepEqual(await details(ctx, order, true), names, 'Bell on an empty tray must open the first order')
    assert.ok(await guide.isVisible())
  }
  for (const id of b.bySlot) {
    const stock = (await read()).buckets.find(k => k.id === id)
    if (!stock.stock) await tick(stock.left + 0.01)
    await hit('stem', id)
  }
  const prepared = await read()
  assert.equal(prepared.tray.stems.length, b.bySlot.length)
  if (level === 2) {
    assert.match(await guide.innerText(), ru ? /Колокольчик/ : /bell/)
    assert.ok(await find('hint').evaluate(el => el.classList.contains('sb-lesson')))
  }
  for (const s of ['paper', 'ribbon', 'charm']) {
    if (!b[s]) continue
    const { label, number } = names[s]
    const picker = find(s, b[s])
    const position = top.locator('[data-shelf="' + s + '"] .sb-pager > span')
    if (verify[s]) {
      const [id, fraction, nameRu, nameEn] = verify[s]
      assert.deepEqual([b[s], number, label], [id, fraction, ru ? nameRu : nameEn])
    }
    const hidden = !(await picker.count())
    if (verify[s] && number) {
      const expected = level === 51 && index === 1 && s === 'paper' ? '3/3' : '1/' + number.split('/')[1]
      assert.equal(await position.innerText(), expected, tag + ' initial page for ' + s)
      assert.equal(hidden, expected !== number, tag + ' initial visibility for ' + s)
    }
    if (hidden) {
      const initial = await position.innerText()
      assert.notEqual(initial, number)
      if (level === 11 && s === 'paper') {
        assert.equal(initial, '1/2')
        await hit('nextMaterial', s)
        assert.equal(await position.innerText(), '2/2')
        await hittable(picker)
        await hit('prevMaterial', s)
        assert.equal(await position.innerText(), initial)
        assert.equal(await picker.count(), 0)
      }
    }
    const before = await read()
    await hittable(find('hint'))
    await hit('hint')
    const flash = top.locator('.sb-flash')
    assert.ok(await flash.isVisible())
    const message = await flash.innerText()
    assert.ok(message.includes(label), tag + ' ' + s + ' ' + message + ' vs ' + label)
    assert.deepEqual(await read(), before, 'Bell must not change the tray or charge for the suggested material')
    if (number) assert.equal(await position.innerText(), number)
    await hittable(picker)
    assert.ok((await picker.getAttribute('aria-label')).includes(label))
    await inspect(ctx, tag + '-' + s)
    if (hidden || verify[s] || (level === 2 && s === 'paper')) await shot(tag + '-' + s + '-hint')
    await hit(s, b[s])
    const picked = await read()
    assert.equal(picked.tray[s], b[s])
    if (picked.tray.job) await tick(picked.tray.left + 0.01)
  }
  await hit('order', order.id)
  const after = await read()
  assert.equal(after.score.served, index + 1)
  assert.equal(after.score.errors, 0)
  assert.equal(after.score.lost, 0)
  if (level === 2) assert.equal(await guide.isVisible(), false)
  if (index + 1 < route[level].length) await page.waitForTimeout(900)
}

// The full clean-profile journey lives in lb10-world.mjs. Here we recheck both
// translations on the narrow phone, including a real deferral, reload and return.
async function deferGift(ctx, lang, prefix) {
  const { win, at, hit, state, top, page, reload, shot } = ctx
  await win()
  await hit('more')
  await at('prepare')
  await launch(ctx)
  assert.equal((await state()).run.plan.id, 'L05-S2')
  await win()
  await hit('more')
  await at('seeds')
  const later = top.locator('.choices [data-act="gift-later"]')
  await hittable(later)
  assert.equal(await later.innerText(), lang === 'ru' ? 'Позже' : 'Later')
  await shot(prefix + '-gift')
  await later.tap()
  await at('world')
  await reload()
  await at('world')
  const deferred = await state()
  assert.equal(deferred.cleared, 5)
  assert.ok(deferred.giftDeferred)
  assert.equal(deferred.garden.pots.length, 0)
  const shortcut = top.locator('.seed-shortcut [data-act="seeds"]')
  await page.waitForTimeout(360)
  await hittable(shortcut)
  await shot(prefix + '-deferred')
  await shortcut.tap()
  await at('seeds')
  await hit('gift-now')
  await at('greenhouse')
  await hit('plant', 'daisy.yellow')
  const planted = await state()
  // A plant task can be the second stamp objective. Its reward is independent of seed cost.
  const stamps = planted.mail.activeDays - deferred.mail.activeDays
  assert.ok(stamps === 0 || stamps === 1)
  assert.equal(planted.sun, deferred.sun + stamps * data.bloom.mail.taskSun, 'The deferred seed must still be free')
  assert.deepEqual(planted.garden.pots.map(p => [p.id, p.left]), [['daisy.yellow', 1]])
}

await inBrowser(async ({ open }) => {
  let started = !from
  for (const lang of ['ru', 'en']) {
    for (const level of selected.length ? selected : levels) {
      for (const size of sizes) {
        if (level === 5 && size[0] !== 568) continue
        const prefix = 'level-' + level + '-' + lang + '-' + size[0]
        if (prefix === from) started = true
        if (!started) continue
        const g = await open({ lang, size, fixture: 'level-' + (level - 1), extra: '&clock=manual', reduced: false })
        const ctx = { ...g, ...player(g) }
        ctx.page.setDefaultTimeout(18000)
        await ctx.at('world')
        await ctx.hit('prepare', level)
        await ctx.at('prepare')
        assert.ok(await ctx.top.locator('.prep-base').isVisible())
        if (level === 5) {
          await ctx.hit('goalGuide')
          await ctx.at('goalGuide')
          assert.match(await ctx.top.innerText(), /50%/)
          await ctx.hit('back')
          await ctx.at('prepare')
        }
        await launch(ctx)
        assert.equal((await ctx.state()).run.plan.level, level)
        for (let i = 0; i < route[level].length; i++) await serveTicket(ctx, level, i, lang, prefix)
        if (level === 5) await deferGift(ctx, lang, prefix)
        await ctx.page.close()
        console.log(prefix, 'OK')
      }
    }
  }
  assert.ok(started, 'Unknown --from target ' + from)
}, { folder: 'onboarding-checks' })
