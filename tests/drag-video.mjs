import assert from 'node:assert/strict'

// Send the real pointer events over several recorded frames so the handoff is visible.
export function filmDrags(page, gestures) {
  let a, b
  async function center(selector) {
    const rect = await page.locator(selector).boundingBox()
    assert.ok(rect, selector)
    return [rect.x + rect.width * 0.5, rect.y + rect.height * 0.5]
  }
  return async (frame) => {
    const gesture = gestures.find(([start, end]) => frame >= start && frame <= end)
    if (!gesture) return
    const [start, end, source, target] = gesture
    if (frame === start) {
      a = await center(source)
      b = await center(target)
      await page.mouse.move(...a)
      await page.mouse.down()
      return
    }
    const t = (frame - start) / (end - start)
    const p = t * t * (3 - 2 * t)
    await page.mouse.move(a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p - 36 * Math.sin(t * Math.PI))
    if (frame === end) {
      assert.equal(await page.locator('.held-bloom').count(), 1, source)
      await page.mouse.up()
    }
  }
}
