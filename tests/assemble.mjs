import assert from 'node:assert/strict'

// Place the requested ingredients individually through the same controls as the player.
// A customer slot never determines which of the worktop trays is used.
export async function arrangeOrder(page, press, slot, order, index = 0) {
  const id = '#ticket-' + slot
  const pad = '#pad-' + index
  assert.notEqual(await page.getAttribute(pad, 'data-action'), 'unlock')
  const stems =
    order ??
    (await page.evaluate(
      ({ slot, index }) => {
        const { tickets, trays } = window.qa.profile.shift.state
        return tickets[slot].need.flatMap((n, i) => Array(n - trays[index].packed[i]).fill(i))
      },
      { slot, index },
    ))
  for (const kind of stems) {
    const pot = '#pot-' + kind
    if ((await page.getAttribute(pot, 'aria-pressed')) !== 'true') await press(pot + '[data-action=select]')
    await press(pad + '[data-action=place]')
  }
  assert.equal(await page.getAttribute(id, 'data-action'), 'fold')
  const paper = await page.getAttribute(id, 'data-paper')
  await press('#rack-' + paper)
  await press(pad + '[data-action=fold]')
  assert.equal(await page.getAttribute(id, 'data-action'), 'wrap')
}

export async function tieOrder(page, press, slot, index = 0) {
  const id = '#ticket-' + slot
  const pad = '#pad-' + index
  assert.equal(await page.getAttribute(id, 'data-action'), 'tie')
  const ribbon = await page.getAttribute(id, 'data-ribbon')
  await press('#rack-' + ribbon)
  await press(pad + '[data-action=tie]')
  if ((await page.getAttribute(id, 'data-action')) === 'charm') {
    const charm = await page.getAttribute(id, 'data-charm')
    await press('#fittings button[data-tool="' + charm + '"]')
    await press(pad + '[data-action=charm]')
  }
  assert.equal(await page.getAttribute(id, 'data-action'), 'give')
}
