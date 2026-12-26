import { test } from 'node:test'
import assert from 'node:assert/strict'
import { counterFrame, CounterQueue, type Visit } from '../src/counter'
import { balance } from '../src/shop'
import { playerGlances, welcomeMotion } from '../src/welcome-motion'
import { armPose, bouquetLift, guestMotion, guestPosition, guestReaction, pupilOffset, shoulderX } from '../src/scene/guest-motion'
import { footfall, gaits } from '../src/scene/guest-walk'
import layout from '../art/forest-study/customers/turns.json'

const { walkIn, handoff, walkOut, guests } = balance.counter
const idleCues = { flowerAge: Infinity, readyAge: Infinity }
function guest(kind: number): Visit {
  return {
    kind,
    lane: kind % 2,
    start: 0,
    stop: walkIn,
    ticket: {
      design: { paper: 'peach', ribbon: 'mint' },
      need: [1, 0, 0],
      packed: [0, 0, 0],
      guest: kind,
      patience: null,
      wrapping: 0,
      recipe: null,
    },
  }
}

test('the shoulders follow the bear’s bow and the bunny’s wave without shifting their wrists', () => {
  for (const kind of [0, 2]) {
    const visit = { kind, lane: 0, start: -walkIn, stop: 0 }
    const delay = balance.welcome.friends.helloDelayMs[kind]
    let travel = 0
    for (let ms = 0; ms <= 1600; ms += 10) {
      const pose = welcomeMotion(kind, delay + ms, false)
      const shop = guestMotion(visit, ms / 1000, -1, idleCues, false)
      const { dip, shoulders } = pose.greeting
      travel = Math.max(travel, Math.abs(shoulders))
      assert.ok(Math.abs(dip - shoulders) <= Math.abs(dip - shop.greeting.shoulders))
      for (const side of [-1, 1]) {
        const wrist = armPose(pose, kind, side).wrist
        const base = armPose(shop, kind, side).wrist
        const offer = kind === 2 ? balance.welcome.friends.offerLift * pose.gesture : 0
        assert.equal(wrist.x, base.x)
        assert.ok(Math.abs(wrist.y + offer - base.y) < 1e-8)
      }
    }
    assert.ok(travel > (kind === 2 ? guests.greetings.bear.shoulders : 0))
  }
})

test('both pupils aim at the same target without reaching the edge of the eye', () => {
  const { gaze } = balance.welcome.friends
  for (const [x, y] of [[600, 20], [-600, 20], [0, -800], [35, 40]]) {
    for (const eyeX of [-35, 35]) {
      const offset = pupilOffset({ ...gaze, x, y }, eyeX, 40, 42, 33)
      const dx = x - eyeX
      const dy = y - 40
      assert.ok(Math.hypot(offset.x / 42, offset.y / 33) < 0.46)
      if (!dx && !dy) assert.deepEqual(offset, { x: 0, y: 0 })
      else {
        assert.ok(dx * offset.x + dy * offset.y > 0)
        assert.ok(Math.abs(dx * offset.y - dy * offset.x) < 1e-8)
      }
    }
  }
})

test('all 24 opening orders keep each glance between blinks and return to the button', () => {
  const { glances, gaze } = balance.welcome.friends
  const target = { x: 600, y: -50, ...gaze }
  const atButton = pupilOffset(target, 0, 0, 42, 33)
  const orders = new Set<string>()
  function check(draws: number[], shortestFirst: boolean) {
    // Sample the duration independently of the order, then take the minimum repeat pause.
    const samples = [...draws, 0].flatMap((draw) => [draw, shortestFirst ? 0 : 0.99, 0])
    const glance = playerGlances(() => samples.shift() ?? 0)
    const scales = [...glances.holdScales]
    if (!shortestFirst) scales.reverse()
    const order: number[] = []
    let end = 0
    for (const [slot, starts] of glances.openingMs.entries()) {
      const { kind, contact } = glance(end)
      order.push(kind)
      const start = starts[kind]
      if (slot) assert.ok(start - end >= glances.pauseMs)
      assert.equal(contact, 0)
      const turn = glances.toPlayerMs[kind]
      const back = turn + Math.round(glances.holdMs[kind] * scales[slot])
      end = start + back + glances.toButtonMs[kind]
      assert.equal(glance(start).contact, 0)
      const longest = Math.round(glances.holdMs[kind] * Math.max(...scales))
      const latestEnd = start + turn + longest + glances.toButtonMs[kind]
      for (let t = start; t <= latestEnd; t += 5) {
        const pose = welcomeMotion(kind, t, false)
        assert.equal(pose.eye + pose.wink, 0)
      }
      for (let t = 5; start + t < end; t += 5) {
        const look = glance(start + t)
        assert.equal(look.kind, kind)
        const { x, y } = pupilOffset({ ...target, contact: look.contact }, 0, 0, 42, 33)
        if (t >= turn && t <= back) assert.equal(Math.hypot(x, y), 0)
        else assert.ok(x > 0 && x < atButton.x)
      }
    }
    assert.equal(glance(end).contact, 0)
    assert.equal(new Set(order).size, 4)
    orders.add(order.join(''))
  }
  for (const a of [0, 0.25, 0.5, 0.75]) {
    for (const b of [0, 1 / 3, 2 / 3]) {
      for (const c of [0, 0.5]) {
        check([a, b, c], true)
        check([a, b, c], false)
      }
    }
  }
  assert.equal(orders.size, 24)
})

test('a reopened gift starts with a different friend even with the same random draws', () => {
  for (const value of [0, 0.25, 0.5, 0.75]) {
    const first = playerGlances(() => value)(0).kind
    assert.notEqual(playerGlances(() => value, first)(0).kind, first)
  }
})

test('fleeting and lingering glances stay visible and leave a pause even when several friends are due', () => {
  const { pauseMs, repeatMs, holdMs, holdScales } = balance.welcome.friends.glances
  const samples = [0.98, 0, 0.1, 0.4]
  let i = 0
  const glance = playerGlances(() => samples[i++ % samples.length])
  const seen = [0, 0, 0, 0]
  const lastByKind = seen.map(() => -Infinity)
  const order: number[] = []
  const holds: number[] = []
  let contactMs = 0
  let previous = -1
  let last = -Infinity
  for (let ms = 0; ms < 150000; ms += 10) {
    const look = glance(ms)
    assert.deepEqual(glance(ms), look)
    if (look.contact === 1) {
      assert.equal(welcomeMotion(look.kind, ms, false).eye, 0)
      contactMs += 10
    } else if (contactMs) {
      const scale = holdScales.find((s) => Math.abs(Math.round(s * holdMs[look.kind]) - contactMs) <= 10)
      assert.ok(scale)
      holds.push(scale)
      if (holds.length === holdScales.length) {
        assert.deepEqual(holds.sort(), [...holdScales].sort())
        holds.length = 0
      }
      contactMs = 0
    }
    if (!look.contact) {
      previous = -1
      continue
    }
    if (previous !== look.kind) {
      assert.ok(ms - last >= pauseMs)
      assert.ok(ms - lastByKind[look.kind] >= repeatMs[0])
      assert.notEqual(look.kind, order.at(-1))
      if (order.length % seen.length === 0) assert.notEqual(look.kind, order.at(-seen.length))
      order.push(look.kind)
      if (order.length % seen.length === 0) assert.equal(new Set(order.slice(-seen.length)).size, seen.length)
      seen[look.kind]++
      previous = look.kind
    }
    lastByKind[look.kind] = ms
    last = ms
  }
  assert.ok(seen.every((count) => count >= 5))
})

test('welcome portraits keep their greeting timing and expressions', () => {
  const { helloDelayMs } = balance.welcome.friends
  for (const [kind, delay] of helloDelayMs.entries()) {
    const visit = { ...guest(kind), start: -walkIn, stop: 0 }
    for (const ms of [0, 450, 750, 1700]) {
      const pose = welcomeMotion(kind, delay + ms, false)
      const shop = guestMotion(visit, ms / 1000, -1, idleCues, false)
      for (const key of ['tilt', 'eye', 'wink', 'gesture', 'ears', 'headLift'] as const) {
        assert.deepEqual(pose[key], shop[key], key)
      }
    }
    assert.deepEqual(welcomeMotion(kind, 0, true), welcomeMotion(kind, 5000, true))
  }
})

test('welcome friends greet once and keep breathing without getting impatient or leaving', () => {
  for (let kind = 0; kind < 4; kind++) {
    const friend = { kind, lane: kind % 2, start: -walkIn, stop: 0 }
    const pose = (t: number, reduced = false) => guestMotion(friend, t, -1, idleCues, reduced)
    const midpoint = guests.greeting / 2
    const hello = pose(midpoint)
    assert.ok(hello.gesture > 0)
    const customer = guestMotion(guest(kind), walkIn + midpoint, -1, idleCues, false)
    assert.deepEqual(hello.greeting, customer.greeting)
    const rest = pose(guests.waiting.full)
    assert.notEqual(rest.breath, pose(guests.waiting.full + guests.breathSeconds[kind] / 4).breath)
    for (let t = guests.waiting.full; t < guests.waiting.full + guests.waiting.period[kind]; t += 0.1) {
      const p = pose(t)
      assert.equal(p.pivot.view, 0)
      assert.equal(p.gesture, 0)
      assert.equal(p.receive, 0)
      assert.deepEqual(p.waiting, hello.waiting)
    }
    assert.deepEqual(pose(0, true), pose(guests.waiting.full, true))
  }
})

test('a late browser frame cannot skip the turn of an arriving or departing customer', () => {
  const queue = new CounterQueue()
  const first = guest(0)
  const next = guest(1)
  next.start += balance.counter.stagger
  next.stop += balance.counter.stagger
  queue.visits = [first, next]
  const step = 1 / guests.walk.minMotionFps
  assert.equal(queue.frameStep(first.stop, 1 / 60), 1 / 60)
  assert.equal(queue.frameStep(first.stop, 0.16), step)
  assert.equal(queue.frameStep(next.stop, 0.16), 0.16)
  queue.visits = [next]
  queue.leaving = [{ ...first, paid: 2 }]
  assert.equal(queue.frameStep(2 + handoff + guests.thanks, 0.16), step)
  assert.equal(queue.frameStep(2 + handoff + guests.thanks, 0), 0)
  queue.leaving = []
  assert.equal(queue.frameStep(3.5, 0.16), 0.16)
})

test('guests enter from opposite sides, greet in place and keep the lane when the order list changes', () => {
  for (const [w, h] of [
    [320, 568],
    [1280, 1066],
    [1366, 768],
  ]) {
    const scene = counterFrame(w, h)
    for (const kind of [0, 1, 2, 3]) {
      const v = guest(kind)
      v.lane = kind
      const position = (t: number) => guestPosition(scene, v, guestMotion(v, t, -1, idleCues, false))
      const place = scene.seats[v.lane][kind].x
      assert.ok(Math.abs(position(0).x) > scene.w / 2)
      assert.equal(position(0).facing, kind % 2 === 0 ? 1 : -1)
      assert.ok(position(walkIn / 2).size < position(walkIn).size)
      assert.equal(position(walkIn).x, place)
      assert.equal(position(walkIn + 3).x, place)
      const greeting = guestMotion(v, walkIn + guests.greeting * 0.42, -1, idleCues, false)
      assert.equal(greeting.gesture, 1)
      assert.equal(greeting.wink, kind === 3 ? 1 : 0)
      assert.equal(greeting.eye, 0)
    }
  }
})

test('shoulders compensate for a tilt only beside an order after the arrival turn and before pickup', () => {
  for (const kind of [0, 1, 2, 3]) {
    for (const lane of [0, 1]) {
      const v = { ...guest(kind), lane }
      const pose = (t: number, age = -1) => guestMotion(v, t, age, idleCues, false)
      const waiting = pose(walkIn + 3)
      for (const p of [pose(walkIn / 2), pose(walkIn - guests.leadIn), pose(walkIn + 5, handoff)]) {
        assert.equal(shoulderX(p, v, 10, true), p.lean + p.waiting.lean)
      }
      const rest = waiting.lean + waiting.waiting.lean
      assert.equal(shoulderX(waiting, v, 10, false), rest)
      assert.ok(shoulderX(waiting, v, 10, true) < rest)
      assert.ok(shoulderX(waiting, v, -10, true) > rest)
    }
  }
})

test('each step covers its own distance, shifts weight and joins the next without a speed jump', () => {
  for (const [kind, gait] of gaits.entries()) {
    for (const leaving of [false, true]) {
      const sample = (t: number) => footfall(kind, t, leaving)
      const steps = leaving ? gait.leave : gait.approach
      let previous = 0
      let weight = 0
      const dt = 0.00001
      for (const [end, distance] of steps) {
        const mid = sample((previous + end) / 2)
        const landing = sample(end)
        assert.ok(mid.rise > 0.5 && Math.abs(mid.sway) > 0.5)
        if (weight) assert.ok(weight * mid.sway < 0)
        assert.equal(landing.distance, distance)
        assert.equal(landing.rise, 0)
        if (end < 1) {
          const before = (distance - sample(end - dt).distance) / dt
          const after = (sample(end + dt).distance - distance) / dt
          const speed = (sample((previous + end) / 2 + dt).distance - mid.distance) / dt
          assert.ok(Math.abs(before - after) < 0.001 && before > 0 && before < speed)
        }
        previous = end
        weight = mid.sway
      }
      assert.equal(previous, 1)
      const atDesk = leaving ? sample(dt).distance : 1 - sample(1 - dt).distance
      assert.ok(atDesk < dt * 0.001)
      for (let frame = 1; frame <= 120; frame++) {
        assert.ok(sample(frame / 120).distance > sample((frame - 1) / 120).distance)
      }
    }
  }
})

test('guests walk inward in profile, finish their turn at the tray and greet without sliding', () => {
  const views = guests.walk.arrival.views
  assert.equal(layout.frames, 36)
  assert.equal(views[0], guests.leadIn)
  const travel = walkIn - views[views.length - 1]
  const f = counterFrame(390, 844)
  for (const kind of [0, 1, 2, 3]) {
    for (const lane of [0, 1]) {
      const start = lane ? balance.counter.stagger : balance.counter.turnaround
      const v = { ...guest(kind), lane, start, stop: start + walkIn }
      const pose = (t: number) => guestMotion(v, start + t, -1, idleCues, false)
      const side = pose(travel / 2)
      const position = guestPosition(f, v, side)
      assert.equal(side.pivot.view, -layout.frames)
      assert.ok(position.facing * (f.seats[lane][kind].x - position.x) > 0)
      for (const hz of [120, 60, 30]) {
        for (let offset = 0; offset < 32; offset++) {
          let previous: number = -layout.frames
          for (let i = 0; i <= Math.ceil(walkIn * hz); i++) {
            const t = (i + offset / 32) / hz
            const p = pose(t)
            const change = p.pivot.view - previous
            assert.ok(
              change >= 0 && change <= 120 / hz,
              `${hz} Hz, offset ${offset}/32, frame ${i}: ${previous} → ${p.pivot.view}`,
            )
            previous = p.pivot.view
            if (t < travel) assert.equal(p.pivot.view, -layout.frames)
            else {
              assert.equal(guestPosition(f, v, p).x, f.seats[lane][kind].x)
              assert.equal(p.stride, 0)
            }
            if (p.pivot.view) assert.equal(p.gesture, 0)
          }
          assert.equal(previous, 0)
        }
      }
      assert.equal(pose(walkIn).pivot.reach, 0)
      assert.equal(pose(walkIn + 0.35).pivot.view, 0)
      assert.equal(guestMotion({ ...v, stop: start }, start, -1, idleCues, false).pivot.view, 0)
      assert.equal(guestMotion(v, start + travel / 2, -1, idleCues, true).pivot.view, 0)
    }
  }
})

test('paws swing below their resting position, then lift over the edge one at a time', () => {
  const travel = walkIn - guests.walk.arrival.views.at(-1)!
  for (const [kind, gait] of gaits.entries()) {
    const visit = guest(kind)
    const paws = (t: number) => {
      const p = guestMotion(visit, t, -1, idleCues, false)
      return [-1, 1].map((side) => guests.paws.restY[kind] - armPose(p, kind, side).wrist.y)
    }
    const first = paws((travel * gait.approach[0][0]) / 2)
    const second = paws((travel * (gait.approach[0][0] + gait.approach[1][0])) / 2)
    assert.ok(Math.max(...first, ...second) < 0)
    assert.ok(first[0] > first[1] && second[0] < second[1])
    const [near, far] = paws(travel)
    assert.ok(near > 2 && far < -3)
    assert.ok(paws(walkIn - guests.leadIn).every((height) => Math.abs(height) < 0.2))
  }
})

test('guests look towards the exit before moving and do not replay steps when restored', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    const age = handoff + guests.thanks
    const turn = guestMotion(v, 5, age, idleCues, false)
    assert.ok(turn.glance < 0 && turn.headLead < 0 && turn.exit === 0)
    const moving = guestMotion(v, 5.1, age + 0.1, idleCues, false)
    assert.ok(moving.exit > 0 && moving.grip.knotY < turn.grip.knotY)
    const still = guestMotion(v, walkIn / 2, -1, idleCues, true)
    const restored = guestMotion({ ...v, stop: v.start }, 0.1, -1, idleCues, false)
    for (const p of [still, restored]) {
      assert.equal(p.approach, 1)
      assert.equal(p.stride, 0)
      assert.equal(p.pawSwing, 0)
      assert.equal(p.turn, 0)
    }
  }
})

test('the waist supports the turn and each part follows its depth without a sudden change of pose', () => {
  for (const kind of [0, 1, 2, 3]) {
    const start = receiving(kind, 0.5).pivot
    assert.deepEqual(start, receiving(kind, 1.5, true).pivot)
    const loading = receiving(kind, 1).pivot
    const walking = receiving(kind, guests.walk.turn.flowers[1]).pivot
    assert.ok(loading.shift > 0 && loading.dip > walking.dip)
    assert.ok(loading.width < start.width && loading.width > walking.width)
    assert.ok(start.side === 0 && loading.side > 0 && walking.side > loading.side)
    assert.ok(walking.width > 0.7 && walking.width < 0.88)
    assert.ok(walking.grip < walking.collar)
    assert.ok(walking.collar < 0 && walking.lean > 0)
    assert.deepEqual(walking, receiving(kind, walkOut / guests.thanks).pivot)
    let previous = start
    for (let frame = 31; frame <= 96; frame++) {
      const current = receiving(kind, frame / 60).pivot
      assert.ok(Math.abs(current.collar - previous.collar) < 1.5)
      previous = current
    }
  }
})

test('outgoing views advance at most one position per simulation tick, with no blink during the turn', () => {
  const { views } = guests.walk.turn
  assert.ok(views[1] > views[0])
  for (const kind of [0, 1, 2, 3]) {
    // Sample sub-frame offsets, including a tick right on the first change.
    for (const hz of [120, 60, 30]) {
      for (let offset = 0; offset < 32; offset++) {
        let last = 0
        for (let i = 0; i < Math.floor(walkOut * hz); i++) {
          const phase = views[0] + (i - 2 + offset / 32) / (hz * guests.thanks)
          const p = receiving(kind, phase)
          const delta = p.pivot.view - last
          assert.ok(delta >= 0 && delta <= 120 / hz)
          if (p.pivot.view) assert.ok(p.eye === 0 && p.wink === 0)
          last = p.pivot.view
        }
        assert.equal(last, layout.frames)
      }
    }
    for (const phase of views) assert.equal(receiving(kind, phase, true).pivot.view, 0)
  }
})

test('the gaze leads the turn and the chin stays at the collar through every view in either lane', () => {
  const scene = counterFrame(1280, 1066)
  for (const kind of [0, 1, 2, 3]) {
    for (const lane of [0, 1]) {
      const v = { ...guest(kind), lane }
      v.ticket.packed[0] = 1
      const pose = (t: number, instant = false) => {
        const age = handoff + t * guests.thanks
        return guestMotion(v, 5 + age, age, idleCues, instant)
      }
      assert.equal(pose(0.5).pivot.view, 0)
      assert.equal(pose(0.6).pivot.shoulders, 0)
      assert.ok(pose(0.6).pivot.gaze > 0)
      assert.equal(pose(1, true).pivot.view, 0)
      assert.equal(pose(1, true).pivot.shoulders, 0)
      const step = pose(1)
      assert.ok(step.pivot.view > 0 && step.pivot.view < layout.frames / 8)
      assert.ok(step.pivot.shoulders > 0)
      assert.equal(guestPosition(scene, v, step).x, scene.seats[lane][kind].x)
      let previous = pose(0)
      for (let frame = 1; frame <= 60; frame++) {
        const p = pose(frame / 30)
        const change = p.pivot.view - previous.pivot.view
        assert.ok(change >= 0 && change <= 2)
        assert.equal(p.headLead, p.pivot.collar)
        assert.ok(p.pivot.shoulders >= previous.pivot.shoulders && p.pivot.shoulders <= 1)
        if (p.exit > 0.15) assert.ok(p.pivot.view >= layout.frames / 2)
        if (p.exit > 0.36) assert.ok(p.pivot.view >= layout.frames * 0.85)
        if (p.exit > 0.5) assert.equal(p.pivot.view, layout.frames)
        previous = p
      }
      const { facing, x } = guestPosition(scene, v, previous)
      const travel = x - scene.seats[lane][kind].x
      assert.equal(previous.pivot.shoulders, 1)
      assert.equal(previous.pivot.view, layout.frames)
      assert.ok(previous.headLead * facing * travel > 0)
      assert.ok((previous.grip.knotX - previous.lean - previous.pivot.collar) * facing * travel > 0)
    }
  }
})

test('both ears sway on the way in and out, mirrored lanes use the same local motion', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    for (const leaving of [false, true]) {
      if (leaving) v.ticket.packed[0] = 1
      const frames = Array.from({ length: 60 }, (_, i) => {
        const age = leaving ? handoff + guests.thanks + ((walkOut - guests.thanks) * i) / 60 : -1
        const t = leaving ? 5 + age : ((walkIn - guests.leadIn) * i) / 60
        const render = (lane: number) => guestMotion({ ...v, lane }, t, age, idleCues, false).ears
        const ears = render(0)
        assert.deepEqual(ears, render(1))
        return ears
      })
      for (const side of [0, 1]) {
        const angles = frames.map((pair) => pair[side].angle)
        assert.ok(Math.max(...angles) > 1 && Math.min(...angles) < -1)
        assert.ok(angles.slice(1).every((a, i) => Math.abs(a - angles[i]) < 4))
      }
    }
  }
})

test('long ears follow the wave with a delayed tip, then spring back after landing', () => {
  const v = guest(0)
  const wave = Array.from(
    { length: 26 },
    (_, i) => guestMotion(v, walkIn + i / 60, -1, idleCues, false).ears[1],
  )
  const peak = (key: 'angle' | 'tip') => {
    const angles = wave.map((e) => e[key])
    return angles.indexOf(Math.min(...angles))
  }
  assert.ok(peak('tip') > peak('angle'))
  const [left, right] = receiving(0, 0.73).ears
  assert.ok(left.angle < 0 && right.angle > 0)
  assert.ok(receiving(0, 1.35).ears[0].angle > 0)
})

test('the wink turns the raccoon’s ears, the bear bobs twice and Lea relaxes both ears', () => {
  const raccoon = receiving(1, 0.73)
  assert.ok(raccoon.wink > 0 && raccoon.ears.every((e) => e.angle < 0))
  const [first, pause, second] = [0.33, 0.73, 0.96].map((t) => receiving(2, t).ears[0].angle)
  assert.ok(first > second && second > pause)
  const [left, right] = receiving(3, 0.73).ears
  assert.ok(left.angle < 0 && right.angle > 0)
})

test('a flower interrupts the waiting pose and reduced motion keeps all ears at rest', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    v.ticket.patience = 0
    const { time } = longWait(kind, v.lane).find(({ p }) => p.waiting.watch > 0.99)!
    const flowerAge = guests.expression.reactionDelay[kind] + guests.reaction * 0.45
    const bloom = guestMotion(v, time, -1, { ...idleCues, flowerAge }, false)
    assert.ok(bloom.ears[0].angle > 0 && bloom.ears[1].angle < 0)
    const still = guestMotion(v, time, -1, { ...idleCues, flowerAge }, true)
    assert.ok(still.ears.every((e) => !e.angle && !e.tip))
    assert.deepEqual(still.ears, receiving(kind, 0.5, true).ears)
  }
})

test('guests walk in without an idle pose and greet only once during a long wait', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    const waiting = v.stop + guests.settle[kind]
    for (let frame = 0; frame <= (waiting + 2 * guests.idle) * 60; frame++) {
      const now = frame / 60
      const pose = guestMotion(v, now, -1, idleCues, false)
      if (now <= v.stop) assert.equal(pose.listen, 0)
      if (now >= waiting) assert.equal(pose.gesture, 0)
    }
  }
})

test('all four greetings keep the paws close to the desk, with no jumps or repeats', () => {
  for (const kind of [0, 1, 2, 3]) {
    const visit = guest(kind)
    for (const side of [-1, 1]) {
      let previous = armPose(guestMotion(visit, 0, -1, idleCues, false), kind, side)
      for (let frame = 1; frame <= (walkIn + 2 * guests.idle) * 60; frame++) {
        const now = frame / 60
        const pose = guestMotion(visit, now, -1, idleCues, false)
        const hand = armPose(pose, kind, side)
        // While seen from the side the near palm rests below the chest.
        // It travels out to its own edge before the greeting can begin.
        const entering = pose.pivot.view < 0
        assert.ok(hand.wrist.distanceTo(previous.wrist) < (entering ? 6 : 2))
        assert.ok(Math.abs(hand.angle - previous.angle) < (entering ? 4 : 2))
        assert.ok(Math.abs(hand.angle) <= 25)
        assert.ok(side * (hand.wrist.x - pose.lean) >= (entering ? 0 : 40))
        assert.ok(hand.wrist.y > 287 && hand.wrist.y < (entering ? 326 : 309))
        if (now >= visit.stop + guests.settle[kind] && (side === 1 || !pose.waiting.left.lift)) {
          assert.ok(Math.abs(hand.wrist.y - guests.paws.restY[kind]) < 0.2)
          assert.ok(Math.abs(hand.angle) < 0.01)
        }
        previous = hand
      }
    }
  }
})

function longWait(kind: number, lane: number, patience: number | null = 0) {
  const v = guest(kind)
  v.lane = lane
  v.ticket.patience = patience
  const start = guests.waiting.full
  const samples = []
  for (let frame = 0; frame < 60 * guests.waiting.period[kind] * 2; frame++) {
    const time = v.stop + start + frame / 60
    const p = guestMotion(v, time, -1, idleCues, false)
    const left = armPose(p, kind, -1)
    const right = armPose(p, kind, 1)
    const rest = guests.paws.restY[kind]
    samples.push({ time, p, left: rest - left.wrist.y, right: rest - right.wrist.y })
  }
  return samples
}

test('Bunny drums in threes with one paw, resting it on the wood between taps', () => {
  for (const lane of [0, 1]) {
    const frames = longWait(0, lane)
    const taps = frames.filter((f, i) => f.left > 4 && frames[i - 1]?.left <= 4)
    assert.equal(taps.length, 6)
    assert.ok(taps.every((f) => f.p.gazeY > 2 && f.p.glance < 0))
    assert.ok(frames.every((f) => Math.abs(f.right) < 0.2))
    assert.ok(taps[3].time - taps[2].time > 1)
  }
})

test('Raccoon looks across the counter before leaning and checks his own tray on the return', () => {
  const frames = longWait(1, 1)
  assert.ok(frames.some(({ p }) => p.glance > 4 && p.waiting.tilt < 2))
  assert.ok(frames.some(({ p }) => p.waiting.lean > 6 && p.waiting.tilt > 8))
  assert.ok(frames.some(({ p }) => p.waiting.tilt < -3 && p.gazeY > 2))
  assert.ok(frames.every((f) => Math.abs(f.left) < 0.2 && Math.abs(f.right) < 0.2))
})

test('Bear takes a deep breath, closes his eyes, then lets the shoulders and chin sink', () => {
  const frames = longWait(2, 0)
  const inhale = frames.findIndex(({ p }) => p.waiting.shoulders < -5 && p.gazeY < 0)
  const sigh = frames.findIndex(({ p }, i) => i > inhale && p.waiting.shut === 1 && p.eye === 1)
  const sink = frames.findIndex(({ p }, i) => i > sigh && p.waiting.shoulders > 4 && p.waiting.dip > 10)
  assert.ok(inhale >= 0 && sigh > inhale && sink > sigh)
  assert.ok(frames.every((f) => Math.abs(f.left) < 0.2 && Math.abs(f.right) < 0.2))
})

test('Lea raises one paw before resting her cheek on it and looking up', () => {
  const frames = longWait(3, 1)
  assert.ok(frames.some((f) => f.left > 7 && f.p.waiting.tilt > -2))
  const resting = frames.filter((f) => f.p.waiting.tilt < -7 && f.p.gazeY < -2)
  assert.ok(resting.length > 30 && resting.every((f) => f.left > 12))
  assert.ok(frames.every((f) => Math.abs(f.right) < 0.2))
})

test('each guest grows restless before the tip expires, even with no stock or an expired timer', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    for (const seconds of balance.shifts.tipSeconds) {
      let peak = 0
      for (let frame = 0; frame < seconds * 60; frame++) {
        const elapsed = frame / 60
        v.ticket.patience = seconds - elapsed
        const p = guestMotion(v, v.stop + elapsed, -1, idleCues, false)
        const amount = Math.max(p.waiting.left.lift, Math.abs(p.waiting.tilt), Math.abs(p.waiting.dip))
        if (elapsed < guests.waiting.start) assert.equal(amount, 0)
        if (v.ticket.patience < guests.expression.waitingSeconds) peak = Math.max(peak, amount)
      }
      assert.ok(peak > 4, 'guest ' + kind + ', tip window ' + seconds)
    }
    const late = longWait(kind, 0)
    const noStock = longWait(kind, 0, null)
    assert.deepEqual(
      late.map((f) => f.p.waiting),
      noStock.map((f) => f.p.waiting),
    )
  }
})

test('an order can interrupt any waiting gesture without a jump or a change to the final grip', () => {
  for (const kind of [0, 1, 2, 3]) {
    for (const { time, p } of longWait(kind, 0).filter((_, i) => i % 9 === 0)) {
      const v = guest(kind)
      v.lane = 0
      v.ticket.patience = 0
      v.ticket.packed[0] = 1
      for (const side of [-1, 1]) {
        let last = armPose(p, kind, side)
        for (let i = 0; i <= 24; i++) {
          const age = (handoff * i) / 24
          const current = guestMotion(v, time + age, age, { flowerAge: age, readyAge: age }, false)
          const arm = armPose(current, kind, side)
          assert.ok(Math.abs(arm.wrist.x - current.grip.knotX) > 30)
          assert.ok(arm.wrist.distanceTo(last.wrist) < (i ? 9 : 0.01))
          if (i === 24) {
            assert.equal(current.waiting.left.lift, 0)
            assert.ok(Math.abs(arm.wrist.x - current.grip.knotX - side * guests.catch.hold[kind]) < 0.01)
          }
          last = arm
        }
      }
    }
  }
})

test('a late wait freezes with the clock and disappears with reduced motion', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    v.ticket.patience = 0
    const still = guestMotion(v, 20, -1, idleCues, true)
    for (const { time, p } of longWait(kind, v.lane).filter((_, i) => i % 12 === 0)) {
      assert.deepEqual(guestMotion(v, time, -1, idleCues, false), p)
      assert.deepEqual(guestMotion(v, time, -1, idleCues, true), still)
    }
  }
})

// Sample actual poses at the same clock phases on either side of the shop.
// A change in the amplitude or speed of one shared wave cannot satisfy these.
function greetingAt(kind: number, phase: number, lane: number) {
  const v = guest(kind)
  v.lane = lane
  const time = v.stop - guests.leadIn + phase * guests.greeting
  const p = guestMotion(v, time, -1, idleCues, false)
  const left = armPose(p, kind, -1)
  const right = armPose(p, kind, 1)
  const rest = guests.paws.restY[kind]
  return {
    left: rest - left.wrist.y,
    right: rest - right.wrist.y,
    rightTurn: right.angle,
    span: right.wrist.x - left.wrist.x,
    ...p,
  }
}

test('Bunny waves twice with a smaller second lift and a delayed turn', () => {
  for (const lane of [0, 1]) {
    const [rise, first, middle, second] = [0.2, 0.28, 0.5, 0.7].map((t) => greetingAt(0, t, lane))
    assert.ok(first.right > second.right && second.right > middle.right + 6)
    assert.ok(middle.right > 4)
    assert.ok(Math.abs(first.left) < 0.2 && Math.abs(second.left) < 0.2)
    assert.ok(rise.right > 10 && middle.rightTurn > rise.rightTurn)
  }
})

test('Raccoon taps alternate paws and shifts his weight to the supporting side', () => {
  for (const lane of [0, 1]) {
    const first = greetingAt(1, 0.26, lane)
    const second = greetingAt(1, 0.7, lane)
    assert.ok(first.left > 10 && Math.abs(first.right) < 0.2)
    assert.ok(second.right > 10 && Math.abs(second.left) < 0.2)
    assert.ok(first.lean > 0 && second.lean < 0)
    assert.ok(first.greeting.tilt > 0 && second.greeting.tilt < 0)
  }
})

test('Bear braces both paws, lowers his gaze and then bows', () => {
  for (const lane of [0, 1]) {
    const [rest, start, bow] = [0, 0.35, 0.61].map((t) => greetingAt(2, t, lane))
    assert.ok(start.gazeY > rest.gazeY)
    assert.ok(start.greeting.shoulders > 0 && start.greeting.dip < bow.greeting.dip)
    assert.ok(bow.span < rest.span - 9 && bow.greeting.dip > 6)
    assert.ok(Math.abs(bow.left) < 0.2 && Math.abs(bow.right) < 0.2)
  }
})

test('Lea gathers her paws under the bow just as she winks', () => {
  for (const lane of [0, 1]) {
    const [rest, start, wink] = [0, 0.27, 0.6].map((t) => greetingAt(3, t, lane))
    assert.ok(start.right > start.left + 2)
    assert.ok(wink.left > 10 && wink.right > 10)
    assert.ok(wink.span < rest.span - 30)
    assert.equal(wink.wink, 1)
    assert.ok(wink.greeting.tilt < -5)
  }
})

test('the first paw takes the paper just ahead of the other, without opening again', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    v.ticket.packed[0] = 1
    let span = Infinity
    let leads = false
    for (let step = 0; step <= 100; step++) {
      const age = (handoff * step) / 100
      const pose = guestMotion(v, 5 + age, age, idleCues, false)
      const a = armPose(pose, kind, -1)
      const b = armPose(pose, kind, 1)
      if (a.angle < 0 && b.angle === 0) leads = true
      const distance = b.wrist.x - a.wrist.x
      if (pose.transfer >= guests.catch.closeStart + guests.catch.stagger) {
        assert.ok(distance <= span + 1e-6)
        span = distance
      }
    }
    assert.ok(leads)
    assert.ok(Math.abs(span - 2 * guests.catch.hold[kind]) < 1e-6)
  }
})

test('paws stay open during the flight and both wrists follow the ribbon as the guest leaves', () => {
  assert.equal(bouquetLift(-1), 0)
  assert.ok(bouquetLift(handoff * 0.75) > 0.96)
  assert.equal(bouquetLift(handoff), 1)
  for (const kind of [0, 1, 2, 3]) {
    for (const lane of [0, 1]) {
      const v = guest(kind)
      v.lane = lane
      v.ticket.packed[0] = 1
      const hands = (age: number) => {
        const p = guestMotion(v, 5 + age, age, idleCues, false)
        const a = armPose(p, kind, -1).wrist
        const b = armPose(p, kind, 1).wrist
        return { span: b.x - a.x, mid: a.lerp(b, 0.5), grip: p.grip }
      }
      const open = hands(handoff * 0.5)
      const closing = hands(handoff * 0.75)
      const held = hands(handoff)
      assert.ok(open.span > 100 && open.span > closing.span && closing.span > held.span)
      for (let frame = 0; frame < walkOut * 60; frame++) {
        const { span, mid, grip } = hands(handoff + frame / 60)
        assert.ok(Math.abs(span - held.span) < 0.01)
        assert.ok(Math.abs(mid.x - grip.knotX) < 0.01)
        assert.ok(Math.abs(mid.y - grip.knotY + 2) < 0.01)
      }
    }
  }
})

// Compare the performances at the same time in the breathing cycle.
function receiving(kind: number, phase: number, instant = false) {
  const v = guest(kind)
  v.ticket.packed[0] = 1
  return guestMotion(v, 5, handoff + phase * guests.thanks, idleCues, instant)
}

test('Bunny springs up with the flowers and lands before walking off', () => {
  const [catching, top, landed] = [0, 0.44, 1].map((t) => receiving(0, t))
  const rise = catching.lift - top.lift
  assert.ok(rise > 12 && landed.lift - top.lift > 12)
  assert.ok(Math.abs(catching.grip.knotY - top.grip.knotY - rise) < 0.01)
  assert.equal(top.eye, 1)
  assert.equal(landed.exit, 0)
})

test('Raccoon presents the tilted bouquet with a wink and holds the knot steady against the jacket', () => {
  const [catching, show, end] = [0, 0.5, 1].map((t) => receiving(1, t))
  assert.ok(show.lean - catching.lean > 7 && end.lean < show.lean)
  assert.ok(catching.grip.angle - show.grip.angle > 9)
  assert.ok(Math.abs(show.grip.knotX - catching.grip.knotX - (show.lean - catching.lean)) < 0.01)
  assert.equal(show.wink, 1)
  assert.equal(show.eye, 0)
})

test('Bear laughs twice, with a smaller second smile and a lift of the shoulders after each laugh', () => {
  const [first, up, pause, second, again] = [0.14, 0.28, 0.47, 0.76, 0.9].map((t) => receiving(2, t))
  assert.ok(first.open > second.open && second.open > pause.open + 6)
  assert.ok(up.lift < first.lift && again.lift < second.lift)
  assert.ok(up.eye === 0 && again.eye === 0 && again.wink === 0)
})

test('Lea draws the flowers in before resting her cheek against them', () => {
  const [start, hug, settle] = [0, 0.54, 0.8].map((t) => receiving(3, t))
  assert.ok(start.grip.knotY - hug.grip.knotY > 5)
  assert.ok(settle.joy.tilt < -8 && settle.joy.tilt < hug.joy.tilt)
  assert.ok(settle.eye === 1 && settle.flush > start.flush)
  assert.ok(settle.grip.angle < start.grip.angle - 8)
})

test('tilting the paper leaves the rendered bow between the paws in either lane for the entire reaction', () => {
  const unit = guests.bouquetHeight / 132
  for (const kind of [0, 1, 2, 3]) {
    for (const lane of [0, 1]) {
      const v = guest(kind)
      v.lane = lane
      v.ticket.packed[0] = 1
      for (let frame = 0; frame <= 60; frame++) {
        const age = handoff + frame / 120
        const p = guestMotion(v, 5 + age, age, idleCues, false)
        const { angle, x, y } = p.grip
        const mid = armPose(p, kind, -1).wrist.lerp(armPose(p, kind, 1).wrist, 0.5)
        // The bow sits one unit left and 27 units above the bottom pivot.
        const radians = (angle * Math.PI) / 180
        const dx = (lane ? 1 : -1) * unit
        const dy = -27 * unit
        assert.ok(Math.abs(mid.x - (x + dx * Math.cos(radians) - dy * Math.sin(radians))) < 0.01)
        assert.ok(Math.abs(mid.y + 2 - (y + dx * Math.sin(radians) + dy * Math.cos(radians))) < 0.01)
      }
    }
  }
})

test('reduced motion skips the celebration even if enabled during handoff', () => {
  for (const kind of [0, 1, 2, 3]) {
    const still = receiving(kind, 0, true)
    for (const t of [0.15, 0.5, 0.8, 1]) {
      assert.deepEqual(receiving(kind, t, true), still)
    }
  }
})

test('selling during a greeting redirects the raised paw without restarting the motion', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    const start = v.stop + guests.greeting * 0.42
    const initial = guestMotion(v, start, -1, idleCues, false)
    v.ticket.packed[0] = 1
    for (const side of [-1, 1]) {
      let prev = armPose(initial, kind, side)
      for (let frame = 0; frame <= Math.ceil(handoff * 60); frame++) {
        const age = frame / 60
        const p = guestMotion(v, start + age, age, { ...idleCues, readyAge: age }, false)
        const arm = armPose(p, kind, side)
        const distance = arm.wrist.distanceTo(prev.wrist)
        assert.ok(distance < (frame ? 9 : 0.01), 'wrist jump ' + distance)
        assert.ok(Math.abs(arm.angle - prev.angle) < 8)
        prev = arm
      }
    }
  }
})

test('interrupting any phase of the greeting keeps both paws on their own side of the bow', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    v.ticket.packed[0] = 1
    for (const phase of [0, 0.18, 0.42, 0.64, 0.85, 1.2]) {
      const start = v.stop + phase * guests.greeting
      for (const side of [-1, 1]) {
        let last
        for (let frame = 0; frame <= (handoff + walkOut) * 60; frame++) {
          const age = frame / 60
          const pose = guestMotion(v, start + age, age, { ...idleCues, readyAge: age }, false)
          const { wrist, angle } = armPose(pose, kind, side)
          assert.ok(Math.abs(angle) < 26)
          assert.ok(wrist.y > 275 && wrist.y < 315)
          assert.ok(side * (wrist.x - pose.grip.knotX) >= guests.catch.hold[kind] - 0.01)
          if (last) assert.ok(wrist.distanceTo(last) < 6)
          last = wrist
        }
      }
    }
  }
})

test('each guest looks down at the first stem before tilting their head', () => {
  const now = walkIn + 1.55
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    v.ticket.need[0] = 2
    v.ticket.packed[0] = 1
    const pose = (age: number) => guestMotion(v, now, -1, { ...idleCues, flowerAge: age }, false)
    const idle = pose(Infinity)
    const delay = guests.expression.reactionDelay[kind]
    const look = pose(delay + 0.045)
    assert.ok(look.gazeY > idle.gazeY)
    assert.equal(look.down, idle.down)
    const focus = pose(delay + guests.reaction * 0.3)
    assert.ok(focus.lid > idle.lid && focus.iris > idle.iris)
    assert.ok(focus.brow > idle.brow && focus.arch > idle.arch)
    assert.equal(focus.eye, 0)
    const nod = pose(delay + guests.expression.headDelay[kind] + guests.reaction * 0.33)
    assert.ok(nod.down > idle.down)
  }
})

test('pausing or resizing during a greeting, preparation or sale preserves both paw poses', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    const reaction = guestReaction(v)
    for (const [time, age] of [
      [walkIn + 0.25, -1],
      [3, -1],
      [3.1, -1],
      [3.6, handoff * 0.75],
      [4, handoff],
    ]) {
      if (time >= 3) v.ticket.packed[0] = 1
      const render = (width: number, height: number) => {
        const pose = guestMotion(v, time, age, reaction(time, false), false)
        guestPosition(counterFrame(width, height), v, pose)
        return [-1, 1].map((side) => armPose(pose, kind, side))
      }
      const initial = render(390, 844)
      assert.deepEqual(render(844, 390), initial)
      assert.deepEqual(render(390, 844), initial)
    }
  }
})

test('reduced motion keeps both paws at rest instead of playing an entrance gesture', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    for (const time of [0, walkIn, walkIn + 0.3, walkIn + guests.idle]) {
      const pose = guestMotion(v, time, -1, idleCues, true)
      assert.equal(pose.greeting.dip, 0)
      assert.equal(pose.greeting.tilt, 0)
      for (const side of [-1, 1]) {
        const { angle, wrist } = armPose(pose, kind, side)
        assert.equal(Math.abs(angle), 0)
        assert.equal(wrist.y, guests.paws.restY[kind])
      }
    }
  }
})

test('the guest thanks the florist before walking out, reduced motion has no idle or reaction cycle', () => {
  const v = guest(3)
  const wait = guestMotion(v, 4, -1, idleCues, true)
  assert.deepEqual(guestMotion(v, 20, -1, { ...idleCues, flowerAge: 0.12 }, true), wait)
  assert.equal(wait.approach, 1)
  assert.equal(wait.gesture, 0)
  v.ticket.packed[0] = 1
  const ready = guestMotion(v, 5, -1, idleCues, true)
  assert.ok(ready.smile > wait.smile)
  assert.deepEqual(guestMotion(v, 10, -1, idleCues, true), ready)
  const paid = guestMotion(v, 11, handoff + guests.thanks / 2, idleCues, false)
  assert.equal(paid.receive, 1)
  assert.equal(paid.exit, 0)
  assert.equal(paid.eye, 1)
  assert.ok(guestMotion(v, 12, handoff + walkOut, idleCues, false).exit > 0.999)
})

test('each guest has a distinct expression at rest, on the first flower and on receipt', () => {
  const cue = (kind: number) => {
    const v = guest(kind)
    const now = walkIn + guests.greeting * 1.25
    const idle = guestMotion(v, now, -1, idleCues, false)
    const flower = guestMotion(
      v,
      now,
      -1,
      { ...idleCues, flowerAge: guests.expression.reactionDelay[kind] + guests.reaction * 0.33 },
      false,
    )
    v.ticket.packed[0] = 1
    const thanks = guestMotion(v, now, handoff + guests.thanks / 2, idleCues, false)
    assert.ok(flower.gazeY > idle.gazeY)
    assert.ok(flower.lid > idle.lid, 'upper eyelid should follow the gaze down to the flowers')
    assert.ok(thanks.smile > idle.smile)
    return { idle, flower, thanks }
  }
  const [bunny, raccoon, bear, lea] = [0, 1, 2, 3].map(cue)
  assert.ok(bunny.flower.curl < 0 && bunny.flower.width < bunny.idle.width)
  assert.equal(bunny.thanks.eye, 1)
  assert.ok(raccoon.idle.skew > 0 && raccoon.flower.skew < 0)
  assert.equal(raccoon.thanks.wink, 1)
  assert.ok(raccoon.thanks.eye < 0.5)
  assert.equal(bear.idle.open, 0)
  assert.ok(bear.thanks.open > bear.flower.open && bear.thanks.eye < 0.5)
  assert.ok(lea.flower.flush > lea.idle.flush)
  assert.equal(lea.thanks.eye, 1)
})

test('greeting smiles follow the wave, second tap, bow and wink', () => {
  const opening = (kind: number, phase: number) => greetingAt(kind, phase, 0).open
  assert.ok(opening(0, 0.39) > opening(0, 0.54) && opening(0, 0.76) > opening(0, 0.54))
  assert.ok(opening(1, 0.76) > opening(1, 0.26) + 3)
  assert.ok(opening(2, 0.63) > opening(2, 0.27) + 6)
  assert.ok(opening(3, 0.6) > opening(3, 0.1) + 1)
})

test('long waits punctuate a closed smile with a puff, smirk, sigh or glance upward', () => {
  for (const kind of [0, 1, 2, 3]) {
    const poses = longWait(kind, kind % 2).map((frame) => frame.p)
    const peak = poses.reduce((a, b) => (a.open > b.open ? a : b))
    assert.ok(poses.some((p) => p.open === 0) && peak.open > 3)
    if (kind === 0) assert.ok(peak.curl < 0 && peak.gazeY > 1)
    if (kind === 1) assert.ok(peak.skew > 2 && peak.glance > 3)
    if (kind === 2) assert.ok(peak.curl < 0 && peak.waiting.shoulders > 4)
    if (kind === 3) assert.ok(peak.gazeY < -2 && peak.waiting.left.lift > 10)
  }
})

test('brows accent the taps, sideways peek, sigh and upward glance in different ways', () => {
  const [bunny, raccoon, bear, leya] = [0, 1, 2, 3].map(
    (kind) => longWait(kind, kind % 2).find(({ p }) => p.waiting.watch > 0.99)!.p,
  )
  assert.ok(bunny.uneven < 0 && bunny.arch < 0 && bunny.gazeY > 0)
  assert.ok(raccoon.uneven > Math.abs(raccoon.brow) && raccoon.glance > 0)
  assert.ok(bear.eye === 1 && bear.brow < 0 && bear.cant > 0)
  assert.ok(leya.brow > 0 && leya.gazeY < 0 && leya.lid < bunny.lid)
})

test('the first stem reopens the bear’s eyes even halfway through a long sigh', () => {
  const v = guest(2)
  v.ticket.patience = 0
  const { time } = longWait(2, 0).find(({ p }) => p.waiting.shut === 1)!
  const flowerAge = guests.expression.reactionDelay[2] + 0.25 * guests.reaction
  const p = guestMotion(v, time, -1, { ...idleCues, flowerAge }, false)
  assert.ok(p.waiting.shut > 0.5)
  assert.equal(p.eye, 0)
  assert.ok(p.brow > 0 && p.gazeY > 0)
})

test('blinks close and reopen between gestures, reduced motion leaves the eyes still', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    const pose = (time: number, instant: boolean) => guestMotion(v, time, -1, idleCues, instant)
    const times = Array.from({ length: 720 }, (_, i) => walkIn + 2 + i / 60)
    const samples = times.map((t) => pose(t, false))
    const closed = samples.findIndex((p, i) => i > 24 && p.eye === 1 && !p.waiting.shut)
    assert.ok(closed > 0 && samples[closed - 24].eye === 0)
    assert.ok(samples.slice(closed + 1, closed + 25).some((p) => p.eye === 0))
    const still = pose(times[closed], true)
    assert.equal(still.eye, 0)
    assert.deepEqual(still, pose(times[closed] + 2, true))
    assert.ok(receiving(kind, 0.5).squeeze > still.squeeze)
  }
})

test('the wink widens the raccoon smile and Lea closes hers as she smells the flowers', () => {
  assert.ok(receiving(1, 0.5).open > receiving(1, 0).open)
  assert.ok(receiving(3, 0.5).open < receiving(3, 0).open)
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    const rest = guestMotion(v, v.stop + guests.greeting * 1.3, -1, idleCues, false)
    const leaving = receiving(kind, walkOut / guests.thanks)
    assert.ok(Math.abs(leaving.open - rest.open) < 0.001)
    assert.ok(Math.abs(leaving.width - rest.width) < 0.001)
  }
})

test('an unfinished order softens the smile when the tip window closes, but a gift always wins', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    const pose = () => guestMotion(v, walkIn + guests.greeting * 1.25, -1, idleCues, false)
    const fresh = pose()
    v.ticket.patience = 0
    const late = pose()
    assert.ok(late.smile < fresh.smile)
    assert.ok(late.curl > 0 && late.open === 0, 'long waits should keep a slight closed smile')
    v.ticket.packed[0] = 1
    const ready = pose()
    v.ticket.patience = null
    assert.deepEqual(pose(), ready)
    assert.ok(ready.smile > fresh.smile)
  }
})

test('a guest waiting for a wrapped bouquet relaxes their smile until the handoff', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    v.ticket.packed[0] = 1
    const t = walkIn + guests.greeting
    for (const delay of [1, guests.idle, 2 * guests.idle]) {
      const waiting = guestMotion(v, t + delay, -1, { ...idleCues, readyAge: delay }, false)
      assert.equal(waiting.ready, 1)
      assert.equal(waiting.open, 0)
      assert.ok(waiting.curl > 0)
    }
    const receiving = guestMotion(v, t + 2 * guests.idle + handoff, handoff, idleCues, false)
    assert.ok(receiving.open > 0)
  }
})

test('successive stems share one reaction and a finished order immediately starts the reach', () => {
  const v = guest(0)
  v.ticket.need[0] = 3
  const age = guestReaction(v)
  const t = guests.reaction / 3
  assert.deepEqual(age(0, false), idleCues)
  v.ticket.packed[0] = 1
  assert.deepEqual(age(0, false), { flowerAge: 0, readyAge: Infinity })
  v.ticket.packed[0] = 2
  assert.deepEqual(age(t, false), { flowerAge: t, readyAge: Infinity })
  v.ticket.packed[0] = 3
  assert.deepEqual(age(2 * t, false), { flowerAge: 2 * t, readyAge: 0 })
  assert.deepEqual(age(3 * t, true), idleCues)
  assert.deepEqual(age(4 * t, false), idleCues)
})

test('fast wrapping preserves the gaze and nod, a late ribbon does not trigger a second nod', () => {
  for (const kind of [0, 1, 2, 3]) {
    const v = guest(kind)
    const start = v.stop + guests.settle[kind]
    const age = guestReaction(v)
    const pose = (t: number) => guestMotion(v, t, -1, age(t, false), false)
    v.ticket.wrapping = 1
    v.ticket.packed[0] = 1
    pose(start)
    const t = start + guests.expression.reactionDelay[kind] + guests.reaction * 0.41
    const flower = pose(t)
    v.ticket.wrapping = 0
    assert.deepEqual(pose(t), flower)
    assert.ok(pose(t + 0.1).ready > 0)

    v.ticket.wrapping = 1
    pose(t + 2)
    v.ticket.wrapping = 0
    pose(t + 3)
    const waiting = pose(t + 3.5)
    assert.equal(waiting.ready, 1)
    assert.equal(waiting.down, pose(t + 5).down)
  }
})
