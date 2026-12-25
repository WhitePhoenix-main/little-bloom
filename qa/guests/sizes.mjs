import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import balance from '../../BALANCE.json' with { type: 'json' }

// Match the frame numbers, controls and 30 Hz game clock of record.mjs.
const fps = 30
const original = { width: 1280, height: 1066 }
const phone = { width: 390, height: 844 }
const shots = [
  [46, { greeting: original, 'greeting-phone': phone }],
  [346, {}],
  [353, { joy: original, 'joy-mobile': phone }],
  [395, { lapel: original }],
  [397, {}],
  [404, {}],
  [
    446,
    {
      specs: original,
      'specs-mobile': phone,
      'specs-mini': { width: 320, height: 568 },
      'specs-tablet': { width: 768, height: 1024 },
      'specs-short': { width: 568, height: 320 },
    },
  ],
  [478, { 'duo-wide': { width: 1366, height: 768 }, 'duo-mobile': phone }],
]

function schedule(tickets) {
  const actions = {}
  const at = (seconds, selector) => {
    const frame = Math.round(seconds * fps)
    assert.ok(!actions[frame], 'Two controls scheduled on frame ' + frame)
    actions[frame] = selector
  }
  for (const [i, ticket] of tickets.entries()) {
    let start = i ? 4.1 : 2.45
    for (const [flower, count] of ticket.need.entries()) {
      if (!count) continue
      at(start, '#pot-' + flower)
      for (let j = 0; j < count; j++) at(start + 0.32 + j * 0.38, '#pad-' + i)
      start += 0.85
    }
    at(6.7 + i * 0.8, '#rack-' + ticket.design.paper)
    at(7 + i * 0.8, '#pad-' + i)
    at(8.9 + i * 1.35, '#rack-' + ticket.design.ribbon)
    at(9.25 + i * 1.35, '#pad-' + i)
  }
  at(9.6, '#charm-' + tickets[0].design.charm)
  at(9.92, '#pad-0')
  at(11.25, '#ticket-0')
  at(12.95, '#ticket-1')
  return actions
}

// Find one maximum per excursion. A plateau can span several 30 Hz frames.
function peaks(values, threshold, count, label) {
  const indices = []
  for (const [i, value] of values.entries()) {
    if (value <= threshold) continue
    if (!i || values[i - 1] <= threshold) indices.push(i)
    else if (value > values[indices.at(-1)]) indices[indices.length - 1] = i
  }
  assert.equal(indices.length, count, label + ' peaks at ' + indices)
  return indices
}

function between(value, min, max, label) {
  assert.ok(value >= min && value <= max, label + ' expected ' + [min, max] + ', got ' + value)
}

function checkGreeting(kind, samples) {
  const { walkIn, guests } = balance.counter
  // The guest is mounted on the first step into the shop. Exclude the
  // vertical bob of the walk and keep one extra frame before the greeting.
  const frames = samples.slice(Math.floor((walkIn - guests.leadIn) * fps) - 1)
  const label = ['Bunny', 'Raccoon', 'Bear', 'Lea'][kind]
  assert.ok(frames.length > guests.greeting * fps, label + ' incomplete greeting')
  const [left, right] = [0, 1].map((side) => {
    const paws = frames.map((f) => f.paws[side])
    const lift = paws.map((p) => guests.paws.restY[kind] - p.y)
    const inward = paws.map((p) => guests.paws.restX[kind][side] - p.radius)
    for (const j of [0, paws.length - 1]) {
      assert.ok(
        Math.abs(lift[j]) < 2 && Math.abs(inward[j]) < 2 && Math.abs(paws[j].angle) < 2,
        label + ' paws must start and finish low',
      )
    }
    assert.ok(
      paws.every((p) => Math.abs(p.angle) < 25),
      label + ' rotates a paw too far',
    )
    for (let j = 1; j < paws.length; j++) {
      const step = Math.hypot(lift[j] - lift[j - 1], inward[j] - inward[j - 1])
      const turn = Math.abs(paws[j].angle - paws[j - 1].angle)
      assert.ok(step < 6 && turn < 7, label + ' paw jumps at frame ' + frames[j].i)
    }
    return { lift, inward }
  })

  if (kind === 0) {
    const [first, second] = peaks(right.lift, 10, 2, 'Bunny double wave')
    between(right.lift[first], 18, 22, 'First wave')
    between(right.lift[second], 13, 17, 'Second wave')
    between(Math.min(...right.lift.slice(first, second)), 4, 8, 'Dip between waves')
    assert.ok(
      left.lift.every((y, j) => Math.abs(y) < 2 && Math.abs(left.inward[j]) < 2),
      'Bunny keeps one paw planted',
    )
  } else if (kind === 1) {
    const [first] = peaks(left.lift, 6, 1, 'Raccoon left')
    const [second] = peaks(right.lift, 6, 1, 'Raccoon right')
    between(left.lift[first], 11, 16, 'Raccoon left lift')
    between(right.lift[second], 12, 17, 'Raccoon right lift')
    assert.ok(first < second && right.lift[first] < 4 && left.lift[second] < 4, 'Raccoon alternates paws')
  } else if (kind === 2) {
    const dip = frames.map((f) => f.head - frames.at(-1).head)
    const [bow] = peaks(dip, 7, 1, 'Bear bow')
    between(dip[bow], 9, 22, 'Bear bow depth')
    assert.ok(frames[bow].shut < 0.5 && frames[bow].gaze > frames.at(-1).gaze + 1, 'Bear looks down')
    for (const paw of [left, right]) {
      assert.ok(
        paw.lift.every((y) => Math.abs(y) < 3),
        'Bear rests both paws on the desk',
      )
      const [brace] = peaks(paw.inward, 3, 1, 'Bear braces')
      between(paw.inward[brace], 4, 8, 'Bear draws paws inward')
      assert.ok(paw.inward[bow] > 3, 'Bear keeps paws together through the bow')
    }
  } else {
    for (const paw of [left, right]) {
      const [top] = peaks(paw.lift, 6, 1, 'Lea lifts both paws')
      between(paw.lift[top], 11, 17, 'Lea lift')
      between(Math.max(...paw.inward), 14, 19, 'Lea draws paws inward')
    }
    assert.ok(
      frames.some(
        (f, j) =>
          f.wink > 0.9 &&
          left.lift[j] > 9 &&
          right.lift[j] > 9 &&
          left.inward[j] > 11 &&
          right.inward[j] > 11,
      ),
      'Lea winks as both paws come together',
    )
  }
}

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    locale: 'ru-RU',
    hasTouch: true,
    viewport: original,
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?qa&tools&preview=mail`)
  await page.waitForSelector('#start-shift')
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => window.qa.advance(3.5))
  await page.locator('#start-shift').tap()
  await page.evaluate(() => window.qa.advance(0))
  const actions = schedule(await page.evaluate(() => window.qa.profile.shift.state.tickets))

  async function resize(viewport) {
    await page.setViewportSize(viewport)
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve(window.qa.advance(0)))),
    )
  }

  const greetings = [[], [], [], []]
  // Keep the original cuts across screenshot batches and the change of SVG.
  const cuts = await page.evaluateHandle(() => new WeakMap())
  // Measure the actual bow in the rendered SVG, independently of the
  // character's grip calculation. Resize without advancing the game clock.
  const handoffs = new Map([
    [346, [0, false]],
    [353, [0, true]],
    [397, [1, false]],
    [404, [1, true]],
  ])
  async function checkGrip(lane, held) {
    for (const viewport of [phone, { width: 1366, height: 768 }, { width: 910, height: 1020 }]) {
      await resize(viewport)
      const { span, dx, dy } = await page.evaluate((lane) => {
        const which = '[data-lane="' + lane + '"]'
        const root = document.querySelector('.guest-hold' + which + ' > svg')
        if (root.querySelectorAll('[data-forearms] [data-paws] [data-paw]').length !== 2)
          throw new Error('Both paws must travel above the flowers')
        const bow = document.querySelector('.tray-bouquet.leaving' + which + ' .bouquet-bow')
        const local = root.getScreenCTM().inverse()
        const knot = new DOMPoint(49, 91).matrixTransform(bow.getScreenCTM()).matrixTransform(local)
        const [a, b] = Array.from(root.querySelectorAll('[data-paw]'), (paw) =>
          new DOMPoint().matrixTransform(paw.getScreenCTM()).matrixTransform(local),
        )
        return { span: b.x - a.x, dx: knot.x - (a.x + b.x) / 2, dy: knot.y - (a.y + b.y) / 2 }
      }, lane)
      assert.ok(span > 70 && span < 99, 'paws should bracket the wrapping, span ' + span)
      assert.ok(
        Math.abs(dx) < (held ? 0.3 : 10) && Math.abs(dy - 2) < (held ? 0.3 : 10),
        'bow drift in lane ' + lane + ' at width ' + viewport.width + ': ' + [dx, dy],
      )
    }
  }
  let first = 0
  for (const [last, views] of shots) {
    // Keep every simulation step, skipping the video encoder and intermediate screenshots.
    const served = await page.evaluate(
      ({ first, last, actions, fps, cuts, artScale }) => {
        const samples = []
        const rigid = (m, scale) =>
          Math.abs(Math.hypot(m.a, m.b) - scale) < 0.001 &&
          Math.abs(Math.hypot(m.c, m.d) - scale) < 0.001 &&
          Math.abs(m.a * m.c + m.b * m.d) < 0.001
        for (let i = first; i <= last; i++) {
          if (actions[i]) {
            const button = document.querySelector(actions[i])
            if (!button || button.disabled) throw new Error('Unavailable on frame ' + i + ': ' + actions[i])
            button.click()
          }
          window.qa.advance(1 / fps)
          for (const host of document.querySelectorAll('.counter-guest')) {
            const kind = Number(host.dataset.kind)
            const front = host.classList.contains('departing')
              ? document.querySelector('.guest-hold[data-lane="' + host.dataset.lane + '"]')
              : host
            const upper = host.querySelectorAll('[data-upper-paw]')
            const paws = front.querySelectorAll('[data-forearms] [data-paws] [data-paw]')
            if (paws.length !== 2 || upper.length !== 2) throw new Error('Missing paw at frame ' + i)
            const local = host.querySelector('svg').getScreenCTM().inverse()
            const wrists = Array.from(paws, (paw, j) => {
              const label = [i, kind, j].join('/')
              const wrist = local.multiply(paw.getScreenCTM())
              if (!rigid(wrist, 1) || wrist.a * wrist.d - wrist.b * wrist.c < 0)
                throw new Error('Distorted paw ' + label)
              if (upper[j].getAttribute('transform') !== paw.getAttribute('transform'))
                throw new Error('Different paw pivots ' + label)
              const [back, tip] = [upper[j], paw].map((part) => {
                const skin = part.querySelector('[data-skin]')
                const clip = document.getElementById(skin.getAttribute('clip-path').slice(5, -1))
                const shape = clip.querySelector('path').getAttribute('d')
                const paint = skin.querySelector('rect').getAttribute('fill')
                const align = skin.getAttribute('transform')
                return { paint, shape, align, matrix: local.multiply(skin.getScreenCTM()) }
              })
              if (
                back.paint !== tip.paint ||
                back.shape === tip.shape ||
                back.align !== tip.align ||
                !rigid(tip.matrix, artScale)
              )
                throw new Error('Mismatched paw artwork ' + label)
              const cut = [back.shape, tip.shape, tip.paint, tip.align].join('|')
              if (!cuts.has(upper[j])) cuts.set(upper[j], cut)
              if (cut !== cuts.get(upper[j])) throw new Error('Changing paw cut ' + label)
              for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) {
                if (Math.abs(back.matrix[k] - tip.matrix[k]) > 0.1)
                  throw new Error('Drifting paw layers ' + label + ' matrix ' + k)
              }
              return wrist
            })
            if (kind >= 2 || i <= 75) {
              // Measure inward movement from the collar pivot (57 units
              // above the hem) so swaying sideways never counts as a gesture.
              const coat = local.multiply(host.querySelector('[data-coat]').getScreenCTM())
              const centre = coat.e - 57 * coat.c
              const lids = Array.from(host.querySelectorAll('[data-lid]'), (lid) => Number(lid.dataset.shut))
              const eye = host.querySelector('[data-socket]')
              const pupil = eye.querySelector('[data-pupil]')
              samples.push({
                kind,
                i,
                paws: wrists.map((w) => ({
                  radius: Math.abs(w.e - centre),
                  y: w.f,
                  angle: (Math.atan2(w.b, w.a) * 180) / Math.PI,
                })),
                head: local.multiply(host.querySelector('[data-neck]').getScreenCTM()).f,
                gaze: eye.getScreenCTM().inverse().multiply(pupil.getScreenCTM()).f,
                shut: Math.max(...lids),
                wink: Math.abs(lids[0] - lids[1]),
              })
            }
          }
        }
        return { count: window.qa.profile.shift.state.served, samples }
      },
      { first, last, actions, fps, cuts, artScale: balance.counter.guests.artScale },
    )
    for (const sample of served.samples) greetings[sample.kind].push(sample)
    assert.equal(served.count, last === 46 ? 0 : last < 389 ? 1 : 2)
    first = last + 1
    const handoff = handoffs.get(last)
    if (handoff) await checkGrip(...handoff)
    for (const [name, viewport] of Object.entries(views)) {
      await resize(viewport)
      if (last >= 446) {
        // Check the pupil centres against the red frames in atlas coordinates.
        const offsets = await page.locator('.counter-guest[data-kind="3"]').evaluate((guest) => {
          const head = guest.querySelector('[data-head]')
          const toHead = head.getScreenCTM().inverse()
          const lenses = [
            [810, 924],
            [976, 952],
          ]
          return Array.from(head.querySelectorAll('[data-socket] [data-pupil]'), (pupil, i) => {
            const point = new DOMPoint().matrixTransform(pupil.getScreenCTM()).matrixTransform(toHead)
            return Math.hypot(point.x - lenses[i][0], point.y - lenses[i][1])
          })
        })
        assert.equal(offsets.length, 2)
        assert.ok(
          offsets.every((offset) => offset < 42),
          name + ' pupils miss the lens centers by ' + offsets,
        )
      }
      await page.screenshot({ path: 'qa/guests/' + name + '.png', animations: 'disabled' })
    }
    await resize(original)
    console.log('Frame', last, Object.keys(views).join(', '))
  }
  for (const [kind, samples] of greetings.entries()) checkGreeting(kind, samples)
  await cuts.dispose()
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
