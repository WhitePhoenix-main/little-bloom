import assert from 'node:assert/strict'
import { inBrowser, sizes } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import data from '../BALANCE.json' with { type: 'json' }
const { campaign, rules } = data.bloom
const extra = '&clock=manual'
async function follow(ctx, to, observe = false) {
  const { at, state, hit, shot, reload, top } = ctx
  const { win } = player(ctx)
  while ((await state()).cleared < to) {
    const p = await state()
    const { level, shifts } = campaign[p.cleared]
    const part = shifts.findIndex((s) => !p.marks[s.id])
    if ((await top.getAttribute('data-page')) === 'world') await hit('prepare', level)
    await at('prepare')
    assert.equal(await top.evaluate(() => window.bloom.top.id), level + '.' + part)
    if (observe && part === 0) await shot('start-' + level)
    await hit('launch')
    await at('counter')
    assert.equal((await state()).run.plan.id, shifts[part].id)
    const n = await win()
    const paid = await state()
    assert.equal(paid.payout.served, n)
    assert.equal(paid.payout.firstShift, true)
    assert.equal(paid.cleared, level - (part === shifts.length - 1 ? 0 : 1))
    if (part || paid.cleared === rules.gardenAfter) {
      await reload()
      await at('result')
      const reloaded = await state()
      assert.equal(reloaded.coins, paid.coins)
      assert.equal(reloaded.wins, paid.wins)
      assert.deepEqual(reloaded.marks, paid.marks)
    }
    console.log(shifts[part].id, 'paid', paid.payout.coins, 'for', n, 'orders, stars', paid.payout.stars)
    if (observe && paid.cleared === to) await shot('end-' + level)
    await hit('more')
  }
}
async function seeds() {
  await inBrowser(
    async ({ open }) => {
      const ctx = await open({ extra })
      const { page, at, top, state, hit, find, shot, reload, audit } = ctx
      const { win, read } = player(ctx)
      await at('world')
      await shot('opening')
      const p = await state()
      assert.deepEqual([p.coins, p.sun, p.cleared, p.attempts], [0, 0, 0, 0])
      await hit('zone', '0')
      await find('prepare', '1').first().waitFor()
      await shot('forest')
      assert.equal(await top.locator('.level-medal').count(), 5)
      await top.locator('.level-medal[data-act="prepare"]').click()
      await follow(ctx, 5, true)
      await at('seeds')
      await audit('Gift')
      await shot('gift')
      await hit('gift-later')
      await at('world')
      await reload()
      await at('world')
      assert.equal((await state()).garden.pots.length, 0)
      await hit('seeds')
      await at('seeds')
      await hit('gift-now')
      await at('greenhouse')
      await shot('yellow-seed')
      await hit('plant', 'daisy.yellow')
      const pot = (await state()).garden.pots[0]
      assert.equal(pot.left, 1)
      await hit('home')
      await at('world')
      await hit('prepare', '6')
      await hit('launch')
      await win()
      assert.equal((await state()).garden.pots[0].left, 0)
      await hit('ripe')
      await hit('harvest', pot.serial)
      await at('crop')
      await shot('yellow')
      await hit('use-crop', 'daisy.yellow')
      assert.equal((await state()).garden.active[0], 'daisy.yellow')
      await hit('home')
      await at('world')
      await shot('growing')
      await reload()
      await at('world')
      await hit('working', '0')
      await at('working')
      await shot('work-bed')
      const before = (await state()).gear
      await hit('varieties', '0')
      await at('colors')
      await shot('album')
      assert.equal(await find('choose', 'daisy.yellow').count(), 1)
      await hit('back')
      await hit('back')
      await hit('zone', '0')
      await hit('earlier')
      await hit('prepare', '5')
      await hit('launch')
      await at('counter')
      const r = await read()
      assert.equal(r.buckets[0].id, 'daisy.yellow')
      assert.ok(r.guests.flatMap((g) => g.orders).some((x) => x.bouquet.bySlot.includes('daisy.yellow')))
      await shot('yellow-order')
      await win({
        0: { beforeGive: async () => shot('yellow-ready'), afterGive: async () => shot('yellow-delivered') },
      })
      assert.equal((await state()).payout.firstLevel, false)
      assert.equal((await state()).payout.sun, 0)
      await hit('end-home')
      await at('world')
      assert.equal(await find('seeds').count(), 0)
      const counter = (await state()).garden
      assert.equal(counter.known.filter((k) => k === 'daisy.yellow').length, 1)
      assert.equal(counter.pots.length, 0)
      await hit('working', '0')
      await hit('sow', 'daisy.white')
      assert.equal((await state()).garden.active[0], 'daisy.white')
      assert.deepEqual((await state()).gear, before)
      await hit('back')
      await hit('overview')
      await follow(ctx, 10, true)
      assert.equal((await state()).gear.estate[0], 1)
      await hit('back')
      await at('world')
      await shot('ten')
      await page.close()
    },
    { folder: 'world' },
  )
}
const rotationText = {
  ru: ['Поверните экран', 'Для игры держите телефон или планшет горизонтально'],
  en: ['Rotate your screen', 'Hold your phone or tablet horizontally to play'],
}

async function checkSettings(ctx, initial, size) {
  const { page, hit, at, audit, shot } = ctx
  const language = () => page.locator('html').getAttribute('lang')
  assert.equal(await language(), initial)
  await hit('settings')
  await audit('Settings')
  await hit('language')
  const selected = initial === 'ru' ? 'en' : 'ru'
  assert.equal(await language(), selected)
  await hit('music')
  await hit('effects')
  await hit('back')
  if (size[0] !== 844) return

  // Name the photo after the language selected in Settings, not the launch URL.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForSelector('#rotate[open]')
  await page.waitForFunction(() => document.querySelector('#rotate img').naturalWidth > 0)
  assert.equal(await language(), selected)
  for (const [i, id] of ['rotate-title', 'rotate-help'].entries()) {
    const line = page.locator('#' + id)
    const visible = line.locator('span:visible')
    assert.equal(await visible.count(), 1)
    assert.equal(await visible.getAttribute('lang'), selected)
    assert.equal((await line.innerText()).trim(), rotationText[selected][i])
  }
  await shot('turn-' + selected)
  await page.setViewportSize({ width: size[0], height: size[1] })
  await page.waitForSelector('#rotate:not([open])', { state: 'attached' })
  await at('world')
  assert.equal(await language(), selected)
  console.log('Rotation', initial, '→', selected, '· title and description · 844×390 → 390×844 → 844×390')
}

async function travel(rotateOnly) {
  await inBrowser(
    async ({ open }) => {
      for (const size of rotateOnly ? [[844, 390]] : sizes) {
        for (const lang of ['ru', 'en']) {
          const ctx = await open({ size, lang, extra, fixture: 'level-55' })
          const { page, top, at, find, hit, shot, audit } = ctx
          await at('world')
          if (rotateOnly) {
            await checkSettings(ctx, lang, size)
            await page.close()
            continue
          }
          const tag = '-' + lang + '-' + size.join('x')
          await shot('world' + tag)
          await audit('Overview')
          const go = async (i) => {
            await hit('map')
            await at('map')
            await audit('Quick travel')
            if (i === 0) await shot('travel' + tag)
            await hit('zone', i)
            await at('world')
            await top.locator('.level-rail:not([hidden])').waitFor()
            assert.equal(await top.locator('.level-medal').count(), 5)
            await shot('zone-' + i + tag)
          }
          await go(0)
          await hit('prepare', 56)
          await at('prepare')
          assert.equal(await page.evaluate(() => window.bloom.top.id), '56.0')
          await hit('back')
          await hit('prepare', 21)
          await at('prepare')
          const previous = await page.locator('.estate-canvas').evaluate((e) => e.style.transform)
          await hit('back')
          assert.equal(await page.locator('.estate-canvas').evaluate((e) => e.style.transform), previous)
          await hit('earlier')
          assert.ok(await find('prepare', 16).count())
          await hit('later')
          assert.ok(await find('prepare', 21).count())
          await go(1)
          await go(2)
          await hit('overview')
          await checkSettings(ctx, lang, size)
          await page.close()
          console.log('Navigation + progress', tag)
        }
      }
    },
    { folder: 'world' },
  )
}
const rotateOnly = process.argv.includes('--rotate')
if (!rotateOnly && !process.argv.includes('--travel')) await seeds()
if (rotateOnly || !process.argv.includes('--seeds')) await travel(rotateOnly)
