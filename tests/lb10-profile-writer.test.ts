import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { acquireWriter, type ProfileWriter, writerKey } from '../src/lb10/profileWriter'
import { bloomSlots, encodeBloom } from '../src/journal'
import { openBloom } from '../src/lb10/storage'
import { fresh } from '../src/lb10/profile'
import { planFor } from '../src/lb10/plan'
import { startShift } from '../src/lb10/session'

// Exercise the platform implementation where available. The browser suite
// also runs these transitions on an actual localStorage origin in Chromium.
const native = { skip: !globalThis.navigator?.locks?.request, timeout: 5000 }
function scenario(t: TestContext) {
  const key = writerKey + ':' + t.name
  return async (visible = true, wait = 2000, messages = true, cancel?: AbortSignal) => {
    const turn = await acquireWriter(
      wait,
      {
        locks: navigator.locks,
        key,
        visible: () => visible,
        channel: messages ? new BroadcastChannel(key) : undefined,
      },
      cancel,
    )
    assert.ok(turn)
    t.after(() => turn.close())
    return turn
  }
}

test('Profile handover serializes the final shift checkpoint and another writer', native, async (t) => {
  const enter = scenario(t)
  const data = new Map<string, string>([[bloomSlots[0], encodeBloom(fresh(), 1, 120)]])
  const open = (turn: ProfileWriter) =>
    openBloom({
      getItem: (key) => data.get(key) ?? null,
      setItem(key, value) {
        if (!turn.writable) throw Error('Read-only')
        data.set(key, value)
      },
    })
  const a = await enter()
  assert.equal(a.writable, true)
  const first = open(a)
  assert.ok(startShift(first.profile, planFor(first.profile)))
  let approvals = 0
  a.onRequest(() => {
    assert.equal(a.writable, true)
    assert.equal(first.journal.autosave(first.profile), true)
    approvals++
  })
  const b = await enter()
  assert.equal(approvals, 1)
  assert.equal(a.writable, false)
  assert.equal(b.writable, true)
  const second = open(b)
  assert.deepEqual(JSON.parse(JSON.stringify(second.profile)), JSON.parse(JSON.stringify(first.profile)))
  assert.equal(second.journal.save(fresh()), true)
  b.onRequest(() => {
    approvals++
  })
  const c = await enter()
  assert.equal(approvals, 2)
  assert.equal(a.writable, false)
  assert.equal(b.writable, false)
  assert.equal(c.writable, true)
  assert.equal(first.journal.save(first.profile), false)
  assert.equal(first.journal.status, 'conflict')
  assert.equal(open(c).profile.run, undefined)
  assert.equal(JSON.parse(data.get(bloomSlots[0])!).revision, 3)
})

test('Unattended background tab cannot take over an active writer', native, async (t) => {
  const enter = scenario(t)
  const a = await enter()
  a.onRequest(() => assert.fail('Hidden page interrupted play'))
  const blocked = await enter(false, 40)
  assert.equal(blocked.writable, false)
  assert.equal(a.writable, true)
  a.close()
  const b = await enter()
  assert.equal(blocked.writable, false)
  assert.equal(b.writable, true)
})

test('A silent or suspended writer yields a read-only timeout without falling back', native, async (t) => {
  const enter = scenario(t)
  const a = await enter(true, 2000, false)
  a.onRequest(() => assert.fail('No channel available'))
  const b = await enter(true, 40)
  assert.equal(a.writable, true)
  assert.equal(b.writable, false)
  a.close()
  a.close()
  const next = await enter()
  assert.equal(next.writable, true)
  assert.equal(b.writable, false)
})

test('A queued reader may request a handover before UI listeners are ready', native, async (t) => {
  const enter = scenario(t)
  const a = await enter()
  const incoming = enter()
  await new Promise((resolve) => setTimeout(resolve, 30))
  assert.equal(a.writable, true)
  let yielded = false
  a.onRequest(() => (yielded = true))
  const b = await incoming
  assert.ok(yielded)
  assert.equal(a.writable, false)
  assert.equal(b.writable, true)
})

test('A delayed request from a closed or timed-out tab cannot pause the owner', native, async (t) => {
  const enter = scenario(t)
  const a = await enter()
  const b = await enter(true, 45)
  assert.equal(b.writable, false)
  await new Promise((resolve) => setTimeout(resolve, 10))
  a.onRequest(() => assert.fail('Expired handover request'))
  await new Promise((resolve) => setTimeout(resolve, 40))
  assert.equal(a.writable, true)
})

test('A callback in progress can finish before the next browser tab reads the profile', native, async (t) => {
  const enter = scenario(t)
  const a = await enter()
  let busy = true
  let callbacks = 0
  a.onRequest(
    () => {
      assert.equal(busy, false)
      callbacks++
    },
    () => !busy,
  )
  const next = enter()
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(callbacks, 0)
  assert.equal(a.writable, true)
  busy = false
  a.retry()
  const b = await next
  assert.equal(a.writable, false)
  assert.equal(b.writable, true)
  assert.equal(callbacks, 1)
})

test('Failure to save a changed state leaves the sole up-to-date tab in charge', native, async (t) => {
  const enter = scenario(t)
  const a = await enter()
  let blocked = true
  a.onRequest(() => !blocked)
  const b = await enter(true, 90)
  assert.equal(b.writable, false)
  assert.equal(a.writable, true)
  blocked = false
  const c = await enter()
  assert.equal(a.writable, false)
  assert.equal(b.writable, false)
  assert.equal(c.writable, true)
})

test('Leaving before the owner can answer cancels a queued handover', native, async (t) => {
  const enter = scenario(t)
  const a = await enter()
  const abort = new AbortController()
  let busy = true
  let calls = 0
  a.onRequest(
    () => {
      calls++
    },
    () => !busy,
  )
  const pending = enter(true, 2000, true, abort.signal)
  await new Promise((resolve) => setTimeout(resolve, 30))
  abort.abort()
  const b = await pending
  assert.equal(b.writable, false)
  busy = false
  a.retry()
  await new Promise((resolve) => setTimeout(resolve, 40))
  assert.equal(calls, 0)
  assert.equal(a.writable, true)
})

test('Two simultaneous foreground claims hand over twice and leave exactly one writer', native, async (t) => {
  const enter = scenario(t)
  let active = 0
  let releases = 0
  const start = async () => {
    const turn = await enter()
    assert.equal(turn.writable, true)
    assert.equal(++active, 1)
    turn.onRequest(() => {
      assert.equal(--active, 0)
      releases++
    })
    return turn
  }
  const a = await start()
  const [b, c] = await Promise.all([start(), start()])
  assert.equal(releases, 2)
  assert.equal(active, 1)
  assert.equal(a.writable, false)
  assert.notEqual(b.writable, c.writable)
})

test('Denied lock API returns the normal checked-journal fallback', async () => {
  const denied = await acquireWriter(500, {
    key: writerKey,
    visible: () => true,
    locks: { request: () => Promise.reject(new DOMException('Denied', 'SecurityError')) },
  })
  assert.equal(denied, undefined)
})
