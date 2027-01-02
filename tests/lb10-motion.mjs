import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import data from '../BALANCE.json' with { type: 'json' }
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import { withRelease, portable, loaded, launch, wrap, press, journal, frame } from './lb10-offline.mjs'

const { shopView, studio, world } = data.bloom
const { flyMs, holdMs, exitMs } = shopView
const size = [844, 390]
const extra = '&clock=manual'
const near = (x, y, epsilon, what) =>
  assert.ok(Math.abs(x - y) <= epsilon, what + ' · ' + x + ' ≠ ' + y + ' ± ' + epsilon)

async function center(button) {
  const box = await button.boundingBox()
  assert.ok(box)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// A physical touch sequence. No actions are dispatched to the game's model.
async function carry(page, source, target) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type, p) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ ...p, id: 1 }] : [] })
  const a = await center(source)
  const trace = await page.evaluateHandle(() => {
    const points = {}
    const listener = new AbortController()
    for (const type of ['pointermove', 'pointerup', 'pointercancel']) {
      window.addEventListener(
        type,
        (e) => {
          points[type] = { x: e.clientX, y: e.clientY }
          if (type !== 'pointermove') listener.abort()
        },
        { capture: true, signal: listener.signal },
      )
    }
    return points
  })
  await send('touchStart', a)
  for (let i = 1; i <= 5; i++)
    await send('touchMove', { x: a.x + ((target.x - a.x) * i) / 5, y: a.y + ((target.y - a.y) * i) / 5 })
  await page.locator('.sb-finger canvas').waitFor()
  return async (cancel = false) => {
    await send(cancel ? 'touchCancel' : 'touchEnd')
    await cdp.detach()
    await page.locator('.sb-finger').waitFor({ state: 'detached' })
    const points = await trace.jsonValue()
    await trace.dispose()
    return points
  }
}

async function carryCue(page, target) {
  const cue = await page.evaluate(() => {
    const source = document.querySelector('.sb-bundle')
    const moving = document.querySelector('.sb-finger')
    const over = document.querySelector('.sb-over')
    const box = moving?.getBoundingClientRect()
    const at = box && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    return {
      source: Number(getComputedStyle(source).opacity),
      moving: moving && Number(getComputedStyle(moving).opacity),
      bundle: !!moving?.classList.contains('sb-carry'),
      over: over?.dataset.act,
      direct: !!over && over === at?.closest('[data-act]'),
      check: getComputedStyle(document.querySelector('.sb-tray .mark')).display !== 'none',
    }
  })
  assert.equal(cue.over, target)
  assert.equal(cue.moving, target ? 1 : null)
  assert.equal(cue.direct, !!target)
  assert.equal(cue.bundle, target === 'guest')
  if (cue.bundle) assert.ok(cue.source >= 0.2 && cue.source <= 0.4, 'Dim but retain a source cue')
  else assert.equal(cue.source, 1, 'No fading for material drags, cancelled drags or taps')
  return cue
}

// Compare actual canvas pixels, not just data-bouquet. The red sample is inside
// the heart at (54, 60, 17, 17) on the shared 100-unit bouquet drawing.
function pixelProbe() {
  let base
  // Read only a test-owned surface. Repeated getImageData on the game canvas
  // can change its rendering backend between two otherwise identical paints.
  const copy = document.createElement('canvas')
  const sample = copy.getContext('2d', { willReadFrequently: true })
  const inspect = (save = false, selector = '.sb-bundle') => {
    const canvas = document.querySelector(selector)
    const { width: w, height: h } = canvas
    if (copy.width !== w || copy.height !== h) {
      copy.width = w
      copy.height = h
    }
    sample.globalCompositeOperation = 'copy'
    sample.drawImage(canvas, 0, 0)
    const pixels = sample.getImageData(0, 0, w, h).data
    let changed = 0,
      upper = 0,
      red = 0,
      area = 0,
      hash = 2166136261
    let different = 0,
      peak = 0,
      peakAlpha = 0,
      peakPremultiplied = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const x = ((i / 4) % w) / w
      const y = Math.floor(i / 4 / w) / h
      const r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2],
        a = pixels[i + 3]
      hash = Math.imul(hash ^ (r | (g << 8) | (b << 16) | (a << 24)), 16777619)
      if (x > 0.602 && x < 0.646 && y > 0.662 && y < 0.705) {
        area++
        if (a > 220 && r > 145 && r - g > 90 && r - b > 70) red++
      }
      if (!base || base.length !== pixels.length) continue
      const delta = Math.max(
        Math.abs(r - base[i]),
        Math.abs(g - base[i + 1]),
        Math.abs(b - base[i + 2]),
        Math.abs(a - base[i + 3]),
      )
      if (delta) {
        different++
        const alpha = base[i + 3]
        peak = Math.max(peak, delta)
        peakAlpha = Math.max(peakAlpha, Math.abs(a - alpha))
        peakPremultiplied = Math.max(
          peakPremultiplied,
          Math.abs(a * r - alpha * base[i]) / 255,
          Math.abs(a * g - alpha * base[i + 1]) / 255,
          Math.abs(a * b - alpha * base[i + 2]) / 255,
        )
      }
      if (delta > 20) {
        changed++
        if (y < 0.58) upper++
      }
    }
    if (save) base = pixels
    return {
      hash: hash >>> 0,
      pixels: w * h,
      different,
      percent: (100 * different) / (w * h),
      peak,
      peakAlpha,
      peakPremultiplied,
      changed: changed / (w * h),
      upper: upper / (w * h),
      red: red / area,
    }
  }
  const probe = {
    inspect,
    first: null,
    onRemount() {
      const observer = new MutationObserver(() => {
        if (!document.querySelector('#bloom>.counter:last-child .sb-bundle')) return
        observer.disconnect()
        probe.first = inspect()
      })
      observer.observe(document.querySelector('#bloom'), { childList: true })
    },
  }
  return probe
}

async function wrapping(ctx, order, reduced) {
  const { page, find, hit, at, shot } = ctx
  const { read, choose, tick } = player(ctx)
  const b = order.bouquet
  const report = {}
  const probe = await page.evaluateHandle(pixelProbe)
  const pixels = (save = false) => probe.evaluate((p, save) => p.inspect(save), save)
  const tag = reduced ? 'still' : 'animated'
  for (const id of b.bySlot) {
    const run = await read()
    if (run.tray.stems.length === 1) {
      const available = run.buckets.find((item) => item.stock > 0)
      const cancel = await carry(page, find('stem', available.id), await center(find('tray')))
      report.singleStem = await carryCue(page, 'tray')
      await cancel(true)
      assert.deepEqual(await read(), run)
    }
    const bucket = run.buckets.find((x) => x.id === id)
    if (!bucket.stock) await tick(bucket.left + 0.01)
    await hit('stem', id)
  }
  await page.waitForTimeout(studio.morphMs + 80)
  assert.equal((await read()).tray.stems.length, b.bySlot.length)
  await choose('paper', b.paper)
  assert.equal((await read()).tray.job, 'paper')
  report.paper = [await pixels(true)]
  await tick((await read()).tray.left * 0.47)
  const before = await pixels(true)
  report.paper.push(before)
  const paused = await read()
  await shot(tag + '-paper-before')
  await hit('pause')
  await at('pause')
  await tick(8)
  assert.deepEqual(await read(), paused)
  await probe.evaluate((p) => p.onRemount())
  await page.keyboard.press('Escape')
  await at('counter')
  report.first = await probe.evaluate((p) => p.first)
  assert.ok(report.first, 'Counter remounted')
  assert.ok(report.first.changed < 0.001, 'No second stem entrance on the first frame after a pause')
  await shot(tag + '-paper-after', 0)
  await tick(paused.tray.left + 0.01)
  report.paper.push(await pixels())
  assert.equal(
    new Set(report.paper.map((s) => s.hash)).size,
    reduced ? 1 : 3,
    'Paper and remount: ' + JSON.stringify([report.paper, report.first]),
  )
  assert.equal(b.charm, 'heart')
  await choose('charm', b.charm)
  const decorated = await read()
  assert.equal(decorated.tray.charm, 'heart')
  assert.ok(!decorated.tray.ribbon)
  report.decorated = await pixels(true)
  const guest = decorated.guests.find((g) => g.orders.some((o) => o.id === order.id))
  const cancel = await carry(page, find('tray'), await center(find('guest', guest.id)))
  report.cue = await carryCue(page, 'guest')
  report.drag = await probe.evaluate((p) => p.inspect(false, '.sb-carry canvas'))
  assert.equal(
    await page.locator('.sb-carry canvas').evaluate((n) => JSON.parse(n.dataset.bouquet)[1]),
    'paper',
  )
  await shot(tag + '-paper-carry', 0)
  await cancel(true)
  report.restored = await carryCue(page)
  assert.deepEqual(await read(), decorated, 'Cancelling an unfinished drag does not give or dismantle it')

  await choose('ribbon', b.ribbon)
  assert.equal((await read()).tray.job, 'ribbon')
  report.bow = [await pixels()]
  await tick((await read()).tray.left / 2)
  report.bow.push(await pixels())
  await shot(tag + '-knot')
  await tick((await read()).tray.left + 0.01)
  report.bow.push(await pixels())
  assert.equal(
    new Set(report.bow.map((s) => s.hash)).size,
    reduced ? 1 : 3,
    'Ribbon: ' + JSON.stringify(report.bow),
  )
  for (const part of [report.decorated, report.drag, ...report.bow])
    assert.ok(part.red > 0.75, 'The attached heart remains above paper and ribbon · ' + JSON.stringify(part))
  if (!reduced) {
    assert.ok(report.bow[0].changed < 0.002, 'Starting the knot must not shrink the sheet')
    assert.ok(report.bow[1].upper < 0.002, 'Top of wrapper stays put during ribbon work')
  }
  await find('order', order.id).and(page.locator('.sb-match')).waitFor()
  await probe.dispose()
  return report
}

// Seek the live WAAPI animation only, with the recipient's CSS reaction on the
// same clock. A short hold should not elapse while the test captures a frame.
function observeFlight(guestId) {
  const board = document.querySelector('.sb-board')
  const target = board.querySelector('[data-seat="' + guestId + '"] .lb-friend')
  const box = target.getBoundingClientRect()
  const pose = (el) => {
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    const m = style.transform === 'none' ? new DOMMatrix() : new DOMMatrix(style.transform)
    return {
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      width: parseFloat(style.width),
      sx: Math.hypot(m.a, m.b),
      sy: Math.hypot(m.c, m.d),
      tilt: parseFloat(style.rotate.split(' ').at(-1)) || 0,
      angle: (Math.atan2(m.b, m.a) * 180) / Math.PI,
      opacity: Number(style.opacity),
    }
  }
  let flight, motion, casts
  const observer = new MutationObserver(() => {
    flight = board.querySelector('.sb-flight')
    if (!flight) return
    observer.disconnect()
    motion = flight.getAnimations()[0]
    casts = board
      .getAnimations({ subtree: true })
      .filter(
        (a) =>
          ['sb-happy', 'sb-pop', 'sb-exit', 'sb-enter'].includes(a.animationName) &&
          a.effect.getTiming().duration > 0,
      )
    for (const a of [motion, ...casts]) {
      a.pause()
      a.currentTime = 0
    }
  })
  observer.observe(board, { childList: true })
  const carry = document.querySelector('.sb-carry')
  const source = pose(carry ?? board.querySelector('.sb-bundle'))
  // CDP may acknowledge touchMove before Chrome flushes the last pointermove.
  // Sample the actual element at pointerup, before the game removes it.
  if (carry)
    window.addEventListener('pointerup', () => Object.assign(source, pose(carry)), {
      capture: true,
      once: true,
    })
  return {
    source,
    hands: {
      x: box.x + box.width * 0.515,
      y: box.y + box.height * (target.dataset.friend === 'lea' ? 0.83 : 0.79),
    },
    height: board.getBoundingClientRect().height,
    info() {
      const [spec, phase] = JSON.parse(flight.querySelector('canvas').dataset.bouquet)
      const recipient = board.querySelector('.sb-farewell .lb-friend, .sb-thanks')
      return {
        source: this.source,
        hands: this.hands,
        height: this.height,
        spec,
        phase,
        duration: motion.effect.getTiming().duration,
        recipient: recipient?.dataset.friend,
        reactions: casts.map((a) => a.animationName),
      }
    },
    seek(t) {
      for (const a of [motion, ...casts]) a.currentTime = t
      return { t, ...pose(flight) }
    },
    queue() {
      const old = document.querySelector('.sb-farewell')
      if (!old) return null
      const next = document.querySelector('[data-seat][data-lane="' + old.dataset.lane + '"]')
      return {
        t: motion.currentTime,
        keys: motion.effect.getKeyframes().length,
        pose: pose(flight),
        original: Number(getComputedStyle(old).opacity),
        guest: old.querySelector('.lb-friend').dataset.friend,
        earned: Number(getComputedStyle(document.querySelector('.sb-earned')).opacity),
        next: next && getComputedStyle(next).visibility,
      }
    },
    watchResume() {
      const probe = new MutationObserver(() => {
        if (!document.querySelector('#bloom>.counter:last-child')) return
        probe.disconnect()
        const current = document.querySelector('.sb-flight')
        this.resumed = {
          same: current === flight && current?.getAnimations()[0] === motion,
          pose: current && pose(current),
          t: motion.currentTime,
          queue: this.queue(),
        }
      })
      probe.observe(document.querySelector('#bloom'), { childList: true })
    },
    play() {
      for (const a of [motion, ...casts]) a.play()
    },
  }
}

async function sample(page, guest, shot, tag, { reduced = false, drag = false } = {}) {
  const pos = await center(page.locator('[data-act="guest"][data-id="' + guest.id + '"]'))
  let cue
  if (drag) {
    const cancel = await carry(page, page.locator('[data-act="tray"]'), pos)
    cue = await carryCue(page, 'guest')
    assert.ok(cue.check, 'The ready mark remains visible on the plate')
    await shot(tag + '-moving', 0)
    await cancel(true)
    assert.ok((await carryCue(page)).check, 'The cancelled bouquet is still ready')
    await shot(tag + '-cancelled', 0)
  }
  const release = drag ? await carry(page, page.locator('[data-act="tray"]'), pos) : null
  const control = await page.evaluateHandle(observeFlight, guest.id)
  let input
  if (release) input = await release()
  else {
    await page.touchscreen.tap(pos.x, pos.y)
    await page.touchscreen.tap(pos.x, pos.y)
  }
  await page.locator('.sb-flight').waitFor({ state: 'attached' })
  assert.equal(
    await page.locator('#bloom>.screen:last-child.counter').count(),
    1,
    'No accidental order dialog',
  )
  for (const name of ['.sb-flight', '.sb-earned'])
    assert.equal(await page.locator(name).count(), 1, 'Single handoff · ' + name)
  const info = await control.evaluate((c) => c.info())
  const { source, hands, height, duration } = info
  if (drag) {
    info.input = input
    assert.ok(input.pointermove && input.pointerup, 'Both the final movement and release reached the page')
    for (const axis of ['x', 'y']) {
      near(input.pointermove[axis], input.pointerup[axis], 1.5, 'Last pointermove to release ' + axis)
      near(input.pointerup[axis], pos[axis], 1.5, 'Release over the guest ' + axis)
      near(source[axis], input.pointerup[axis], 1.5, 'Dragged image under the finger ' + axis)
    }
  }
  assert.equal(info.phase, 'finished')
  assert.equal(info.recipient, guest.friend)
  assert.equal(info.reactions.includes('sb-happy'), !reduced)
  assert.equal(duration, reduced ? holdMs : flyMs + holdMs + exitMs)
  const times = reduced
    ? [0, holdMs / 2, holdMs - 10]
    : [0, 0.38 * flyMs, 0.57 * flyMs, 0.8 * flyMs, flyMs, flyMs + holdMs / 2, flyMs + holdMs, duration - 10]
  const frames = []
  for (const t of times) {
    const p = await control.evaluate((c, ms) => c.seek(ms), t)
    near(p.sx, p.sy, 0.0001, tag + ' uniform scale')
    if (t <= duration - (reduced ? 0 : exitMs)) near(p.opacity, 1, 0.01, 'Visible throughout the hold')
    frames.push(p)
    if (t === 0 || (!reduced && t === 0.57 * flyMs) || (!reduced && t === flyMs + holdMs / 2))
      await shot(tag + (t === 0 ? '-start' : t < flyMs ? '-lift' : '-hold'), 0)
  }
  const [first, , lift] = frames
  const arrival = reduced ? first : frames[4]
  near(arrival.x, hands.x, 3, tag + ' hands x')
  near(arrival.y, hands.y, 3, tag + ' hands y')
  near(arrival.angle, -9, 0.1, tag + ' at rest')
  near(arrival.tilt, 0, 0.1, tag + ' lifted from the table')
  if (reduced) {
    for (const p of frames)
      for (const key of ['x', 'y', 'sx', 'angle', 'tilt']) near(p[key], first[key], 0.01, 'Static ' + key)
  } else {
    near(first.x, source.x, 1.5, 'No jump from the source x')
    near(first.y, source.y, 1.5, 'No jump from the source y')
    near(first.angle, source.angle, 0.1, 'Same source angle')
    near(first.tilt, source.tilt, 0.1, 'Same initial table projection')
    near(first.width * first.sx, source.width * source.sx, 1.5, 'No initial resize')
    near(lift.x, first.x + (arrival.x - first.x) * 0.65, 1.5, 'Arc at 57% x')
    near(lift.y, first.y + (arrival.y - first.y) * 0.65 - (drag ? 0 : height * 0.065), 1.5, 'Arc at 57% y')
    for (let i = 1; i <= 4; i++) {
      assert.ok(frames[i].sx < frames[i - 1].sx, 'Scale decreases continuously on the way to the guest')
      assert.ok(frames[i].tilt <= frames[i - 1].tilt + 0.01)
    }
    for (const p of frames.slice(5, 7)) {
      near(p.sx, arrival.sx, 0.001, 'No squeezing during hold')
      near(p.x, arrival.x, 0.2, 'Held still in x')
      near(p.y, arrival.y, 0.005 * height + 0.25, 'Gentle vertical motion')
    }
    assert.ok(frames.at(-1).opacity < 0.15, 'Fade only after the hold')
  }
  if (tag === 'tap') {
    // Let the game resume this one. Check the first remounted DOM tree in the
    // observer, before requestAnimationFrame can advance the document clock.
    const frozen = await control.evaluate((c, t) => c.seek(t), lift.t)
    await page.locator('[data-act="pause"]').tap()
    await page.locator('#bloom>.pause:last-child').waitFor()
    await page.waitForTimeout(140)
    const pausedAt = await page.locator('.sb-flight').evaluate((el) => el.getAnimations()[0].currentTime)
    near(pausedAt, lift.t, 1, 'Pause')
    await control.evaluate((c) => c.watchResume())
    await page.keyboard.press('Escape')
    await page.locator('#bloom>.counter:last-child').waitFor()
    info.resumed = await control.evaluate((c) => c.resumed)
    assert.ok(info.resumed?.same, 'The same live bouquet resumes')
    near(info.resumed.t, lift.t, 1, 'No time jump on remount')
    for (const key of ['x', 'y', 'angle', 'tilt', 'sx'])
      near(info.resumed.pose[key], frozen[key], 0.1, 'Same resumed pose · ' + key)
  } else await control.evaluate((c) => c.play())
  await page.locator('.sb-flight').waitFor({ state: 'detached' })
  await control.dispose()
  assert.equal(await page.locator('.sb-finger,.sb-over,.sb-farewell,.sb-earned').count(), 0)
  return { ...info, frames, cue }
}

async function counter(open, reduced) {
  const ctx = await open({ size, extra, fixture: 'orders', reduced })
  const { page, state, shot, at } = ctx
  page.setDefaultTimeout(18000)
  const { read, assemble } = player(ctx)
  await at('counter')
  // Warm-up, responsive layout and seat entrances need not finish together.
  await page.waitForFunction(() => {
    const seats = document.querySelectorAll('#bloom:not([inert])>.counter:not(.sb-paused) .sb-seat')
    return (
      seats.length === 3 &&
      Array.from(seats).every(
        (seat) =>
          getComputedStyle(seat).visibility === 'visible' &&
          !seat.getAnimations().some((a) => a.playState === 'running'),
      )
    )
  })
  const [, rik, marta] = (await read()).guests
  const order = marta.orders[2]
  const wrap = await wrapping(ctx, order, reduced)
  const tap = await sample(page, marta, shot, reduced ? 'still' : 'tap', { reduced })
  assert.deepEqual(tap.spec.bySlot, order.bouquet.bySlot)
  assert.equal(tap.spec.charm, 'heart')
  assert.deepEqual(
    (await state()).run.receipts.map((s) => s.order),
    [order.id],
  )
  let drag
  if (!reduced) {
    await assemble(rik.orders[0])
    drag = await sample(page, rik, shot, 'drag', { drag: true })
    assert.deepEqual(drag.spec.bySlot, rik.orders[0].bouquet.bySlot)
    assert.deepEqual(
      (await state()).run.receipts.map((s) => s.order),
      [order.id, rik.orders[0].id],
    )
  }
  assert.equal((await read()).score.errors, 0)
  await page.close()
  return { wrap, tap, drag }
}

// Start with an ordinary flight and a real replacement guest on level 1.
// Change the OS preference both live (touch) and under a dialog (Enter).
async function switchMotion(open) {
  const ctx = await open({ size, extra, reduced: false })
  const { page, find, hit, at, state, shot } = ctx
  page.setDefaultTimeout(18000)
  const { read, assemble } = player(ctx)
  await at('world')
  await hit('prepare', 1)
  await at('prepare')
  await hit('launch', '1.0')
  await at('counter')
  await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  await find('order').first().waitFor()
  await page.waitForTimeout(shopView.enterMs + 50)
  const report = []
  const sold = []
  for (const paused of [false, true]) {
    const guest = (await read()).guests[0]
    const order = guest.orders[0]
    await assemble(order)
    const control = await page.evaluateHandle(observeFlight, guest.id)
    const ticket = find('order', order.id)
    if (paused) {
      await page.keyboard.press('Tab')
      await ticket.focus()
      await page.keyboard.down('Enter')
      await page.keyboard.down('Enter')
      await page.keyboard.up('Enter')
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.act), 'stem')
    } else {
      const p = await center(ticket)
      await page.touchscreen.tap(p.x, p.y)
      await page.touchscreen.tap(p.x, p.y)
    }
    await at('counter')
    const info = await control.evaluate((c) => c.info())
    assert.equal(info.duration, flyMs + holdMs + exitMs)
    const t = paused ? flyMs + holdMs / 2 : flyMs * 0.4
    await control.evaluate((c, time) => c.seek(time), t)
    const before = await control.evaluate((c) => c.queue())
    assert.equal(before.keys, 5)
    assert.equal(before.next, 'hidden')
    if (paused) {
      await page.keyboard.press('Escape')
      await at('pause')
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForFunction(
      () => document.querySelector('.sb-flight')?.getAnimations()[0]?.effect.getKeyframes().length === 2,
    )
    const still = await control.evaluate((c) => c.queue())
    await shot(paused ? 'switch-paused' : 'switch-live', 0)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.waitForTimeout(70)
    const again = await control.evaluate((c) => c.queue())
    for (const frame of [still, again]) {
      assert.equal(frame.keys, 2, 'The same delivery stays in its quiet pose')
      near(frame.t, t, 1, 'No restart when system preferences change')
      near(frame.pose.x, info.hands.x, 3, 'Stationary handoff at the original guest x')
      near(frame.pose.y, info.hands.y, 3, 'Stationary handoff at the original guest y')
      assert.equal(frame.pose.opacity, 1)
      assert.equal(frame.next, 'hidden')
      assert.equal(frame.guest, guest.friend)
      assert.equal(frame.original, 1)
      assert.equal(frame.earned, 1)
    }
    if (paused) {
      await control.evaluate((c) => c.watchResume())
      await page.keyboard.press('Escape')
      await at('counter')
      const resumed = await control.evaluate((c) => c.resumed)
      assert.ok(resumed.same)
      assert.equal(resumed.queue.next, 'hidden')
      assert.equal(resumed.queue.original, 1)
      near(resumed.t, t, 1, 'No restart after pause')
    } else {
      // The motion setting has removed the CSS effects. Only the original
      // WAAPI timer is still live. Never replay a cancelled CSS transition.
      await page.locator('.sb-flight').evaluate((el) => el.getAnimations()[0].play())
    }
    await page.locator('.sb-flight').waitFor({ state: 'detached' })
    await control.dispose()
    assert.equal(await page.locator('.sb-farewell,.sb-waiting,.sb-earned').count(), 0)
    const replacement = (await read()).guests[0]
    assert.notEqual(replacement.id, guest.id)
    await find('guest', replacement.id).waitFor()
    sold.push(order.id)
    const run = (await state()).run
    assert.deepEqual(
      run.receipts.map((s) => s.order),
      sold,
    )
    assert.equal(run.score.served, sold.length)
    assert.equal(run.score.errors, 0)
    report.push({ paused, before, still, again, receipts: sold.length })
  }
  await page.close()
  return report
}

function trackCamera(ms) {
  const frames = []
  const read = () => {
    const scene = document.querySelector('.estate-canvas')
    const m = new DOMMatrix(getComputedStyle(scene).transform)
    return { scale: m.a, x: m.e, y: m.f }
  }
  const start = read()
  let done
  const finished = new Promise((resolve) => {
    done = resolve
    setTimeout(() => resolve([]), ms + 4000)
  })
  // The root click handler first remounts the estate, then starts the camera.
  // Bubble after it to sample the same frame after each camera update.
  document.addEventListener(
    'click',
    () => {
      const now = performance.now()
      const frame = (time) => {
        frames.push({ t: time - now, ...read() })
        if (time - now < ms + 100) requestAnimationFrame(frame)
        else done(frames)
      }
      requestAnimationFrame(frame)
    },
    { once: true },
  )
  return { start, finished }
}

async function landscape(open) {
  const ctx = await open({ size, extra, fixture: 'level-75', reduced: false })
  const { page, hit, at, top, shot } = ctx
  await at('world')
  const visitor = () =>
    page
      .locator('.pv-walk')
      .first()
      .evaluate((el) => {
        const css = getComputedStyle(el)
        return [css.rotate, css.translate, css.animationPlayState]
      })
  const pair = async (probe) => {
    const before = await probe()
    await page.waitForTimeout(310)
    return [before, await probe()]
  }
  const active = await pair(visitor)
  assert.notDeepEqual(...active, 'Visitor breathes on the estate')
  await hit('map')
  await at('map')
  await page.waitForTimeout(100)
  const behind = await pair(visitor)
  assert.deepEqual(...behind, 'Visitor stays put behind the map')
  assert.equal(behind[0][2], 'paused')

  const travel = async (action, id) => {
    const camera = await page.evaluateHandle(trackCamera, world.travelMs)
    await hit(action, id)
    await at('world')
    const result = await camera.evaluate(async (c) => ({ start: c.start, frames: await c.finished }))
    await camera.dispose()
    assert.ok(result.frames.length, 'Camera measurement completed')
    return result
  }
  const journey = await travel('zone', 1)
  await top.locator('.level-rail:not([hidden])').waitFor()
  assert.equal(await top.locator('.level-medal').count(), 5)
  const zoom = journey.frames.map((p) => p.scale / journey.start.scale)
  assert.ok(
    zoom.some((z) => z > 1.01 && z < world.zoneZoom - 0.01),
    'Intermediate camera positions',
  )
  assert.ok(
    zoom.every((z, i) => !i || z >= zoom[i - 1] - 0.0001),
    'No reversal on the way in',
  )
  near(zoom.at(-1), world.zoneZoom, 0.001, 'Arrival at the lake')
  await shot('lake')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const home = await travel('overview')
  for (const p of home.frames)
    near(p.scale, journey.start.scale, 0.001, 'Immediate return with reduced motion')
  assert.deepEqual(...(await pair(visitor)), 'No idle sway with reduced motion')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await hit('memories', 50)
  await at('party')
  await page.waitForTimeout(800)
  const boat = () =>
    top.locator('.cp-journey').evaluate((el) => {
      const css = getComputedStyle(el)
      const canvas = document.querySelector('.cp-sparks')
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      let hash = 2166136261
      for (let i = 3; i < pixels.length; i += 4) hash = Math.imul(hash ^ pixels[i], 16777619)
      return { pose: [css.translate, css.rotate], sparks: hash >>> 0 }
    })
  const moving = await pair(boat)
  assert.notDeepEqual(moving[0].pose, moving[1].pose)
  assert.notEqual(moving[0].sparks, moving[1].sparks)
  await shot('lanterns')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(120)
  const quiet = await pair(boat)
  assert.deepEqual(...quiet)
  await hit('party-lights')
  const burst = await pair(boat)
  assert.notEqual(burst[0].sparks, quiet[0].sparks, 'A tap changes the still illustration once')
  assert.deepEqual(...burst)
  await shot('lanterns-still')
  await page.keyboard.press('Escape')
  await at('world')
  assert.equal(await page.locator('.cp-sparks').count(), 0)
  await page.close()
  return { active, behind, journey, home, moving, quiet, burst }
}

// Optional stage names keep focused reruns separate from the complete report.
const stages = ['normal', 'reduced', 'switching', 'estate']
const selected = [...new Set(process.argv.slice(2))]
for (const stage of selected) assert.ok([...stages, 'portable'].includes(stage), 'Unknown stage ' + stage)
if (selected.includes('portable')) assert.ok(process.env.LB_BUILD, 'Set LB_BUILD to the release directory')
const run = (stage) => !selected.length || selected.includes(stage)
const path = selected.length ? 'motion/check-' + selected.join('-') : 'motion'
if (stages.some(run))
  await inBrowser(
    async ({ open, browser, folder }) => {
      const report = { browser: browser.version(), size }
      if (run('normal')) report.normal = await counter(open, false)
      if (run('reduced')) report.reduced = await counter(open, true)
      if (run('switching')) report.switching = await switchMotion(open)
      if (run('estate')) report.estate = await landscape(open)
      await writeFile(folder + '/results.json', JSON.stringify(report, null, 2) + '\n')
      console.log('Motion ·', stages.filter(run).join(', '), 'OK')
    },
    { folder: path },
  )

// LB_BUILD adds a separate real portable-file pass. No dev URLs, fixtures,
// manual clock or window.bloom in the release document.
if (process.env.LB_BUILD && run('portable'))
  await withRelease(path + '/portable', async ({ create, dir, report }) => {
    const page = await create({
      offline: true,
      viewport: { width: size[0], height: size[1] },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'no-preference',
    })
    await page.goto(pathToFileURL(portable).href)
    await loaded(page)
    await launch(page)
    await wrap(page)
    await page.locator('.sb-board.sb-filled:not(.sb-working)').waitFor()
    await press(page, 'ribbon', 'red')
    await page.locator('.sb-order.sb-match').waitFor()
    const guest = (await journal(page)).snapshot.run.guests[0]
    report.flight = await sample(page, guest, (name) => frame(page, dir, name), 'offline')
    await page.locator('.sb-total:text-is("1/3")').waitFor()
    const run = (await journal(page)).snapshot.run
    assert.deepEqual(
      run.receipts.map((s) => s.order),
      [guest.orders[0].id],
    )
    assert.equal(run.score.errors, 0)
    await page.close()
    console.log('Motion · file:// first order and single receipt OK')
  })
