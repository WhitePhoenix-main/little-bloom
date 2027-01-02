// node tests/lb10-release-studio.mjs --engine msedge --mode both
// Exercise the packaged styles, including file://. No shifts or test hooks.
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { runEngine } from './lb10-engine-browser.mjs'
import { at, find, loaded, press, screen } from './lb10-offline.mjs'

const sizes = [
  [568, 320],
  [844, 390],
  [1024, 768],
  [1440, 810],
  [1920, 1080],
]
const scene = 'qa/lb10/summer/scene-studio.json'
const names = {
  ru: ['Фирменный букет', 'Цена', 'Сохранить'],
  en: ['Signature bouquet', 'Price', 'Save'],
}

// Also applied by the full engine run with its own freshly created draft.
export async function checkEditor(page, result, lang, name) {
  const row = await screen(page).evaluate(async (host) => {
    await document.fonts.ready
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const plaque = host.querySelector('.studio-layout > h1.plaque')
    const title = plaque.querySelector('span')
    const text = document.createRange()
    text.selectNodeContents(title)
    const field = host.querySelector('.name-field')
    const input = field.querySelector('input')
    const price = host.querySelector('[data-act="pricing"]')
    const save = host.querySelector('[data-act="commit"]')
    const rect = (node) => {
      const { left, top, right, bottom } = node.getBoundingClientRect()
      return { left, top, right, bottom }
    }
    const reachable = (el) => {
      const box = rect(el)
      const target = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2)
      return !el.disabled && el.contains(target)
    }
    return {
      lang: document.documentElement.lang,
      size: [innerWidth, innerHeight],
      title: title.innerText.trim(),
      name: input.value,
      price: price.textContent.trim(),
      save: save.textContent.trim(),
      controls: [input, price, save].map(reachable),
      boxes: {
        plaque: rect(plaque),
        text: rect(text),
        field: rect(field),
        price: rect(price),
        save: rect(save),
      },
    }
  })
  result.editorBounds ??= []
  result.editorBounds.push(row)
  const [width, height] = row.size
  const tag = lang + ' ' + width + '×' + height
  const [title, price, save] = names[lang]
  assert.deepEqual([row.lang, row.title, row.name, row.save], [lang, title, name, save], tag)
  assert.ok(row.price.startsWith(price) && /\d/.test(row.price), tag + ' missing price')
  const { plaque, text, field, price: quote, save: commit } = row.boxes
  for (const [label, box] of Object.entries(row.boxes)) {
    const { left, top, right, bottom } = box
    assert.ok(
      left >= 0 && top >= 0 && right <= width && bottom <= height && right > left && bottom > top,
      tag + ' ' + label + ' clipped or empty: ' + JSON.stringify(box),
    )
  }
  assert.ok(text.bottom <= field.top && plaque.bottom <= field.top, tag + ' heading overlaps name')
  assert.ok(field.bottom <= Math.min(quote.top, commit.top), tag + ' name overlaps footer')
  assert.ok(quote.right <= commit.left, tag + ' price overlaps save')
  assert.deepEqual(row.controls, [true, true, true], tag + ' name, price or save inaccessible')
  return row
}

// A tap that also delivers a compatibility click must change the count once.
// The initial amount of two lets a second minus make an observable difference.
async function touchEditor(page, result, lang) {
  const input = screen(page).locator('.name-field input')
  const amounts = async () => (await screen(page).locator('.stepper b').allTextContents()).map(Number)
  assert.deepEqual(await amounts(), [2, 2, 1])
  await input.tap()
  assert.ok(await input.evaluate((el) => document.activeElement === el), 'name input lost focus')
  await find(page, 'minus', 'daisy.white').tap()
  const reduced = await amounts()
  assert.deepEqual(reduced, [1, 2, 1])
  await find(page, 'plus', 'daisy.white').tap()
  const restored = await amounts()
  assert.deepEqual(restored, [2, 2, 1])
  await find(page, 'pricing').tap()
  await at(page, 'pricing')
  assert.equal(await page.locator('#bloom>.screen[data-page="pricing"]').count(), 1)
  const price = await screen(page).locator('[data-price="list"]').innerText()
  assert.match(price, /\b35\b/)
  await find(page, 'back').last().tap()
  await at(page, 'editor')
  assert.equal(await input.inputValue(), 'Летнее утро')
  assert.deepEqual(await amounts(), restored)
  result.taps ??= []
  result.taps.push({ lang, reduced, restored, price })
}

async function studio(page, result, shot) {
  await loaded(page)
  await at(page, 'world')
  await press(page, 'settings')
  await press(page, 'saves')
  await at(page, 'recovery')
  const [dialog] = await Promise.all([
    page.waitForEvent('filechooser'),
    result.touch ? find(page, 'save-import').tap() : press(page, 'save-import'),
  ])
  await dialog.setFiles(scene)
  await press(page, 'save-confirm')
  await at(page, 'world')
  result.import = scene
  for (const lang of ['ru', 'en']) {
    if (lang === 'en') {
      await press(page, 'leave-editor')
      await press(page, 'keep')
      await at(page, 'display')
      await press(page, 'back')
      await at(page, 'pavilion')
      await press(page, 'back')
      await at(page, 'world')
      await press(page, 'settings')
      await press(page, 'language')
      await press(page, 'back')
      await at(page, 'world')
    }
    await press(page, 'pavilion')
    await press(page, 'display')
    await press(page, 'resume-editor')
    await at(page, 'editor')
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      const row = await checkEditor(page, result, lang, 'Летнее утро')
      assert.deepEqual(row.size, [width, height])
      if (width === 844 || width === 1440) await shot('editor-' + lang + '-' + width)
      if (width === 844 && result.touch) await touchEditor(page, result, lang)
    }
  }
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: { engine: { type: 'string' }, mode: { type: 'string' }, touch: { type: 'boolean' } },
  })
  await runEngine({ ...values, reportGroup: 'engines-studio' }, studio)
}
