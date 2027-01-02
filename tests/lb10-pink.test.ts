import assert from 'node:assert/strict'
import { test } from 'node:test'
import { campaign, catalog, garden } from '../src/lb10/catalog'
import { through } from '../src/lb10/fixtures'
import {
  harvest,
  pinkLessonAvailable,
  plant,
  plantingBlock,
  recipeFor,
  slotsOpen,
  type Recipe,
} from '../src/lb10/garden'
import { initialPairMode, pairIdeas, pairRecipe, parentDefaults } from '../src/lb10/horticulture'
import { planFor } from '../src/lb10/plan'
import { finishShift, startShift } from '../src/lb10/session'
import { type Bloom } from '../src/lb10/profile'
import { importProfile } from '../src/lb10/storage'
import { encodeBloom } from '../src/journal'
import { serve } from './lb10-pace'

function shift(p: Bloom, level = 1, part = 0) {
  assert(startShift(p, planFor(p, level, part)))
  serve(p.run!, 0.5)
  assert(finishShift(p))
  delete p.payout
}

function collect(p: Bloom) {
  for (const pot of p.garden.pots) if (!pot.left) assert.equal(harvest(p, pot.serial), pot.id)
}

test('F · only the first non-story pink is free across four pots, a saved preview and a reverse harvest', () => {
  let p = through(50)
  assert.equal(slotsOpen(p), 4)
  assert.equal(initialPairMode(p), 'copy')
  assert.deepEqual(parentDefaults(p, 'copy'), ['daisy.white', 'peony.pink'])
  const late = pairRecipe(p, ['daisy.white', 'tulip.red'], 'mix')!
  assert.deepEqual(
    [late.type, late.parents, late.cost, late.duration],
    ['transfer', ['daisy.white', 'peony.pink'], 0, 1],
  )
  const ideas = pairIdeas(p, 'copy').filter((x) => !x.recipe.cost)
  assert(ideas.length >= 5)
  p.sun = 0
  assert.equal(plant(p, late.id, 0, ['daisy.white', 'tulip.red']), 'parent')
  assert(pinkLessonAvailable(p))
  const free = pairRecipe(p, ['tulip.red', 'peony.pink'], 'copy')!
  assert.equal(plant(p, free.id, 3, free.parents), 'planted')
  p = importProfile(encodeBloom(p))
  assert.equal(p.sun, 0)
  assert(!pinkLessonAvailable(p))
  assert.equal(plant(p, late.id, 0, late.parents), 'sun')
  assert.equal(p.garden.pots.length, 1)
  assert.equal(p.garden.pots[0].discovery, false)
  assert.equal(p.garden.pots[0].duration, 1)
  p.sun = 3
  const rest = ideas.filter((x) => x.recipe.id !== free.id)
  for (const [slot, { recipe }] of rest.slice(0, 3).entries()) {
    assert.equal(recipe.cost, 0)
    assert.equal(recipeFor(p, recipe.id).cost, garden.transfer[0])
    assert.equal(plant(p, recipe.id, slot, recipe.parents), 'planted')
    assert.equal(p.sun, 2 - slot)
  }
  assert.equal(p.garden.pots.length, 4)
  shift(p)
  for (const pot of [...p.garden.pots].reverse()) {
    p = importProfile(encodeBloom(p))
    assert(!pinkLessonAvailable(p))
    assert.equal(harvest(p, pot.serial), pot.id)
    assert.equal(recipeFor(p, rest[3].recipe.id).cost, 1)
  }
  assert(!pinkLessonAvailable(importProfile(encodeBloom(p))))
})

test('F · a paid first cross keeps the pink lesson, including an alternate species and a manual donor', () => {
  const p = through(26)
  p.sun = 3
  assert.equal(initialPairMode(p), 'mix')
  const other = pairRecipe(p, ['daisy.white', 'lavender.violet'], 'mix')!
  assert.equal(other.id, 'daisy.lilac')
  assert.equal(other.cost, 3)
  assert.equal(plant(p, other.id, 0, other.parents), 'planted')
  assert.equal(p.sun, 0)
  const pink = pairRecipe(p, ['lily.white', 'tulip.red'], 'mix')!
  assert.deepEqual([pink.id, pink.cost, pink.duration], ['lily.pink', 0, 2])
  assert.equal(plant(p, pink.id, 0, pink.parents), 'occupied')
  assert(pinkLessonAvailable(p))
  assert.equal(plant(p, pink.id, 1, pink.parents), 'planted')
  assert(!pinkLessonAvailable(p))
  assert.equal(plant(p, 'daisy.pink'), 'pigment')
  assert.equal(p.sun, 0)
  shift(p)
  shift(p)
  collect(p)
  assert.equal(recipeFor(p, 'daisy.pink').cost, 1)
})

for (const timing of ['early harvest', 'growing at 50', 'late transfer'] as const) {
  test('F · 117 varieties cost 163 sunshine with ' + timing, () => {
    let p = through(49)
    // A fixed test budget. Count actual planting debits separately from story
    // and album deposits, using real victories for both growth and story unlocks.
    p.sun = 163
    const charges = { gift: 0, lesson: 0, mix: 0, transfer: 0, mutation: 0 }
    let spent = 0
    function seed(r: Recipe) {
      const before = p.sun
      assert.equal(plant(p, r.id, undefined, r.parents), 'planted', r.id)
      assert.equal(before - p.sun, r.cost)
      spent += before - p.sun
      assert(spent <= 163)
      if (r.type === 'base') throw Error('Story variety in a pot')
      if (r.type === 'gift') {
        assert.equal(r.cost, 0)
        charges.gift++
      } else if (r.cost === 0) {
        assert.equal(r.id, 'tulip.pink')
        assert.equal(r.type, timing === 'late transfer' ? 'transfer' : 'mix')
        charges.lesson++
      } else {
        assert.equal(r.cost, { mix: 3, transfer: 1, mutation: 6 }[r.type])
        charges[r.type]++
      }
    }
    const last = campaign[49].shifts.length - 1
    for (let i = 0; i < last; i++) {
      if (!i && timing === 'early harvest') seed(recipeFor(p, 'tulip.pink'))
      shift(p, 50, i)
      collect(p)
    }
    assert.equal(p.garden.known.includes('tulip.pink'), timing === 'early harvest')
    assert(!p.garden.known.includes('peony.pink'))
    if (timing === 'growing at 50') seed(recipeFor(p, 'tulip.pink'))
    shift(p, 50, last)
    p = importProfile(encodeBloom(p))
    assert(p.garden.known.includes('peony.pink'))
    if (timing === 'late transfer') {
      assert(!p.garden.serial)
      seed(recipeFor(p, 'tulip.pink'))
    } else if (timing === 'growing at 50') {
      assert.equal(p.garden.pots[0].left, 1)
      assert.equal(p.garden.pots[0].discovery, true)
    }
    seed(recipeFor(p, 'daisy.pink'))
    assert.equal(charges.transfer, 1)
    assert.equal(charges.lesson, 1)
    for (let level = 51; level <= 55; level++)
      for (const [part] of campaign[level - 1].shifts.entries()) {
        shift(p, level, part)
        collect(p)
      }
    while (p.garden.known.length < catalog.size) {
      for (const id of catalog.keys()) {
        if (p.garden.pots.length === slotsOpen(p)) break
        const recipe = recipeFor(p, id)
        if (!plantingBlock(p, recipe)) seed(recipe)
      }
      assert(p.garden.pots.length > 0, 'No route to the rest of the album')
      shift(p)
      collect(p)
    }
    assert.equal(importProfile(encodeBloom(p)).garden.known.length, 117)
    assert.equal(p.garden.serial, 108)
    assert.deepEqual(charges, { gift: 1, lesson: 1, mix: 6, transfer: 91, mutation: 9 })
    assert.equal(spent, 163)
  })
}
