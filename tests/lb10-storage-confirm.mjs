import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inBrowser } from './lb10-browser.mjs'

// Fresh browser contexts on a loopback Vite server only. Permit the real
// storage write, then fail exactly its verification read in this document.
const backup = readFileSync('tests/fixtures/lb10/legacy-forest10-v16.json', 'utf8').trim()
const keys = ['little-bloom:17:a', 'little-bloom:17:b']
const records = (page) => page.evaluate((keys) => keys.map((key) => localStorage.getItem(key)), keys)
const newest = (pair) =>
  pair
    .filter(Boolean)
    .map((text) => JSON.parse(text))
    .sort((a, b) => b.revision - a.revision)[0]
const before = (damaged) => (page) =>
  page.addInitScript(
    ({ keys, damaged }) => {
      if (location.protocol !== 'http:') return
      if (damaged && !sessionStorage.getItem('seeded')) {
        localStorage.setItem(keys[0], '{')
        sessionStorage.setItem('seeded', '1')
      }
      const get = Storage.prototype.getItem
      const set = Storage.prototype.setItem
      const fault = (window.storageCheck = { armed: false, key: '', failures: 0 })
      Storage.prototype.setItem = function (key, value) {
        set.call(this, key, value)
        if (this === localStorage && fault.armed && keys.includes(key)) {
          fault.key = key
          fault.armed = false
        }
      }
      Storage.prototype.getItem = function (key) {
        if (this === localStorage && fault.key && key === fault.key) {
          fault.key = ''
          fault.failures++
          throw new DOMException('Confirmation is unavailable', 'SecurityError')
        }
        return get.call(this, key)
      }
    },
    { keys, damaged },
  )
async function choose(g) {
  const wait = g.page.waitForEvent('filechooser')
  await g.hit('save-import')
  await (
    await wait
  ).setFiles({
    name: 'Little-Bloom-v16.json',
    mimeType: 'application/json',
    buffer: Buffer.from(backup),
  })
  await g.find('save-confirm').waitFor()
}
async function download(g) {
  const wait = g.page.waitForEvent('download')
  await g.hit('save-export')
  const file = await wait
  const chunks = []
  for await (const chunk of await file.createReadStream()) chunks.push(chunk)
  await file.delete()
  return JSON.parse(Buffer.concat(chunks).toString('utf8')).snapshot
}
async function check(open, mode, lang) {
  const damaged = mode === 'repair'
  const g = await open({
    size: lang === 'ru' ? [844, 390] : [1024, 768],
    touch: false,
    extra: '&clock=manual',
    lang,
    before: before(damaged),
  })
  const { page, find, at, hit, top, state } = g
  if (damaged) {
    await at('recovery')
    await top.locator('[data-save-state=corrupt]').waitFor()
  } else {
    await hit('prepare', 1)
    await hit('launch')
    await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
    if (mode === 'import') {
      await hit('stem', 'daisy.white')
      await hit('pause')
      await hit('settings')
      await hit('saves')
      const previous = newest(await records(page))
      await hit('save-now')
      const manual = newest(await records(page))
      assert.equal(manual.revision, previous.revision + 1)
      assert.deepEqual(manual.snapshot, previous.snapshot)
    }
  }
  if (mode !== 'automatic') await choose(g)
  const beforeFailure = await state()
  await page.evaluate(() => {
    window.storageCheck.armed = true
  })
  if (mode === 'automatic') await hit('stem', 'daisy.white')
  else await hit('save-confirm')
  await at('recovery')
  const warning = top.locator('[data-save-state=conflict]')
  await warning.waitFor()
  assert.match(
    await warning.innerText(),
    lang === 'ru' ? /Не удалось проверить запись/ : /Could not verify the save/,
  )
  assert.match(
    await top.locator('h1').innerText(),
    lang === 'ru' ? /Запись не подтверждена/i : /Save not confirmed/i,
  )
  assert.deepEqual(
    await page.evaluate(() => [
      window.storageCheck.failures,
      window.bloom.protected,
      window.bloom.journal.unconfirmed,
    ]),
    [1, true, damaged ? 'repair' : 'save'],
  )
  await g.audit('unconfirmed ' + mode, true)
  for (const button of [
    'save-import',
    'save-now',
    'save-confirm',
    'save-temporary',
    'save-reset',
    'save-dismiss',
  ])
    assert.equal(await find(button).count(), 0, mode + '/' + button)
  const durable = await records(page)
  const replacement = newest(durable).snapshot
  if (mode !== 'automatic') {
    assert.equal(replacement.cleared, 9)
    assert.deepEqual(replacement.legacy.original, JSON.parse(backup).snapshot)
    assert.deepEqual(await state(), beforeFailure)
  } else assert.deepEqual(replacement.run.tray.stems, ['daisy.white'])
  if (damaged) {
    assert.equal(await find('save-export').count(), 0)
    assert.equal(await top.locator('.save-card').count(), 0)
  } else {
    const local = await download(g)
    assert.deepEqual(local.run.tray.stems, ['daisy.white'])
    assert.equal(local.cleared, 0)
  }
  await page.keyboard.press('Escape')
  await at('recovery')
  await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('focus'))
    window.dispatchEvent(new Event('pagehide'))
  })
  assert.deepEqual(await records(page), durable)
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), hit('save-reload')])
  await g.ready()
  const restored = await state()
  assert.equal(restored.cleared, replacement.cleared)
  assert.deepEqual(restored.run?.tray.stems, replacement.run?.tray.stems)
  assert.equal(await page.evaluate(() => window.bloom.journal.status), 'ok')
  await page.close()
  console.log('Readback failure ·', mode, lang, '· protected, reloaded committed progress')
}
await inBrowser(
  async ({ open }) => {
    await check(open, 'import', 'ru')
    await check(open, 'repair', 'en')
    await check(open, 'automatic', 'en')
  },
  { folder: 'storage-confirm' },
)
