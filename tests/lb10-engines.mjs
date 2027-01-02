import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { runEngine } from './lb10-engine-browser.mjs'
import { checkEditor } from './lb10-release-studio.mjs'
import { at, deliver, find, journal, launch, loaded, press, screen, wrap } from './lb10-offline.mjs'

// node tests/lb10-engines.mjs --engine msedge [--mode web|file|both]
// Firefox and WebKit use the local Playwright binaries and default to web.
// Exit 2 distinguishes a verified file storage limitation from a test failure.
const { values } = parseArgs({ options: { engine: { type: 'string' }, mode: { type: 'string' } } })
const pilot = 'tests/fixtures/lb10/legacy-pilot125.json'
const freshName = 'First Snow'
const finalName = 'Snow & Flame'
const language = (page) => page.locator('html').getAttribute('lang')

async function reopen(page, result) {
  await page.reload()
  await loaded(page)
  result.reloads++
}

// Isolate browser file-origin rules from a game save failure. The witness
// never touches game keys and only exists in a disposable file:// context.
async function fileStorage(page, verify) {
  return page.evaluate((verify) => {
    const key = 'lb-engine-file-reload'
    try {
      if (!verify) localStorage.setItem(key, 'present')
      const present = localStorage.getItem(key) === 'present'
      if (verify) localStorage.removeItem(key)
      return present ? null : verify ? 'Missing storage after reload' : 'Storage write was discarded'
    } catch (error) {
      return error.name + ' ' + error.message
    }
  }, verify)
}

async function start(page, result, shot) {
  await loaded(page)
  const file = result.kind === 'file'
  if (file) result.storageRestricted = await fileStorage(page, false)
  if (result.storageRestricted) {
    await at(page, 'recovery')
    await screen(page).locator('[data-save-state="unavailable"]').waitFor()
    await shot('storage-warning')
    await press(page, 'save-dismiss')
  }
  await at(page, 'world')
  assert.equal(await language(page), 'ru')
  if (!result.storageRestricted) {
    const p = (await journal(page)).snapshot
    assert.deepEqual([p.attempts, p.cleared, p.coins], [0, 0, 0])
  }
  await shot('world-ru')
  await press(page, 'settings')
  await at(page, 'settings')
  await press(page, 'language')
  await press(page, 'music')
  assert.equal(await language(page), 'en')
  assert.equal(await find(page, 'language').textContent(), 'English')
  await shot('settings-en')
  if (result.storageRestricted) {
    await press(page, 'back')
    return
  }
  await press(page, 'saves')
  await at(page, 'recovery')
  const before = await journal(page)
  await press(page, 'save-now')
  assert.ok((await journal(page)).revision > before.revision)
  await reopen(page, result)
  if (file) result.storageRestricted = await fileStorage(page, true)
  if (result.storageRestricted) return
  assert.equal(await language(page), 'en')
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.getItem('little-bloom:settings')).music),
    false,
  )
  result.language = 'ru → en'
}

async function firstDay(page, result, shot) {
  await launch(page)
  await page.locator('.sb-order').first().waitFor()
  await shot('first-customer')
  await wrap(page)
  await press(page, 'pause')
  await at(page, 'pause')
  await shot('wrapping')
  if (result.storageRestricted) await page.keyboard.press('Escape')
  else {
    const frozen = (await journal(page)).snapshot.run
    assert.equal(frozen.tray.job, 'paper')
    assert.ok(frozen.tray.left > 0)
    assert.deepEqual(frozen.tray.stems, ['daisy.white'])
    result.paused = { attempt: frozen.attempt, job: frozen.tray.job, remaining: frozen.tray.left }
    await reopen(page, result)
    await at(page, 'counter')
    const restored = (await journal(page)).snapshot.run
    assert.equal(restored.attempt, frozen.attempt)
    assert.deepEqual(restored.tray.stems, frozen.tray.stems)
  }
  await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  await deliver(page, 1)
  await shot('served-one')
  for (let n = 2; n <= 3; n++) {
    await wrap(page)
    await deliver(page, n)
  }
  await shot('payout')
  if (!result.storageRestricted) {
    const won = (await journal(page)).snapshot
    assert.equal(won.run, undefined)
    assert.deepEqual([won.cleared, won.lastSettlement, won.payout.served, won.payout.coins, won.coins], [
      1, 1, 3, 30, 30,
    ])
    await reopen(page, result)
    await at(page, 'result')
    const after = (await journal(page)).snapshot
    assert.deepEqual(after.payout, won.payout)
    assert.equal(after.coins, won.coins)
    result.payout = { served: won.payout.served, coins: after.coins, settledOnce: true }
  }
  await press(page, 'end-home')
  await at(page, 'world')
  await screen(page).locator('.play-flag [data-act="prepare"][data-id="2"]').waitFor()
  await shot('next-level')
  await press(page, 'map')
  await at(page, 'map')
  assert.match(await find(page, 'go-next').textContent(), /2$/)
  await shot('map')
  await press(page, 'zone', '0')
  await at(page, 'world')
  await screen(page).locator('.level-rail:not([hidden]) [data-act="prepare"][data-id="2"]').waitFor()
  result.nextLevel = 2
}

async function saves(page) {
  await press(page, 'settings')
  await at(page, 'settings')
  await press(page, 'saves')
  await at(page, 'recovery')
}

async function exportFile(page, result) {
  await saves(page)
  const [backup] = await Promise.all([page.waitForEvent('download'), press(page, 'save-export')])
  try {
    assert.equal(await backup.failure(), null)
    const chunks = []
    for await (const chunk of await backup.createReadStream()) chunks.push(chunk)
    const bytes = Buffer.concat(chunks)
    const data = JSON.parse(bytes.toString('utf8'))
    assert.equal(data.version, 17)
    result.export = { bytes: bytes.length, cleared: data.snapshot.cleared, coins: data.snapshot.coins }
    return data.snapshot
  } finally {
    await backup.delete()
  }
}

async function importPilot(page, result, shot) {
  const source = JSON.parse(await readFile(pilot, 'utf8')).profile
  await saves(page)
  const before = await journal(page)
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), press(page, 'save-import')])
  await picker.setFiles(pilot)
  await find(page, 'save-confirm').waitFor()
  const card = screen(page).locator('.save-card').last()
  assert.match(await card.textContent(), /75\/75/)
  assert.deepEqual((await card.locator('.currency').allTextContents()).map(Number), [51769, 126])
  assert.deepEqual(await journal(page), before)
  await shot('import-preview')
  await press(page, 'save-confirm')
  await at(page, 'seeds')
  await press(page, 'gift-later')
  await at(page, 'world')
  await reopen(page, result)
  await at(page, 'world')
  const p = (await journal(page)).snapshot
  assert.deepEqual(p.legacy, { source: 'campaign5', original: source })
  assert.deepEqual([p.cleared, Object.keys(p.marks).length, p.coins, p.sun], [75, 144, 51769, 126])
  assert.equal(p.display.entries.length, 0)
  assert.equal(await language(page), 'en')
  result.import = { source: pilot, cleared: p.cleared, shifts: p.wins, coins: p.coins, sun: p.sun }
  await shot('completed-estate')
  return p.legacy
}

async function showcase(page) {
  await screen(page).locator('.play-flag [data-act="pavilion"]').click()
  await at(page, 'pavilion')
  await press(page, 'display')
  await at(page, 'display')
}

async function recipe(page, result, shot) {
  await press(page, 'flowers', '')
  await at(page, 'colors')
  assert.equal(await find(page, 'species').count(), 9)
  assert.equal(await find(page, 'color').count(), 13)
  await press(page, 'species', '0')
  await shot('colors')
  await press(page, 'color', 'daisy.coral')
  await at(page, 'recipe')
  await find(page, 'parent', 'daisy.peach').locator('.lock').waitFor()
  await find(page, 'parent', 'tulip.red').locator('.mark').waitFor()
  const meta = await screen(page).locator('.recipe-meta').innerText()
  assert.match(meta, /3[\s\S]+5 /)
  await shot('coral-recipe')
  await press(page, 'parent', 'daisy.peach')
  await page.locator('.screen.recipe').nth(1).waitFor()
  await shot('parent-recipe')
  await page.keyboard.press('Escape')
  await find(page, 'parent', 'daisy.peach').waitFor()
  await press(page, 'back')
  await at(page, 'colors')
  assert.equal((await journal(page)).snapshot.sun, 126)
  result.recipe = { id: 'daisy.coral', parents: ['daisy.peach', 'tulip.red'], meta }
}

async function studio(page, result, shot, legacy) {
  await page.setViewportSize({ width: 844, height: 390 })
  await showcase(page)
  await press(page, 'new-design')
  await at(page, 'editor')
  await recipe(page, result, shot)
  await press(page, 'color', 'daisy.white')
  await press(page, 'choose', 'daisy.white')
  await at(page, 'editor')
  await press(page, 'plus', 'daisy.white')
  await press(page, 'flowers', '')
  await at(page, 'colors')
  await press(page, 'species', '1')
  await press(page, 'color', 'tulip.red')
  await press(page, 'choose', 'tulip.red')
  await at(page, 'editor')
  await press(page, 'shape', 'cloud')
  const name = screen(page).locator('.name-field input')
  await name.fill(freshName)
  await shot('editor')
  await checkEditor(page, result, 'en', freshName)
  const painted = await screen(page).locator('#preview').evaluate((canvas) => {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
    return data.some((value, i) => i % 4 === 3 && value > 0)
  })
  assert.ok(painted, 'The bouquet preview is blank')
  await press(page, 'commit')
  await at(page, 'display')
  const saved = (await journal(page)).snapshot.display
  assert.equal(saved.entries.length, 1)
  const bouquet = saved.entries[0].bouquet
  assert.equal(saved.featured, bouquet.id)
  assert.deepEqual([bouquet.name, bouquet.shape], [freshName, 'cloud'])
  assert.deepEqual(bouquet.bySlot.slice().sort(), ['daisy.white', 'daisy.white', 'tulip.red'])
  await reopen(page, result)
  await at(page, 'world')
  await showcase(page)
  await press(page, 'edit', bouquet.id)
  await at(page, 'editor')
  assert.equal(await name.inputValue(), freshName)
  await name.fill(finalName)
  await press(page, 'commit')
  await at(page, 'display')
  assert.equal(await find(page, 'edit', bouquet.id).locator('b').textContent(), finalName)
  await shot('showcase')
  await reopen(page, result)
  await at(page, 'world')
  const final = (await journal(page)).snapshot
  assert.deepEqual(final.legacy, legacy)
  assert.deepEqual(final.display.entries.map((entry) => entry.bouquet), [{ ...bouquet, name: finalName }])
  assert.equal(final.display.draft, undefined)
  result.bouquet = { id: bouquet.id, shape: bouquet.shape, stems: bouquet.stems, name: finalName }
  assert.deepEqual(await exportFile(page, result), final)
}

await runEngine(values, async (page, result, shot) => {
  await start(page, result, shot)
  await firstDay(page, result, shot)
  if (result.storageRestricted) {
    // No claim of persistence. A player should still be able to take the
    // session elsewhere via the real download control.
    const copy = await exportFile(page, result)
    assert.deepEqual([copy.cleared, copy.lastSettlement, copy.coins], [1, 1, 30])
    return
  }
  const legacy = await importPilot(page, result, shot)
  await studio(page, result, shot, legacy)
})
