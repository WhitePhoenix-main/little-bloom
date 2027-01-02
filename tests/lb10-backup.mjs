import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inBrowser } from './lb10-browser.mjs'

// A real archived snapshot in a larger, pre-reserve v17 envelope.
// Use isolated Vite contexts, real file pickers and real download events.
const prior = readFileSync('tests/fixtures/lb10/legacy-forest10-v16.json', 'utf8')
const limit = 256 * 1024
const snapshot = (g) => g.page.evaluate(() => JSON.parse(JSON.stringify(window.bloom.p)))
const records = (g) =>
  g.page.evaluate(() => ['little-bloom:17:a', 'little-bloom:17:b'].map((key) => localStorage.getItem(key)))
const menu = async (g) => {
  await g.hit('settings')
  await g.hit('saves')
  await g.at('recovery')
}
const choose = async (g, text, valid = true) => {
  const wait = g.page.waitForEvent('filechooser')
  await g.hit('save-import')
  await (await wait).setFiles({
    name: 'Little-Bloom-v17.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  })
  await (valid ? g.find('save-confirm') : g.top.locator('.save-message')).waitFor()
}

async function makeFile(g) {
  const text = await g.page.evaluate(async (source) => {
    const { importProfile } = await import('/src/lb10/storage.ts')
    const { encodeBloom, fileLimit } = await import('/src/journal.ts')
    const p = importProfile(source)
    p.giftDeferred = true
    p.legacy.original.notes = ''
    const extra = fileLimit - new Blob([encodeBloom(p)]).size - 768
    p.legacy.original.notes = '花'.repeat(Math.floor(extra / 3)) + 'x'.repeat(extra % 3)
    const v17 = encodeBloom(p)
    importProfile(v17)
    return v17
  }, prior)
  assert.ok(Buffer.byteLength(text) < limit)
  assert.ok(Buffer.byteLength(text) > limit - 800)
  return text
}

async function download(g, part, keyboard) {
  const action = 'save-' + part
  const button = g.find(action)
  const id = await button.getAttribute('data-id')
  const wait = g.page.waitForEvent('download')
  if (keyboard) {
    for (let i = 0; i < 4 && !(await button.evaluate((el) => el === document.activeElement)); i++)
      await g.page.keyboard.press('Tab')
    assert.ok(await button.evaluate((el) => el === document.activeElement))
    await g.page.keyboard.press('Enter')
  } else await g.hit(action)
  const file = await wait
  assert.ok(file.suggestedFilename().startsWith('Little-Bloom-' + part + '-'))
  const chunks = []
  for await (const chunk of await file.createReadStream()) chunks.push(chunk)
  await file.delete()
  assert.ok(await button.isDisabled())
  // Even an event retaining the old element's exact ID must be harmless.
  await g.page.evaluate(([act, id]) => window.bloom.act(act, id), [action, id])
  return Buffer.concat(chunks).toString('utf8')
}

async function choices(g, lang, overflow, observed) {
  const before = await snapshot(g)
  const saved = await records(g)
  const count = observed.length
  await g.hit('save-export')
  await g.find('save-current').waitFor()
  const expired = await g.find('save-current').getAttribute('data-id')
  await g.page.keyboard.press('Escape')
  await g.find('save-export').waitFor()
  assert.equal(observed.length, count)
  await g.hit('save-export')
  await g.top.locator('.save-backup').waitFor()
  assert.equal(await g.top.getAttribute('aria-describedby'), 'save-state')
  assert.notEqual(await g.find('save-current').getAttribute('data-id'), expired)
  const note = await g.top.locator('#save-state').innerText()
  assert.match(note, lang === 'ru' ? /256 КиБ/ : /256 KiB/)
  if (overflow) assert.match(note, lang === 'ru' ? /нельзя/ : /cannot load/)
  else assert.match(note, lang === 'ru' ? /192 КиБ/ : /192 KiB/)
  for (const action of ['save-import', 'save-export', 'save-now', 'save-reset'])
    assert.equal(await g.find(action).count(), 0)
  assert.equal(await g.top.locator('input[type=file]').count(), 0)
  await g.page.evaluate((id) => {
    window.bloom.act('save-current', id)
    window.bloom.act('save-export')
    window.bloom.act('save-now')
  }, expired)
  await g.audit('large backup ' + lang, true)
  await g.shot(lang + (overflow ? '-overflow' : '-archive'))
  assert.equal(observed.length, count)
  if (overflow) {
    // A failed handoff to the browser must not consume the backup choice.
    const id = await g.find('save-current').getAttribute('data-id')
    await g.page.evaluate((id) => {
      const create = URL.createObjectURL
      try {
        URL.createObjectURL = () => {
          throw new DOMException('Denied', 'SecurityError')
        }
        window.bloom.act('save-current', id)
      } finally {
        URL.createObjectURL = create
      }
    }, id)
    await g.top.locator('.save-message[role=alert]').waitFor()
    assert.ok(await g.find('save-current').isEnabled())
    assert.equal(observed.length, count)
  }
  const full = await download(g, 'full', lang === 'en')
  const current = await download(g, 'current', lang === 'en')
  assert.equal(Buffer.byteLength(full) > limit, overflow)
  assert.ok(Buffer.byteLength(current) < limit)
  assert.deepEqual(JSON.parse(full).snapshot, before)
  const { legacy, ...progress } = before
  assert.ok(legacy.original.notes.length)
  assert.deepEqual(JSON.parse(current).snapshot, progress)
  await g.hit('save-cancel')
  await g.find('save-export').waitFor()
  assert.equal(observed.length, count + 2)
  assert.deepEqual(await snapshot(g), before)
  assert.deepEqual(await records(g), saved)
  return { full, current }
}

async function scenario(open, lang, size) {
  const options = { lang, size, touch: lang === 'ru', extra: '&clock=manual' }
  const g = await open(options)
  const observed = []
  g.page.on('download', (file) => observed.push(file.suggestedFilename()))
  await menu(g)
  await choose(g, await makeFile(g))
  await g.hit('save-confirm')
  await g.at('world')
  await menu(g)
  await choices(g, lang, false, observed)
  await g.hit('save-dismiss')
  await g.page.keyboard.press('Escape')
  await g.at('world')
  await g.page.evaluate(() => window.bloom.act('prepare', '1'))
  await g.hit('launch')
  await g.page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  await g.hit('stem', 'daisy.white')
  await g.hit('paper', 'cream')
  await g.page.evaluate(() => window.stepBloom(0.35))
  await g.hit('pause')
  await menu(g)
  await g.top.locator('[data-save-state=unavailable]').waitFor()
  const { full, current } = await choices(g, lang, true, observed)
  const progress = JSON.parse(current).snapshot
  assert.equal(progress.run.tray.job, 'paper')
  assert.ok(progress.run.tray.left > 0 && progress.run.tray.left < progress.run.tray.duration)
  await g.page.close()

  const target = await open(options)
  await menu(target)
  const initial = await records(target)
  await choose(target, full, false)
  assert.match(await target.top.locator('.save-message').innerText(), /256/)
  assert.deepEqual(await records(target), initial)
  await choose(target, current)
  await target.hit('save-confirm')
  await target.at('counter')
  assert.deepEqual((await snapshot(target)).run, progress.run)
  await target.reload()
  await target.at('counter')
  const restored = await snapshot(target)
  assert.equal(restored.legacy, undefined)
  assert.deepEqual(restored.run, progress.run)
  await target.page.close()
  console.log('Large archive, explicit export, recovered active shift', lang, size, observed.length)
}

await inBrowser(
  async ({ open }) => {
    await scenario(open, 'ru', [640, 360])
    await scenario(open, 'en', [844, 390])
  },
  { folder: 'backup' },
)
