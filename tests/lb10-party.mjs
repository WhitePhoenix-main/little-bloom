import assert from 'node:assert/strict'
import { inBrowser, sizes } from './lb10-browser.mjs'

const shows = [
  [25, 'wedding'],
  [50, 'lanterns'],
  [75, 'opening'],
]
const place = (page) => page.evaluate(() => window.bloom.stack.map((f) => [f.page, f.id]))
const wallet = (p) => [p.coins, p.sun, p.reputation, p.cleared, p.marks, p.display]
async function check(ctx, label) {
  await ctx.audit(label, true)
  const issues = await ctx.top.evaluate((host) => {
    const issues = []
    const paper = host.querySelector('.cp-note').getBoundingClientRect()
    for (const node of host.querySelectorAll('.cp-note>*')) {
      const r = node.getBoundingClientRect()
      if (
        r.left < paper.left ||
        r.right > paper.right + 1 ||
        r.top < paper.top ||
        r.bottom > paper.bottom + 1
      )
        issues.push([node.textContent, r.toJSON()])
    }
    const actors = host.querySelectorAll('.cp-guest,.cp-award,.cp-pair,.cp-hull,.cp-wreath')
    for (const actor of actors) {
      const r = actor.getBoundingClientRect()
      if (r.left < -1 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > paper.top + 1)
        issues.push([actor.className, r.toJSON()])
    }
    const layer = host.querySelector('[data-party-bouquet]')
    const data = layer.getContext('2d').getImageData(0, 0, layer.width, layer.height).data
    if (!data.some((v, i) => i % 4 === 3 && v > 0)) issues.push('missing bouquet')
    return issues
  })
  assert.deepEqual(issues, [], label + ' ' + JSON.stringify(issues))
}

await inBrowser(
  async ({ open }) => {
    const locked = await open({ size: sizes[0], fixture: 'level-10' })
    await locked.at('world')
    assert.equal(await locked.find('memories').count(), 0)
    await locked.page.evaluate(() => window.bloom.act('memories', '25'))
    await locked.at('world')
    await locked.page.close()

    for (const lang of ['ru', 'en']) {
      const ctx = await open({ size: sizes[0], fixture: 'level-75', lang })
      const { page, top, state, at, hit, find, shot } = ctx
      await at('world')
      const start = wallet(await state())
      assert.equal(await find('memories').count(), 3)
      for (const [index, name] of shows) {
        await hit('memories', index)
        await at('party')
        assert.equal(await find('party-next', index).count(), 1)
        assert.equal(
          await find('party-lights').getAttribute('aria-label'),
          lang === 'ru' ? 'Ещё огоньки' : 'More sparkles',
        )
        if (index === 75) assert.ok(await top.locator('.cp-name').innerText())
        for (const [width, height] of sizes) {
          await page.setViewportSize({ width, height })
          await page.waitForTimeout(140)
          await check(ctx, lang + ' ' + name + ' ' + width)
          if (width <= 1024 || (width === 1440 && lang === 'en')) await shot(name + '-' + lang + '-' + width)
        }
        await page.setViewportSize({ width: 844, height: 390 })
        await page.waitForFunction(() => document.querySelector('.cp-sparks').width < 1150)
        const effects = () => top.locator('.cp-sparks').evaluate((c) => c.toDataURL())
        const before = await effects()
        await hit('party-lights')
        assert.ok(before !== (await effects()), 'Repeated sparkle should change the scene')
        await hit('party-next', index)
        const route = await place(page)
        if (index < 75)
          assert.deepEqual(route, [
            ['world', ''],
            ['prepare', index + 1 + '.0'],
          ])
        else assert.ok(['display', 'pavilion'].includes(route.at(-1)[0]), JSON.stringify(route))
        await page.keyboard.press('Escape')
        await at('world')
        assert.deepEqual(wallet(await state()), start, 'Replay must not award money or sales a second time')
      }
      const personal = '<b>Rose & Lily</b>'
      await page.evaluate(async (name) => {
        const { defaultFinale } = await import('/src/lb10/plan.ts')
        const ui = window.bloom
        ui.p.finale = { ...defaultFinale(ui.p), name, paper: 'cream', ribbon: 'red', charm: 'heart' }
        ui.save()
      }, personal)
      await ctx.reload()
      await at('world')
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await hit('memories', 75)
      await at('party')
      assert.equal(await top.locator('.cp-name').innerText(), personal)
      assert.equal(await top.locator('.cp-name b').count(), 0)
      await page.evaluate((lang) => {
        const ui = window.bloom
        ui.p.finale.name = lang === 'ru' ? 'Звёзды вечернего сада' : 'Wildflowers of the Lake'
        ui.draw()
      }, lang)
      await page.waitForFunction(() =>
        document
          .querySelector('.cp-award')
          .getAnimations()
          .some((a) => a.playState === 'finished'),
      )
      const label = await top.locator('.cp-name').boundingBox()
      const footer = await top.locator('.cp-note').boundingBox()
      const bouquet = await top.locator('.cp-award').boundingBox()
      assert.ok(label.y + label.height < footer.y)
      assert.ok(label.y > bouquet.y + bouquet.height - 10)
      await page.waitForFunction(() =>
        document
          .querySelector('.cp-note')
          .getAnimations()
          .every((a) => a.playState === 'finished'),
      )
      await shot('opening-personal-' + lang, 1400)
      assert.ok(
        await top.evaluate((n) => n.getAnimations({ subtree: true }).some((a) => a.playState === 'running')),
      )
      await hit('home')
      await at('world')
      assert.equal(await page.locator('.cp-plane').count(), 0)
      if (lang === 'ru') {
        await hit('memories', 50)
        await at('party')
        await page.waitForTimeout(1050)
        await hit('party-lights')
        await shot('lanterns-flight', 550)
        await page.keyboard.press('Escape')
        await at('world')
      }
      await page.close()
      console.log(
        lang +
          ' wedding, lanterns and opening across four sizes, replay, rewards, personal design, reduced motion and return OK',
      )
    }
  },
  { folder: 'party' },
)
