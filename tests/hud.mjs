const shiftActions = {
  '#wallet': '#shift-wallet',
  '#open-map': '#level-map',
  '#rank': '#shift-rank',
  '#dew': '#shift-forest',
}

// On a fresh offline launch, defer the gift so the imported campaign owns the balance.
export async function deferGift(page) {
  await page.locator('#welcome[open]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('main:not([inert])').waitFor()
}

// Use the visible controls in each scene. Forest dew still waters the beds.
export async function pressHud(page, selector, method = 'click', options) {
  const press = (target) => page.locator(target)[method](options)
  const action = shiftActions[selector]
  if (!action) return press(selector)
  const counter = selector === '#dew' ? 'main.counter.harbor' : 'main.counter'
  if (!(await page.locator(counter).count())) return press(selector)

  await press('#shift')
  const menu = page.locator('#shift-info')
  await menu.waitFor()
  if (selector === '#rank' && (await page.locator('main.outlet').count())) return
  await menu.locator(action)[method](options)
}
