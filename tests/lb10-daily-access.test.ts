import { registerHooks } from 'node:module'
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { UI } from '../src/lb10/ui'
import { installStudio } from '../src/lb10/studio'
import { through, completeAlbum } from '../src/lb10/fixtures'
import { type Bloom, restoreBloom } from '../src/lb10/profile'
import { addVariety, grow, plant, recipeFor, setWorking, slotsOpen } from '../src/lb10/garden'
import { arrangeBed, openBeds } from '../src/lb10/beds'
import { config, campaign, cap, chapter, harmony, rules, tier } from '../src/lb10/catalog'
import { claimVisit, visitFor } from '../src/lb10/requests'
import { mailEvent, mailView, updateMail, rerollTask, validateMail, type MailReward } from '../src/lb10/daily'
import {
  advanceCounter,
  categories,
  chooseTask,
  taskAvailable,
  done,
  emptyCursor,
  type Task,
  type TaskKey,
} from '../src/lb10/tasks'
import { startShift, finishShift } from '../src/lb10/session'
import { act, advance } from '../src/lb10/counter'
import { freePlan, productive } from '../src/lb10/free'
import { planFor } from '../src/lb10/plan'
import { type Action, type Plan } from '../src/lb10/order'
import { serve, purchase } from './lb10-pace'
import { saveBouquet, summerMorning } from '../src/lb10/bouquet'
import { buyPavilion, pavilionUpgrades, pavilionOffer, freeShops } from '../src/lb10/pavilion'

const noon = (d: number) => new Date(2027, 0, d + 1, 12).getTime()
const reload = (p: Bloom) => restoreBloom(JSON.parse(JSON.stringify(p)))
function findDay(p: Bloom, id: TaskKey) {
  for (let d = 0; d < 32; d++) {
    const now = noon(d)
    if (mailView(p, now).tasks.some((t) => t.id === id)) return now
  }
  throw Error('Unavailable mail objective ' + id)
}

// Exercise the registered actions and stack directly. No DOM, paint or browser clock.
async function gardenUI(t: TestContext, p: Bloom, id: TaskKey, opened = true) {
  const now = findDay(opened ? p : reload(p), id)
  t.mock.method(Date, 'now', () => now)
  const hooks = registerHooks({
    load(url, context, next) {
      return url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context)
    },
  })
  const [{ installGreenhouse }, { installWorld }, { installEstateGarden }, { installStock }] =
    await Promise.all([
      import('../src/lb10/greenhouse'),
      import('../src/lb10/world'),
      import('../src/lb10/estateGarden'),
      import('../src/lb10/stockView'),
    ]).finally(() => hooks.deregister())
  const ui: UI = Object.assign(Object.create(UI.prototype), {
    views: {},
    actions: {},
    p,
    stack: [],
    root: { lastElementChild: {} },
    notice: {},
    play: () => {},
    remember: () => {},
    draw: () => {},
    notify: () => {},
    save: () => {
      reload(p)
      return true
    },
  })
  Object.defineProperty(ui, 'locked', { value: false })
  installStudio(ui)
  installGreenhouse(ui)
  installWorld(ui)
  installEstateGarden(ui)
  installStock(ui)
  ui.open('world')
  const hit = (name: string, id = '') => ui.act(name, id)
  const progress = () => {
    const task = reload(p).mail.tasks[1]
    assert.equal(task.id, id)
    return task.progress
  }
  return { ui, hit, progress }
}

function yellow() {
  const p = through(26)
  addVariety(p, 'daisy.yellow')
  return p
}

for (const goal of ['plant', 'harvest'] as const) {
  test('G · a first ' + goal + ' of the day earns the same reward with unread mail', async (t) => {
    const p = through(5)
    p.sun = p.coins = 0
    const flower = 'daisy.yellow'
    if (goal === 'harvest') {
      assert.equal(plant(p, flower), 'planted')
      assert(grow(p.garden, ++p.attempts))
    }
    const { ui, hit, progress } = await gardenUI(t, p, goal, false)
    ui.open('greenhouse', flower, '0')
    const target = goal === 'plant' ? flower : String(p.garden.pots[0].serial)
    const before = structuredClone(p.mail)
    hit(goal, goal === 'plant' ? 'tulip.white' : '0')
    assert.deepEqual(p.mail, before)
    assert.equal(p.coins, 0)
    hit(goal, target)
    assert.equal(progress(), 1)
    assert.equal(p.coins, config.mail.taskCoins[0])
    assert.equal(p.sun, 0)
    hit(goal, target)
    assert.equal(p.coins, config.mail.taskCoins[0])
  })
}

test('G · a paid transfer never counts as a free planting, a free mix qualifies at zero sunshine', async (t) => {
  const p = yellow()
  p.sun = 1
  const { ui, hit, progress } = await gardenUI(t, p, 'plant')
  ui.open('greenhouse', 'tulip.white', '0')
  assert.equal(recipeFor(p, 'tulip.white').cost, 1)
  hit('plant', 'tulip.white')
  assert.equal(p.sun, 0)
  assert.equal(p.garden.pots[0].spent, 0)
  assert.equal(progress(), 0)
  assert.equal(recipeFor(p, 'daisy.pink').cost, 0)
  ui.open('greenhouse', 'daisy.pink', '1')
  hit('plant', 'daisy.pink')
  assert.equal(progress(), 1)
  assert.equal(p.sun, 0)
})
test('G · the free pink transfer after 50 earns a planting reward after a paid choice', async (t) => {
  const p = through(50)
  addVariety(p, 'daisy.yellow')
  p.sun = 3
  p.coins = 0
  const { ui, hit, progress } = await gardenUI(t, p, 'plant', false)
  hit('breeding')
  assert.equal(ui.top.id, 'copy')
  assert.deepEqual(ui.top.parents, ['daisy.white', 'peony.pink'])
  hit('pair-mode', 'mix')
  hit('pair-house')
  const paid = ui.top.id
  assert.equal(recipeFor(p, paid).cost, 3)
  hit('plant', paid)
  assert.equal(p.sun, 0)
  assert.equal(p.coins, 0)
  assert.equal(progress(), 0)
  ui.back()
  assert.equal(ui.top.id, 'mix')
  hit('pair-mode', 'copy')
  hit('pick-parent', '0')
  hit('choose-parent', 'tulip.red')
  assert.deepEqual(ui.top.parents, ['tulip.red', 'peony.pink'])
  hit('pair-house')
  assert.equal(ui.top.id, 'tulip.pink')
  ui.back()
  assert.deepEqual(ui.top.parents, ['tulip.red', 'peony.pink'])
  hit('pair-house')
  hit('plant', 'tulip.pink')
  assert.equal(p.sun, 0)
  assert.equal(progress(), 1)
  assert.equal(p.coins, config.mail.taskCoins[2])
  assert.equal(taskAvailable(p, 'plant'), false)
  assert.equal(mailView(p, Date.now()).tasks[1].done, true)
  assert.equal(p.garden.pots[1].discovery, false)
  assert.equal(recipeFor(p, 'daisy.pink').cost, 1)
  hit('plant', 'tulip.pink')
  assert.equal(progress(), 1)
  assert.equal(p.coins, config.mail.taskCoins[2])
  ui.open('recipe', 'tulip.pink')
  const preview = () => ui.view.html(ui.top)
  assert.match(preview(), /Без доплаты|No extra cost/)
  assert.match(preview(), /1 смена|1 shift/)
  assert.doesNotMatch(preview(), /class="currency"/)
  assert(grow(p.garden, ++p.attempts))
  assert.match(preview(), /Можно собрать|Ready to harvest/)
  hit('to-house', 'tulip.pink')
  assert.equal(ui.top.pick, '1')
  assert.equal(ui.top.id, '')
})
test('G · tapping the selected variety in the garden and album does not change it', async (t) => {
  const p = yellow()
  p.coins = p.sun = 0
  const { hit, progress } = await gardenUI(t, p, 'working')
  hit('working', '0')
  hit('sow', 'daisy.white')
  assert.equal(progress(), 0)
  hit('varieties', '0')
  hit('choose', 'daisy.white')
  assert.equal(progress(), 0)
  hit('sow', 'daisy.yellow')
  assert.equal(progress(), 1)
  hit('sow', 'daisy.white')
  assert.equal(p.coins, config.mail.taskCoins[1])
})
for (const changed of [false, true]) {
  test('G · a showcase or set credits only a real change of variety, changed = ' + changed, async (t) => {
    const p = completeAlbum()
    if (changed) assert(setWorking(p, 'daisy.yellow'))
    p.display.draft = { value: summerMorning(), from: 'display', selected: 0 }
    assert.equal(saveBouquet(p.display, p.garden.known), 'saved')
    const { hit, progress } = await gardenUI(t, p, 'working')
    hit('sets')
    hit('keep-set')
    hit('use-set', '0')
    hit('commit-set')
    assert.equal(progress(), 0)
    hit('assortment', p.display.featured)
    hit('apply-stock')
    assert.equal(progress(), Number(changed))
    assert.equal(p.garden.active[0], 'daisy.white')
    const coins = p.coins
    hit('assortment', p.display.featured)
    hit('apply-stock')
    assert.equal(p.coins, coins)
  })
}
for (const goal of ['fullBed', 'harmony'] as const) {
  test('G · an untouched rainbow and a single flower elsewhere earn no ' + goal, async (t) => {
    const p = yellow()
    assert.equal(arrangeBed(p, 0, p.garden.known.slice(0, 3))?.key, 'rainbow')
    p.coins = p.sun = 0
    const { hit, progress } = await gardenUI(t, p, goal)
    hit('decor', '1')
    hit('pick-bed', '0')
    hit('choose', 'daisy.yellow')
    assert.equal(progress(), 0)
    assert.equal(p.coins, 0)
    hit('see-bed', '0')
    hit('clear-bed', '0')
    hit('pick-bed', '2')
    hit('choose', 'daisy.white')
    assert.equal(progress(), 1)
    assert.equal(p.sun, 0)
    assert.equal(p.coins, config.mail.taskCoins[1])
  })
}
function fullGarden() {
  const p = completeAlbum()
  const colors = ['white', 'red', 'violet', 'yellow', 'pink', 'orange']
  assert.equal(colors.length, openBeds(p))
  colors.forEach((color, index) => {
    assert(
      arrangeBed(
        p,
        index,
        ['daisy', 'tulip', 'lavender'].map((s) => s + '.' + color),
      ),
    )
  })
  p.sun = p.coins = 0
  return p
}
test('G · with 117 varieties and every bed full, a refill is free and the first-fill bonus stays spent', async (t) => {
  const p = fullGarden()
  const { hit, progress } = await gardenUI(t, p, 'fullBed')
  hit('decor', '4')
  hit('pick-bed', '0')
  hit('choose', 'daisy.white')
  hit('relocate', 'daisy.white')
  assert.equal(progress(), 0)
  hit('clear-bed', '0')
  hit('pick-bed', '2')
  hit('choose', 'daisy.white')
  assert.equal(progress(), 1)
  assert.equal(p.garden.beds[4].length, rules.maxTypes)
  assert.equal(p.sun, 0)
  assert.equal(p.coins, config.mail.taskCoins[2])
})

// For one day the consumer updates each independent counter from the same
// receipt cursor. Completing every eligible counter simultaneously covers
// every pairing of shop and mastery, including a free swap in either slot.
function eligible(p: Bloom) {
  const index = chapter(p.cleared) - 1
  const counters: Task[] = []
  for (const category of categories) {
    const keys = (Object.keys(config.mail.templates[category]) as TaskKey[]).filter((id) =>
      taskAvailable(p, id),
    )
    const options = new Map<TaskKey, Task>()
    const swaps = new Set<string>()
    // Consecutive list lengths n and n − 1 give n(n − 1) distinct pairs.
    for (let day = 0; day < keys.length * (keys.length - 1); day++) {
      const task = chooseTask(p, day, index, category)
      options.set(task.id, task)
      const swap = chooseTask(p, day, index, category, task.id)
      assert.notEqual(swap.id, task.id)
      assert(keys.includes(swap.id))
      swaps.add(task.id + ' ' + swap.id)
    }
    assert.deepEqual(new Set(options.keys()), new Set(keys))
    assert.equal(swaps.size, keys.length * (keys.length - 1))
    counters.push(
      ...Array.from(options.values()).filter(
        (t) => category !== 'garden' || ['stems', 'species', 'local'].includes(t.id),
      ),
    )
  }
  return counters
}
function demonstrate(p: Bloom) {
  p.sun = p.coins = 0
  const tasks = eligible(p)
  const index = chapter(p.cleared) - 1
  const cursor = emptyCursor()
  const maximum = cap(p.cleared)
  const levels = [4, 1, 3, 8, 13, 14, 15, 19, 26, 51]
  for (const n of levels) {
    if (n > maximum) continue
    if (tasks.every(done)) break
    const plan = planFor(p, n, 0)
    const coins = p.coins,
      sun = p.sun
    assert(startShift(p, plan), plan.id)
    assert.deepEqual([p.coins, p.sun], [coins, sun])
    const r = p.run!
    serve(r, 0.5, tier(p.reputation))
    assert.equal(r.status, 'won', r.plan.id)
    advanceCounter(tasks, cursor, index, r, true)
    assert(finishShift(p))
    assert(p.coins >= coins && p.sun >= sun)
  }
  const missing = tasks.filter((t) => !done(t))
  assert.deepEqual(missing, [], 'Unreachable on opening level ' + maximum)
  return tasks
}

function maxProfile() {
  const p = fullGarden()
  p.coins = 100000
  const paid = [0, 1, 2].map((n) => purchase(p, n, 'all').paid)
  assert.deepEqual(paid, [35, 32, 32])
  for (const key of pavilionUpgrades) {
    while (pavilionOffer(p, key).available) assert(buyPavilion(p, key))
    assert.equal(pavilionOffer(p, key).cost, 0)
  }
  p.sun = p.coins = 0
  return reload(p)
}

test('G · all counter tasks can be earned together from zero across every campaign boundary and reroll', () => {
  const reached = new Set<TaskKey>()
  for (let cleared = config.mail.opensAt - 1; cleared <= campaign.length; cleared++) {
    const p = through(cleared)
    assert.equal(p.garden.pots.length, 0)
    for (const task of demonstrate(p)) reached.add(task.id)
  }
  assert.equal(reached.size, 23)
})
test('G · all counter tasks remain possible with maxed-out equipment, pavilion and all 117 varieties', () => {
  const p = maxProfile()
  assert.equal(p.garden.known.length, 117)
  assert.equal(demonstrate(p).length, 23)
})

// Match shifts.ts: ordinary hand-offs first, a single win event before payment.
function sell(p: Bloom, now: number) {
  const run = p.run!
  const g = run.guests.find((x) => !x.special)!
  const order = g.orders[0],
    b = order.bouquet
  const tap = (action: Action) => {
    advance(run, 0.5)
    const result = act(run, action)
    assert(result.ok, run.plan.id + ' ' + action.type + ' ' + result.reason)
    advance(run, run.tray.left)
    return result
  }
  for (const id of b.bySlot) {
    const bucket = run.buckets.find((x) => x.id === id)!
    if (!bucket.stock) advance(run, bucket.left)
    tap({ type: 'stem', id })
  }
  tap({ type: 'paper', id: b.paper })
  if (!run.tray.ribbon) tap({ type: 'ribbon', id: b.ribbon })
  if (b.charm && !run.tray.charm) tap({ type: 'charm', id: b.charm })
  const result = tap({ type: 'give', guest: g.id, order: order.id })
  assert(result.bouquet && !result.special)
  return mailEvent(p, now, { type: 'counter', run })
}
function paidDay(p: Bloom, now: number, plan?: Plan) {
  if (plan) assert(startShift(p, plan))
  const run = p.run!
  const post: MailReward[] = []
  while (run.status === 'playing') post.push(...sell(p, now))
  assert.equal(run.status, 'won')
  if (run.plan.free) assert(productive(run))
  post.push(...mailEvent(p, now, { type: 'win', run }))
  assert.deepEqual(mailEvent(p, now, { type: 'win', run }), [])
  const receipt = finishShift(p)
  assert(receipt)
  assert.deepEqual(receipt.post, run.post)
  validateMail(p)
  return post
}

test('G · an unclaimed first harvest cannot block the stamp, and a third task grants thanks only', async (t) => {
  const p = through(5)
  p.coins = p.sun = 0
  assert.equal(plant(p, 'daisy.yellow'), 'planted')
  assert.equal(slotsOpen(p), p.garden.pots.length)
  assert(!taskAvailable(p, 'plant'))
  const { hit, progress } = await gardenUI(t, p, 'harvest')
  const now = Date.now()
  const post = [4, 1, 3].flatMap((level) => paidDay(p, now, planFor(p, level, 0)))
  assert.equal(post.filter((r) => r.kind === 'stamp').length, 1)
  assert.equal(progress(), 0)
  const wallet = [p.coins, p.sun]
  assert.equal(p.sun, 1)
  hit('greenhouse')
  hit('pot', '0')
  hit('harvest', String(p.garden.pots[0].serial))
  assert.equal(progress(), 1)
  assert.equal(mailView(p, now).thanks, true)
  assert.deepEqual([p.coins, p.sun], wallet)
  const q = reload(p)
  assert.equal(mailView(q, now).completed, 3)
  for (let i = 0; i < categories.length; i++) assert.equal(rerollTask(q, now, i), false)
  assert.deepEqual(paidDay(q, now, planFor(q, 4)), [])
  assert.equal(q.mail.activeDays, 1)
})
test('G · reloading an unfinished attempt across 04:00 never credits an old hand-off to a new day', () => {
  let p = through(4)
  p.sun = p.coins = 0
  const day = new Date(findDay(reload(p), 'customers'))
  day.setHours(config.mail.resetHour, 0, 0, 0)
  const now = day.getTime()
  assert(startShift(p, planFor(p, 1)))
  sell(p, now - 1000)
  assert.equal(p.run!.status, 'playing')
  p = reload(p)
  assert.equal(p.run!.score.served, 1)
  assert.deepEqual(mailEvent(p, now, { type: 'counter', run: p.run! }), [])
  assert.equal(p.mail.tasks[0].id, 'customers')
  assert.equal(p.mail.tasks[0].progress, 0)
  paidDay(p, now)
  assert.equal(p.mail.tasks[0].progress, 2)
  assert(rerollTask(p, now, 0))
  assert.equal(p.mail.tasks[0].progress, 0)
  for (const level of [4, 1, 3]) paidDay(p, now, planFor(p, level))
  assert(mailView(p, now).completed >= 2)
  assert.equal(reload(p).mail.activeDays, 1)
})
test('G · chapter changes keep the free lesson, externally exhausted tasks are replaced without a swap', () => {
  for (const prior of [24, 49]) {
    const p = through(prior)
    addVariety(p, 'daisy.yellow')
    p.sun = p.coins = 0
    const now = findDay(p, 'plant')
    const index = p.mail.index
    for (let part = 0; part < campaign[prior].shifts.length; part++)
      paidDay(p, now, planFor(p, prior + 1, part))
    assert.equal(p.cleared, prior + 1)
    assert.equal(p.mail.activeDays, 1)
    const tasks = mailView(p, now).tasks
    assert.equal(p.mail.index, index)
    assert.equal(tasks[1].id, 'plant')
    assert.equal(recipeFor(p, 'daisy.pink').type, prior === 24 ? 'mix' : 'transfer')
    assert(tasks.every((t) => t.done || taskAvailable(p, t.id)))
    // Simulate a saved garden with the lesson already planted, without a mailbox event.
    assert.equal(plant(p, 'daisy.pink'), 'planted')
    assert(!taskAvailable(p, 'plant'))
    const repaired = mailView(p, now).tasks
    assert.notEqual(repaired[1].id, 'plant')
    assert(repaired.every((t) => t.done || taskAvailable(p, t.id)))
    assert.equal(p.mail.activeDays, 1)
    assert.equal(p.mail.replaced, false)
    assert(rerollTask(p, now, 1))
    assert.equal(reload(p).mail.activeDays, 1)
    const next = new Date(now)
    next.setDate(next.getDate() + 1)
    assert(updateMail(p, next.getTime()))
    assert.equal(p.mail.index, index + 1)
    assert(p.mail.tasks.every((t) => !t.progress && taskAvailable(p, t.id)))
  }
})
test('G · free shifts earn the stamp through real hand-offs without any garden or story action', () => {
  const p = maxProfile()
  const now = findDay(p, 'shifts')
  const post = freeShops(p).flatMap((shop) => paidDay(p, now, freePlan(p, shop, 0)))
  assert(done(p.mail.tasks[0]))
  assert.equal(post.filter((r) => r.kind === 'stamp').length, 1)
  assert.equal(reload(p).mail.activeDays, 1)
})
test('G · a story goal remains accessible after free play through a no-cost replay', () => {
  const p = maxProfile()
  const now = findDay(p, 'goals')
  paidDay(p, now, freePlan(p, 'own', 0))
  assert.equal(p.mail.tasks[2].progress, 0)
  const target = p.mail.tasks[2].target
  for (let i = 0; i < target; i++) paidDay(p, now, planFor(p, 1))
  assert(done(p.mail.tasks[2]))
})

test('G · exchanging varieties can create a harmony on the source bed alone', async (t) => {
  const p = completeAlbum()
  assert.equal(arrangeBed(p, 0, ['daisy.white', 'tulip.red', 'lavender.white'])?.key, '')
  assert.equal(arrangeBed(p, 1, ['tulip.white', 'iris.violet', 'iris.red'])?.key, '')
  p.sun = p.coins = 0
  const { hit, progress } = await gardenUI(t, p, 'harmony')
  hit('decor', '1')
  hit('pick-bed', '0')
  hit('choose', 'tulip.red')
  hit('relocate', 'tulip.red')
  assert.deepEqual(p.garden.beds[0], ['daisy.white', 'tulip.white', 'lavender.white'])
  assert.equal(harmony(p.garden.beds[0]).key, 'white')
  assert.equal(harmony(p.garden.beds[1]).key, '')
  assert.equal(progress(), 1)
  assert.equal(p.coins, config.mail.taskCoins[2])
})

test('G · rejected hand-offs, a personal visit and fountain production never inflate receipt totals', () => {
  const p = through(7)
  addVariety(p, 'daisy.yellow')
  assert(arrangeBed(p, 0, p.garden.known.slice(0, 3)))
  p.sun = p.coins = 0
  const now = findDay(p, 'deliveries')
  const special = visitFor(p, 8)
  assert(special?.available)
  assert(startShift(p, planFor(p, 8, 0, { specialVisit: special })))
  const run = p.run!
  assert.equal(act(run, { type: 'give', guest: 1 }).ok, false)
  assert.deepEqual(mailEvent(p, now, { type: 'counter', run }), [])
  advance(run, special.at)
  while (run.special === 'pending' && run.status === 'playing') sell(p, now)
  assert.equal(run.special, 'waiting')
  const before = structuredClone(p.mail)
  assert(act(run, { type: 'reserve' }).ok)
  assert(act(run, { type: 'paper', id: special.bouquet.paper }).ok)
  advance(run, run.tray.left)
  assert(act(run, { type: 'ribbon', id: special.bouquet.ribbon }).ok)
  advance(run, run.tray.left)
  assert(act(run, { type: 'give', guest: 0 }).special)
  assert(claimVisit(p, run))
  assert.deepEqual(mailEvent(p, now, { type: 'counter', run }), [])
  assert.deepEqual(p.mail, before)
  paidDay(p, now)
  assert(p.garden.energy > 0)
  const m = reload(p).mail
  assert.equal(m.cursor.served, run.receipts.length)
  assert.equal(m.tasks[0].progress, Math.min(m.tasks[0].target, run.receipts.length))
})
