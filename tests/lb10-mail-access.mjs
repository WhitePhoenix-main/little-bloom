import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'

const sizes = [
  [568, 320],
  [844, 390],
  [1024, 768],
]
const extra = '&clock=manual'
const local = async (page, day, hour, minute = 0) => {
  const epoch = await page.evaluate(([d, h, m]) => new Date(2027, 0, d, h, m).getTime(), [day, hour, minute])
  await page.clock.setFixedTime(new Date(epoch))
}
const openWorld = async (open, lang, size, level, before) => {
  const s = await open({ size, lang, fixture: 'level-' + level, extra, before })
  if ((await s.top.getAttribute('data-page')) === 'seeds') await s.hit('gift-later')
  await s.at('world')
  return { ...s, size, tag: lang + (size[0] === 568 ? '' : '-' + size[0]) }
}
async function tasks(s) {
  await s.hit('mail')
  await s.at('mail')
  await s.hit('mailTab', 'tasks')
}
async function measure(s, id, tag) {
  await s.shot(tag)
  await s.audit(tag, true)
  const buttons = await s.top.locator('.post-swap button').evaluateAll((nodes) =>
    nodes.map((el) => {
      const button = el.getBoundingClientRect()
      const meter = el.closest('.post-task').querySelector('.post-meter').getBoundingClientRect()
      const row = el.closest('.post-task').getBoundingClientRect()
      return {
        width: button.width,
        height: button.height,
        overlap:
          button.left < meter.right ||
          button.top < row.top ||
          button.bottom > row.bottom ||
          button.right > row.right,
      }
    }),
  )
  assert.equal(buttons.length, id === 'goals' ? 3 : 2)
  assert(
    buttons.every((b) => b.width >= 32 && b.height >= 32 && !b.overlap),
    JSON.stringify(buttons),
  )
  const stats = await s.top.locator('[data-task="' + id + '"]').evaluate((row) => {
    const title = row.querySelector('.post-title')
    const box = title.getBoundingClientRect()
    // A font's selection rectangle can exceed line-height without clipping.
    // Check the actual vertical boundary and the title's horizontal grid cell.
    const clip = getComputedStyle(title).overflowY === 'visible' ? row.getBoundingClientRect() : box
    const range = document.createRange()
    range.selectNodeContents(title)
    const ink = range.getBoundingClientRect()
    const round = (n) => Math.round(n * 10) / 10
    const overflow = [
      ...row
        .closest('.post-sheet')
        .querySelectorAll(
          '.post-head,.post-tabs,.post-title,.post-task,.post-task-list,.post-stages,.post-stage',
        ),
    ]
      .filter((el) => el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)
      .map((el) => el.className)
    const swap = row.querySelector('button')
    const tap = swap?.getBoundingClientRect()
    return {
      title: title.textContent,
      desk: [innerWidth, innerHeight],
      font: getComputedStyle(title).fontSize,
      available: [round(box.width), round(clip.height)],
      used: [round(ink.width), round(ink.height)],
      lines: range.getClientRects().length,
      clipped:
        ink.left < box.left - 1 ||
        ink.right > box.right + 1 ||
        ink.top < clip.top ||
        ink.bottom > clip.bottom,
      overflow,
      swap: tap ? [round(tap.width), round(tap.height)] : null,
    }
  })
  console.log(tag, stats.used, stats.available, stats.swap)
  assert.deepEqual(stats.desk, s.size)
  assert.deepEqual(stats.overflow, [])
  assert.equal(stats.clipped, false)
  assert.equal(stats.lines, 1)
  return stats
}
async function goal(open, lang, size) {
  const s = await openWorld(open, lang, size, 75, (page) => local(page, 6, 12))
  await tasks(s)
  const stats = await measure(s, 'goals', 'goals-' + s.tag)
  assert.equal(stats.title, lang === 'ru' ? 'Сюжетные смены с доп. целью' : 'Story shifts with a bonus goal')
  const before = await s.state()
  await s.hit('swapTask', '2')
  const after = await s.state()
  assert.equal(after.mail.replaced, true)
  assert.notEqual(after.mail.tasks[2].id, 'goals')
  assert.equal(after.sun, before.sun)
  assert.equal(after.coins, before.coins)
  await s.page.close()
  return stats
}
async function plant(open, lang, size) {
  const s = await openWorld(open, lang, size, 5, (page) => local(page, 1, 3, 59))
  await tasks(s)
  const old = await s.state()
  await s.hit('back')
  await s.at('world')
  await s.hit('garden')
  await s.hit('greenhouse')
  await s.at('greenhouse')
  await s.hit('pot', '0')
  await s.shot('before-reset-' + s.tag)
  await s.audit('before reset', true)
  await local(s.page, 1, 4, 0)
  await s.hit('plant', 'daisy.yellow')
  const paid = await s.state()
  assert.equal(paid.mail.day, old.mail.day + 1)
  assert.equal(paid.coins - old.coins, 20)
  assert.equal(paid.sun, old.sun)
  assert.equal(paid.garden.pots.length, 1)
  assert.equal(paid.garden.pots[0].id, 'daisy.yellow')
  assert.equal(paid.mail.tasks[1].id, 'plant')
  assert.equal(paid.mail.tasks[1].progress, 1)
  assert.equal(paid.mail.claimed, false)
  assert.equal(paid.mail.activeDays, 0)
  await s.shot('planted-' + s.tag)
  await s.reload()
  await s.at('world')
  await tasks(s)
  const stats = await measure(s, 'plant', 'credited-' + s.tag)
  const saved = await s.state()
  assert.equal(saved.coins, paid.coins)
  assert.deepEqual(saved.mail, paid.mail)
  assert.equal(await s.find('swapTask', '1').count(), 0)
  await s.page.close()
  return { stats, days: [old.mail.day, paid.mail.day], coins: paid.coins - old.coins }
}
await inBrowser(
  async ({ open, browser, folder }) => {
    const results = { browser: browser.version(), sizes, runs: [] }
    for (const size of sizes)
      for (const lang of ['ru', 'en'])
        results.runs.push({
          lang,
          size,
          goal: await goal(open, lang, size),
          plant: await plant(open, lang, size),
        })
    await writeFile(folder + '/metrics.json', JSON.stringify(results, null, 2) + '\n')
  },
  { folder: 'mail-access' },
)
