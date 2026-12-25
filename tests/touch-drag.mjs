export async function touchPointer(page) {
  const session = await page.context().newCDPSession(page)
  const touch = async (type, x, y) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x === undefined ? [] : [{ x, y, id: 1 }],
    })
  return async function touchDrag(from, to, cancel = false) {
    const center = async (id) => {
      const b = await page.locator('#' + id).boundingBox()
      return [b.x + b.width / 2, b.y + b.height / 2]
    }
    const [x, y] = await center(from)
    const [tx, ty] = await center(to)
    await touch('touchStart', x, y)
    for (let n = 1; n <= 6; n++) await touch('touchMove', x + ((tx - x) * n) / 6, y + ((ty - y) * n) / 6)
    await touch(cancel ? 'touchCancel' : 'touchEnd')
  }
}
