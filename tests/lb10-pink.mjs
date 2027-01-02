import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'

// A short real-click smoke test for the lesson before and after the story peony.
// Pick local dates with the free planting objective. Do not edit save data.
async function workshop(open, size, lang, level) {
  const late = level === 50
  const tag = [lang, level, size[0]].join('-')
  const s = await open({
    size,
    lang,
    fixture: 'level-' + level,
    extra: '&clock=manual',
    before: async (page) => {
      const noon = await page.evaluate((day) => new Date(2027, 0, day, 12).getTime(), late ? 3 : 5)
      await page.clock.setFixedTime(new Date(noon))
    },
  })
  const { top, state, hit, at, find, audit, shot } = s
  const result = () => top.locator('.solution .bloom').getAttribute('data-bloom')
  const preview = async () => {
    await at('breeding')
    const price = await top.locator('.pair-rate').innerText()
    assert.match(price, lang === 'ru' ? /Бесплатно/ : /Free/)
    assert.match(price, late ? /1/ : /2/)
    assert.equal(
      await top.locator('.pair-answer strong').innerText(),
      late
        ? lang === 'ru'
          ? 'Первый перенос розового в подарок'
          : 'First pink transfer is free'
        : lang === 'ru'
          ? 'Первый розовый сорт в подарок'
          : 'First pink variety is free',
    )
  }
  if ((await top.getAttribute('data-page')) === 'seeds') await hit('gift-later')
  await at('world')
  const before = await state()
  assert.equal(before.garden.known.includes('peony.pink'), late)
  await hit('garden')
  assert.equal(await find('breeding').locator('small').innerText(), lang === 'ru' ? 'Бесплатно' : 'Free pink')
  await hit('breeding')
  await preview()
  assert.equal(await result(), 'daisy.pink')
  if (late) {
    await hit('pair-mode', 'mix')
    assert.match(await top.locator('.pair-rate').innerText(), /3/)
    assert.doesNotMatch(await top.locator('.pair-answer').innerText(), /подарок|free/i)
    await hit('pair-mode', 'copy')
    await hit('pick-parent', 0)
    await hit('species', 1)
    await hit('color', 'tulip.red')
    await hit('choose')
  } else await hit('reverse')
  assert.equal(await result(), 'tulip.pink')
  await hit('pair-house')
  await at('greenhouse')
  assert.match(await top.locator('.recipe-meta span').first().innerText(), /0/)
  await hit('back')
  await preview()
  assert.equal(await result(), 'tulip.pink')
  await shot('lesson-' + tag)
  await audit('Pink lesson')
  const boxes = await top.locator('.pair-answer').evaluate((row) =>
    [...row.children].map((el) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, overflow: el.scrollWidth - el.clientWidth }
    }),
  )
  assert.equal(boxes.length, 2)
  assert(
    boxes.every((r) => r.x >= 0 && r.y >= 0 && r.right <= size[0] && r.bottom <= size[1] && r.overflow <= 2),
  )
  assert(boxes[0].right <= boxes[1].x)
  await hit('pair-house')
  await hit('plant', 'tulip.pink')
  const planted = await state()
  assert.equal(planted.sun, before.sun)
  assert.equal(planted.coins - before.coins, late ? 40 : 20)
  assert.equal(planted.mail.tasks[1].id, 'plant')
  assert.equal(planted.mail.tasks[1].progress, 1)
  assert.equal(planted.garden.pots.length, 1)
  assert.equal(planted.garden.pots[0].discovery, !late)
  assert.equal(planted.garden.pots[0].left, late ? 1 : 2)
  await s.reload()
  await at('world')
  assert.deepEqual((await state()).mail, planted.mail)
  await hit('garden')
  assert.equal(await find('breeding').locator('small').count(), 0)
  await hit('greenhouse')
  await hit('catalogue')
  await hit('species', 1)
  await hit('color', 'tulip.pink')
  await at('recipe')
  const meta = top.locator('.recipe-meta')
  assert.match(await meta.innerText(), lang === 'ru' ? /Без доплаты/ : /No extra cost/)
  assert.match(await meta.innerText(), late ? /1/ : /2/)
  assert.equal(await meta.locator('.currency').count(), 0)
  await shot('growing-' + tag)
  await hit('to-house', 'tulip.pink')
  await at('greenhouse')
  assert.equal(await find('plant').count(), 0)
  if (late) {
    await hit('home')
    await at('world')
    await hit('garden')
    await hit('breeding')
    await hit('pair-mode', 'copy')
    for (const [index, species, id] of [
      [0, 0, 'daisy.white'],
      [1, 6, 'peony.pink'],
    ]) {
      await hit('pick-parent', index)
      await hit('species', species)
      await hit('color', id)
      await hit('choose')
    }
    assert.equal(await result(), 'daisy.pink')
    assert.doesNotMatch(await top.locator('.pair-answer').innerText(), /подарок|Бесплатно|free/i)
    await hit('pair-house')
    await at('greenhouse')
    assert.match(await top.locator('.recipe-meta span').first().innerText(), /1/)
    await hit('plant', 'daisy.pink')
    const next = await state()
    assert.equal(next.sun, before.sun - 1)
    assert.equal(next.coins, planted.coins)
    assert.deepEqual(next.mail, planted.mail)
    assert.equal(next.garden.pots.length, 2)
  }
  await s.page.close()
  return { tag, boxes, reward: planted.coins - before.coins, pot: planted.garden.pots[0] }
}

await inBrowser(
  async ({ open, browser, folder }) => {
    const results = []
    for (const lang of ['ru', 'en']) {
      results.push(await workshop(open, [844, 390], lang, 10))
      results.push(await workshop(open, [568, 320], lang, 50))
    }
    await writeFile(
      folder + '/results.json',
      JSON.stringify({ browser: browser.version(), results }, null, 2) + '\n',
    )
  },
  { folder: 'pink' },
)
