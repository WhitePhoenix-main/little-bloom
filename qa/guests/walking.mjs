import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { arrangeOrder, tieOrder } from '../../tests/assemble.mjs'
import balance from '../../BALANCE.json' with { type: 'json' }
import layout from '../../art/forest-study/customers/turns.json' with { type: 'json' }
import { readPose } from './pose.mjs'

const { walkIn, stagger, handoff, walkOut, guests } = balance.counter
const fps = 120
const marks = ([start, end]) =>
  Array.from({ length: layout.frames }, (_, i) => start + ((end - start) * i) / (layout.frames - 1))
const arrivalViews = marks(guests.walk.arrival.views)
const arrivalProfile = -arrivalViews.length
assert.ok(
  arrivalViews.length && arrivalViews.every((time, i) => time > (arrivalViews[i - 1] ?? 0) && time < walkIn),
)
const turnTimes = marks(guests.walk.turn.views).map((phase) => handoff + guests.thanks * phase)
const fullProfile = turnTimes.length
assert.ok(fullProfile > 0 && turnTimes.every((time, i) => time > (turnTimes[i - 1] ?? handoff)))
const midTurn = (turnTimes[0] + turnTimes.at(-1)) / 2
const arrive = (kind, start) => ({ kind, start, end: start + walkIn, leaving: false })
const leave = (kind) => ({ kind, start: handoff + guests.thanks, end: handoff + walkOut, leaving: true })
const arrivals = new Map()
const departures = new Map()

function checkGrip({ paws: [a, b], knot }, label) {
  assert.ok(a.x < knot.x && knot.x < b.x, label + ' bow outside paws')
  assert.ok(Math.abs((a.x + b.x) / 2 - knot.x) < 0.3, label + ' bow drift sideways')
  assert.ok(Math.abs((a.y + b.y) / 2 + 2 - knot.y) < 0.3, label + ' bow drift vertically')
}

// Include the offscreen margin used by guestPosition. Recompute on both
// sides of a viewport rotation, including when a guest is turning in place.
function distanceToSeat(host) {
  const centre = (node) => {
    const box = node.getBoundingClientRect()
    return box.x + box.width / 2
  }
  const lane = Number(host.dataset.lane)
  const seat = innerWidth / 2 + parseFloat(getComputedStyle(host).getPropertyValue('--seat-x'))
  const margin = parseFloat(getComputedStyle(host).getPropertyValue('--guest-size')) / 2.03
  return (centre(host) - seat) / ((lane % 2 ? innerWidth + margin : -margin) - seat)
}

// Measure in the stall's local units, outside the turning head. Use the
// sockets and nose bridge instead of the animated pupils and lip contours.
function readTurn(host, browRoots) {
  if (host.querySelector('feDisplacementMap'))
    throw Error('Displacement filter on guest ' + host.dataset.kind)
  const { kind, lane } = host.dataset
  const views = Array.from(host.querySelectorAll('[data-portrait], [data-outfit] [data-angle]')).filter(
    (part) => {
      const style = getComputedStyle(part)
      return style.display !== 'none' && style.visibility === 'visible'
    },
  )
  if (views.length !== 1) throw Error('Guest ' + kind + ' has ' + views.length + ' visible portraits')
  const local = host.querySelector('svg').getScreenCTM().inverse()
  const matrix = (node) => local.multiply(node.getScreenCTM())
  const [view] = views
  const arm = host.querySelector('[data-carry]')
  if ((getComputedStyle(arm).display !== 'none') !== Number(view.dataset.angle) > 0)
    throw Error('Wrong sleeve visible on guest ' + kind)
  if (view.hasAttribute('data-angle')) {
    // The incoming drawings face local +X, outgoing ones local -X. Only
    // the whole visit should be mirrored on the right side of the stall.
    const angle = Number(view.dataset.angle)
    const image = view.querySelector(':scope > svg:last-child > use')
    const box = image.getBoundingClientRect()
    if (!(box.width > 0 && box.height > 0)) throw Error('Empty turn frame on guest ' + kind)
    const facing = Math.sign(image.getScreenCTM().a) * (angle < 0 ? 1 : -1)
    const inward = Number(lane) % 2 ? -1 : 1
    if (facing !== (host.classList.contains('departing') ? -inward : inward))
      throw Error('Guest ' + kind + ' faces away from the direction of travel')
    const m = matrix(image)
    if (Math.hypot(m.a - m.d, m.b + m.c) > 0.001 * Math.hypot(m.a, m.b))
      throw Error('Distorted profile on guest ' + kind)
    if (angle < 0) {
      const rear = host.querySelector('[data-far-paw]')
      const front = host.querySelectorAll('[data-paw]')[1]
      const frame = matrix(front)
      const back = matrix(rear)
      if (getComputedStyle(rear).display === 'none' || Math.hypot(frame.e - back.e, frame.f - back.f) > 0.01)
        throw Error('Far wrist separated from sleeve on guest ' + kind)
      const palms = host.querySelector('[data-paws]')
      const edge = host.querySelector('[data-rim]')
      if (document.getElementById(palms.getAttribute('clip-path').slice(5, -1)) !== edge.parentNode)
        throw Error('Missing worktop clip on guest ' + kind)
      const boundary = edge.y.baseVal.value + edge.height.baseVal.value
      if (frame.f > 315 && boundary !== 320) throw Error('Paw crossing desk before lifting on guest ' + kind)
    } else {
      const joint = matrix(arm)
      const palm = matrix(document.querySelectorAll('.guest-hold[data-lane="' + lane + '"] [data-paw]')[1])
      if (Math.hypot(joint.e - palm.e, joint.f - palm.f) > 0.01)
        throw Error('Detached carrying wrist on guest ' + kind)
    }
    const torso = matrix(host.querySelector('[data-outfit]'))
    return { angle, x: torso.e, y: torso.f }
  }

  // Sample just inside the original chin cut, in the atlas coordinates
  // of the head. It must still overlap the bodice or the lining below it.
  const chins = [
    [363, 470],
    [914, 477],
    [376, 1037],
    [897, 1076],
  ]
  const chin = new DOMPoint(...chins[kind])
    .matrixTransform(host.querySelector('[data-head]').getScreenCTM())
    .matrixTransform(host.querySelector('[data-torso]').getScreenCTM().inverse())
  const fabric = host.querySelectorAll('mask[id$="bodice"] path, [data-torso] > path')
  if (!Array.from(fabric).some((path) => path.isPointInFill(chin)))
    throw Error('Detached chin on guest ' + kind + ' at ' + [chin.x, chin.y])

  const anchor = (node) => new DOMPoint().matrixTransform(matrix(node))
  const brows = Array.from(host.querySelectorAll('[data-brow]'))
  // Freeze only the brow's own lift and tilt. Its parent must still move
  // the original mounting point together with the eyes and muzzle.
  browRoots ??= brows.map((brow) => {
    const { e, f } = brow.transform.baseVal.getItem(0).matrix
    return [e, f]
  })
  const points = [
    ...Array.from(host.querySelectorAll('[data-lash]'), anchor),
    anchor(host.querySelector('[data-smile]')),
    ...brows.map((brow, i) => new DOMPoint(...browRoots[i]).matrixTransform(matrix(brow.parentNode))),
  ]
  if (points.length !== 5) throw Error('Missing face anchors')
  const distances = points.flatMap((p, i) => points.slice(0, i).map((q) => Math.hypot(p.x - q.x, p.y - q.y)))
  const collar = new DOMPoint(0, -57).matrixTransform(matrix(host.querySelector('[data-coat]')))
  return { angle: 0, browRoots, distances, x: collar.x, y: collar.y }
}

async function checkTurn(leg) {
  const sample = await leg.guest.evaluate(readTurn, leg.front?.browRoots)
  if (sample.angle !== leg.angle) {
    const first = leg.leaving ? 0 : arrivalProfile
    assert.equal(
      sample.angle,
      leg.angle === undefined ? first : leg.angle + 1,
      'Guest ' + leg.kind + ' turn out of sequence',
    )
  }
  leg.angle = sample.angle
  const prev = leg.last ?? sample
  if (Math.hypot(prev.x - sample.x, prev.y - sample.y) > 7)
    throw Error('Collar jumped on guest ' + leg.kind + ' entering angle ' + sample.angle)
  leg.last = sample
  if (!sample.angle) {
    leg.front ??= sample
    assert.ok(
      sample.distances.every((d, i) => Math.abs(d - leg.front.distances[i]) < 0.01),
      'Guest ' + leg.kind + ' face anchors drift during turn',
    )
  }
}

function checkWalk({ kind, leaving, trace, angle }) {
  const label = 'Guest ' + kind + (leaving ? ' leaving' : ' arriving')
  assert.equal(angle, leaving ? fullProfile : 0, label + ' incomplete turn')
  const range = (key) => {
    const values = trace.map((sample) => sample[key])
    return Math.max(...values) - Math.min(...values)
  }
  // The collar and neck positions are local to the figure. Moving the whole
  // portrait horizontally or scaling it up cannot count as taking steps.
  assert.ok(range('y') > 3 && range('tilt') > 1, label + ' stiff torso or head')
  const path = trace.map((sample) => sample.distance)
  if (!leaving) path.reverse()
  assert.ok(Math.abs(path[0]) < 0.025 && path.at(-1) > 0.95, label + ' incomplete path')
  for (let i = 1; i < path.length; i++) {
    const step = path[i] - path[i - 1]
    assert.ok(step >= -0.01 && step < 0.25, label + ' jump at sample ' + i)
  }

  // Staggered starts put samples on different frames. Compare the distance
  // to the counter at matching fractions of each guest's walking time.
  const profile = Array.from({ length: 9 }, (_, i) => {
    const t = (i + 1) / 10
    const j = trace.findIndex((sample) => sample.phase >= t)
    assert.ok(j > 0, label + ' missing samples near ' + t)
    const a = trace[j - 1]
    const b = trace[j]
    return a.distance + ((t - a.phase) / (b.phase - a.phase)) * (b.distance - a.distance)
  })
  const profiles = leaving ? departures : arrivals
  for (const [other, previous] of profiles) {
    assert.ok(
      profile.some((d, i) => Math.abs(d - previous[i]) > 0.005),
      label + ' follows the same speed profile as guest ' + other,
    )
  }
  profiles.set(kind, profile)
}

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    locale: 'ru-RU',
    viewport: { width: 390, height: 844 },
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  const advance = (dt) =>
    page.evaluate((dt) => {
      window.qa.advance(dt)
      return window.qa.game.time
    }, dt)
  const press = async (target) => {
    await page.locator(target).click()
    await advance(0)
  }
  const pose = (guest) => guest.evaluate(readPose, { dt: 0, scale: guests.artScale })
  async function rotate() {
    const { width, height } = page.viewportSize()
    await page.setViewportSize({ width: height, height: width })
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve(window.qa.advance(0)))),
    )
  }

  async function checkNewView(leg, time) {
    const { angle, kind, guest } = leg
    const label = 'Guest ' + kind + ' angle ' + angle
    // Sampled at the first tick on or after the configured transition.
    // Entry marks count down to the greeting, exit marks count up from sale.
    const expected = leg.leaving
      ? turnTimes[angle - 1]
      : angle === arrivalProfile
        ? leg.start
        : leg.end - arrivalViews[-angle]
    assert.ok(
      time >= expected - 1e-7 && time <= expected + 1 / fps + 1e-7,
      label + ' switched at ' + time + 's, expected ' + expected + 's',
    )
    // Inspect the same instant in the opposite orientation. Restore the
    // viewport so adding an in-between never changes the reference shots.
    async function captureTurn() {
      if (Math.abs(angle) !== Math.floor(fullProfile / 2)) return
      const { width, height } = page.viewportSize()
      const stage = angle > 0 ? 'carry' : 'arrive'
      await page.screenshot({
        path: 'qa/guests/' + stage + (width < height ? '-portrait-' : '-landscape-') + kind + '.png',
        animations: 'disabled',
      })
    }
    await captureTurn()
    await rotate()
    const rotated = await guest.evaluate(readTurn)
    await captureTurn()
    assert.equal(rotated.angle, angle, label + ' changed after rotation')
    if (leg.leaving) checkGrip(await pose(guest), label + ' after rotation')
    else if (angle !== arrivalProfile)
      assert.ok(Math.abs(await guest.evaluate(distanceToSeat)) < 0.001, label + ' drifted during rotation')
    await rotate()
    assert.equal((await guest.evaluate(readTurn)).angle, angle, label + ' changed after restoring viewport')
  }

  async function pauseAndRotate(leg) {
    const { guest, kind, leaving } = leg
    const snapshot = () =>
      guest
        .locator(
          '[data-coat],[data-coat-side],[data-underlay],[data-neck],[data-head],[data-upper-paw],[data-ear],' +
            '[data-portrait],[data-outfit],[data-angle],[data-ear-profile],[data-carry]',
        )
        .evaluateAll((parts) =>
          parts.map((p) => [
            p.getAttribute('transform'),
            getComputedStyle(p).display,
            getComputedStyle(p).visibility,
          ]),
        )
    const before = await snapshot()
    const time = await page.evaluate(() => window.qa.game.time)
    await press('#shift')
    assert.ok(await page.evaluate(() => window.qa.game.paused))
    await advance(1)
    assert.equal(await page.evaluate(() => window.qa.game.time), time)
    assert.deepEqual(await snapshot(), before, 'Pause changed gait of guest ' + kind)
    await press('#hide-shift')
    await page.waitForFunction(() => !window.qa.game.paused)
    await rotate()
    assert.deepEqual(await snapshot(), before, 'Rotation changed gait of guest ' + kind)
    await checkTurn(leg)
    if (leaving) checkGrip(await pose(guest), 'Guest ' + kind + ' after rotation')
  }

  async function track(...legs) {
    // The four arrivals share one clock, with a different start for each.
    for (const leg of legs) {
      leg.guest = page.locator('.counter-guest[data-kind="' + leg.kind + '"]')
      leg.trace = []
    }
    const duration = Math.max(...legs.map((l) => l.end)) + guests.leadIn
    // Sample all projected poses, including the ones between display frames.
    const frames = Math.ceil(duration * fps)
    // The simulation quantises elapsed time to 120 Hz. Read the actual
    // clock at each transition instead of summing requested frame lengths.
    const started = await page.evaluate(() => window.qa.game.time)
    for (let frame = 1; frame <= frames; frame++) {
      const time = (await advance(duration / frames)) - started
      for (const leg of legs) {
        const { kind, guest, start, end, leaving } = leg
        // Check the chin from the start of the handoff, including the nod
        // while the paper is still rising and the turn before step one.
        if (leaving && time < end) {
          const previous = leg.angle
          await checkTurn(leg)
          if (leg.angle && leg.angle !== previous) await checkNewView(leg, time)
          if (time < handoff) {
            assert.equal(leg.angle, 0, 'Guest ' + kind + ' turned before taking the bouquet')
            continue
          }
          if (time >= midTurn && !leg.pausedTurning) {
            leg.pausedTurning = true
            await pauseAndRotate(leg)
          }
          if (time <= start) checkGrip(await pose(guest), 'Guest ' + kind + ' turn frame ' + frame)
        }
        // A start exactly on a simulation tick is still off screen.
        // Inspect the first advancing frame, including after several staggers.
        if (time <= start + 1e-7) continue
        if (leaving && time >= end) {
          assert.equal(await guest.count(), 0, 'Guest ' + kind + ' did not leave')
          continue
        }
        const distance = await guest.evaluate(distanceToSeat)
        if (!leaving && time < end) {
          const previous = leg.angle
          await checkTurn(leg)
          if (leg.angle !== previous) await checkNewView(leg, time)
          if (leg.angle !== arrivalProfile) {
            assert.ok(Math.abs(distance) < 0.001, 'Guest ' + kind + ' turned away from the seat')
          } else if (!leg.captured && time >= start + (walkIn - arrivalViews.at(-1)) * 0.78) {
            await page.screenshot({ path: 'qa/guests/approach-' + kind + '.png', animations: 'disabled' })
            leg.captured = true
          }
          if (leg.angle === Math.floor(arrivalProfile / 2) && !leg.pausedTurning) {
            leg.pausedTurning = true
            await page.screenshot({ path: 'qa/guests/arrive-' + kind + '.png', animations: 'disabled' })
            await pauseAndRotate(leg)
            await rotate()
          }
        }
        if (time >= end) {
          assert.ok(Math.abs(distance) < 0.001, 'Guest ' + kind + ' drifted after stopping')
          continue
        }
        const state = await pose(guest)
        if (leaving) checkGrip(state, 'Guest ' + kind + ' frame ' + frame)
        if (leaving && !leg.captured && leg.angle === fullProfile) {
          await page.screenshot({ path: 'qa/guests/turn-' + kind + '.png', animations: 'disabled' })
          leg.captured = true
        }
        leg.trace.push({ phase: (time - start) / (end - start), distance, y: state.y, tilt: state.tilt })
        if (time >= (start + end) / 2 && !leg.paused) {
          if (leaving) {
            assert.equal(leg.angle, fullProfile, 'Guest ' + kind + ' still turning halfway to exit')
            assert.ok(state.knot.x < state.x, 'Guest ' + kind + ' bow lags behind chest')
          }
          await pauseAndRotate(leg)
          leg.paused = true
        }
      }
    }
    for (const leg of legs) {
      if (!leg.leaving)
        assert.equal(
          (await leg.guest.evaluate(readTurn)).angle,
          0,
          'Guest ' + leg.kind + ' in profile at rest',
        )
      checkWalk(leg)
    }
  }

  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/?qa&tools&preview=mail')
  await page.waitForSelector('#start-shift')
  await advance(3.5)
  await press('#start-shift')
  await track(...[0, 1, 2, 3].map((kind) => arrive(kind, kind * stagger)))
  for (const kind of [0, 1, 2, 3]) {
    const slot = await page.evaluate(
      (k) => window.qa.profile.shift.state.tickets.findIndex((t) => t.guest === k),
      kind,
    )
    assert.ok(slot >= 0)
    await arrangeOrder(page, press, slot)
    await advance(balance.shifts.wrapSeconds)
    await tieOrder(page, press, slot)
    await advance(guests.reaction)
    await press('#ticket-' + slot)
    await track(leave(kind))
  }
  assert.equal(await page.evaluate(() => window.qa.profile.shift.state.served), 4)
  assert.deepEqual(errors, [])
  console.log(
    'Chrome',
    browser.version(),
    'four distinct arrivals and departures, rigid faces, neck contact,',
    arrivalViews.length,
    'inward views, turns in place,',
    fullProfile,
    'outward views per guest in both orientations, bouquet grips and pause',
  )
} finally {
  await browser?.close()
  await server.close()
}
