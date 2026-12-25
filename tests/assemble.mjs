import assert from 'node:assert/strict'

// Place the requested ingredients individually through the same controls as the player.
// Repeated stems can be placed with repeated taps on the same tray.
export async function arrangeOrder(page, press, slot, order) {
  const id = '#ticket-' + slot
  const lane = await page.locator(id).evaluate((el) => Number(el.classList.contains('right-seat')))
  const pad = '#pad-' + lane
  const stems =
    order ??
    (await page.evaluate((slot) => {
      const t = window.qa.profile.shift.state.tickets[slot]
      return t.need.flatMap((n, i) => Array(n - t.packed[i]).fill(i))
    }, slot))
  for (const kind of stems) {
    const pot = '#pot-' + kind
    if ((await page.getAttribute(pot, 'aria-pressed')) !== 'true') await press(pot + '[data-action=select]')
    await press(pad + '[data-action=place]')
  }
  assert.equal(await page.getAttribute(pad, 'data-action'), 'fold')
  const paper = await page.getAttribute(id, 'data-paper')
  await press('#rack-' + paper)
  await press(pad + '[data-action=fold]')
  assert.equal(await page.getAttribute(id, 'data-action'), 'wrap')
}

export async function tieOrder(page, press, slot) {
  const id = '#ticket-' + slot
  const lane = await page.locator(id).evaluate((el) => Number(el.classList.contains('right-seat')))
  assert.equal(await page.getAttribute(id, 'data-action'), 'tie')
  const ribbon = await page.getAttribute(id, 'data-ribbon')
  await press('#rack-' + ribbon)
  await press('#pad-' + lane + '[data-action=tie]')
  if ((await page.getAttribute(id, 'data-action')) === 'charm') {
    const charm = await page.getAttribute(id, 'data-charm')
    await press('#fittings button[data-tool="' + charm + '"]')
    await press('#pad-' + lane + '[data-action=charm]')
  }
  assert.equal(await page.getAttribute(id, 'data-action'), 'give')
}
