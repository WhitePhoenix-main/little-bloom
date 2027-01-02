import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser, sizes } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import data from '../BALANCE.json' with { type: 'json' }

const close = (a, b, tolerance = 0.01) => assert.ok(Math.abs(a - b) < tolerance, a + ' ≠ ' + b)
// Test against the browser's real layout, including the green check near the knot.
// Use the actual opaque silhouette. A square canvas includes transparent corners.
async function measure(page) {
  return page.evaluate(async () => {
    const { base, species } = await import('/src/lb10/catalog.ts')
    const { bouquet, templates, summerMorning } = await import('/src/lb10/bouquet.ts')
    const { stamp } = await import('/src/lb10/art/brush.ts')
    const { paintBouquet } = await import('/src/lb10/art/arrangement.ts')
    const samples = []
    const side = 168
    function add(spec, phase) {
      const tile = stamp(side, (b) => paintBouquet(b, spec, phase))
      const px = tile.getContext('2d').getImageData(0, 0, side, side).data
      const points = []
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          if (px[(y * side + x) * 4 + 3] > 192) points.push((x + 0.5) / side - 0.5, (y + 0.5) / side - 0.5)
        }
      samples.push({
        key: spec.bySlot[0] + ' ' + spec.shape + spec.bySlot.length + ' ' + phase,
        points,
        phase,
      })
    }
    for (let i = 0; i < species.length; i++)
      for (const { shape, n } of templates) {
        const spec = bouquet(Array(n).fill(base(i)), { shape, charm: 'heart' })
        for (const phase of ['stems', 'finished']) add(spec, phase)
      }
    for (const shape of ['cloud', 'classic', 'waterfall', 'crown'])
      for (const phase of ['stems', 'finished']) {
        const spec = summerMorning()
        spec.shape = shape
        add(spec, phase)
      }
    window.projectSamples = () => {
      const el = document.querySelector('.sb-bundle')
      const board = document.querySelector('.sb-board').getBoundingClientRect()
      const tray = document.querySelector('.sb-tray').getBoundingClientRect()
      const mark = document.querySelector('.sb-tray .mark').getBoundingClientRect()
      const bell = document.querySelector('.sb-bell').getBoundingClientRect()
      const style = getComputedStyle(el)
      const width = parseFloat(style.width)
      const tilt = parseFloat(style.rotate.split(' ').pop())
      const pose = new DOMMatrix(style.transform)
      const matrix = new DOMMatrix().rotateAxisAngle(1, 0, 0, tilt).multiply(pose)
      const cx = tray.left + tray.width / 2,
        cy = tray.top + tray.height / 2
      const collisions = []
      for (const { key, points, phase } of samples) {
        let min = Infinity,
          badge = 0
        for (let i = 0; i < points.length; i += 2) {
          const x = cx + width * (matrix.a * points[i] + matrix.c * points[i + 1])
          const y = cy + width * (matrix.b * points[i] + matrix.d * points[i + 1])
          min = Math.min(min, x - tray.left, tray.right - x, y - tray.top, bell.top - y)
          if (
            phase === 'finished' &&
            (x - mark.x - mark.width / 2) ** 2 + (y - mark.y - mark.height / 2) ** 2 < (mark.width / 2) ** 2
          )
            badge++
        }
        if (min < -1 || badge) collisions.push({ key, edge: min, badge, ratio: (2 * badge) / points.length })
      }
      return {
        tilt,
        scale: Math.hypot(pose.a, pose.b),
        bundleW: width,
        boardW: board.width,
        markW: mark.width,
        samples: samples.length,
        collisions,
      }
    }
    return samples.length
  })
}
await inBrowser(
  async ({ open, folder, browser }) => {
    const ctx = await open({ size: [1440, 810], extra: '&clock=manual', fixture: 'orders', reduced: false })
    const { page, at, hit, find, top, shot } = ctx
    const { assemble, read } = player(ctx)
    await at('counter')
    const req = (await read()).guests[0].orders[0]
    await assemble(req)
    await page.waitForTimeout(380)
    assert.equal(await measure(page), 260)
    const report = []
    for (const [width, height] of [
      [568, 320],
      [640, 360],
      [667, 375],
      [700, 320],
      [720, 360],
      [812, 375],
      ...sizes,
      [1843, 853],
      [960, 720],
      [960, 540],
      [915, 412],
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(100)
      const result = await page.evaluate(() => window.projectSamples())
      assert.ok(result.markW > 0)
      close(result.tilt, data.bloom.shopView.worktop.tilt)
      close(result.scale, data.bloom.shopView.worktop.scale)
      report.push({ width, height, ...result })
      console.log(
        width,
        height,
        result.samples,
        result.collisions.length,
        Math.max(0, ...result.collisions.map((c) => c.ratio)),
      )
      if ([568, 1024, 1440, 844].includes(width)) await shot('ready-' + width)
    }
    await writeFile(
      folder + '/projection.json',
      JSON.stringify({ browser: browser.version(), report }, null, 2),
    )
    const motion = async () => {
      const el = top.locator('.sb-flight')
      const positions = await el.evaluate((o) =>
        o
          .getAnimations()[0]
          .effect.getKeyframes()
          .map((k) => {
            const m = new DOMMatrix(k.transform)
            return {
              sx: Math.hypot(m.a, m.b),
              sy: Math.hypot(m.c, m.d),
              rotate: k.rotate,
              angle: (Math.atan2(m.b, m.a) * 180) / Math.PI,
            }
          }),
      )
      for (const frame of positions) close(frame.sx, frame.sy)
      assert.ok(positions[0].sx > positions[1].sx && positions[1].sx > positions[2].sx)
      await el.waitFor({ state: 'detached' })
      return positions
    }
    await hit('order', req.id)
    const fromTable = await motion()
    close(fromTable[0].sx, data.bloom.shopView.worktop.scale)
    close(fromTable[0].angle, data.bloom.shopView.worktop.angle)
    assert.equal(fromTable[0].rotate, 'x ' + data.bloom.shopView.worktop.tilt + 'deg')
    assert.ok(fromTable.slice(1).every((k) => /^(x )?0deg$/.test(k.rotate)))
    const second = (await read()).guests[0].orders[0]
    await assemble(second)
    const source = await find('tray').boundingBox(),
      target = await find('order', second.id).boundingBox()
    await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
    await page.mouse.down()
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 })
    const carried = await top
      .locator('.sb-carry')
      .evaluate((el) => el.offsetWidth / document.querySelector('.sb-bundle').offsetWidth)
    await page.mouse.up()
    const byDrag = await motion()
    close(byDrag[0].sx, carried, 0.014)
    close(byDrag[0].angle, 0)
    assert.equal((await read()).score.served, 2)
    console.log('Continuous lift, tap and drag', fromTable[0], byDrag[0])
    assert.deepEqual(
      report.filter((row) => row.collisions.length).map((row) => [row.width, row.collisions[0]]),
      [],
    )
  },
  { folder: 'projection' },
)
