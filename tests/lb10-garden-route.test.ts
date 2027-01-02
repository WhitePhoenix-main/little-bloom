import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fountain, openBeds, placeFlower, validateBeds } from '../src/lb10/beds'
import { campaign, catalog, people, rules, sum, varieties } from '../src/lb10/catalog'
import { settle } from '../src/lb10/campaign'
import { act, advance, createRun, validateRun, type Action, type Run } from '../src/lb10/counter'
import { syncFriends } from '../src/lb10/friends'
import { grow, harvest, plant, plantingBlock, recipeFor, slotsOpen, unlockBase } from '../src/lb10/garden'
import { planFor } from '../src/lb10/plan'
import { fresh, restoreBloom } from '../src/lb10/profile'
import { acceptLetter, board, claimVisit, deliverLetter, visitFor } from '../src/lb10/requests'
import { serve } from './lb10-pace'

// Prioritise promised flowers, then parents needed by legendary varieties.
// The production game still decides which plants fit the available slots and sun.
const priority = [
  'daisy.yellow',
  'tulip.pink',
  'tulip.orange',
  'daisy.orange',
  'lavender.lilac',
  'daisy.lilac',
  'lily.sky',
  'daisy.peach',
  'tulip.raspberry',
  'iris.peach',
  'iris.sky',
  'lily.peach',
  'iris.raspberry',
  'lavender.sky',
  'daisy.raspberry',
  'tulip.peach',
  'lavender.peach',
  'lavender.raspberry',
  'daisy.legend',
  'tulip.legend',
  'lavender.legend',
  'daisy.coral',
  'chrysanthemum.white',
  'forgetmenot.sky',
  'camellia.peach',
  'peony.raspberry',
  'tulip.coral',
  'lily.coral',
  'iris.coral',
  'chrysanthemum.peach',
  'chrysanthemum.coral',
  'camellia.coral',
  'camellia.raspberry',
  'lily.legend',
  'camellia.legend',
  'iris.legend',
  'forgetmenot.coral',
  'forgetmenot.legend',
  'peony.coral',
  'peony.legend',
  'chrysanthemum.raspberry',
  'chrysanthemum.legend',
]
const candidates = [...new Set([...priority, ...varieties.map((v) => v.id)])]
const rank = (id: string) => catalog.get(id)!.rarityDraft

function nextOrders(r: Run) {
  function tap(action: Action) {
    advance(r, 0.5)
    const result = act(r, action)
    assert.ok(result.ok, r.plan.id + ' ' + action.type + ' ' + result.reason)
    advance(r, r.tray.left)
  }
  while (r.special === 'pending' || r.special === 'waiting') {
    const visit = r.special === 'waiting'
    const guest = r.guests.find((g) => g.special === visit)!
    const order = guest.orders[0],
      b = order.bouquet
    if (visit) tap({ type: 'reserve' })
    else
      for (const id of b.bySlot) {
        const bucket = r.buckets.find((t) => t.id === id)!
        if (!bucket.stock) advance(r, bucket.left)
        tap({ type: 'stem', id })
      }
    tap({ type: 'paper', id: b.paper })
    if (!r.tray.ribbon) tap({ type: 'ribbon', id: b.ribbon })
    if (b.charm && !r.tray.charm) tap({ type: 'charm', id: b.charm })
    tap({ type: 'give', guest: guest.id, order: order.id })
  }
}

function collect(decorate: boolean) {
  let p = fresh()
  const sources = { story: 0, album: 0, visits: 0, letters: 0, beds: 0, fountain: 0 }
  const costs = { mix: 0, transfer: 0, mutation: 0 }
  const planted = { gift: 0, mix: 0, transfer: 0, mutation: 0 }
  const chapters = [0, 0, 0]
  const completedAt: string[] = []
  const trace: Record<string, number | string>[] = []
  const totalIn = () => sum(Object.values(sources))
  const totalOut = () => sum(chapters)
  const audit = () => {
    assert.equal(p.sun, totalIn() - totalOut())
    assert.ok(p.sun >= 0)
  }
  function seed() {
    while (p.garden.pots.length < slotsOpen(p)) {
      const id = candidates.find((id) => !plantingBlock(p, recipeFor(p, id)))
      if (!id) break
      const r = recipeFor(p, id)
      assert.notEqual(r.type, 'base')
      assert.ok(r.parents.every((id) => p.garden.known.includes(id)))
      assert.ok(p.sun >= r.cost, id)
      const before = p.sun
      assert.equal(plant(p, id, undefined, r.parents), 'planted', id)
      assert.equal(p.sun, before - r.cost)
      assert.equal(plant(p, id), 'growing')
      assert.equal(p.sun, before - r.cost)
      const i = catalog.get(id)!.chapter - 1
      chapters[i] += r.cost
      if (r.type === 'base') throw Error('Base flower charged')
      planted[r.type]++
      if (r.type !== 'gift') costs[r.type] += r.cost
      audit()
    }
  }
  function arrange() {
    const top = p.garden.known
      .slice()
      .sort((a, b) => rank(b) - rank(a))
      .slice(0, openBeds(p) * rules.maxTypes)
    top.forEach((id, i) => {
      const bed = Math.floor(i / rules.maxTypes),
        slot = i % rules.maxTypes
      if (p.garden.beds[bed][slot] === id) return
      const change = placeFlower(p, bed, id, slot)
      assert.ok(change)
      sources.beds += change.sun
    })
  }
  function runShift(level: number, part: number) {
    const specialVisit = visitFor(p, level, part)
    if (specialVisit) assert.ok(specialVisit.available, level + ' missing ' + specialVisit.bouquet.main)
    const plan = planFor(p, level, part, { specialVisit })
    const r = createRun(plan, ++p.attempts)
    if (specialVisit) {
      nextOrders(r)
      const visit = claimVisit(p, r)
      assert.ok(visit)
      sources.visits += visit.sun
      assert.equal(claimVisit(p, r), undefined)
    }
    serve(r, 0.5)
    validateRun(r)
    const result = settle(p, r)
    assert.ok(result, plan.id)
    sources.story += result.sun
    assert.ok(grow(p.garden, r.attempt))
    assert.ok(!grow(p.garden, r.attempt))
    const previous = p.sun
    unlockBase(p)
    for (const pot of p.garden.pots.slice()) {
      if (pot.left) continue
      assert.equal(harvest(p, pot.serial), pot.id)
      assert.equal(harvest(p, pot.serial), undefined)
      assert.equal(plant(p, pot.id), 'known')
    }
    sources.album += p.sun - previous
    for (let i = 0; i < chapters.length; i++) {
      if (!completedAt[i] && varieties.every((v) => v.chapter > i + 1 || p.garden.known.includes(v.id)))
        completedAt[i] = plan.id + ' · ' + p.attempts
    }
    syncFriends(p)
    const event = { attempt: r.attempt, success: true, free: false, firstLevel: result.firstLevel }
    sources.fountain += fountain(p, event).sun
    assert.deepEqual(fountain(p, event), { energy: 0, sun: 0 })
    for (const card of board(p)) {
      if (card.kind !== 'story' || card.done || card.missing.length) continue
      assert.ok(acceptLetter(p, card.id))
      const reward = deliverLetter(p, card.id)
      assert.ok(reward)
      sources.letters += reward.sun
      assert.equal(deliverLetter(p, card.id), undefined)
    }
    if (decorate && result.firstLevel && campaign[level - 1].event) arrange()
    seed()
    audit()
    validateBeds(p)
    p = restoreBloom(JSON.parse(JSON.stringify(p)))
    if (result.firstLevel && campaign[level - 1].event)
      trace.push({
        level,
        known: p.garden.known.length,
        record: p.garden.record,
        beds: sources.beds,
        energy: sources.fountain,
        spent: totalOut(),
        left: p.sun,
        plots: p.garden.pots.map((pot) => pot.id).join(','),
      })
  }
  assert.equal(p.coins + p.sun, 0)
  for (const l of campaign) for (const [part] of l.shifts.entries()) runShift(l.level, part)
  const atFinish = p.garden.known.length
  while (p.garden.known.length < varieties.length) {
    assert.ok(p.garden.pots.length, 'Stalled after ' + atFinish + ' varieties')
    assert.ok(p.attempts < 200, 'Unexpected number of retries')
    runShift(1, 0)
  }
  if (process.env.LB_GARDEN_TRACE) {
    console.table(trace)
    console.log({
      decorate,
      completedAt,
      attempts: p.attempts,
      earned: totalIn(),
      sources,
      remainder: p.garden.energy,
    })
  }
  assert.equal(p.garden.known.length, 117)
  assert.equal(p.garden.pots.length, 0)
  assert.deepEqual(chapters, [20, 66, 77])
  assert.deepEqual(costs, { mix: 18, transfer: 91, mutation: 54 })
  assert.deepEqual(planted, { gift: 1, mix: 7, transfer: 91, mutation: 9 })
  assert.equal(p.friends.visits.length, people.visits.length)
  assert.equal(p.friends.letters.length, people.letters.length)
  assert.equal(sources.story, 130)
  assert.equal(sources.album, 33)
  assert.equal(sources.visits, 12)
  assert.equal(sources.letters, 18)
  assert.equal(totalOut(), 163)
  audit()
  return { p, atFinish, sources, earned: totalIn() }
}

test('F · complete the collection using only the 193 one-time suns, real growth and household orders', () => {
  const { p, earned } = collect(false)
  assert.equal(earned, 193)
  assert.equal(p.sun, 30)
})

test('F · a garden route completes all 117 varieties by the festival, without retries or spending outside growth', () => {
  const { p, atFinish, sources, earned } = collect(true)
  assert.equal(atFinish, 117)
  assert.equal(p.attempts, 144)
  assert.equal(sources.beds, 6)
  assert.ok(earned >= 206 && earned <= 220)
})
