import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  base,
  campaign,
  cap,
  catalog,
  flower,
  garden,
  hue,
  kind,
  opens,
  rules,
  varieties,
} from '../src/lb10/catalog'
import { through } from '../src/lb10/fixtures'
import { crossed, harvest, plant, recipeFor, type Grower } from '../src/lb10/garden'
import { encodeBloom } from '../src/journal'
import { importProfile } from '../src/lb10/storage'
import { type Bloom } from '../src/lb10/profile'
import { planFor } from '../src/lb10/plan'
import { finishShift, startShift } from '../src/lb10/session'
import { serve } from './lb10-pace'

// Independent of the single pair shown in the editor: start with story
// sources, then permit all mixes in either order, transfers and mutations.
// This describes eventual access, not what fits in the pots or wallet today.
function reachable(p: Grower) {
  const result = new Set(p.garden.known)
  if (p.cleared >= rules.gardenAfter) result.add('daisy.yellow')
  if (p.cleared < rules.breedingAfter) return result
  const mix: Record<string, string[]> = garden.mix
  for (;;) {
    const start = result.size
    const shades = new Set([...result].map(hue))
    for (const { id, source } of varieties) {
      if (result.has(id) || opens(id) > cap(p.cleared) || source === 'base' || source === 'gift') continue
      const has = (color: string) => result.has(flower(id) + '.' + color)
      if (source === 'mutation') {
        const pair = garden.mutationParentsDraft[Math.floor(kind(id) / rules.maxTypes)]
        if (pair.every(has)) result.add(id)
      } else if (
        shades.has(hue(id)) ||
        (mix[hue(id)]?.every((color) => shades.has(color)) && mix[hue(id)].some(has))
      )
        result.add(id)
    }
    if (result.size === start) return result
  }
}

function inspect(p: Grower) {
  const expected = reachable(p)
  const open = new Map<string, boolean>()
  const trail = new Set<string>()
  const solve = (id: string): boolean => {
    assert(catalog.has(id))
    if (p.garden.known.includes(id)) return true
    if (open.has(id)) return open.get(id)!
    assert(!trail.has(id), 'Recipe cycle ' + [...trail, id].join(' → '))
    const r = recipeFor(p, id)
    if (r.after > p.cleared || r.type === 'base') return false
    if (r.type === 'transfer') {
      assert.equal(r.parents[0], base(kind(id)))
      assert.notEqual(kind(r.parents[1]), kind(id))
      assert.equal(hue(r.parents[1]), hue(id))
    } else if (r.type === 'mix' || r.type === 'mutation') {
      assert.equal(r.parents.length, 2)
      assert.equal(crossed(r.parents[0], r.parents[1]), id)
    }
    trail.add(id)
    const available = r.parents.map(solve).every(Boolean)
    trail.delete(id)
    open.set(id, available)
    return available
  }
  for (const id of catalog.keys()) assert.equal(solve(id), expected.has(id), id + ' after ' + p.cleared)
  return expected.size
}
function replay(p: Bloom) {
  assert(startShift(p, planFor(p, 1, 0)))
  serve(p.run!, 0.5)
  assert(finishShift(p))
  delete p.payout
}
function collect(p: Bloom, id: string) {
  const pot = p.garden.pots.find((x) => x.id === id)!
  assert(pot)
  for (let i = pot.left; i > 0; i--) replay(p)
  assert.equal(harvest(p, pot.serial), id)
  assert.equal(harvest(p, pot.serial), undefined)
}

test('B · all offered parent chains agree with possible mixes across every story boundary, without cycles', (t) => {
  const counts = Array.from({ length: campaign.length + 1 }, (_, k) => inspect(through(k)))
  const changes = counts.flatMap((n, i) => (i === 0 || n !== counts[i - 1] ? [i + '→' + n] : []))
  assert.deepEqual([counts[24], counts[49], counts[75]], [21, 69, 117])
  assert(!reachable(through(26)).has('daisy.sky'), 'Blue still needs the forget-me-not')
  t.diagnostic('Accessible varieties after completed level: ' + changes.join(', '))
})

test('B · the peach recipe at 26 leads to the free pink lesson, even without the peony', () => {
  let p = through(26)
  for (const id of ['daisy.yellow', 'daisy.red', 'daisy.orange']) {
    assert.equal(plant(p, id), 'planted')
    collect(p, id)
  }
  const peach = 'daisy.peach'
  const before = p.sun
  assert.equal(recipeFor(p, 'peony.pink').after, 50)
  const pair = recipeFor(p, peach).parents
  assert.equal(pair[0], 'daisy.orange')
  const pink = pair[1]
  const r = recipeFor(p, pink)
  assert.equal(hue(pink), 'pink')
  assert.deepEqual([r.type, r.cost, r.duration], ['mix', 0, 2])
  assert(r.parents.every((id) => p.garden.known.includes(id)))
  assert.equal(plant(p, pink, undefined, r.parents), 'planted')
  assert.equal(p.sun, before)
  p = importProfile(encodeBloom(p))
  inspect(p)
  collect(p, pink)
  const discovered = recipeFor(p, peach)
  assert.deepEqual(discovered.parents, pair)
  assert.deepEqual([discovered.cost, discovered.duration], [3, 3])
  const cost = p.sun
  assert.equal(plant(p, peach, undefined, pair), 'planted')
  assert.equal(p.sun, cost - 3)
  collect(p, peach)
  assert.equal(p.cleared, 26)
  assert(!p.garden.known.includes('peony.pink'))
  assert.equal(importProfile(encodeBloom(p)).garden.known.includes(peach), true)
})

test('B · follow the actual pink pot across reload and keep its cost and remaining growth when peonies open', () => {
  const p = through(49)
  const id = 'daisy.pink'
  const peach = 'daisy.peach'
  for (const [part] of campaign[49].shifts.slice(0, -1).entries()) {
    assert(startShift(p, planFor(p, 50, part)))
    serve(p.run!, 0.5)
    assert(finishShift(p))
    delete p.payout
  }
  const sun = p.sun
  assert.equal(plant(p, id), 'planted')
  assert.equal(plant(p, 'tulip.pink'), 'pigment')
  assert.equal(p.sun, sun)
  const saved = importProfile(encodeBloom(p))
  assert.equal(recipeFor(saved, peach).parents[1], id)
  inspect(saved)
  assert(startShift(saved, planFor(saved, 50, campaign[49].shifts.length - 1)))
  serve(saved.run!, 0.5)
  assert(finishShift(saved))
  const reopened = importProfile(encodeBloom(saved))
  assert.equal(reopened.cleared, 50)
  const pot = reopened.garden.pots[0]
  assert.deepEqual([pot.id, pot.discovery, pot.duration, pot.left], [id, true, 2, 1])
  assert.equal(recipeFor(reopened, peach).parents[1], 'peony.pink')
  assert.equal(plant(reopened, id), 'growing')
  inspect(reopened)
  collect(reopened, id)
  const transfer = recipeFor(reopened, 'tulip.pink')
  assert.deepEqual([transfer.type, transfer.cost, transfer.duration], ['transfer', 1, 1])
  assert.equal(recipeFor(reopened, peach).parents[0], id)
  assert.equal(recipeFor(reopened, 'tulip.peach').parents[1], 'peony.pink')
})
