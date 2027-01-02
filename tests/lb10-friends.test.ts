import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contents } from '../src/lb10/bouquet'
import { availableBoosters } from '../src/lb10/boosters'
import { base, catalog, config, people } from '../src/lb10/catalog'
import { act, advance, createRun, validateRun, type Action, type Run } from '../src/lb10/counter'
import { through } from '../src/lb10/fixtures'
import {
  displayFlower,
  festivalReady,
  friendBonuses,
  friendDecorations,
  friendIds,
  friendInfo,
  gardenFriends,
  hearts,
  heartTotal,
  letterId,
  letterSlots,
  nextLandscape,
  syncFriends,
  takePhoto,
  validateFriends,
} from '../src/lb10/friends'
import { addVariety } from '../src/lb10/garden'
import { planFor } from '../src/lb10/plan'
import { restoreBloom, type Bloom } from '../src/lb10/profile'
import {
  acceptLetter,
  board,
  claimVisit,
  deferLetter,
  deliverLetter,
  freeDay,
  rememberVisit,
  swapLetter,
  visitFor,
} from '../src/lb10/requests'
import { finishShift, startShift } from '../src/lb10/session'

const restore = (p: Bloom) => restoreBloom(JSON.parse(JSON.stringify(p)))
function use(r: Run, a: Action) {
  const result = act(r, a)
  assert.ok(result.ok, JSON.stringify([r.plan.id, r.elapsed, r.status, a, result]))
  if (r.tray.job) advance(r, r.tray.left)
  return result
}
function regular(r: Run) {
  const g = r.guests.find((g) => !g.special)!
  const order = g.orders[0]
  const b = order.bouquet
  for (const id of contents(b)) {
    const bucket = r.buckets.find((x) => x.id === id)!
    if (!bucket.stock) advance(r, bucket.left)
    use(r, { type: 'stem', id })
  }
  use(r, { type: 'paper', id: b.paper })
  if (!r.tray.ribbon) use(r, { type: 'ribbon', id: b.ribbon })
  if (r.tray.charm !== b.charm) use(r, { type: 'charm', id: b.charm })
  use(r, { type: 'give', guest: g.id, order: order.id })
}
function openVisit(p: Bloom, level: number) {
  const special = visitFor(p, level)
  assert.ok(special)
  assert.ok(special.at >= 20 && special.at <= 30)
  assert.equal(visitFor(p, level, 1), undefined)
  const plan = planFor(p, level, 0, { specialVisit: special })
  const r = createRun(plan, ++p.attempts)
  advance(r, special.at / 2)
  regular(r)
  advance(r, special.at - r.elapsed - 0.1)
  assert.equal(r.special, 'pending')
  advance(r, 0.1)
  while (r.special === 'pending' && r.status === 'playing') regular(r)
  assert.equal(r.special, 'waiting')
  return r
}
function visit(p: Bloom, level: number) {
  const r = openVisit(p, level)
  const special = r.plan.special!
  const before = structuredClone(r)
  const garden = structuredClone(p.garden)
  use(r, { type: 'reserve' })
  use(r, { type: 'paper', id: special.bouquet.paper })
  use(r, { type: 'ribbon', id: special.bouquet.ribbon })
  const result = use(r, { type: 'give', guest: 0 })
  assert.equal(result.special, true)
  assert.deepEqual(result.bouquet, special.bouquet)
  assert.deepEqual(r.score, before.score)
  assert.deepEqual(r.buckets, before.buckets)
  assert.deepEqual(r.receipts, before.receipts)
  assert.equal(r.elapsed, before.elapsed)
  const saved = validateRun(JSON.parse(JSON.stringify(r)))
  assert.equal(claimVisit(p, saved)?.sun, 1)
  assert.equal(claimVisit(p, r), undefined)
  assert.equal(visitFor(p, level), undefined)
  assert.deepEqual(p.garden, garden)
  validateFriends(p)
}
function letter(p: Bloom, after: number) {
  const id = letterId(after)
  assert.ok(acceptLetter(p, id))
  assert.equal(acceptLetter(p, id), false)
  const garden = structuredClone(p.garden)
  const award = deliverLetter(p, id)
  assert.ok(award)
  assert.deepEqual(p.garden, garden)
  assert.equal(deliverLetter(p, id), undefined)
  assert.equal(acceptLetter(p, id), false)
  validateFriends(p)
  return award
}
function fullGarden(level = 75) {
  const p = through(level)
  for (const id of catalog.keys()) addVariety(p, id)
  return p
}

test('F · all twelve visits and nine letters pay exactly 30 suns once without consuming flowers', () => {
  let p = fullGarden()
  const before = p.sun
  for (const { level } of people.visits) {
    visit(p, level)
    p = restore(p)
  }
  assert.equal(p.sun - before, 12)
  assert.equal(heartTotal(p), 12)
  assert.ok(friendIds.every((id) => hearts(p, id) === 2))
  assert.equal(hearts(p, 'squirrel'), 0)
  assert.equal(hearts(p, 'duck'), 0)
  assert.deepEqual(friendBonuses(p, true), {
    patienceBonus: 0,
    bonus: 0,
    energyBonus: 0,
    refillBonus: 0,
    speedBonus: 0,
  })
  let sun = 0
  for (const [index, l] of people.letters.entries()) {
    const reward = letter(p, l.after)
    assert.equal(reward.decor, config.social.letterDecor[index])
    sun += reward.sun
    p = restore(p)
  }
  assert.equal(sun, 18)
  assert.equal(p.sun - before, 30)
  assert.equal(heartTotal(p), 18)
  assert.deepEqual(p.friends.rewards, [3, 6, 9, 12, 15, 18])
  assert.deepEqual(syncFriends(p), [])
  assert.deepEqual(p.boosters, { clock: 0, bee: 1, cookie: 1, basket: 1, dew: 0, magic: 0 })
  assert.deepEqual(friendBonuses(p), {
    patienceBonus: 5,
    bonus: 3,
    energyBonus: 5,
    refillBonus: 5,
    speedBonus: 5,
  })
  assert.equal(friendBonuses(p, true).bonus, 8)
  const decorations = friendDecorations(p)
  assert.ok(config.social.letterDecor.every((id) => decorations.includes(id)))
  assert.ok(decorations.includes('frame') && decorations.includes('garland') && decorations.includes('table'))
  assert.ok(!decorations.includes('photo'))
  assert.equal(gardenFriends(p).length, 3)
  assert.deepEqual(gardenFriends(p), gardenFriends(restore(p)))
  assert.deepEqual(gardenFriends(p, true), friendIds)
  assert.ok(takePhoto(p))
  assert.equal(takePhoto(p), false)
  assert.ok(friendDecorations(restore(p)).includes('photo'))
})

test('F · letter before visit, extra visits without a letter, known flower displays and three landscapes', () => {
  const p = fullGarden()
  const visited = new Map(friendIds.map((id) => [id, 0]))
  for (let i = 0; i < 24; i++) {
    const here = gardenFriends(p)
    assert.equal(new Set(here).size, 3)
    for (const id of here) visited.set(id, visited.get(id)! + 1)
    p.attempts++
  }
  assert.ok([...visited.values()].every((n) => n > 0 && n < 24))
  assert.equal(hearts(p, 'lea'), 1)
  letter(p, 10)
  assert.equal(hearts(p, 'lea'), 2)
  visit(p, 53)
  assert.equal(hearts(p, 'lea'), 3)
  visit(p, 8)
  assert.equal(hearts(p, 'lea'), 3)
  visit(p, 22)
  visit(p, 63)
  assert.equal(hearts(p, 'flora'), 2)
  assert.equal(friendBonuses(p).energyBonus, 0)
  letter(p, 61)
  assert.equal(hearts(p, 'flora'), 3)
  assert.equal(friendBonuses(p).energyBonus, 5)
  assert.ok(displayFlower(p, 'camellia.peach'))
  assert.equal(displayFlower(p, 'unknown'), false)
  assert.equal(restore(p).friends.gallery, 'camellia.peach')
  for (const next of [1, 2, 0]) {
    assert.ok(nextLandscape(p))
    assert.equal(restore(p).friends.landscape, next)
  }
  for (const id of friendIds) {
    const info = friendInfo(id)
    assert.ok(info.place && info.line && info.bonus)
    assert.equal(info.meet, config.service.meet[id])
    if (info.meet > 1) assert.equal(hearts(through(info.meet - 2), id), 0)
    assert.equal(hearts(through(info.meet - 1), id), 1)
  }
})

test('F · at 18 hearts the group photo waits for all three finale shifts and the last legend letter can follow', () => {
  let p = through(74)
  for (const v of people.visits) addVariety(p, v.request)
  for (const l of people.letters.slice(0, -1)) for (const id of l.needs) addVariety(p, id)
  for (const { level } of people.visits) visit(p, level)
  for (const l of people.letters.slice(0, -1)) letter(p, l.after)
  assert.equal(heartTotal(p), 18)
  assert.equal(festivalReady(p), false)
  assert.equal(takePhoto(p), false)
  assert.ok(!p.friends.rewards.includes(18))
  const last = letterId(74)
  assert.ok(acceptLetter(p, last))
  assert.equal(deliverLetter(p, last), undefined)
  assert.deepEqual(board(p).find((r) => r.id === last)?.missing, [
    'tulip.legend',
    'lily.legend',
    'camellia.legend',
  ])
  for (const part of [0, 1, 2]) {
    assert.ok(startShift(p, planFor(p, 75, part)))
    while (p.run!.status === 'playing') regular(p.run!)
    assert.equal(p.run!.status, 'won')
    assert.ok(finishShift(p))
    p = restore(p)
    assert.equal(festivalReady(p), part === 2)
  }
  assert.ok(p.friends.rewards.includes(18))
  assert.ok(takePhoto(p))
  for (const id of people.letters.at(-1)!.needs) addVariety(p, id)
  assert.equal(deliverLetter(p, last)?.sun, 3)
  assert.equal(heartTotal(restore(p)), 18)
})

test('F · unknown request can be bookmarked once, declined, unlocked and fulfilled after replay', () => {
  let p = through(13)
  assert.equal(visitFor(p, 22), undefined)
  const r = openVisit(p, 14)
  assert.equal(r.plan.special!.available, false)
  assert.equal(act(r, { type: 'reserve' }).ok, false)
  assert.equal(claimVisit(p, r), undefined)
  assert.ok(rememberVisit(p, r))
  assert.equal(rememberVisit(p, r), false)
  use(r, { type: 'decline' })
  assert.equal(rememberVisit(p, r), false)
  assert.equal(claimVisit(p, r), undefined)
  p = restore(p)
  assert.deepEqual(p.garden.wishes, ['tulip.pink'])
  assert.deepEqual(p.friends.visits, [])
  assert.ok(addVariety(p, 'tulip.pink'))
  assert.deepEqual(p.garden.wishes, [])
  assert.ok(visitFor(p, 14)?.available)
  visit(p, 14)
  assert.deepEqual(p.friends.visits, [14])
})

test('Letters unlock after level ten, can be deferred indefinitely and share chapter limits', () => {
  assert.equal(board(through(9)).length, 0)
  for (const [level, slots] of [
    [9, 0],
    [10, 1],
    [24, 1],
    [25, 2],
    [49, 2],
    [50, 3],
  ]) {
    const p = through(level)
    assert.equal(letterSlots(p), slots)
    const cards = board(p)
    for (const card of cards.slice(0, slots)) assert.ok(acceptLetter(p, card.id))
    assert.equal(p.friends.active.length, slots)
    if (cards.length > slots) assert.equal(acceptLetter(p, cards[slots].id), false)
    if (slots) {
      const id = cards[0].id
      assert.equal(deliverLetter(p, id), undefined)
      assert.ok(deferLetter(p, id))
      assert.equal(deferLetter(p, id), false)
      const reloaded = restore(p)
      assert.ok(acceptLetter(reloaded, id))
      assert.equal(reloaded.friends.active.length, slots)
    }
  }
})

function day(p: Bloom, sales = 2) {
  const plan = planFor(p, 1, 0)
  const run = createRun({ ...plan, free: true, limit: 8, required: 2 }, ++p.attempts)
  for (let i = 0; i < sales; i++) regular(run)
  advance(run, 30)
  assert.equal(run.status, 'won')
  assert.equal(freeDay(p, run), sales >= 2)
  assert.equal(freeDay(p, run), false)
  validateFriends(p)
}

test('Active free days issue at most one letter, held through reloads with one replacement and stale callbacks rejected', () => {
  let p = through(25)
  day(p, 0)
  day(p, 1)
  assert.equal(p.friends.freeDays, 0)
  for (let i = 0; i < 4; i++) day(p)
  assert.equal(p.friends.repeat, undefined)
  day(p)
  const first = board(p).find((c) => c.kind === 'repeat')!
  assert.ok(first.canSwap)
  assert.ok(first.coins >= 30 && first.coins <= 60)
  assert.ok(acceptLetter(p, first.id))
  for (let i = 0; i < 8; i++) day(p)
  p = restore(p)
  assert.equal(board(p).filter((c) => c.kind === 'repeat').length, 1)
  assert.equal(board(p).find((c) => c.kind === 'repeat')?.id, first.id)
  const second = swapLetter(p, first.id)!
  assert.notEqual(first.id, second.id)
  assert.ok(second.active)
  assert.deepEqual(second.missing, [])
  assert.ok(second.coins >= 80 && second.coins <= 120)
  assert.equal(swapLetter(p, first.id), undefined)
  assert.equal(swapLetter(p, second.id), undefined)
  assert.equal(deliverLetter(p, first.id), undefined)
  p = restore(p)
  const before = p.coins
  assert.ok(deliverLetter(p, second.id))
  assert.equal(p.coins - before, second.coins)
  assert.equal(deliverLetter(p, second.id), undefined)
  for (let i = 0; i < 4; i++) day(p)
  assert.equal(p.friends.repeat, undefined)
  day(p)
  assert.equal(board(p).filter((c) => c.kind === 'repeat').length, 1)
})

test('Repeatable rewards rotate, legendary requests are capped to one sun per fifteen successful days', () => {
  let p = fullGarden()
  syncFriends(p)
  const heartsBefore = heartTotal(p),
    sun = p.sun
  const days: number[] = []
  let boosters = 0
  for (let n = 1; n <= 40; n++) {
    day(p)
    if (n % 5) continue
    let card = board(p).find((c) => c.kind === 'repeat')!
    assert.ok(card)
    if (n === 30) card = swapLetter(p, card.id)!
    assert.equal(card.missing.length, 0)
    assert.ok(acceptLetter(p, card.id))
    const before = structuredClone(p.boosters)
    const award = deliverLetter(p, card.id)!
    if (award.sun) {
      days.push(n)
      assert.equal(award.sun, 1)
      assert.ok(award.needs[0].endsWith('.legend'))
    } else if (award.booster) {
      boosters++
      assert.ok(availableBoosters(p).includes(award.booster))
      assert.equal(p.boosters[award.booster], before[award.booster] + 1)
    } else assert.ok((award.coins >= 30 && award.coins <= 60) || (award.coins >= 80 && award.coins <= 120))
    assert.equal(deliverLetter(p, card.id), undefined)
    assert.equal(heartTotal(p), heartsBefore)
    p = restore(p)
  }
  assert.deepEqual(days, [15, 30])
  assert.equal(p.sun - sun, 2)
  assert.equal(boosters, 2)
})

test('Corrupt friendship, rewards, selection and free letter history are rejected on restore', () => {
  const p = through(25)
  for (let i = 0; i < 5; i++) day(p)
  const rejects: Array<(x: Bloom) => void> = [
    (x) => x.friends.visits.push(73),
    (x) => x.friends.letters.push(10),
    (x) => x.friends.active.push('missing'),
    (x) => x.friends.rewards.push(3, 3),
    (x) => x.friends.rewards.push(18),
    (x) => (x.friends.photo = true),
    (x) => (x.friends.landscape = 5),
    (x) => (x.friends.gallery = 'unknown'),
    (x) => (x.friends.freeDays = -1),
    (x) => (x.friends.lastFreeAttempt = x.attempts + 1),
    (x) => (x.friends.repeat!.coins = 500),
    (x) => (x.friends.repeat!.needs[0] = 'unknown'),
    (x) => delete x.friends.repeat,
  ]
  for (const change of rejects) {
    const altered = restore(p)
    change(altered)
    assert.throws(() => restore(altered), String(change))
  }
  assert.equal(displayFlower(through(2), base(0)), false)
  assert.equal(nextLandscape(through(2)), false)
})
