import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import tables from '../BALANCE.json' with { type: 'json' }
import { inBrowser } from './lb10-browser.mjs'

// node tests/lb10-design-photos.mjs
// Each scene has its own browser context. The two original summer saves go
// through the game's file picker. No scripted journal writes or replayed shifts.
const summer = 'qa/lb10/summer/'
const { canonical } = tables.bloom.bouquet
const coral = 'daisy.coral'
const replaceWhite = (id) => (id === 'daisy.white' ? coral : id)
const desktop = { size: [1440, 810], lang: 'ru', reduced: false, extra: '&clock=manual' }

async function restore(open, name, target) {
  const file = summer + 'scene-' + name + '.json'
  const { snapshot: source } = JSON.parse(await readFile(file, 'utf8'))
  const c = await open(desktop)
  await c.at('world')
  await c.hit('settings')
  await c.at('settings')
  await c.hit('saves')
  await c.at('recovery')
  const [dialog] = await Promise.all([c.page.waitForEvent('filechooser'), c.hit('save-import')])
  await dialog.setFiles(file)
  await c.hit('save-confirm')
  await c.at(target)
  const p = await c.state()
  assert.equal(p.cleared, 75)
  assert.deepEqual(p.display, source.display)
  assert.deepEqual(p.garden.pots, source.garden.pots)
  assert.deepEqual([p.coins, p.sun, p.wins, p.attempts], [source.coins, source.sun, source.wins, source.attempts])
  return { c, source }
}

async function display(c) {
  await c.at('world')
  await c.hit('pavilion')
  await c.at('pavilion')
  await c.hit('display')
  await c.at('display')
}

async function photo(c, name) {
  await c.page.waitForTimeout(410)
  await c.audit(name)
  await c.shot(name, 0)
}

async function editor(c, name, expected) {
  await c.at('editor')
  assert.deepEqual((await c.state()).display.draft.value, expected)
  const tag = c.find('pricing')
  assert.ok(await tag.isVisible())
  assert.equal((await tag.locator('.currency').innerText()).trim(), '35')
  await photo(c, name)
}

await inBrowser(
  async ({ open, browser, root }) => {
    const mobile = await open({ size: [844, 390], lang: 'ru', fixture: 'studio' })
    await mobile.at('editor')
    const original = (await mobile.state()).display.draft.value
    for (const [key, value] of Object.entries(canonical)) assert.deepEqual(original[key], value)
    await editor(mobile, 'editor-ru-844x390', original)
    await mobile.page.close()

    const { c: studio, source: white } = await restore(open, 'studio', 'world')
    assert.deepEqual(white.display.draft.value, original)
    await display(studio)
    await studio.hit('resume-editor')
    await studio.at('editor')
    for (const shape of ['waterfall', 'crown', 'classic', 'cloud']) {
      await studio.hit('shape', shape)
      await editor(studio, 'shape-' + shape, { ...original, shape })
    }
    assert.deepEqual((await studio.state()).display, white.display)
    await studio.page.close()

    const { c: garden, source: ripe } = await restore(open, 'garden', 'result')
    assert.deepEqual(ripe.display.draft.value, original)
    assert.equal(ripe.display.draft.pending, coral)
    const pot = ripe.garden.pots.find((item) => item.id === coral)
    assert.equal(pot.left, 0)
    await garden.hit('ripe')
    await garden.at('greenhouse')
    await garden.hit('harvest', pot.serial)
    await garden.at('crop')
    assert.ok((await garden.state()).garden.known.includes(coral))
    await garden.hit('return-draft', coral)
    await garden.at('colors')
    assert.deepEqual((await garden.state()).display.draft.value, original)
    assert.ok(await garden.find('choose', coral).isEnabled())
    await photo(garden, 'return')
    await garden.hit('choose', coral)
    const changed = {
      ...original,
      stems: original.stems.map((s) => ({ ...s, id: replaceWhite(s.id) })),
      bySlot: original.bySlot.map(replaceWhite),
    }
    await editor(garden, 'coral', changed)
    const after = await garden.state()
    assert.equal(after.display.draft.pending, undefined)
    assert.deepEqual(after.display.entries, ripe.display.entries)
    assert.deepEqual([after.attempts, after.wins], [ripe.attempts, ripe.wins])
    await garden.page.close()

    // The later snapshot already contains the published bouquet and six sales.
    const { storage, sales, attempt } = JSON.parse(await readFile(summer + 'earned.json', 'utf8'))
    assert.equal(storage.origins.length, 1)
    assert.equal(new URL(storage.origins[0].origin).hostname, '127.0.0.1')
    storage.origins[0].origin = new URL(root).origin
    const context = await browser.newContext({
      storageState: storage,
      viewport: { width: 1440, height: 810 },
      locale: 'ru-RU',
      deviceScaleFactor: 1,
      reducedMotion: 'no-preference',
    })
    const shop = await open({ ...desktop, context })
    await display(shop)
    const earned = await shop.state()
    assert.equal(earned.attempts, attempt)
    const id = 'bouquet-2'
    const sold = earned.display.entries.find((item) => item.bouquet.id === id)
    assert.deepEqual(sold.bouquet, { ...changed, id })
    assert.deepEqual([sales, sold.sales, sold.revenue], [6, 6, 210])
    assert.equal((await shop.find('pricing', id).locator('.currency').innerText()).trim(), '35')
    await photo(shop, 'sales')
    await context.close()
    console.log('Studio · canonical mobile, four shapes, draft return, coral and sales · 8 photos')
  },
  { folder: 'design-photos' },
)
