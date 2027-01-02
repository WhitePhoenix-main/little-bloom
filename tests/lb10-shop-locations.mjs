// Guard against geometry drift between shops and interruption of a live handoff.
import assert from 'node:assert/strict'
import { inShop } from '../qa/lb10/shop/render.mjs'
await inShop(async (page, { open, shot }) => {
  const lights = ['day', 'evening']
  const places = ['forest', 'lake', 'east', 'own']
  const checkpoint = () =>
    page.evaluate(() => {
      const flight = document.querySelector('.sb-flight')?.getAnimations()[0]
      return {
        state: flight?.playState,
        at: flight?.currentTime,
        delivering: window.shop.delivering(),
        sales: window.check(),
        paid: window.run.score.revenue,
        elapsed: window.run.elapsed,
      }
    })
  const press = async (act, id) => page.locator(`button[data-act="${act}"][data-id="${id}"]`).click()
  const layout = () =>
    page.evaluate(() => {
      const rect = (node) => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return [x, y, width, height].map((v) => Math.round(v))
      }
      const work = Array.from(
        document.querySelectorAll('.sb-tray,.sb-slot,.sb-well,.sb-seat,.sb-pager,.sb-pause,.sb-hud'),
        rect,
      )
      const labels = Array.from(
        document.querySelectorAll(
          '.sb-clock,.sb-wallet,.sb-level,.sb-total,.sb-boost,.sb-pager>span,.sb-parts b',
        ),
      )
      const text = labels.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent)
      return { work, text }
    })
  await open('orders&wrapped')
  await press('guest', 1)
  await page.keyboard.press('Escape')
  await page.waitForFunction(
    () => document.querySelector('.sb-flight')?.getAnimations()[0]?.playState === 'paused',
  )
  await page.waitForTimeout(100)
  const frozen = await checkpoint()
  assert.equal(frozen.sales, 1)
  assert.ok(frozen.delivering)
  await page.waitForTimeout(500)
  assert.deepEqual(await checkpoint(), frozen)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !window.shop.delivering())
  const resumed = await checkpoint()
  assert.equal(resumed.sales, 1)
  assert.equal(resumed.paid, frozen.paid)
  assert.equal(await page.locator('.sb-flight,.sb-farewell,.sb-earned').count(), 0)
  console.log('Web Animation retained across pause and resume. Paid once.')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1024, height: 768 })
  let expected
  for (const place of places)
    for (const light of lights) {
      const sample = encodeURIComponent('Летние гладиолусы Леи')
      await open(`full&${place}&${light}&sign=${sample}`)
      const { work, text } = await layout()
      expected ??= work
      assert.deepEqual(work, expected, place + ' ' + light + ' layout changed')
      assert.deepEqual(text, [], place + ' ' + light + ' labels clipped')
      await shot(place + '-' + light + '-43')
    }
  await page.setViewportSize({ width: 1024, height: 576 })
  for (const place of places.slice(1)) {
    await open(`full&${place}&${place === 'east' ? 'evening' : 'day'}`)
    await shot(place + '-after')
  }
  await page.setViewportSize({ width: 844, height: 390 })
  await open('full&own&view=lake&trim=east&cloth=own&lang=en')
  await shot('own-mix')
  await open('full&own&sign=' + encodeURIComponent('<b>Rose & Lily</b>'))
  assert.equal(await page.locator('b').filter({ hasText: 'Rose & Lily' }).count(), 0)
  assert.equal(await page.locator('.sb-insignia').count(), 1)
  await open('full&own&rep=0&ranks')
  assert.equal(await page.locator('.sb-insignia').count(), 0)
  const steps = await page.evaluate(async () => {
    const { campaign, economy, sections, supplies } = await import('/src/lb10/catalog.ts')
    const { freePlan } = await import('/src/lb10/free.ts')
    const { createRun } = await import('/src/lb10/counter.ts')
    const { makeShelves } = await import('/src/lb10/shopView.ts')
    const p = structuredClone(window.ui.p)
    delete p.run
    p.cleared = campaign.length
    const differences = []
    for (const [i, reputation] of economy.reputation.entries()) {
      p.reputation = reputation
      for (const place of ['forest', 'lake', 'east', 'own']) {
        const plan = freePlan(p, place, 1)
        const row = makeShelves(createRun(plan), p)
        for (const group of sections) {
          const expected = supplies(group, plan.level, place === 'own' ? i + 1 : 1)
          if (expected.join() !== row[group].items.join())
            differences.push([place, i + 1, group, expected, row[group].items])
        }
      }
    }
    return { differences, thresholds: economy.reputation }
  })
  assert.deepEqual(steps.differences, [])
  const initial = await layout()
  let prior
  for (const [i, points] of steps.thresholds.entries()) {
    const art = await page.evaluate((points) => {
      const { ui } = window
      ui.p.reputation = points
      ui.draw()
      const sample = document.createElement('canvas')
      sample.width = 420
      sample.height = 192
      const c = sample.getContext('2d')
      for (const n of document.querySelectorAll('canvas.sb-landscape'))
        c.drawImage(n, 0, 0, sample.width, (n.height * sample.height) / 853)
      return sample.toDataURL()
    }, points)
    assert.ok(art !== prior, 'Rank ' + (i + 1) + ' must add a visible decoration')
    prior = art
    assert.deepEqual((await layout()).work, initial.work)
    if ([4, 5, 6, 10].includes(i + 1)) await shot('own-rank-' + (i + 1))
  }
  console.log('Free-day shelves match each shop and all reputation ranks. Each rank adds decoration.')
  console.log(
    '4:3 geometry and large labels match across all four shops by day and evening. Pavilion ranks and mixed decor OK.',
  )
})
