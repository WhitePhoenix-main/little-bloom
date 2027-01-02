import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser, sizes } from './lb10-browser.mjs'

// A single language can be checked without overwriting the full matrix.
const requested = process.argv.slice(2)
for (const lang of requested) assert.ok(['ru', 'en'].includes(lang))
const languages = requested.length ? [...new Set(requested)] : ['ru', 'en']

// A square picture can have a wide CSS box and plenty of transparent margin.
// Project visible pixels through object-fit:contain before testing collisions.
function inspect(host) {
  function ink(canvas) {
    const { width, height } = canvas
    const box = canvas.getBoundingClientRect()
    const scale = Math.min(box.width / width, box.height / height)
    const x0 = box.left + (box.width - width * scale) / 2
    const y0 = box.top + (box.height - height * scale) / 2
    const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
    let l = width,
      t = height,
      r = -1,
      b = -1
    let red = 0,
      bottom = 0,
      top = 0,
      solid = 0,
      hidden = 0
    const lock = canvas.parentElement.querySelector('.lock')?.getBoundingClientRect()
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const k = (y * width + x) * 4
        if (pixels[k + 3] < 188) continue
        l = Math.min(x, l)
        t = Math.min(y, t)
        r = Math.max(x + 1, r)
        b = Math.max(y + 1, b)
        const px = x0 + (x + 0.5) * scale
        const py = y0 + (y + 0.5) * scale
        solid++
        if (lock && px > lock.left && px < lock.right && py > lock.top && py < lock.bottom) hidden++
        if (pixels[k] > 170 && pixels[k + 1] + 45 < pixels[k]) red++
      }
    }
    top = y0 + scale * t
    bottom = y0 + scale * b
    return { top, bottom, width: (r - l) * scale, red, solid, hidden }
  }
  const round = (n) => Math.round(n * 100) / 100
  if (host.matches('.editor')) {
    return [...host.querySelectorAll('.forms .option')].map((el) => {
      const tile = el.getBoundingClientRect()
      const label = el.querySelector('span').getBoundingClientRect()
      const painted = ink(el.querySelector('canvas'))
      return {
        shape: el.dataset.id,
        above: round(painted.top - tile.top),
        gap: round(label.top - painted.bottom),
        below: round(tile.bottom - label.bottom),
        red: painted.red,
      }
    })
  }
  const output = host.querySelector('.result-flower')
  const tile = output.getBoundingClientRect()
  const plant = output.querySelector('canvas')
  const sample = ink(plant)
  const label = output.nextElementSibling.getBoundingClientRect()
  const meta = host.querySelector('.recipe-meta').getBoundingClientRect()
  const parent = ink(host.querySelector('.parent canvas'))
  return {
    id: plant.dataset.bloom,
    width: round(sample.width),
    vsParent: round(sample.width / parent.width),
    above: round(sample.top - tile.top),
    below: round(tile.bottom - sample.bottom),
    caption: round(label.top - sample.bottom),
    footer: round(meta.top - label.bottom),
    lockedArea: round((100 * sample.hidden) / sample.solid),
  }
}

await inBrowser(
  async ({ open, folder }) => {
    const cases = []
    const problems = []
    const windows = [[568, 320], [667, 375], ...sizes]
    for (const lang of languages) {
      const c = await open({ fixture: 'studio', size: windows[0], lang })
      const { page, at, top, hit, shot, audit } = c
      const navigations = []
      const session = await page.context().newCDPSession(page)
      await session.send('Page.enable')
      session.on('Page.frameStartedNavigating', ({ navigationType }) => {
        navigations.push(navigationType)
        console.error('Unexpected navigation', lang, page.viewportSize(), navigationType)
      })
      const adapt = async (size) => {
        if (page.viewportSize().width !== size[0] || page.viewportSize().height !== size[1])
          await page.setViewportSize({ width: size[0], height: size[1] })
        await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))
      }
      await at('editor')
      for (const size of windows) {
        await adapt(size)
        await audit('forms', true)
        const rows = await top.evaluate(inspect)
        assert.equal(rows.length, 4)
        for (const row of rows) {
          const item = { lang, size, ...row }
          cases.push(item)
          if (!row.red || Math.min(row.gap, row.above, row.below) < -0.5) problems.push(item)
        }
        if ([568, 844, 1440].includes(size[0])) await shot('forms-' + lang + '-' + size[0])
      }
      await hit('flowers', '')
      await at('colors')
      for (let kind = 0; kind < 9; kind++) {
        await hit('species', kind)
        const id = !kind
          ? 'daisy.coral'
          : await top.locator('[data-act="color"][data-id$=".legend"]').getAttribute('data-id')
        await hit('color', id)
        await at('recipe')
        // Traverse both ways to avoid resetting from the largest to the
        // smallest viewport for every plant. Check the same six sizes.
        for (const size of kind % 2 ? windows : [...windows].reverse()) {
          await adapt(size)
          await audit('recipe ' + id, true)
          const row = await top.evaluate(inspect)
          const item = { lang, size, ...row }
          cases.push(item)
          if (
            row.id !== id ||
            !row.width ||
            Math.min(row.above, row.below, row.caption, row.footer) < -0.5 ||
            row.lockedArea > 5 ||
            (!kind && row.vsParent < 1.09)
          )
            problems.push(item)
          if ([0, 2, 7].includes(kind) && [568, 844, 1440].includes(size[0]))
            await shot(id + '-' + lang + '-' + size[0])
        }
        await page.keyboard.press('Escape')
        await at('colors')
      }
      const group = cases.filter((row) => row.lang === lang)
      const issues = problems.filter((row) => row.lang === lang)
      await writeFile(
        folder + '/geometry-' + lang + '.json',
        JSON.stringify({ cases: group, problems: issues, navigations }, null, 2),
      )
      assert.deepEqual(navigations, [])
      assert.equal(group.length, windows.length * (4 + 9))
      await session.detach()
      await page.close()
    }
    if (languages.length === 2)
      await writeFile(folder + '/geometry.json', JSON.stringify({ cases, problems }, null, 2))
    console.log(
      'Form labels, recipe art and caption clearances ·',
      cases.length,
      'samples ·',
      problems.length,
      'issues',
    )
    assert.equal(cases.length, languages.length * windows.length * (4 + 9))
    assert.deepEqual(problems, [])
  },
  { folder: 'artwork' },
)
