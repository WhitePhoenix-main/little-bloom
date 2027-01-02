import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { at, find, journal, loaded, portable, press, screen, withRelease } from './lb10-offline.mjs'

// A real standalone page with a fresh, offline Chrome context. No injected
// records, developer controls, private APIs or existing browser profile.
await withRelease('historic-files', async ({ create, report }) => {
  const page = await create({ offline: true })
  const network = []
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) network.push(r.url())
  })
  await page.goto(pathToFileURL(portable).href)
  await loaded(page)
  await at(page, 'world')

  const menu = async () => {
    await press(page, 'settings')
    await at(page, 'settings')
    await press(page, 'saves')
    await at(page, 'recovery')
  }
  const sources = []
  for (const [name, coins, sun] of [
    ['2', 421, 2],
    ['2-spent', 1133, 0],
    ['8', 421, 20],
    ['8-active', 1237, 19],
  ]) {
    const file = 'tests/fixtures/lb10/early/v' + name + '.json'
    const original = JSON.parse(await readFile(file, 'utf8')).snapshot
    const verify = (record) => {
      assert.equal(record.version, 17)
      const p = record.snapshot
      assert.deepEqual([p.cleared, p.coins, p.sun], [25, coins, sun])
      assert.deepEqual(p.legacy, { source: 'classic', original })
    }
    await menu()
    const before = await journal(page)
    const chooser = page.waitForEvent('filechooser')
    await press(page, 'save-import')
    await (await chooser).setFiles(file)
    await find(page, 'save-confirm').waitFor()
    const preview = screen(page).locator('.save-card').last()
    assert.match(await preview.textContent(), /25\/75/)
    assert.deepEqual((await preview.locator('.currency').allTextContents()).map(Number), [coins, sun])
    assert.deepEqual(await journal(page), before)
    await press(page, 'save-confirm')
    await at(page, 'seeds')
    verify(await journal(page))
    await press(page, 'gift-later')
    await at(page, 'world')
    await page.reload()
    await loaded(page)
    await at(page, 'world')
    await find(page, 'prepare', '26').waitFor()
    verify(await journal(page))
    await menu()
    const pending = page.waitForEvent('download')
    await press(page, 'save-export')
    const backup = await pending
    const chunks = []
    for await (const chunk of await backup.createReadStream()) chunks.push(chunk)
    await backup.delete()
    const buffer = Buffer.concat(chunks)
    verify(JSON.parse(buffer.toString('utf8')))
    await page.keyboard.press('Escape')
    await at(page, 'settings')
    await press(page, 'back')
    await at(page, 'world')
    sources.push({ name, coins, sun, bytes: buffer.length })
    console.log(
      'Offline file · v' +
        name +
        ' → v17 · ' +
        coins +
        ' coins, ' +
        sun +
        ' suns, level 26, reload and export',
    )
  }
  await press(page, 'prepare', '26')
  await at(page, 'prepare')
  await press(page, 'launch', '26.0')
  await at(page, 'counter')
  assert.equal((await journal(page)).snapshot.run.plan.id, 'L26-S1')
  assert.deepEqual(network, [])
  Object.assign(report, { sources, network, next: 'L26-S1' })
})
