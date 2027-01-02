import { registerHooks } from 'node:module'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { UI } from '../src/lb10/ui'
import { installStudio } from '../src/lb10/studio'
import { studioFixture, through, completeAlbum } from '../src/lb10/fixtures'
import { actionKey, draftRequests, pickColor, summerMorning, validBouquet } from '../src/lb10/bouquet'
import { plant, plantingBlock, recipeFor, setWorking, slotsOpen } from '../src/lb10/garden'
import { type Bloom, restoreBloom } from '../src/lb10/profile'
import { openBloom, importProfile } from '../src/lb10/storage'
import { encodeBloom } from '../src/journal'
import { catalog, config, kind, tier } from '../src/lb10/catalog'
import { freePlan, matchingRecipes } from '../src/lb10/free'
import { setStock, stockProposal, buyPavilion } from '../src/lb10/pavilion'
import { startShift, finishShift } from '../src/lb10/session'
import { planFor } from '../src/lb10/plan'
import { serve } from './lb10-pace'

// Keep the actual action handlers, navigation stack, validators and dual-slot
// journal. No DOM, paint, input timing or visibility claims in these tests.
async function editor(p: Bloom) {
  const hooks = registerHooks({
    load(url, context, next) {
      return url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context)
    },
  })
  const { installGreenhouse } = await import('../src/lb10/greenhouse').finally(() => hooks.deregister())
  const db = new Map<string, string>()
  const store = {
    getItem: (k: string) => db.get(k) ?? null,
    setItem: (k: string, v: string) => {
      db.set(k, v)
    },
  }
  const notes: string[] = []
  const control = () => ({
    title: '',
    label: '',
    setAttribute(key: string, value: string) {
      assert.equal(key, 'aria-label')
      this.label = value
    },
  })
  const previewCanvas = control()
  const price = control()
  const saveButton = { disabled: true }
  const controls = new Map<string, object>([
    ['#preview', previewCanvas],
    ['[data-act="pricing"]', price],
    ['.save', saveButton],
  ])
  const ui: UI = Object.assign(Object.create(UI.prototype), {
    views: {},
    actions: {},
    p,
    journal: openBloom(store).journal,
    stack: [],
    root: { lastElementChild: { querySelector: (key: string) => controls.get(key) ?? null } },
    notice: {},
    play: () => {},
    remember: () => {},
    draw: () => {},
    notify: (msg: string) => notes.push(msg),
  })
  Object.defineProperty(ui, 'locked', { value: false })
  const checkpoint = () => {
    const saved = openBloom(store)
    assert.equal(saved.journal.status, 'ok')
    assert(saved.journal.savedAt > 0)
    return saved.profile
  }
  installStudio(ui)
  installGreenhouse(ui)
  ui.open('display')
  assert(ui.save())
  const hit = (name: string, id = '') => ui.act(name, id)
  const rename = (value: string) => {
    ui.views.editor.input!({ value } as HTMLInputElement)
    assert.equal(previewCanvas.label, value)
    assert.equal(price.label, price.title)
    assert.ok(price.title.endsWith(' · ' + value))
    assert.equal(saveButton.disabled, !value.trim() || !ui.p.display.draft!.value.stems.length)
  }
  const backToEditor = () => {
    for (let i = ui.stack.length; i > 0 && ui.top.page !== 'editor'; i--) ui.back()
    assert.equal(ui.top.page, 'editor')
  }
  const ask = (id: string) => {
    const stem = ui.p.display.draft!.value.stems.find((s) => kind(s.id) === kind(id))
    hit('flowers', stem?.id)
    if (!stem) hit('species', String(kind(id)))
    hit('color', id)
    assert.equal(ui.top.page, 'recipe')
    hit('to-house', id)
    assert.equal(ui.top.page, 'greenhouse')
  }
  const returnButton = (id: string) => {
    const pot = ui.p.garden.pots.find((x) => x.id === id)!
    assert.equal(pot.left, 0)
    hit('pot', String(pot.slot))
    hit('harvest', String(pot.serial))
    assert.equal(ui.top.page, 'crop')
    return ui.view.html(ui.top).match(/data-act="return-draft" data-id="([^"]*)"/)?.[1]
  }
  const preview = (id: string) => {
    assert.equal(returnButton(id), id)
    hit('return-draft', id)
    assert.deepEqual([ui.top.page, ui.top.id, ui.top.pick], ['colors', 'editor:' + kind(id), id])
    const footer = ui.view.html(ui.top).split('<footer>')[1]
    const slot = ui.p.display.draft!.value.stems.find((s) => kind(s.id) === kind(id))!
    const sample = footer.split('data-bloom="' + id + '"')[1]
    assert(sample && sample.split('</span>')[0].endsWith('×' + slot.count))
    assert(!footer.includes('data-bloom="' + slot.id + '"'))
  }
  const keep = () => {
    hit('leave-editor')
    hit('keep')
    assert.equal(ui.top.page, 'display')
  }
  return { ui, notes, hit, checkpoint, rename, backToEditor, ask, returnButton, preview, keep }
}

function victories(p: Bloom, count: number) {
  for (let number = 1; number <= count; number++) {
    assert(startShift(p, planFor(p, number, 0)))
    serve(p.run!, 0.5)
    assert(finishShift(p))
    assert.equal(finishShift(p), undefined)
    delete p.payout
  }
}
const coral = 'daisy.coral'
const white = 'tulip.white'
const raspberry = 'daisy.raspberry'

test('B · another unchanged colour keeps the pending harvest, the saved original and both daisies', async () => {
  const p = studioFixture()
  const { ui, hit, rename, ask, backToEditor, keep, checkpoint } = await editor(p)
  hit('resume-editor')
  hit('commit')
  const original = structuredClone(p.display.entries[0])
  hit('edit', original.bouquet.id)
  rename('После дождя')
  hit('shape', 'crown')
  ask(coral)
  hit('plant', coral)
  backToEditor()
  const before = checkpoint().display.draft!
  hit('flowers', 'tulip.red')
  hit('choose', 'tulip.red')
  assert.deepEqual(checkpoint().display.draft!.value, before.value)
  assert.deepEqual(draftRequests(checkpoint().display.draft), [coral])
  keep()
  const restored = checkpoint()
  victories(restored, 5)
  const next = await editor(restored)
  next.hit('greenhouse')
  next.preview(coral)
  assert.deepEqual(next.checkpoint().display.entries, [original])
  next.hit('choose', coral)
  assert.deepEqual(next.checkpoint().display.entries, [original])
  assert.deepEqual(draftRequests(restored.display.draft), [])
  next.hit('commit')
  const saved = next.checkpoint().display.entries[0].bouquet
  assert.equal(saved.id, original.bouquet.id)
  assert.deepEqual([saved.name, saved.shape, saved.main], ['После дождя', 'crown', before.value.main])
  assert.deepEqual(saved.stems[0], { id: coral, count: 2 })
  assert.equal(ui.top.page, 'display')
})

test('B · four occupied pots, cancelled planting and reopening the same crop never erase earlier requests', async () => {
  const p = studioFixture()
  const { ui, hit, ask, backToEditor, keep, checkpoint, preview, returnButton } = await editor(p)
  for (const id of ['tulip.pink', 'tulip.violet', 'tulip.yellow']) assert.equal(plant(p, id), 'planted')
  hit('resume-editor')
  ask(coral)
  hit('plant', coral)
  const sun = p.sun
  assert.equal(p.garden.pots.length, slotsOpen(p))
  backToEditor()
  ask(coral)
  assert.equal(ui.top.id, '')
  assert.equal(ui.top.pick, String(p.garden.pots.find((x) => x.id === coral)!.slot))
  backToEditor()
  ask(white)
  assert.equal(plantingBlock(p, recipeFor(p, white)), 'full')
  assert.equal(plant(p, white), 'full')
  assert.equal(p.sun, sun)
  backToEditor()
  keep()
  assert.deepEqual(draftRequests(checkpoint().display.draft), [white, coral])
  victories(p, 5)
  hit('greenhouse')
  assert.equal(returnButton('tulip.pink'), undefined)
  ui.back()
  preview(coral)
  ui.back()
  assert.deepEqual(checkpoint().display.draft!.value, summerMorning())
  assert.equal(p.display.entries.length, 0)
  ask(white)
  hit('plant', white)
  backToEditor()
  keep()
  victories(p, 1)
  hit('greenhouse')
  preview(white)
  hit('choose', white)
  assert.deepEqual(checkpoint().display.draft!.value.stems[1], { id: white, count: 2 })
})

test('B · independent return actions for two colours of one species and another species in either harvest order', async () => {
  for (const order of [
    [coral, white, raspberry],
    [raspberry, white, coral],
  ]) {
    const initial = studioFixture()
    const first = await editor(initial)
    first.hit('resume-editor')
    for (const id of [coral, white, raspberry]) {
      first.ask(id)
      first.hit('plant', id)
      first.backToEditor()
    }
    first.hit('minus', 'daisy.white')
    first.hit('plus', 'lavender.violet')
    first.keep()
    const restored = first.checkpoint()
    assert.deepEqual(draftRequests(restored.display.draft), [raspberry, white, coral])
    victories(restored, 5)
    const { hit, preview, keep, checkpoint } = await editor(restored)
    for (const [index, id] of order.entries()) {
      const before = checkpoint().display.draft!.value
      hit('greenhouse')
      preview(id)
      assert.deepEqual(checkpoint().display.draft!.value, before)
      hit('choose', id)
      const changed = checkpoint().display.draft!
      assert.deepEqual(new Set(draftRequests(changed)), new Set(order.slice(index + 1)))
      assert.equal(changed.value.stems.find((s) => s.id === id)?.count, id === white ? 2 : 1)
      keep()
    }
    const final = checkpoint().display.draft!
    assert.deepEqual(
      final.value.bySlot.slice().sort(),
      [white, white, order[2], 'lavender.violet', 'lavender.violet'].sort(),
    )
    assert.equal(final.pending, undefined)
    assert.equal(final.waiting, undefined)
  }
})

test('B · old single request imports intact, orphan lists, unknown varieties and all duplicate forms fail validation', () => {
  const p = studioFixture()
  const draft = p.display.draft!
  draft.pending = coral
  draft.target = 'daisy.white'
  assert.deepEqual(draftRequests(importProfile(encodeBloom(p)).display.draft), [coral])
  draft.waiting = [white, raspberry]
  assert.deepEqual(draftRequests(importProfile(encodeBloom(p)).display.draft), [coral, white, raspberry])
  for (const ids of [[coral], [white, white], ['unknown.white'], [null], 'tulip.white']) {
    const bad = structuredClone(p)
    Object.assign(bad.display.draft!, { waiting: ids })
    assert.throws(() => restoreBloom(bad), /Invalid draft/)
  }
  delete draft.pending
  assert.throws(() => restoreBloom(p), /Invalid draft/)
})

test('B · crossing a parent from within a locked recipe returns to the original request and selection', async () => {
  const p = through(26)
  p.display.draft = { from: 'display', value: summerMorning(), selected: 0 }
  const { hit, checkpoint, ui } = await editor(p)
  hit('resume-editor')
  hit('flowers', 'daisy.white')
  const original = { ...ui.top }
  const target = 'daisy.peach'
  hit('color', target)
  const pink = recipeFor(p, target).parents[1]
  assert.equal(recipeFor(p, pink).type, 'mix')
  hit('parent', pink)
  assert.equal(ui.top.id, pink)
  hit('to-house', pink)
  assert.equal(ui.top.id, pink)
  assert.deepEqual(draftRequests(checkpoint().display.draft), [target])
  hit('plant', pink)
  ui.back()
  assert.equal(ui.top.id, pink)
  ui.back()
  assert.equal(ui.top.id, target)
  ui.back()
  assert.deepEqual(ui.top, original)
  assert.deepEqual(checkpoint().display.draft!.value, summerMorning())
})

test('A · equal names, different tickets, per-ID sales, conflicting edit, cancel and later rename through a journal', async (t) => {
  const p = studioFixture()
  assert(buyPavilion(p, 'display'))
  const { ui, hit, rename, keep, checkpoint } = await editor(p)
  hit('resume-editor')
  hit('commit')
  p.display.draft = { from: 'display', selected: 0, value: { ...summerMorning(), charm: 'heart' } }
  hit('resume-editor')
  hit('commit')
  const [one, two] = p.display.entries.map((e) => e.bouquet.id)
  assert.notEqual(one, two)
  assert.equal(p.display.entries[0].bouquet.name, p.display.entries[1].bouquet.name)
  hit('feature', two)
  hit('edit', one)
  hit('shape', 'crown')
  hit('trim', 'charm.heart')
  assert.equal(actionKey(p.display.draft!.value), actionKey(p.display.entries[1].bouquet))
  hit('commit')
  assert.equal(ui.top.page, 'editor')
  assert.equal(checkpoint().display.entries[0].bouquet.charm, null)
  hit('leave-editor')
  hit('cancel-draft')
  assert.equal(checkpoint().display.draft, undefined)
  hit('edit', one)
  rename('Те же цветы')
  keep()
  const restored = checkpoint()
  assert.equal(restored.display.featured, two)
  assert(startShift(restored, freePlan(restored, 'own', 2, 'flora')))
  const run = restored.run!
  serve(run, 0.5)
  const paid = run.receipts.filter((r) => r.signature)
  assert.deepEqual(new Set(paid.map((r) => r.signature)), new Set([one, two]))
  assert.equal(finishShift(restored)?.signatures, paid.length)
  const sale = importProfile(encodeBloom(restored))
  assert.equal(finishShift(sale), undefined)
  delete sale.payout
  const next = await editor(sale)
  next.hit('resume-editor')
  next.hit('commit')
  const copy = next.checkpoint()
  for (const { bouquet: b, sales, revenue } of copy.display.entries) {
    const receipts = paid.filter((r) => r.signature === b.id)
    assert.equal(sales, receipts.length)
    assert.equal(
      revenue,
      receipts.reduce((sum, r) => sum + r.paid, 0),
    )
    assert.equal(b.name, b.id === one ? 'Те же цветы' : summerMorning().name)
    t.diagnostic([b.id, sales + ' sales', revenue + ' coins'].join(' · '))
  }
  assert.equal(copy.display.featured, two)
  assert(setWorking(copy, 'daisy.pink'))
  assert.equal(matchingRecipes(copy).length, 0)
  const change = stockProposal(copy, copy.display.entries[1].bouquet)
  assert.deepEqual(change.missing, ['daisy.white'])
  assert(setStock(copy, change.ids))
  assert.equal(matchingRecipes(copy).length, 2)
  assert.deepEqual(copy.display.entries, sale.display.entries)
})

test('A · locked materials stay out of new designs, an earned rank unlocks real controls on the retained draft', async () => {
  for (const [key, rank] of [
    ['paper.signature', 5],
    ['charm.emblem', 10],
  ] as const) {
    const p = studioFixture()
    p.reputation = config.balance.reputation[rank - 1] - 1
    assert.equal(tier(p.reputation), rank - 1)
    const { hit, keep, checkpoint } = await editor(p)
    hit('resume-editor')
    const original = checkpoint().display.draft!.value
    hit('trim', key)
    assert.deepEqual(p.display.draft!.value, original)
    const [group, item] = key.split('.')
    const invalid = structuredClone(p)
    Object.assign(invalid.display.draft!.value, { [group]: item })
    assert.throws(() => restoreBloom(invalid), /Invalid draft/)
    keep()
    assert(startShift(p, freePlan(p, 'own', 0, 'flora')))
    serve(p.run!, 0.5, tier(p.reputation))
    assert(finishShift(p)?.success)
    assert.equal(tier(p.reputation), rank)
    delete p.payout
    const saved = importProfile(encodeBloom(p))
    const after = await editor(saved)
    after.hit('resume-editor')
    after.hit('trim', key)
    const changed = { ...original, [group]: item }
    assert.deepEqual(after.checkpoint().display.draft!.value, changed)
    after.hit('commit')
    assert.equal(matchingRecipes(after.checkpoint()).length, 1)
    saved.display.draft = { from: 'finale', value: original, selected: 0 }
    after.hit('resume-editor')
    after.hit('trim', key)
    assert.deepEqual(saved.display.draft.value, original)
  }
})

test('A/B · all 117 varieties can be chosen at 5/5, new species always need a replacement and no selection changes stock', () => {
  const p = completeAlbum()
  const before = structuredClone(p)
  for (const id of catalog.keys()) {
    const b = summerMorning()
    const original = structuredClone(b)
    const present = original.stems.find((s) => kind(s.id) === kind(id))
    if (present) assert.equal(pickColor(b, id, p.garden.known), 'changed')
    else {
      assert.equal(pickColor(b, id, p.garden.known), 'replace')
      assert.deepEqual(b, original)
      assert.equal(pickColor(b, id, p.garden.known, b.main), 'changed')
      assert.equal(b.main, id)
    }
    assert.equal(b.bySlot.length, 5)
    assert.equal(b.bySlot.filter((x) => x === id).length, present?.count ?? 1)
    assert(validBouquet(b, p.garden.known))
  }
  assert.deepEqual(p, before)
})

test('B · failed planting keeps the recipe and a new pigment available on a different species switches to transfer', async () => {
  const p = studioFixture()
  const { ui, hit, ask, keep, checkpoint, returnButton, backToEditor, preview } = await editor(p)
  hit('resume-editor')
  ask(coral)
  const blocked = checkpoint()
  blocked.sun = 0
  const unchanged = structuredClone(blocked)
  assert.equal(plant(blocked, coral), 'sun')
  assert.deepEqual(blocked, unchanged)
  assert.deepEqual(draftRequests(importProfile(encodeBloom(blocked)).display.draft), [coral])
  backToEditor()
  keep()
  const other = 'tulip.coral'
  assert.equal(plant(p, other), 'planted')
  victories(p, 5)
  hit('greenhouse')
  assert.equal(returnButton(other), undefined)
  ui.back()
  ui.back()
  hit('resume-editor')
  ask(coral)
  const current = recipeFor(p, coral)
  assert.deepEqual(
    [current.type, current.cost, current.duration, current.parents],
    ['transfer', 1, 1, ['daisy.white', other]],
  )
  const before = p.sun
  hit('plant', coral)
  assert.equal(checkpoint().sun, before - 1)
  backToEditor()
  keep()
  victories(p, 1)
  hit('greenhouse')
  preview(coral)
  assert.deepEqual(checkpoint().display.draft!.value, summerMorning())
  hit('choose', coral)
  assert.deepEqual(checkpoint().display.draft!.value.stems[0], { id: coral, count: 2 })
})

test('A · erasing the accent and then every stem produces a restorable but unsaleable draft', async () => {
  const p = studioFixture()
  const { ui, notes, hit, checkpoint, keep } = await editor(p)
  hit('resume-editor')
  hit('commit')
  const original = structuredClone(p.display.entries[0])
  hit('edit', original.bouquet.id)
  hit('minus', 'lavender.violet')
  let draft = checkpoint().display.draft!.value
  assert.equal(draft.main, 'daisy.white')
  assert.equal(draft.bySlot[0], draft.main)
  hit('minus', 'daisy.white')
  hit('minus', 'daisy.white')
  draft = checkpoint().display.draft!.value
  assert.deepEqual([draft.shape, draft.main], ['classic', 'tulip.red'])
  assert(notes.length >= 2)
  hit('minus', 'tulip.red')
  hit('minus', 'tulip.red')
  assert.match(ui.view.html(ui.top), /data-act="commit"[^>]*disabled/)
  keep()
  const restored = checkpoint()
  const empty = restored.display.draft!.value
  assert.deepEqual([empty.stems, empty.bySlot, empty.main], [[], [], ''])
  assert(!validBouquet(empty, restored.garden.known))
  const after = await editor(restored)
  after.hit('resume-editor')
  assert.match(after.ui.view.html(after.ui.top), /data-act="commit"[^>]*disabled/)
  after.hit('leave-editor')
  after.hit('cancel-draft')
  assert.deepEqual(after.checkpoint().display.entries, [original])
  assert.equal(after.checkpoint().display.draft, undefined)
})

test('A · imports can keep a previously saved material through a rename without offering it before the required rank', async () => {
  const p = studioFixture()
  p.reputation = config.balance.reputation[4] - 1
  const { hit, checkpoint } = await editor(p)
  hit('resume-editor')
  hit('commit')
  const imported = checkpoint()
  // An earlier showcase entry is retained as-is, even when today's rank
  // would not yet allow its material in a new draft.
  imported.display.entries[0].bouquet.paper = 'signature'
  const legacy = importProfile(encodeBloom(imported))
  const id = legacy.display.featured
  assert.equal(matchingRecipes(legacy).length, 0)
  const edit = await editor(legacy)
  edit.hit('edit', id)
  edit.rename('Архив')
  const renamed = edit.checkpoint()
  const next = await editor(renamed)
  next.hit('resume-editor')
  next.hit('commit')
  const old = next.checkpoint()
  assert.equal(old.display.entries[0].bouquet.name, 'Архив')
  assert.equal(old.display.entries[0].bouquet.paper, 'signature')
  assert.equal(matchingRecipes(old).length, 0)
  const plan = freePlan(old, 'own', 0, 'flora')
  assert(plan.guests.every((guest) => guest.orders.every((order) => !order.signature)))
  assert(startShift(old, plan))
  serve(old.run!, 0.5, tier(old.reputation))
  assert(finishShift(old)?.success)
  assert.equal(tier(old.reputation), 5)
  assert.deepEqual(
    matchingRecipes(old).map((e) => e.bouquet.id),
    [id],
  )
})
