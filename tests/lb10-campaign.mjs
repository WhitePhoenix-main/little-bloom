import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import data from '../BALANCE.json' with { type: 'json' }
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
const { campaign, rules } = data.bloom
const challenge = process.argv.includes('--milestones')
const finals = campaign.filter((l) => l.level % rules.chapterSize === 0)
const scenes = [1, 5, 10, 15, 20, 24, 25, 26, 30, 35, 40, 45, 50, 51, 55, 60, 65, 70, 75]
const sizes = [
  [844, 390],
  [1024, 768],
  [1440, 810],
]
const goalCount = campaign.flatMap((l) => l.shifts).length
const started = performance.now()
const summary = []
const phrases = []
const rows = challenge ? finals : campaign
const extra = '&clock=manual'
async function route(ctx, level) {
  const { at, top, hit } = ctx
  let screen = await top.getAttribute('data-page')
  if (screen === 'seeds') {
    await hit('gift-later')
    await at('world')
    screen = 'world'
  }
  if (screen === 'party') {
    await hit('home')
    await at('world')
    screen = 'world'
  }
  if (screen === 'world') await hit('prepare', level)
  await at('prepare')
}
async function follow(ctx, l, folder) {
  const { page, at, hit, shot, state, reload, top, audit } = ctx
  const { win, read } = player(ctx)
  const { level, shifts } = l
  const special = level % rules.chapterSize === 0
  for (const [part, s] of shifts.entries()) {
    const last = part === shifts.length - 1,
      finale = last && level === campaign.length
    await route(ctx, level)
    assert.equal(await page.evaluate(() => window.bloom.top.id), level + '.' + part)
    const capture = scenes.includes(level) && (last || special)
    if (capture) {
      await audit('Prepare ' + s.id)
      await shot('brief-' + s.id)
    }
    if (finale) {
      await hit('finale')
      await at('editor')
      const name = challenge ? 'Мёд и звёзды' : 'Лепестки рассвета'
      await top.locator('input').fill(name)
      await hit('shape', 'cloud')
      await shot('final-design', 400)
      await hit('commit')
      await at('prepare')
      const profile = await state()
      assert.equal(profile.finale.name, name)
      assert.equal(profile.finale.shape, 'cloud')
      assert.equal(profile.display.entries.length, 0)
      await shot('final-brief')
    }
    const wallet = (await state()).coins
    await hit('launch')
    await at('counter')
    const p = await state()
    const run = p.run
    assert.equal(run.plan.id, s.id)
    assert.equal(run.plan.shop, s.shop)
    assert.ok(!run.plan.prep && !run.plan.active)
    const expected = run.plan.guests.flatMap((g) => g.orders)
    if (finale) assert.deepEqual(expected.at(-1).bouquet, p.finale)
    if (capture) await shot('orders-' + s.id, 220)
    const o = {}
    if (special) {
      o[0] = {
        paper: async () => {
          const snapshot = await read()
          await reload()
          await at('counter')
          assert.deepEqual(await read(), snapshot)
        },
      }
      o[expected.length - 1] = {
        beforeGive: async () => {
          await shot('showpiece-' + s.id, 150)
        },
      }
    }
    const n = await win(o)
    const won = await state()
    await at('result')
    const r = won.payout
    assert.equal(r.firstShift, true)
    assert.equal(r.firstLevel, last)
    assert.equal(r.level, level)
    assert.equal(r.part, part)
    assert.equal(r.served, n)
    assert.equal(n, expected.length)
    assert.equal(r.stars, last ? 3 : 0)
    assert.equal(r.base + r.bonus, s.firstWinTargetCoins)
    assert.ok(won.coins >= wallet + r.coins)
    assert.equal(won.cleared, last ? level : level - 1)
    assert.equal(won.ads.credited, 0)
    assert.equal(won.garden.serial, 0)
    if (capture) {
      await audit('Result ' + s.id)
      await shot('result-' + s.id, 510)
    }
    if (special) {
      await reload()
      await at('result')
      const again = await state()
      assert.deepEqual(again.payout, r)
      assert.deepEqual(again.marks, won.marks)
      assert.equal(again.coins, won.coins)
      assert.equal(again.sun, won.sun)
    }
    if (finale) {
      assert.equal(won.display.entries.length, 1)
      assert.deepEqual(won.display.entries[0].bouquet, { ...won.finale, id: 'bouquet-1' })
      assert.deepEqual(
        won.pavilion.kinds.map((i) => won.garden.active[i]).slice(0, won.finale.stems.length),
        won.finale.stems.map((t) => t.id),
      )
    }
    summary.push({
      id: s.id,
      n,
      shop: r.shop,
      stars: r.stars,
      starsGained: r.gained,
      base: r.base,
      premium: r.bonus,
      more: r.extra,
      chest: r.chest,
      sun: r.sun,
      seconds: r.elapsed,
    })
    await hit('more')
    if (last && special) {
      await at('party')
      await shot('party-' + level, 720)
      const text = await top.innerText()
      assert.ok(text.trim().length > 20)
      phrases.push(text)
      await hit('home')
      await at('world')
      await shot('estate-' + level)
    }
  }
  const count = summary.length
  await writeFile(
    folder + '/ledger.json',
    JSON.stringify({ route: challenge ? 'finals' : 'campaign', summary }, null, 2),
  )
  console.log(
    'Level',
    level,
    '·',
    count,
    'shifts /',
    summary.reduce((n, r) => n + r.n, 0),
    'bouquets /',
    summary.reduce((n, r) => n + r.starsGained, 0),
    'stars',
  )
}
await inBrowser(
  async ({ open, folder }) => {
    let ctx
    if (!challenge) ctx = await open({ size: [1440, 810], extra })
    for (const l of rows) {
      if (challenge)
        ctx = await open({ size: sizes[l.chapter - 1], extra, fixture: 'level-' + (l.level - 1) })
      await follow(ctx, l, folder)
      if (challenge) await ctx.page.close()
    }
    assert.equal(new Set(phrases).size, finals.length)
    if (!challenge) {
      const final = await ctx.state()
      assert.equal(summary.length, goalCount)
      assert.equal(new Set(summary.map((s) => s.id)).size, goalCount)
      assert.equal(final.cleared, campaign.length)
      assert.equal(final.wins, goalCount)
      assert.equal(final.attempts, goalCount)
      assert.equal(
        summary.reduce((n, r) => n + r.starsGained, 0),
        225,
      )
      assert.equal(
        summary.reduce((n, r) => n + r.base + r.premium + r.chest, 0),
        37800,
      )
      assert.equal(final.garden.known.length, 9)
      assert.ok(final.coins >= 37800)
      // Start the full pavilion journey on an actual no-breeding finish. The
      // saved origin is rebound to a new local server on the following run.
      const storage = await ctx.page.context().storageState()
      assert.equal(storage.cookies.length, 0)
      assert.equal(storage.origins.length, 1)
      await writeFile(folder + '/finish.json', JSON.stringify({ storage }))
      await ctx.page.close()
    }
    console.log(
      'E · browser with controlled clock, deliveries via real pointer input and no boosts, no ads, no breeding. Wall time',
      (performance.now() - started) / 1000,
    )
  },
  { folder: challenge ? 'chapters' : 'campaign' },
)
