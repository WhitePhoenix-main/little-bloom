import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { bloomSlots, encodeBloom, slots } from '../../src/journal'
import { fresh } from '../../src/lb10/profile'
import { planFor } from '../../src/lb10/plan'
import { finishShift, startShift } from '../../src/lb10/session'
import { importProfile, openBloom } from '../../src/lb10/storage'
import { serve } from '../../tests/lb10-pace'

// In-memory origin. Schedule an independent tab between two storage calls.
// Never use the browser, a player's storage or a changed profile checksum.
const old = readFileSync('tests/fixtures/lb10/legacy-forest10-v16.json', 'utf8').trim()
function origin() {
  const running = fresh()
  assert.ok(startShift(running, planFor(running)))
  const data = new Map<string, string>([
    [bloomSlots[0], encodeBloom(running)],
    [slots[0], old],
  ])
  const storage = {
    beforeWrite: undefined as (() => void) | undefined,
    failVerification: false,
    denyRead: false,
    getItem(key: string) {
      if (this.denyRead) {
        this.denyRead = false
        throw new DOMException('Access lost after commit', 'SecurityError')
      }
      return data.get(key) ?? null
    },
    setItem(key: string, value: string) {
      const wake = this.beforeWrite
      this.beforeWrite = undefined
      wake?.()
      data.set(key, value)
      this.denyRead = this.failVerification
    },
  }
  return { data, storage }
}

test('Foreground import before pagehide blocks a stale tab, archived slots are untouched', () => {
  const { storage, data } = origin()
  const idle = openBloom(storage)
  const menu = openBloom(storage)
  const next = importProfile(old)
  assert.equal(next.cleared, 9)
  assert.ok(menu.journal.save(next))
  assert.equal(idle.journal.save(idle.profile), false)
  assert.equal(idle.journal.status, 'conflict')
  assert.equal(openBloom(storage).profile.cleared, 9)
  assert.equal(data.get(slots[0]), old)
})

test('Closing the first shift during delivery, then reloading and importing its paid receipt pays once', () => {
  const { storage } = origin()
  const active = openBloom(storage)
  serve(active.profile.run!, 0.75)
  assert.equal(active.profile.run!.status, 'won')
  assert.ok(active.journal.save(active.profile))
  const resumed = openBloom(storage)
  const before = resumed.profile.coins
  const receipt = finishShift(resumed.profile)!
  assert.ok(receipt.coins > 0)
  assert.ok(resumed.journal.save(resumed.profile))
  const backup = importProfile(encodeBloom(resumed.profile))
  assert.ok(resumed.journal.save(backup))
  const paid = openBloom(storage).profile
  assert.equal(finishShift(paid), undefined)
  assert.equal(paid.coins, before + receipt.coins)
  assert.equal(paid.wins, 1)
  assert.equal(paid.lastSettlement, 1)
})

test('A: unchanged pagehide never enters the write that could have hidden a competing import', () => {
  const { storage, data } = origin()
  const idle = openBloom(storage)
  const menu = openBloom(storage)
  const next = importProfile(old)
  let entered = false
  storage.beforeWrite = () => {
    entered = true
    assert.ok(menu.journal.save(next))
  }
  assert.ok(idle.journal.autosave(idle.profile))
  assert.equal(entered, false)
  storage.beforeWrite = undefined
  assert.ok(menu.journal.save(next))
  assert.equal(idle.journal.autosave(idle.profile), false)
  assert.equal(idle.journal.status, 'conflict')
  assert.equal(openBloom(storage).profile.cleared, 9)
  assert.equal(data.get(slots[0]), old)
})

test('B: missing verification of a durable replacement forbids stale pagehide', () => {
  const { storage, data } = origin()
  const menu = openBloom(storage)
  const next = importProfile(old)
  storage.failVerification = true
  assert.equal(menu.journal.save(next), false)
  storage.failVerification = false
  assert.equal(menu.journal.status, 'conflict')
  assert.equal(menu.journal.unconfirmed, 'save')
  assert.equal(menu.profile.cleared, 0)
  assert.equal(openBloom(storage).profile.cleared, 9)
  assert.equal(menu.journal.changed(), true)
  // pagehide still sees the earlier active run in this tab.
  assert.equal(menu.journal.autosave(menu.profile), false)
  assert.equal(openBloom(storage).profile.cleared, 9)
  assert.equal(data.get(slots[0]), old)
})
