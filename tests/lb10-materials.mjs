// Real selections in an isolated game journal. No writes to the model or storage.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import data from '../BALANCE.json' with { type: 'json' }
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'

const small = [568, 320]
const phone = [844, 390]
const extra = '&clock=manual'
const floral = ['pink', 'lilac', 'sky', 'mint', 'peach']
const initial = { paper: '1/3', ribbon: '1/3', charm: '1/2' }
const selected = { paper: '3/3', ribbon: '3/3', charm: '2/2' }

async function ready(ctx) {
  await ctx.at('counter')
  await ctx.page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
}

async function start(open, level, size, lang) {
  const ctx = await open({ size, lang, fixture: 'level-' + (level - 1), extra })
  ctx.page.setDefaultTimeout(18000)
  await ctx.at('world')
  await ctx.hit('prepare', level)
  await ctx.at('prepare')
  await ctx.hit('launch')
  await ready(ctx)
  return ctx
}

async function shelves(ctx) {
  return ctx.top.locator('.sb-shelf').evaluateAll((rows) =>
    Object.fromEntries(rows.map((row) => {
      const current = [...row.querySelectorAll('.sb-picked')].map((el) => {
        const mark = el.querySelector('.mark')
        const r = mark.getBoundingClientRect()
        const visible = r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
        return { id: el.dataset.id, pressed: el.getAttribute('aria-pressed'), visible }
      })
      return [row.dataset.shelf, { page: row.querySelector('.sb-pager span').innerText, current }]
    })),
  )
}

async function resumeShift(open, size, lang) {
  const ctx = await start(open, 59, size, lang)
  const { page, state, hit, at, reload, shot, find } = ctx
  const { read, tick, choose } = player(ctx)
  const [first, order] = (await read()).guests[0].orders
  const stages = []
  const b = order.bouquet
  assert.deepEqual([b.paper, b.ribbon, b.charm], ['wine', 'white', 'butterfly'])
  const expected = Object.fromEntries(
    Object.entries(initial).map(([group, page]) => [group, { page, current: [] }]),
  )
  assert.deepEqual(await shelves(ctx), expected, 'New shift starts on the first pages')
  for (const id of b.bySlot) await hit('stem', id)
  for (const group of ['paper', 'ribbon', 'charm']) {
    await choose(group, b[group])
    const tray = (await read()).tray
    assert.equal(tray[group], b[group])
    if (group !== 'charm') {
      assert.equal(tray.job, group)
      await tick(tray.left * 0.4)
    }
    expected[group] = { page: selected[group], current: [{ id: b[group], pressed: 'true', visible: true }] }
    assert.deepEqual(await shelves(ctx), expected, 'Selected ' + group)
    const before = (await state()).run
    if (group === 'charm') {
      // Paging remains free. Reload restores where the applied materials are,
      // even if the player looked at a different page before closing the game.
      for (const row of Object.keys(initial)) await hit('nextMaterial', row)
      const hidden = await shelves(ctx)
      for (const row of Object.keys(initial)) assert.deepEqual(hidden[row], { page: initial[row], current: [] })
      assert.deepEqual((await read()).tray, before.tray)
    }
    await hit('pause')
    await at('pause')
    await reload()
    await ready(ctx)
    const after = (await state()).run
    for (const field of ['attempt', 'tray', 'score', 'receipts', 'buckets', 'elapsed'])
      assert.deepEqual(after[field], before[field], 'Reload after ' + group + ' · ' + field)
    const controls = await shelves(ctx)
    assert.deepEqual(controls, expected, 'Applied materials must reappear on their own pages')
    stages.push({ group, controls, left: after.tray.left })
    await shot('resume-' + group + '-' + lang + '-' + size[0])
    if (after.tray.job) await tick(after.tray.left + 0.01)
  }
  assert.equal(await find('order', order.id).evaluate((b) => b.classList.contains('sb-match')), true)
  assert.equal(await find('order', first.id).evaluate((b) => b.classList.contains('sb-match')), false)
  await hit('order', order.id)
  const run = (await state()).run
  assert.deepEqual(run.receipts.map((s) => s.order), [order.id])
  assert.equal(run.score.errors, 0)
  assert.deepEqual(run.guests[0].orders.map((o) => o.id), [first.id])
  await page.close()
  return { size, lang, stages }
}

// Read the actual downsampled DOM canvases. Use the same roll rendered without
// a motif as a control, so a change of tint alone cannot pass the flower check.
async function inspectPaper(nodes) {
  const { roll, papers } = await import('/src/lb10/art/trimmings.ts')
  const { stamp } = await import('/src/lb10/art/brush.ts')
  return nodes.map((node) => {
    const id = node.dataset.trim.split('.')[1]
    const { width: w, height: h } = node
    const base = document.createElement('canvas')
    base.width = w
    base.height = h
    const c = base.getContext('2d')
    c.imageSmoothingQuality = 'high'
    c.drawImage(stamp(176, (b) => roll(b, papers[id])), 0, 0, w, h)
    const control = c.getImageData(0, 0, w, h).data
    const actual = node.getContext('2d').getImageData(0, 0, w, h).data
    let area = 0, changed = 0, centre = 0, hash = 2166136261
    for (let i = 0; i < actual.length; i += 4) {
      if (actual[i + 3] < 210) continue
      hash = Math.imul(hash ^ (actual[i] | (actual[i + 1] << 8) | (actual[i + 2] << 16)), 16777619)
      area++
      const x = ((((i / 4) % w) + 0.5) / w) * 100
      const y = ((Math.floor(i / 4 / w) + 0.5) / h) * 100
      const r = actual[i] - control[i]
      const g = actual[i + 1] - control[i + 1]
      const b = actual[i + 2] - control[i + 2]
      if (Math.max(Math.abs(r), Math.abs(g), Math.abs(b)) > 22) changed++
      if (id === 'signature') {
        if (Math.hypot(x - 39, y - 45) < 11 && r > 45) centre++
      } else if (Math.hypot(x - 35, y - 60) < 10 && (b < -18 || b > 28)) centre++
    }
    return { id, size: [w, h], hash: hash >>> 0, changed: changed / area, centre }
  })
}

async function papers(host, selector, expected) {
  const rows = await host.locator(selector + ' canvas[data-trim^="paper."]').evaluateAll(inspectPaper)
  assert.deepEqual(rows.map((s) => s.id), expected)
  assert.equal(new Set(rows.map((s) => s.hash)).size, rows.length)
  for (const sample of rows) {
    const printed = floral.includes(sample.id) || sample.id === 'signature'
    assert.ok(sample.changed < 0.55, 'Most paper should retain its base colour · ' + JSON.stringify(sample))
    if (printed) assert.ok(sample.centre > 0, 'Readable print · ' + JSON.stringify(sample))
    else assert.ok(sample.changed < 0.005, 'Plain paper remains plain · ' + JSON.stringify(sample))
  }
  return rows
}

async function editor(open, size, lang) {
  const { page, at, hit, top, state, shot } = await open({ size, lang, fixture: 'studio' })
  await at('editor')
  const tag = lang + '-' + size.join('x')
  await shot('editor-' + tag)
  const rows = await papers(top, '.swatches[data-scroll="paper"]', Object.keys(data.bloom.studio.paper))
  await hit('trim', 'paper.pink')
  assert.equal((await state()).display.draft.value.paper, 'pink')
  await hit('scroll-right', 'paper')
  await page.waitForTimeout(180)
  await hit('trim', 'paper.mint')
  assert.equal((await state()).display.draft.value.paper, 'mint')
  await shot('mint-' + tag)
  await page.close()
  return { size, lang, rows }
}

async function tickets(open, lang) {
  const ctx = await open({ size: phone, lang, fixture: 'orders', extra })
  const { page, hit, top, at, shot } = ctx
  await ready(ctx)
  const { read } = player(ctx)
  const order = (await read()).guests[2].orders[2]
  const strip = await papers(top, '.sb-trim', ['sky'])
  await hit('order', order.id)
  await at('ticket')
  const detail = await papers(top, '.sb-materials', ['pink'])
  await shot('review-ticket-' + lang)
  await hit('back')
  assert.deepEqual((await read()).tray.stems, [])
  await page.close()
  return { lang, strip, detail }
}

async function peach(open) {
  const ctx = await start(open, 63, small, 'ru')
  const { page, hit, at, top, shot } = ctx
  await player(ctx).tick(3.4)
  const report = []
  for (const [width, height] of [small, phone, [1024, 768]]) {
    await page.setViewportSize({ width, height })
    await hit('order', 9)
    await at('ticket')
    await shot('touch-' + width + '-detail')
    report.push({ width, detail: await papers(top, '.sb-materials', ['peach']) })
    await hit('back')
    await at('counter')
  }
  await page.close()
  return report
}

await inBrowser(
  async ({ open, browser, folder }) => {
    const report = { browser: browser.version(), shifts: [], samples: [], tickets: [] }
    for (const lang of ['ru', 'en']) {
      report.shifts.push(await resumeShift(open, lang === 'ru' ? small : phone, lang))
      report.tickets.push(await tickets(open, lang))
      report.samples.push(await editor(open, phone, lang))
    }
    report.samples.push(await editor(open, [1440, 810], 'ru'))
    report.peach = await peach(open)
    await writeFile(folder + '/results.json', JSON.stringify(report, null, 2) + '\n')
    console.log('Materials · six reloads on level 59, ten paper designs, real editor and tickets OK')
  },
  { folder: 'polish/materials-after' },
)
