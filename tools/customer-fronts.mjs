import { createServer } from 'vite'

// Use the same SVG renderer as the live, expressive portrait at the end of
// the turn. No arms: both wrists are animated separately in game time.
export async function frontViews(page, layout) {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
  try {
    await server.listen()
    await page.route('**/studio', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<body></body>' }),
    )
    await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/studio')
    return await page.evaluate(async ({ w, h, x, y, unit }) => {
      const { portraits, guestPaint, zoom } = await import('/src/scene/guest-paint.ts')
      const { guestMotion, guestHeight, collarY } = await import('/src/scene/guest-motion.ts')
      const { face } = await import('/src/scene/guest-face.ts')
      const { body, underSleeves } = await import('/src/scene/guest-clothes.ts')
      const { animateFace } = await import('/src/scene/guest-features.ts')
      const views = []
      for (const [kind, { cx, cy, eyeAngle }] of portraits.entries()) {
        const ticket = {
          design: { paper: 'peach', ribbon: 'mint' },
          need: [1, 0, 0],
          packed: [0, 0, 0],
          guest: kind,
          patience: null,
          wrapping: 0,
          recipe: null,
        }
        const p = guestMotion(
          { kind, lane: 0, start: 0, stop: 0, ticket },
          0,
          -1,
          { flowerAge: Infinity, readyAge: Infinity },
          true,
        )
        const align = `scale(${zoom}) translate(${-cx} ${-cy})`
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        rect.setAttribute('viewBox', `0 0 ${w} ${h}`)
        rect.setAttribute('width', String(w))
        rect.setAttribute('height', String(h))
        rect.innerHTML =
          guestPaint(kind) +
          `<g transform="translate(${x} ${y}) scale(${1 / unit}) rotate(${-eyeAngle}) translate(0 ${guestHeight - collarY})">
          <g transform="${align}">${underSleeves(kind)}${body(kind)}</g>
          <g transform="translate(0 1) ${align}">${face(kind)}</g>
        </g>`
        animateFace(kind, (name) => Array.from(rect.querySelectorAll('[data-' + name + ']')))(p)
        const img = new Image()
        const url = URL.createObjectURL(
          new Blob([new XMLSerializer().serializeToString(rect)], { type: 'image/svg+xml' }),
        )
        img.src = url
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        canvas.getContext('2d').drawImage(img, 0, 0)
        URL.revokeObjectURL(url)
        views.push(canvas.toDataURL())
      }
      return views
    }, layout)
  } finally {
    await server.close()
  }
}
