import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Journal } from '../src/journal'
import { countAdTime, createAds, isAdBooster, type AdOffer, type AdPlace } from '../src/lb10/ads'
import { mockAds, mockResults, type AdDriver, type AdSignal } from '../src/lb10/adsPlatform'
import { levelBase } from '../src/lb10/campaign'
import { campaign, config } from '../src/lb10/catalog'
import { advance } from '../src/lb10/counter'
import { through } from '../src/lb10/fixtures'
import { addVariety, plant } from '../src/lb10/garden'
import { planFor } from '../src/lb10/plan'
import { restoreBloom, type Bloom } from '../src/lb10/profile'
import { activateBooster, finishShift, startShift } from '../src/lb10/session'
import { serve } from './lb10-pace'

const clock = new Date(2026, 10, 12, 17).getTime()
const places: AdPlace[] = ['fountain', 'greenhouse', 'double', 'boost', 'continue', 'interstitial']
const restore = (p: Bloom) => restoreBloom(JSON.parse(JSON.stringify(p)))
function winShift(p: Bloom, plan = planFor(p)) {
  assert.ok(startShift(p, plan))
  serve(p.run!, 0.5)
  countAdTime(p, p.run!)
  const result = finishShift(p)
  assert.ok(result)
  return result
}
function winLevel(p: Bloom) {
  const level = p.cleared + 1
  for (const _ of campaign[level - 1].shifts) winShift(p)
  assert.equal(p.cleared, level)
}

function scene(place: AdPlace): [Bloom, AdOffer] {
  const p = through(15)
  switch (place) {
    case 'fountain':
      return [p, { place }]
    case 'greenhouse':
      assert.equal(plant(p, 'daisy.pink'), 'planted')
      return [p, { place, serial: p.garden.serial }]
    case 'boost':
      return [p, { place, id: 'basket', shift: planFor(p) }]
    case 'continue':
      assert.ok(startShift(p, planFor(p)))
      advance(p.run!, 1000)
      countAdTime(p, p.run!)
      assert.equal(p.run!.status, 'failed')
      return [p, { place }]
    case 'double':
    case 'interstitial':
      winLevel(p)
      p.ads.active = config.ads.firstSeconds
      return [p, { place }]
  }
}

function harness(
  p: Bloom,
  driver?: AdDriver,
  requestTimeoutMs?: number,
  deliver?: Parameters<typeof createAds>[0]['deliver'],
) {
  const data = new Map<string, string>()
  const local = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
  }
  const journal = new Journal(local, true)
  journal.load(restoreBloom)
  assert.ok(journal.save(p))
  const state = {
    p,
    now: clock,
    hidden: false,
    system: false,
    watching: false,
    mute: true,
    changes: [] as boolean[],
  }
  const paused = () => state.hidden || state.system || state.watching
  const ads = createAds({
    profile: () => state.p,
    driver,
    now: () => state.now,
    blocked: paused,
    busy: (value) => {
      state.watching = value
      state.changes.push(value)
    },
    save: () => journal.save(state.p),
    requestTimeoutMs,
    deliver,
  })
  const restart = () => {
    const next = new Journal(local, true)
    const profile = next.load(restoreBloom)
    assert.equal(next.status, 'ok')
    assert.ok(profile)
    return profile
  }
  return { state, ads, restart, paused, muted: () => paused() || state.mute }
}
function manual() {
  let send!: (signal: AdSignal) => void
  const driver: AdDriver = {
    name: 'mock',
    available: () => true,
    request: (_kind, notify) => {
      send = notify
    },
  }
  return { driver, emit: (signal: AdSignal) => send(signal), capture: () => send }
}
function checkEffect(before: Bloom, p: Bloom, place: AdPlace, granted: boolean) {
  const award = (target: AdPlace) => granted && place === target
  assert.equal(p.sun, before.sun + (award('fountain') ? 2 : 0))
  const extra = award('double') ? levelBase(before, before.payout!.level) : 0
  assert.equal(p.coins, before.coins + extra)
  assert.equal(p.payout?.doubled, extra || undefined)
  assert.equal(p.run?.elapsed, before.run?.elapsed)
  assert.equal(!!p.run?.continued, award('continue'))
  if (award('continue')) assert.equal(p.run?.status, 'playing')
  assert.deepEqual(p.boosters, before.boosters)
  assert.equal(p.ads.boost?.id, award('boost') ? 'basket' : undefined)
  assert.equal(p.ads.breaks, Number(award('interstitial')))
  for (const key of ['fountain', 'greenhouse', 'double', 'boost'] as const)
    assert.equal(p.ads.used[key], Number(award(key)))
  const pot = p.garden.pots[0]
  if (pot) {
    assert.equal(pot.video, award('greenhouse'))
    assert.equal(pot.left, Math.max(0, before.garden.pots[0].left - (award('greenhouse') ? 2 : 0)))
  }
}

for (const place of places) {
  for (const mode of mockResults)
    test('G · ' + place + ' · ' + mode + ' and journal reload', async () => {
      const [p, offer] = scene(place)
      const before = restore(p)
      const { ads, restart, state } = harness(p, mockAds(mode, 0))
      assert.equal(ads.supported(place), mode !== 'unavailable')
      assert.equal(ads.can(offer), mode !== 'unavailable')
      const result = await ads.show(offer)
      const granted = mode === 'success' || mode === 'duplicate'
      assert.equal(result.result, granted ? (place === 'interstitial' ? 'shown' : 'rewarded') : mode)
      assert.deepEqual(state.changes, mode === 'unavailable' ? [] : [true, false])
      assert.equal(ads.busy(), false)
      const reloaded = restart()
      assert.equal(reloaded.ads.serial, result.id ?? 0)
      assert.equal(reloaded.ads.credited, granted && place !== 'interstitial' ? result.id : 0)
      checkEffect(before, p, place, granted)
      checkEffect(before, reloaded, place, granted)
    })

  test(
    'G · ' +
      place +
      ' · hidden document, concurrent click, confirmation before close and duplicate callbacks',
    async () => {
      const [p, offer] = scene(place)
      const before = restore(p)
      const { driver, emit } = manual()
      const { ads, restart, state, paused, muted } = harness(p, driver)
      state.mute = false
      const wait = ads.show(offer)
      assert.ok(ads.busy() && paused() && muted())
      assert.equal((await ads.show(offer)).result, 'busy')
      emit('open')
      state.hidden = true
      emit('reward')
      emit('reward')
      assert.ok(ads.busy())
      checkEffect(before, restart(), place, place !== 'interstitial')
      state.system = true
      emit(place === 'interstitial' ? 'shown' : 'closed')
      emit('reward')
      emit('shown')
      emit('error')
      assert.equal((await wait).result, place === 'interstitial' ? 'shown' : 'rewarded')
      assert.ok(!ads.busy() && paused() && muted())
      state.hidden = false
      assert.ok(paused() && muted())
      state.system = false
      assert.ok(!paused() && !muted())
      assert.deepEqual(state.changes, [true, false])
      checkEffect(before, p, place, true)
      checkEffect(before, restart(), place, true)
    },
  )

  test('G · ' + place + ' · restart during request rejects stale callbacks', async () => {
    const [p, offer] = scene(place)
    const before = restore(p)
    const { driver, emit } = manual()
    const { ads, state, restart } = harness(p, driver)
    const wait = ads.show(offer)
    state.p = restart()
    emit('reward')
    emit('shown')
    assert.equal((await wait).result, 'blocked')
    checkEffect(before, restart(), place, false)
    const next = harness(state.p, mockAds('success', 0))
    const result = await next.ads.show(offer)
    if (place === 'interstitial') assert.equal(result.result, 'blocked')
    else {
      assert.equal(result.result, 'rewarded')
      assert.equal(result.id, 2)
      checkEffect(before, next.restart(), place, true)
    }
  })
}

test('G · daily fountain, reset at local 04:00, clock rollback and a request spanning midnight', async () => {
  assert.equal(harness(through(8), mockAds()).ads.can({ place: 'fountain' }), false)
  const p = through(9)
  const { ads, state, restart } = harness(p, mockAds('success', 0))
  const initial = p.sun
  state.now = new Date(2026, 10, 12, 3, 59, 59).getTime()
  for (let i = 3; i > 0; i--) {
    assert.equal(ads.remaining('fountain'), i)
    assert.equal((await ads.show({ place: 'fountain' })).result, 'rewarded')
  }
  assert.equal((await ads.show({ place: 'fountain' })).result, 'blocked')
  assert.equal(restart().sun, initial + 6)
  state.now += 1000
  assert.equal(ads.remaining('fountain'), 3)
  await ads.show({ place: 'fountain' })
  state.now -= 1000
  assert.equal(ads.remaining('fountain'), 2)
  state.now += 1000
  assert.equal(ads.remaining('fountain'), 2)
  const { driver, emit } = manual()
  const next = harness(restart(), driver)
  next.state.now = new Date(2026, 10, 12, 23, 59, 59).getTime()
  const request = next.ads.show({ place: 'fountain' })
  next.state.now = new Date(2026, 10, 13, 4).getTime()
  emit('reward')
  emit('closed')
  assert.equal((await request).result, 'rewarded')
  assert.equal(next.restart().ads.used.fountain, 1)
})

test('G · each pot is accelerated once per planting and never grants negative time', async () => {
  const p = through(50)
  addVariety(p, 'daisy.yellow')
  for (const id of ['daisy.pink', 'daisy.lilac', 'daisy.orange', 'daisy.sky'])
    assert.equal(plant(p, id), 'planted')
  const { ads, state, restart } = harness(p, mockAds('success', 0))
  p.garden.pots[0].left = 1
  for (const pot of p.garden.pots.slice(0, 3)) {
    const o = { place: 'greenhouse', serial: pot.serial } as const
    const before = pot.left
    assert.equal((await ads.show(o)).result, 'rewarded')
    assert.equal(pot.left, Math.max(0, before - 2))
    assert.equal(ads.can(o), false)
  }
  const last = { place: 'greenhouse', serial: p.garden.pots[3].serial } as const
  assert.equal((await ads.show(last)).result, 'blocked')
  state.now += 86400000
  assert.equal(ads.can({ place: 'greenhouse', serial: p.garden.pots[1].serial }), false)
  assert.equal((await ads.show(last)).result, 'rewarded')
  assert.ok(restart().garden.pots.every((pot) => pot.video))
})

test('G · two paid parts, 500 base sales + basket + video = 1150 excluding the chest', async () => {
  const p = through(18)
  p.boosters.basket = 2
  const { ads, restart } = harness(p, mockAds('duplicate', 0))
  const initial = p.coins
  let chests = 0
  for (const part of [0, 1]) {
    const plan = planFor(p, 19, part, { prep: 'basket' })
    const guest = plan.guests[0]
    guest.orders = [{ ...guest.orders[0], price: plan.firstWinTargetCoins }]
    plan.guests = [guest]
    plan.required = 1
    plan.goals = [{ kind: 'errors', value: 0 }]
    const result = winShift(p, plan)
    chests += result.chest
    assert.equal(ads.can({ place: 'double' }), part === 1)
  }
  const before = structuredClone(p.payout!)
  assert.equal(levelBase(p, 19), 500)
  assert.ok(chests > 0)
  assert.equal((await ads.show({ place: 'double' })).result, 'rewarded')
  assert.equal(p.coins - initial - chests, 1150)
  assert.equal(p.payout?.coins, before.coins + 500)
  assert.deepEqual(p.payout?.rewards, before.rewards)
  assert.equal(restart().payout?.doubled, 500)
  assert.equal((await ads.show({ place: 'double' })).result, 'blocked')
  winShift(p, planFor(p, 19, 1))
  assert.equal(ads.can({ place: 'double' }), false)
})

test('G · only first completions, no extra sun, no multiplication of bonuses, five levels per day', async () => {
  const p = through(14)
  const { ads, state } = harness(p, mockAds('success', 0))
  for (let count = 0; count < 6; count++) {
    winLevel(p)
    const { coins, sun } = p
    const o = { place: 'double' } as const
    assert.equal(ads.remaining('double'), Math.max(0, 5 - count))
    assert.equal((await ads.show(o)).result, count === 5 ? 'blocked' : 'rewarded')
    assert.equal(p.coins, coins + (count === 5 ? 0 : levelBase(p, p.cleared)))
    assert.equal(p.sun, sun)
    assert.equal(ads.can(o), false)
  }
  state.now += 86400000
  assert.equal(ads.can({ place: 'double' }), true)
})

test('G · ad boost belongs to the chosen shift and attempt, survives reload and never becomes stock', async () => {
  let p = through(15)
  p.sun = 0
  const { ads, state } = harness(p, mockAds('success', 0))
  for (const id of ['basket', 'bee', 'basket'] as const) {
    const shift = planFor(p)
    const o = { place: 'boost', id, shift } as const
    assert.equal(ads.can({ ...o, id: 'clock' }), false)
    assert.equal(ads.can({ ...o, id: 'magic' }), false)
    assert.equal((await ads.show(o)).result, 'rewarded')
    p = state.p = restore(p)
    assert.equal(isAdBooster(p, 'other', p.attempts + 1, id), false)
    assert.equal(isAdBooster(p, shift.id, p.attempts + 1, id), true)
    assert.equal(ads.can({ ...o, id: 'cookie' }), false)
    if (id === 'basket') shift.prep = id
    else shift.active = id
    assert.ok(startShift(p, shift))
    p = state.p = restore(p)
    if (id === 'bee') {
      assert.ok(!p.run?.activeUsed)
      assert.ok(activateBooster(p))
      assert.ok(!activateBooster(p))
    }
    assert.equal(p.boosters[id], 0)
    assert.equal(p.sun, 0)
    delete p.run
    assert.equal(isAdBooster(p, shift.id, p.attempts + 1, id), false)
  }
  const shift = planFor(p)
  assert.ok(!startShift(p, { ...shift, prep: 'basket' }))
  assert.equal((await ads.show({ place: 'boost', id: 'cookie', shift })).result, 'blocked')
})

for (const reason of ['lost', 'served', 'time'] as const)
  test('G · continue once for ' + reason + ', retain all progress across a reload', async () => {
    const p = through(15)
    const plan = planFor(p)
    if (reason === 'time') plan.limit = 1
    if (reason === 'served') {
      plan.maxLost = plan.guests.length
      plan.required = plan.guests.reduce((total, g) => total + g.orders.length, 0)
    }
    assert.ok(startShift(p, plan))
    const r = p.run!
    advance(r, 1000)
    assert.equal(r.failure, reason)
    const { ads, restart } = harness(p, mockAds('duplicate', 0))
    const prior = structuredClone(r)
    assert.equal((await ads.show({ place: 'continue' })).result, 'rewarded')
    assert.equal(r.maxLost, prior.maxLost + Number(reason === 'lost'))
    assert.equal(r.limit, reason === 'time' ? prior.limit! + 20 : prior.limit)
    if (reason === 'served') assert.equal(r.additional.length, 3)
    assert.deepEqual(r.score, prior.score)
    const again = restart()
    assert.ok(again.run?.continued)
    advance(again.run!, 1000)
    assert.equal(again.run?.status, 'failed')
    assert.equal(harness(again, mockAds()).ads.can({ place: 'continue' }), false)
  })

const mid = { place: 'interstitial' } as const
test('G · no driver, no profile write, no current-stage offers while serving, count elapsed once even offline', async () => {
  const [p] = scene('interstitial')
  const offline = harness(p)
  assert.equal((await offline.ads.show(mid)).result, 'unavailable')
  assert.equal(p.ads.serial, 0)
  assert.deepEqual(offline.state.changes, [])
  assert.ok(startShift(p, planFor(p)))
  const { ads } = harness(p, mockAds('success', 0))
  const before = p.ads.active
  advance(p.run!, 1.25)
  countAdTime(p, p.run!)
  countAdTime(p, p.run!)
  const loaded = restore(p)
  countAdTime(loaded, loaded.run!)
  assert.equal(loaded.ads.active, before + 1.25)
  advance(loaded.run!, 0.75)
  countAdTime(loaded, loaded.run!)
  assert.equal(loaded.ads.active, before + 2)
  for (const place of places) {
    const [, offer] = scene(place)
    assert.equal((await ads.show(offer)).result, 'blocked')
  }
})

test('G · no midgame at start, between parts, on a loss, in free play or near chapter endings', async () => {
  for (const level of [1, 5, 6, 24, 25, 26, 49, 50, 51, 74, 75]) {
    const p = through(level - 1)
    const { ads } = harness(p, mockAds('success', 0))
    p.ads.active = 2000
    assert.ok(!ads.can(mid))
    for (const _ of campaign[level - 1].shifts) {
      const r = winShift(p)
      assert.equal(ads.can(mid), r.firstLevel && [6, 26, 51].includes(level))
    }
    p.payout!.free = true
    assert.ok(!ads.can(mid) && !ads.can({ place: 'double' }))
    p.payout!.free = false
    p.payout!.success = false
    assert.ok(!ads.can(mid))
  }
  const [failed] = scene('continue')
  failed.ads.active = 2000
  assert.ok(!harness(failed, mockAds()).ads.can(mid))
})

test('G · first 600 seconds, then three or four wins and at least 150 active seconds, 180 on CrazyGames', async () => {
  const [p] = scene('interstitial')
  const { ads, state, restart } = harness(p, mockAds('success', 0))
  p.ads.active = 599.999
  assert.equal(ads.can(mid), false)
  p.ads.active = 600
  p.ads.lastBreak.wins = p.wins - 2
  assert.equal(ads.can(mid), false)
  p.ads.lastBreak.wins = p.wins - 3
  assert.equal((await ads.show(mid)).result, 'shown')
  assert.equal(restart().ads.breaks, 1)
  assert.equal((await ads.show(mid)).result, 'blocked')
  const first = p.ads.lastBreak
  winLevel(p)
  winLevel(p)
  assert.equal(p.wins - first.wins, 4)
  p.ads.active = first.active + 149.99
  state.now += 86400000
  assert.equal(ads.can(mid), false)
  p.ads.active = first.active + 150
  assert.equal(ads.can(mid), true)
  const crazy = harness(p, { ...mockAds('success', 0), name: 'crazygames' })
  assert.equal(crazy.ads.can(mid), false)
  p.ads.active = first.active + 180
  assert.equal(crazy.ads.can(mid), true)
  p.ads.lastBreak.wins = p.wins - 3
  assert.equal(ads.can(mid), false)
  p.ads.lastBreak.wins = p.wins - 4
  assert.equal((await ads.show(mid)).result, 'shown')
  assert.equal(restart().ads.breaks, 2)
  winLevel(p)
  winLevel(p)
  p.ads.lastBreak.wins = p.wins - 3
  assert.equal(ads.can(mid), true)
})

test('G · cooldown covers even a voluntarily opened video without a reward, and survives clock rollback', async () => {
  const [p] = scene('interstitial')
  const driver = mockAds('closed', 0)
  const { ads, state, restart } = harness(p, driver)
  assert.ok(ads.can(mid))
  assert.equal((await ads.show({ place: 'double' })).result, 'closed')
  assert.equal(restart().ads.rewardAt, clock)
  state.now = clock - 1000
  assert.equal(ads.can(mid), false)
  state.now = clock + 179999
  assert.equal(ads.can(mid), false)
  state.now++
  assert.equal(ads.can(mid), true)
  driver.set('success')
  assert.equal((await ads.show({ place: 'double' })).result, 'rewarded')
  assert.equal(ads.can(mid), false)
  assert.equal((await ads.show(mid)).result, 'blocked')
  assert.equal(p.ads.breaks, 0)
  state.now += 180000
  assert.equal(ads.can(mid), true)
})

test('G · no callback expires before an opening and late signals cannot release a newer operation', async () => {
  const [p, o] = scene('fountain')
  const { driver, emit, capture } = manual()
  const { ads, state, restart } = harness(p, driver, 2)
  const sun = p.sun
  state.hidden = true
  assert.equal((await ads.show(o)).result, 'blocked')
  state.hidden = false
  assert.equal((await ads.show(o)).result, 'timeout')
  const stale = capture()
  const second = ads.show(o)
  stale('open')
  stale('reward')
  stale('closed')
  assert.equal(restart().sun, sun)
  emit('open')
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(ads.busy(), true)
  emit('reward')
  emit('error')
  assert.equal((await second).result, 'rewarded')
  assert.equal(restart().sun, sun + 2)
})

for (const place of ['fountain', 'interstitial'] as const) {
  test('G · ' + place + ' opening cancels the deadline while waiting for the writer', async () => {
    const [p, offer] = scene(place)
    const before = restore(p)
    const { driver, emit } = manual()
    const queue: Array<(valid: boolean) => void> = []
    const { ads, restart } = harness(p, driver, 2, (process) => queue.push(process))
    const result = ads.show(offer)
    const reserved = restart().ads
    emit('open')
    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(queue.length, 1, 'Only the open signal should be waiting')
    assert.equal(ads.busy(), true)
    assert.deepEqual(restart().ads, reserved)
    queue.shift()!(true)
    assert.equal(ads.busy(), true)
    if (place === 'fountain') emit('reward')
    emit(place === 'fountain' ? 'closed' : 'shown')
    for (const process of queue) process(true)
    assert.equal((await result).result, place === 'fountain' ? 'rewarded' : 'shown')
    assert.equal(ads.busy(), false)
    checkEffect(before, restart(), place, true)
  })
}

test('G · an unopened request still expires first when the writer is delayed', async () => {
  const [p, offer] = scene('fountain')
  const before = restore(p)
  const { driver, emit } = manual()
  const queue: Array<(valid: boolean) => void> = []
  const { ads, restart } = harness(p, driver, 2, (process) => queue.push(process))
  const result = ads.show(offer)
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(queue.length, 1, 'The timeout must wait for the journal check')
  assert.equal(ads.busy(), true)
  emit('open')
  emit('reward')
  emit('closed')
  for (const process of queue) process(true)
  assert.equal((await result).result, 'timeout')
  assert.equal(ads.busy(), false)
  assert.equal(restart().ads.rewardAt, null)
  checkEffect(before, restart(), 'fountain', false)
})

test('G · failed reservation never calls the driver, confirmed drafts remain printable after quota errors', async () => {
  const [p, o] = scene('fountain')
  const sun = p.sun
  let calls = 0
  const ads = createAds({
    profile: () => p,
    blocked: () => false,
    busy: () => {},
    save: () => false,
    driver: {
      name: 'mock',
      available: () => true,
      request: () => {
        calls++
      },
    },
  })
  assert.equal((await ads.show(o)).result, 'storage')
  assert.equal(calls, 0)
  assert.equal(p.sun, sun)
  let allow = true
  const trial = createAds({
    profile: () => p,
    blocked: () => false,
    busy: () => {},
    save: () => {
      if (!allow) throw new Error('quota')
      return true
    },
    driver: {
      name: 'mock',
      available: () => true,
      request: (_kind, send) => {
        send('open')
        allow = false
        send('reward')
        send('reward')
        send('closed')
      },
    },
  })
  assert.equal((await trial.show(o)).result, 'storage')
  assert.equal(restore(p).sun, sun + 2)
  assert.equal(trial.busy(), false)
})

test('G · corrupt quotas, time and ad receipts fail profile validation', async () => {
  const [p, o] = scene('boost')
  await harness(p, mockAds('success', 0)).ads.show(o)
  for (const change of [
    { serial: -1 },
    { credited: p.ads.serial + 1 },
    { day: NaN },
    { day: null },
    { rewardAt: 1.5 },
    { active: -1 },
    { lastBreak: { active: 0, wins: p.wins + 1 } },
    { cursor: { attempt: 0, elapsed: 1 } },
    { boost: { attempt: p.attempts + 2, id: 'bee', shift: 'next' } },
    { boost: { attempt: p.attempts + 1, id: 'magic', shift: 'next' } },
    { used: { ...p.ads.used, boost: 4 } },
  ]) {
    const bad = structuredClone(p)
    Object.assign(bad.ads, change)
    assert.throws(() => restoreBloom(bad))
  }
})

for (const place of places)
  for (const valid of [true, false]) {
    test(
      'G · ' + place + ' · delayed return from ' + (valid ? 'same' : 'different') + ' writer',
      async () => {
        const [p, offer] = scene(place)
        const before = restore(p)
        const manualAds = manual()
        const queue: Array<(valid: boolean) => void> = []
        const checkpoints: Bloom[] = []
        const controller = createAds({
          driver: manualAds.driver,
          now: () => clock,
          profile: () => p,
          save() {
            checkpoints.push(restore(p))
            return true
          },
          busy() {},
          blocked: () => false,
          deliver: (process) => queue.push(process),
        })
        const finish = controller.show(offer)
        assert.equal(checkpoints.length, 1)
        manualAds.emit('open')
        if (place !== 'interstitial') {
          manualAds.emit('reward')
          manualAds.emit('reward')
        }
        manualAds.emit(place === 'interstitial' ? 'shown' : 'closed')
        manualAds.emit('error')
        assert.equal(controller.busy(), true)
        assert.equal(checkpoints.length, 1)
        checkEffect(before, p, place, false)
        for (const process of queue) process(valid)
        const result = await finish
        const success = place === 'interstitial' ? 'shown' : 'rewarded'
        assert.equal(result.result, valid ? success : 'blocked')
        assert.equal(controller.busy(), false)
        if (!valid) assert.equal(checkpoints.length, 1)
        checkEffect(before, p, place, valid)
        checkEffect(before, checkpoints.at(-1)!, place, valid)
      },
    )
  }
