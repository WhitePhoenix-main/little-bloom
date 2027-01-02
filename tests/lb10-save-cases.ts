// Every sample starts from a real game state. Recreate checksums after mutation
// to distinguish semantic validation from simple truncated or torn records.
import assert from 'node:assert/strict'
import { fresh, type Bloom } from '../src/lb10/profile'
import { through, studioFixture } from '../src/lb10/fixtures'
import { startShift, finishShift } from '../src/lb10/session'
import { planFor } from '../src/lb10/plan'
import { createRun } from '../src/lb10/counter'
import { bouquet, saveBouquet } from '../src/lb10/bouquet'
import { plant } from '../src/lb10/garden'
import { serve } from './lb10-pace'
import { freePlan } from '../src/lb10/free'
import { updateMail } from '../src/lb10/daily'

export const stamp = Date.UTC(2027, 0, 1, 12)
export function memory(data: Record<string, string> = {}) {
  const values = new Map(Object.entries(data))
  return {
    values,
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
  }
}
export function opening(level = 0) {
  const p = level ? through(level) : fresh()
  assert.ok(startShift(p, planFor(p)))
  return p
}
export function won(level = 0) {
  const p = opening(level)
  serve(p.run!, 0)
  assert.ok(finishShift(p))
  return p
}
function complete(p: Bloom) {
  serve(p.run!, 0)
  return [p.run!.status, !!finishShift(p), p.coins, p.cleared].join(' / ')
}

export function forInvalidProfiles(
  check: (id: string, source: () => Bloom, edit: (p: Bloom) => void, then?: (p: Bloom) => unknown) => void,
) {
  check(
    'G1',
    () => opening(1),
    (p) => {
      delete (p.garden as Partial<Bloom['garden']>).wishes
    },
    complete,
  )
  check(
    'G2',
    () => opening(1),
    (p) => {
      p.garden.active[1] = 'tulip.blue'
    },
    complete,
  )
  check(
    'G3',
    () => through(20),
    (p) => {
      p.garden.wishes = ['unknown.colour', 'unknown.colour']
    },
  )
  check(
    'G4',
    () => through(20),
    (p) => {
      assert.equal(plant(p, 'daisy.yellow'), 'planted')
      Object.assign(p.garden.pots[0], { duration: 500, left: 499, spent: 80, discovery: true })
    },
  )
  check(
    'S1',
    () => through(9),
    (p) => {
      p.run = createRun(planFor(p, 10, 1), ++p.attempts)
    },
    complete,
  )
  check(
    'S2',
    () => opening(),
    (p) => {
      p.run!.plan.guests.at(-1)!.orders[0].price = 31
    },
    complete,
  )
  check(
    'S3',
    () => opening(),
    (p) => {
      p.run!.plan.bonus = -70
    },
    complete,
  )
  check(
    'S4',
    () => opening(),
    (p) => {
      p.run!.plan.free = true
    },
    complete,
  )
  check(
    'S5',
    () => opening(),
    (p) => {
      p.run!.plan.shop = 'own'
    },
    complete,
  )
  check(
    'S6',
    () => opening(),
    (p) => {
      p.run!.plan.guests[0].friend = p.run!.guests[0].friend = 'unknown'
    },
  )
  check(
    'S7',
    () => opening(),
    (p) => {
      p.run!.plan.level = 1
      p.run!.plan.active = 'magic'
    },
  )
  check(
    'S8',
    () => opening(),
    (p) => {
      p.run!.plan.firstWinTargetCoins = 999
    },
  )
  check(
    'S9',
    () => through(75),
    (p) => {
      p.run = createRun(freePlan(p, 'own', 1), ++p.attempts)
      p.run.plan.id = 'free-own-unknown'
    },
  )
  check(
    'P1',
    () => won(),
    (p) => {
      Object.assign(p.payout!, { booster: { key: 'unknown', at: 1, count: 0 } })
    },
  )
  check(
    'P2',
    () => won(),
    (p) => {
      Object.assign(p.payout!, {
        firstLevel: 123,
        goalA: 'no',
        reputation: -1,
        signatures: -1,
        ripe: ['unknown'],
      })
    },
  )
  check(
    'P3',
    () => won(),
    (p) => {
      Object.assign(p.payout!, {
        level: 2,
        shop: 'own',
        coins: 900,
        base: 0,
        rewards: [{ kind: 'unknown', amount: 3 }],
      })
    },
  )
  check(
    'P4',
    () => won(),
    (p) => {
      p.payout!.doubled = 1
    },
  )
  check(
    'P5',
    () => won(),
    (p) => {
      p.payout!.free = true
    },
  )
  check(
    'B1',
    () => {
      const p = studioFixture()
      p.display.rank = 1
      assert.equal(saveBouquet(p.display, p.garden.known), 'saved')
      return p
    },
    (p) => {
      p.display.serial = 0
    },
    (p) => {
      p.display.draft = { value: bouquet(['daisy.white'], { name: 'Spring' }), from: 'display', selected: 0 }
      const result = saveBouquet(p.display, p.garden.known)
      return [result, ...p.display.entries.map((e) => e.bouquet.id)].join(' / ')
    },
  )
  check(
    'B2',
    () => studioFixture(),
    (p) => {
      p.display.draft!.value.paper = 'signature'
      p.display.draft!.value.charm = 'emblem'
    },
  )
  check(
    'B3',
    () => studioFixture(),
    (p) => {
      p.display.draft!.value.id = 'bouquet-500'
      p.display.draft!.pending = 'daisy.red'
    },
  )
  check(
    'B4',
    () => fresh(),
    (p) => {
      p.display.draft = { value: bouquet(['daisy.white']), from: 'finale', selected: 0 }
    },
  )
  check(
    'M1',
    () => through(30),
    (p) => {
      updateMail(p, stamp)
      p.mail.day = Number.MAX_SAFE_INTEGER
    },
    (p) => updateMail(p, stamp + 86400000),
  )
  check(
    'M2',
    () => fresh(),
    (p) => {
      p.ads.day = Number.MAX_SAFE_INTEGER
    },
  )
  check(
    'J1',
    () => fresh(),
    (p) => {
      p.attempts = Number.MAX_SAFE_INTEGER
    },
    (p) => startShift(p, planFor(p)),
  )
  check(
    'J2',
    () => opening(),
    (p) => {
      p.coins = Number.MAX_SAFE_INTEGER
    },
    complete,
  )
}
