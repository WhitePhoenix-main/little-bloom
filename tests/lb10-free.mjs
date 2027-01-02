import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import data from '../BALANCE.json' with { type: 'json' }
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'

// Run lb10-collection.mjs first. It earns a real pavilion and all six friendship
// perks. The free route forks its browser state without modifying that profile.
// node tests/lb10-free.mjs --days 3
// node tests/lb10-free.mjs --resume
// node tests/lb10-free.mjs --views
// node tests/lb10-free.mjs --gates   (three isolated pre-finale fixtures)
// node tests/lb10-free.mjs --source earned --label release
// node tests/lb10-free.mjs --source earned --views
const { values: options } = parseArgs({
  options: {
    source: { type: 'string', default: 'journey' },
    label: { type: 'string', default: 'journey' },
    resume: { type: 'boolean' },
    views: { type: 'boolean' },
    gates: { type: 'boolean' },
    days: { type: 'string' },
  },
})
for (const key of [options.source, options.label]) assert.match(key, /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,40}$/)
const source =
  options.source === 'earned'
    ? 'tests/fixtures/lb10/earned-v17.json'
    : 'qa/lb10/collection/' + options.source + '/checkpoint.json'
assert.ok(!options.gates || (!options.views && !options.days && !options.resume), '--gates runs separately')
const directory = 'free/' + (options.gates ? 'gates' : options.views ? 'views' : options.label)
const dir = 'qa/lb10/' + directory + '/'
const file = dir + 'checkpoint.json'
const targetDays = Number(options.days ?? 0)
assert.ok(!options.days || (Number.isInteger(targetDays) && targetDays >= 1))
const { garden, studio, service, free, rules, social, balance, mail, campaign } = data.bloom
const target = balance.reputation.at(-1)
const shops = ['forest', 'lake', 'east', 'own']
const events = ['rainbow', 'pairs', 'busya', 'flora']
const cast = Object.keys(service.meet).sort()
const earned = campaign.flatMap((l) => l.shifts).length
const sum = (list) => list.reduce((a, b) => a + b, 0)
const round = (n) => +n.toFixed(4)
const rank = (points) => balance.reputation.filter((value) => points >= value).length
const bonus = social.bonuses
const clock = '&clock=manual'
const stamp = () => new Date().toISOString()
const seconds = (since) => +((performance.now() - since) / 1000).toFixed(3)
const exists = existsSync(file)
if (!options.gates && !options.views)
  assert.equal(exists, !!options.resume, 'Use --resume or supply a fresh --label')
const input = options.resume && !options.views ? file : source
if (!options.gates)
  assert.ok(
    existsSync(input),
    options.source === 'earned'
      ? 'Missing ' + input
      : 'Complete node tests/lb10-collection.mjs --label ' +
          options.source +
          ' first, or pass --source earned.',
  )
const saved = options.gates ? null : JSON.parse(await readFile(input, 'utf8'))
const resume = !!options.resume && !options.views
const log = resume
  ? saved.log
  : { source: options.source, rows: [], sessions: [], milestones: [], replays: [] }
const { rows } = log
const field = (s, key) => sum(s.map((r) => r[key]))
const byDay = () => rows.filter((r) => r.productive)
const latest = () => rows.at(-1)

async function save(name, value) {
  const temp = dir + name + '.' + process.pid + '.tmp'
  await writeFile(temp, JSON.stringify(value, null, 2) + '\n', { flush: true })
  for (let n = 0; ; n++) {
    try {
      return await rename(temp, dir + name)
    } catch (error) {
      if (n >= 12 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error
      await wait(Math.min(1000, 40 * 2 ** n))
    }
  }
}
function proof(p) {
  const {
    attempts,
    wins,
    coins,
    sun,
    cleared,
    marks,
    reputation,
    display,
    pavilion,
    gear,
    garden,
    friends,
    payout,
  } = p
  return JSON.parse(
    JSON.stringify({
      attempts,
      wins,
      coins,
      sun,
      cleared,
      marks,
      reputation,
      display,
      pavilion,
      gear,
      garden,
      friends,
      payout,
    }),
  )
}
async function load({ browser, open, root }, size = [1440, 810], lang = 'ru') {
  const storageState = structuredClone(saved.storage)
  assert.equal(storageState.origins.length, 1)
  const site = storageState.origins[0]
  assert.equal(new URL(site.origin).hostname, '127.0.0.1')
  site.origin = new URL(root).origin
  const context = await browser.newContext({
    storageState,
    viewport: { width: size[0], height: size[1] },
    locale: lang === 'ru' ? 'ru-RU' : 'en-US',
    deviceScaleFactor: 1,
    hasTouch: size[0] <= 1024,
    isMobile: size[0] <= 1024,
    reducedMotion: 'reduce',
  })
  const ctx = await open({ context, size, lang, extra: clock })
  ctx.page.setDefaultTimeout(90000)
  const p = await ctx.state()
  assert.equal(p.cleared, campaign.length)
  assert.equal(Object.keys(p.marks).length, earned)
  assert.equal(p.garden.known.length, garden.varieties.length)
  assert.ok(p.friends.photo && p.friends.rewards.includes(18) && p.finale)
  assert.equal(p.display.entries[0].bouquet.name, p.finale.name)
  assert.equal(p.ads.credited, 0)
  assert.ok(!p.run && !p.legacy)
  if (resume) assert.deepEqual(proof(p), saved.proof, 'A different profile was restored')
  else {
    assert.equal(p.attempts, earned)
    assert.equal(p.friends.freeDays + p.reputation, 0)
    assert.deepEqual(p.marks, saved.proof.marks)
    assert.equal(p.garden.record, saved.proof.garden.record)
    assert.equal(p.garden.energy, saved.proof.garden.energy)
    assert.equal(p.coins, saved.proof.coins)
    assert.equal(p.sun, saved.proof.sun)
  }
  await ctx.at(p.payout ? 'result' : 'world')
  return { ctx, context, p }
}
function report(p) {
  const good = byDay()
  const served = field(rows, 'served')
  const reputation = field(rows, 'reputation')
  assert.equal(p.reputation, reputation)
  assert.equal(p.friends.freeDays, good.length)
  assert.equal(p.attempts, earned + rows.length + log.replays.length)
  assert.equal(p.wins, earned + good.length + log.replays.length)
  assert.equal(p.ads.credited, 0)
  return {
    clock: 'manual',
    attempts: rows.length,
    productive: good.length,
    served,
    signatures: field(rows, 'signatures'),
    reputation,
    rank: rank(reputation),
    revenue: field(rows, 'revenue'),
    sun: field(rows, 'prize'),
    fountain: field(rows, 'fountain'),
    energy: p.garden.energy,
    wallet: p.coins,
    events: [...new Set(good.map((r) => r.event).filter(Boolean))],
    shops: [...new Set(good.map((r) => r.shop))],
    difficulties: [...new Set(good.map((r) => r.difficulty))],
    simulatedGameSec: round(field(rows, 'gameSec')),
    browserWallSec: round(field(rows, 'wallSec')),
  }
}
async function persist(ctx, context, errors) {
  const p = await ctx.state()
  assert.deepEqual(errors, [])
  assert.ok(!p.run && !(await ctx.page.evaluate(() => window.bloom.protected)))
  const summary = report(p)
  const storage = await context.storageState()
  await save('checkpoint.json', { storage, proof: proof(p), log })
  await save('report.json', { summary, ...log })
  return summary
}
function harmony(b) {
  if (b.stems.length !== rules.maxTypes) return 0
  const colors = b.stems.map((s) => s.id.split('.')[1])
  const rare = garden.specialHarmony.some(
    (palette) => palette.split(' ').sort().join() === colors.toSorted().join(),
  )
  const count = new Set(colors).size
  return studio.price.harmony[rare ? 3 : count === 1 ? 2 : count === rules.maxTypes ? 1 : 0]
}
function price(plan, o) {
  const b = o.bouquet
  const which = shops.indexOf(plan.shop)
  const own = plan.shop === 'own'
  const base = own
    ? studio.price.flat + studio.price.stem * b.bySlot.length + (b.charm ? studio.price.charm : 0)
    : service.prices[which][b.bySlot.length - 1] + (b.charm ? service.pin[which] : 0)
  const extra = own ? harmony(b) : 0
  assert.equal(o.price, base)
  assert.equal(o.bonus ?? 0, extra)
  const percent = plan.bonus + extra + (o.signature ? studio.price.signature : 0)
  return Math.round((base * (100 + percent)) / 100)
}
function inspect(p, run, spec) {
  const { shop, difficulty: d, event } = spec
  const { plan } = run
  const day = p.friends.freeDays + 1
  const own = shop === 'own'
  const i = shops.indexOf(shop)
  assert.ok(plan.free && !plan.prep && !plan.active && !run.continued)
  assert.equal(plan.shop, shop)
  assert.equal(plan.day.index, day)
  assert.equal(plan.day.difficulty, d)
  assert.equal(plan.day.event, event)
  assert.equal(plan.seats, free.seats[d])
  assert.equal(plan.required, free.minimum[d])
  assert.equal(plan.limit, free.seconds[d])
  assert.equal(plan.patienceBonus, bonus.lea + free.patience[d])
  assert.equal(plan.refillBonus, bonus.oli)
  assert.equal(plan.speedBonus, bonus.mei + (event === 'busya' ? free.beeSpeed : 0))
  assert.equal(plan.bonus, bonus.marta + bonus.rik + (own && d === 2 ? studio.price.festival : 0))
  const ids = own
    ? p.pavilion.kinds.map((k) => p.garden.active[k])
    : p.garden.active.slice(i * rules.maxTypes, (i + 1) * rules.maxTypes)
  assert.deepEqual(
    plan.buckets.map((b) => b.id),
    ids,
  )
  for (const bucket of plan.buckets) {
    const k = garden.species.indexOf(bucket.id.split('.')[0])
    assert.equal(bucket.capacity, p.gear.bucket[k])
    assert.equal(bucket.seconds, balance.bedSeconds[Math.floor(k / rules.maxTypes)][p.gear.bed[k] - 1])
  }
  const orders = plan.guests.flatMap((g) => g.orders)
  const [min, max] = free.bouquets[d]
  assert.ok(orders.length >= min && orders.length <= max)
  if (event === 'pairs') assert.ok(plan.guests.every((g) => g.orders.length === 2))
  for (const o of orders) {
    const b = o.bouquet
    assert.ok(b.bySlot.every((id) => ids.includes(id)))
    if (o.signature) {
      assert.ok(own)
      assert.deepEqual(b, p.display.entries.find((e) => e.bouquet.id === o.signature)?.bouquet)
    } else {
      if (event === 'rainbow') assert.deepEqual(b.bySlot.toSorted(), ids.toSorted())
      if (event === 'flora') assert.ok(b.charm)
    }
    if (b.paper === 'signature') assert.ok(own && rank(p.reputation) >= studio.rewardRank['paper.signature'])
    if (b.charm === 'emblem') assert.ok(own && rank(p.reputation) >= studio.rewardRank['charm.emblem'])
    price(plan, o)
  }
  return orders
}

async function selected(ctx, action, id) {
  const button = ctx.find(action, id)
  assert.equal(await button.getAttribute('aria-pressed'), 'true', action + ' ' + id)
  assert.ok(await button.evaluate((el) => el.classList.contains('chosen')))
}
async function choose(ctx, action, id) {
  const button = ctx.find(action, id)
  if ((await button.getAttribute('aria-pressed')) !== 'true') await ctx.hit(action, id)
  await selected(ctx, action, id)
}
async function enter(ctx, p) {
  if (p.payout) {
    if (p.payout.free) {
      await ctx.hit('more')
      await ctx.at('free')
      await selected(ctx, 'free-shop', latest().shop)
      await selected(ctx, 'difficulty', latest().difficulty)
      return
    }
    await ctx.hit('end-home')
  }
  await ctx.at('world')
  await ctx.hit('free')
  await ctx.at('free')
}
async function prepare(ctx, spec) {
  const { shop, difficulty, event } = spec
  await choose(ctx, 'free-shop', shop)
  await choose(ctx, 'difficulty', difficulty)
  if (event) {
    assert.equal(await ctx.find('event').count(), events.length)
    await choose(ctx, 'event', event)
  } else assert.equal(await ctx.find('event').filter({ visible: true }).count(), 0)
}
const otherShops = new Map([
  [4, 'forest'],
  [6, 'lake'],
  [7, 'east'],
])
function route(p) {
  const day = p.friends.freeDays + 1
  const event =
    (day - 1) % free.eventEvery === 0 ? events[((day - 1) / free.eventEvery) % events.length] : undefined
  const shop = otherShops.get(day) ?? 'own'
  let difficulty = { 1: 0, 2: 1, 3: 2, 4: 0, 5: 1, 6: 1, 7: 2, 9: 1 }[day] ?? 2
  if (!rows.length) return { kind: 'empty', shop, difficulty: 0, event: 'rainbow' }
  if (rows.length === 1) return { kind: 'short', shop, difficulty: 1, event: 'pairs' }
  const remaining = target - p.reputation
  if (remaining <= 0) return { kind: 'emblem', shop: 'own', difficulty: 0, event }
  // Smaller, productive days near the threshold make the crossing observable.
  if (remaining <= 40) difficulty = { 40: 1, 35: 0, 30: 0, 25: 2, 20: 1 }[remaining] ?? 0
  return { kind: 'day', shop, difficulty, event }
}
async function onShelves(ctx, group, wanted) {
  for (let i = 0; i < 5; i++) {
    if (await ctx.find(group, wanted).count()) return
    if (!(await ctx.find('nextMaterial', group).count())) break
    await ctx.hit('nextMaterial', group)
  }
  assert.fail('Missing ' + wanted)
}
async function serve(ctx, spec, run, orders) {
  const { kind, event } = spec
  const { day, required, limit } = run.plan
  const bot = player(ctx)
  const count =
    kind === 'empty' || kind === 'emblem'
      ? 0
      : kind === 'short'
        ? required - 1
        : day.index === 1
          ? orders.length
          : required
  const delivered = []
  if (kind === 'emblem') {
    await onShelves(ctx, 'paper', 'signature')
    await onShelves(ctx, 'charm', 'emblem')
    await ctx.shot('both-reputation-rewards')
  }
  for (let n = 0; n < count; n++) {
    const r = await bot.read()
    assert.equal(r.status, 'playing')
    const order = r.guests.find((g) => !g.special)?.orders[0]
    assert.ok(order)
    const capture = day.index <= 13 && event && kind === 'day' && n === 0
    await bot.sell(order, capture ? { beforeGive: () => ctx.shot('ready-' + event) } : {})
    delivered.push({
      id: order.id,
      base: order.price,
      paid: price(run.plan, order),
      signature: order.signature,
    })
  }
  const unfinished = await bot.read()
  if (unfinished?.status === 'playing') {
    assert.equal(unfinished.score.served, count)
    assert.equal(unfinished.score.errors, 0)
    assert.equal(unfinished.score.lost, 0)
    await bot.tick(limit + 1)
  }
  await ctx.at('result')
  return delivered
}
function settlement(before, after, spec, run, orders, sales) {
  const pay = after.payout
  const { shop, difficulty: d, kind } = spec
  const served = sales.length,
    productive = served >= free.minimum[d]
  const ordinal = before.friends.freeDays + Number(productive)
  const signatures = sales.filter((s) => s.signature).length
  const reputation =
    shop === 'own' && productive
      ? free.points[d] +
        free.bonus *
          (Number(served * 100 >= free.coverage * orders.length) + 1 + Number(signatures >= free.signatures))
      : 0
  const growth = productive ? round(before.garden.record * (1 + bonus.flora / 100) * rules.freeEnergy) : 0
  const pool = round(before.garden.energy + growth)
  const fountain = Math.floor(pool / rules.energyPerSun)
  const prize = productive && ordinal % free.sunEvery === 0 ? free.sun : 0
  const expectedSun =
    before.sun + fountain + prize + (after.mail.activeDays - before.mail.activeDays) * mail.taskSun
  assert.ok(pay.free && !pay.firstShift && !pay.firstLevel && !pay.stars)
  assert.equal(pay.success, productive)
  assert.equal(productive, kind === 'day')
  assert.equal(after.attempts, before.attempts + 1)
  assert.equal(pay.attempt, after.attempts)
  assert.equal(after.wins, before.wins + Number(productive))
  assert.equal(pay.shop, shop)
  assert.equal(pay.difficulty, d)
  assert.equal(pay.minimum, run.plan.required)
  assert.equal(pay.capacity, orders.length)
  assert.equal(pay.mistakes, 0)
  assert.equal(pay.served, served)
  assert.equal(pay.signatures, signatures)
  assert.equal(pay.base, field(sales, 'base'))
  assert.equal(pay.coins, field(sales, 'paid'))
  assert.equal(pay.extra, pay.coins - pay.base)
  const mailCoins = after.coins - before.coins - pay.coins
  assert.ok(mailCoins === 0 || mail.taskCoins.includes(mailCoins))
  assert.equal(after.friends.freeDays, ordinal)
  assert.equal(pay.freeDay, ordinal)
  assert.equal(pay.reputation, reputation)
  assert.equal(after.reputation, before.reputation + reputation)
  assert.equal(pay.sun, prize + fountain)
  assert.equal(pay.gardenEnergy ?? 0, growth)
  assert.deepEqual(
    pay.rewards,
    [
      { kind: 'sales', amount: pay.coins },
      { kind: 'days', amount: prize },
      { kind: 'fountain', amount: fountain },
    ].filter((r) => r.amount > 0),
  )
  assert.equal(after.sun, expectedSun)
  assert.equal(after.garden.energy, round(pool - fountain * rules.energyPerSun))
  assert.equal(after.garden.lastGrowth, productive ? after.attempts : before.garden.lastGrowth)
  assert.deepEqual(after.marks, before.marks)
  assert.deepEqual(after.pavilion, before.pavilion)
  assert.deepEqual(after.gear, before.gear)
  assert.deepEqual(after.boosters, before.boosters)
  assert.ok(pay.elapsed > 0 && pay.elapsed <= run.plan.limit + 1e-5)
  if (!productive) {
    assert.equal(after.friends.lastFreeAttempt, before.friends.lastFreeAttempt)
    assert.equal(after.sun, before.sun)
    assert.equal(pay.reputation + pay.sun, 0)
    if (!served) assert.equal(after.coins, before.coins)
  }
  for (const entry of before.display.entries) {
    const b = after.display.entries.find((e) => e.bouquet.id === entry.bouquet.id)
    const part = sales.filter((s) => s.signature === entry.bouquet.id)
    assert.equal(b.sales, entry.sales + part.length)
    assert.equal(b.revenue, entry.revenue + field(part, 'paid'))
  }
  return {
    ...spec,
    id: run.plan.id,
    attempt: pay.attempt,
    day: ordinal,
    productive,
    served,
    planned: orders.length,
    signatures,
    base: pay.base,
    revenue: pay.coins,
    mailCoins,
    reputation,
    standing: after.reputation,
    rank: rank(after.reputation),
    growth,
    energy: after.garden.energy,
    fountain,
    prize,
    sun: after.sun,
    gameSec: round(pay.elapsed),
    cast: [...new Set(run.plan.guests.map((g) => g.friend))],
  }
}
async function shift(ctx, p) {
  const spec = route(p)
  const start = performance.now()
  await enter(ctx, p)
  await prepare(ctx, spec)
  const sample =
    rows.length < 5 ||
    spec.kind === 'emblem' ||
    spec.shop !== 'own' ||
    (spec.event && p.friends.freeDays < 13)
  const tag = spec.kind === 'day' ? spec.shop + '-' + (p.friends.freeDays + 1) : spec.kind
  if (sample) await ctx.shot('start-' + tag)
  await ctx.hit('launch-free')
  await ctx.at('counter')
  await ctx.page.waitForFunction(() => !window.bloom.locked)
  const { run } = await ctx.state()
  const orders = inspect(p, run, spec)
  const sales = await serve(ctx, spec, run, orders)
  const after = await ctx.state()
  const row = settlement(p, after, spec, run, orders, sales)
  row.wallSec = seconds(start)
  const milestones = balance.reputation.filter((value) => p.reputation < value && after.reputation >= value)
  for (const value of milestones)
    log.milestones.push({ value, day: row.day, before: p.reputation, after: after.reputation })
  if (sample || milestones.length) {
    await ctx.shot('paid-' + tag)
    await ctx.reload()
    await ctx.at('result')
    assert.deepEqual(proof(await ctx.state()), proof(after), 'Receipt changed after reload')
  }
  return row
}

async function storyAgain(ctx) {
  const { hit, at, state, shot, find, page } = ctx
  const p = await state()
  if (p.payout) await hit('end-home')
  await at('world')
  await hit('pavilion')
  await at('pavilion')
  await hit('reputation')
  await at('reputation')
  assert.equal(await ctx.top.locator('.rank-card.got').count(), balance.reputation.length - 1)
  await ctx.audit('Rank ten and all nine rewards')
  await shot('rank-ten')
  await page.keyboard.press('Escape')
  await at('pavilion')
  await page.keyboard.press('Escape')
  await at('world')
  await hit('map')
  await at('map')
  await hit('zone', 0)
  await at('world')
  await ctx.top.locator('.level-rail:not([hidden])').waitFor()
  for (let n = 0; n < rules.chapterSize && !(await find('prepare', 1).count()); n++) await hit('earlier')
  await hit('prepare', 1)
  await at('prepare')
  await shot('return-to-story')
  await hit('launch')
  await at('counter')
  assert.equal((await state()).run.plan.id, campaign[0].shifts[0].id)
  const served = await player(ctx).win()
  const after = await state()
  const pay = after.payout
  assert.ok(!pay.firstLevel && !pay.firstShift && !pay.free)
  assert.equal(after.reputation, p.reputation)
  assert.equal(after.cleared, p.cleared)
  assert.equal(after.friends.freeDays, p.friends.freeDays)
  assert.equal(after.garden.energy, p.garden.energy)
  assert.equal(pay.sun + pay.chest + pay.bonus, 0)
  assert.equal(pay.coins, Math.round(p.marks[campaign[0].shifts[0].id].paid * service.replayShare))
  log.replays.push({ id: campaign[0].shifts[0].id, served, coins: pay.coins, reputation: after.reputation })
  await hit('end-home')
  await at('world')
  await ctx.reload()
  await at('world')
  assert.equal((await state()).reputation, after.reputation)
}
async function walkthrough(api) {
  const { ctx, context, p } = await load(api)
  const visit = { at: stamp(), from: p.friends.freeDays, browser: api.browser.version() }
  log.sessions.push(visit)
  await persist(ctx, context, api.errors)
  while (latest()?.kind !== 'emblem' && (!targetDays || byDay().length < targetDays)) {
    assert.ok(rows.length < (2 * target) / free.points[0])
    const before = await ctx.state()
    const row = await shift(ctx, before)
    rows.push(row)
    await persist(ctx, context, api.errors)
    console.log(
      row.id,
      '·',
      row.kind,
      '·',
      row.served + '/' + row.planned,
      'orders · reputation',
      row.standing,
      '· energy',
      row.energy,
      '· sun',
      row.sun,
    )
  }
  if (!targetDays && !log.replays.length) await storyAgain(ctx)
  visit.finished = stamp()
  const t = await persist(ctx, context, api.errors)
  console.log(t)
  assert.equal(t.sun, Math.floor(t.productive / free.sunEvery) * free.sun)
  if (targetDays) return
  assert.equal(target, 1600)
  assert.ok(t.reputation >= target && t.rank === 10)
  assert.deepEqual(t.shops.toSorted(), shops.toSorted())
  assert.deepEqual(t.difficulties.toSorted(), [0, 1, 2])
  assert.deepEqual(t.events, events)
  assert.ok(t.signatures > 0)
  assert.ok(byDay().some((r) => r.signatures >= free.signatures))
  assert.ok(byDay().some((r) => r.served === r.planned))
  assert.deepEqual(
    [
      ...new Set(
        byDay()
          .filter((r) => r.shop === 'own')
          .flatMap((r) => r.cast),
      ),
    ].sort(),
    cast,
  )
  assert.deepEqual(
    log.milestones.map((m) => m.value),
    balance.reputation.slice(1),
  )
  assert.ok(log.milestones.at(-1).before < target)
  assert.equal(log.replays.length, 1)
  await ctx.at('world')
  await ctx.hit('pavilion')
  await ctx.at('pavilion')
  await ctx.hit('reputation')
  await ctx.at('reputation')
  assert.equal(await ctx.top.locator('.rank-card.got').count(), balance.reputation.length - 1)
  await ctx.audit('Rank ten after returning from the story')
  await ctx.shot('rank-after-replay')
}
async function screens(api) {
  for (const [i, size] of [
    [844, 390],
    [1024, 768],
    [1440, 810],
  ].entries()) {
    for (const lang of ['ru', 'en']) {
      const { ctx, context, p } = await load(api, size, lang)
      const { at, hit, shot, audit, page, state } = ctx
      const tag = lang + '-' + size.join('x')
      if (lang === 'en') {
        await hit('pavilion')
        await at('pavilion')
        await hit('free', 'own')
      } else await hit('free')
      await at('free')
      await selected(ctx, 'free-shop', 'own')
      const spec = {
        kind: 'empty',
        shop: 'own',
        difficulty: i,
        event: events[(i + Number(lang === 'en')) % events.length],
      }
      await prepare(ctx, spec)
      await audit('Free ' + tag)
      await shot('free-' + tag)
      await hit('day-info')
      await at('day-info')
      await audit('Free rewards ' + tag)
      await shot('help-' + tag)
      await hit('back')
      await at('free')
      await selected(ctx, 'event', spec.event)
      if (!i) {
        await page.setViewportSize({ width: 390, height: 844 })
        await page.waitForFunction(() => window.bloom.locked && document.querySelector('#rotate').open)
        await shot('turn-' + lang)
        await page.setViewportSize({ width: 844, height: 390 })
        await page.waitForFunction(() => !window.bloom.locked)
        await at('free')
        await selected(ctx, 'event', spec.event)
      }
      await hit('launch-free')
      await at('counter')
      await page.waitForFunction(() => !window.bloom.locked)
      const { run } = await state()
      const orders = inspect(p, run, spec)
      await shot('counter-' + tag)
      await player(ctx).tick(run.plan.limit + 1)
      await at('result')
      settlement(p, await state(), spec, run, orders, [])
      await audit('Empty result ' + tag)
      await shot('empty-' + tag)
      await ctx.reload()
      await at('result')
      assert.equal((await state()).payout.difficulty, spec.difficulty)
      await hit('more')
      await at('free')
      await selected(ctx, 'difficulty', spec.difficulty)
      await selected(ctx, 'free-shop', spec.shop)
      await context.close()
      console.log('Free shift and empty result', tag)
    }
  }
}

// Each fixture only supplies earlier levels. Earn the three concluding shifts
// through the running game, then check availability again after a reload.
async function gates({ open }) {
  for (const [index, goal] of [1, 2, 3].map((n) => n * rules.chapterSize).entries()) {
    const ctx = await open({
      size: [844, 390],
      lang: index === 1 ? 'en' : 'ru',
      fixture: 'level-' + (goal - 1),
      extra: clock,
    })
    const { at, top, hit, audit, shot, state, find, page, reload } = ctx
    page.setDefaultTimeout(90000)
    const bot = player(ctx)
    async function locations(level, expected) {
      await at('world')
      assert.equal((await state()).cleared, level)
      assert.equal(await find('free').count(), Number(expected.length > 0))
      assert.equal((await find('pavilion').count()) > 0, level === campaign.length)
      await shot('world-' + level)
      if (!expected.length) return
      await hit('free')
      await at('free')
      assert.deepEqual(
        await find('free-shop').evaluateAll((nodes) => nodes.map((el) => el.dataset.id)),
        expected,
      )
      await audit('Free shops ' + expected.join())
      await shot('after-level-' + level)
      await hit('back')
    }
    await locations(goal - 1, shops.slice(0, index))
    await hit('prepare', goal)
    for (const [part, shift] of campaign[goal - 1].shifts.entries()) {
      await at('prepare')
      assert.equal(await page.evaluate(() => window.bloom.top.id), goal + '.' + part)
      if (shift.id === campaign.at(-1).shifts.at(-1).id) {
        await hit('finale')
        await at('editor')
        await top.locator('input').fill('Лепестки рассвета')
        await hit('shape', 'cloud')
        await hit('commit')
        await at('prepare')
      }
      await hit('launch')
      await at('counter')
      assert.equal((await state()).run.plan.id, shift.id)
      const served = await bot.win()
      const { payout } = await state()
      assert.ok(payout.firstShift && !payout.free)
      assert.equal(payout.served, served)
      console.log(shift.id, served)
      await hit('more')
    }
    await at('party')
    await hit('home')
    await at('world')
    await reload()
    await locations(goal, goal === campaign.length ? shops : shops.slice(0, index + 1))
    const before = await state()
    await hit('free')
    await at('free')
    await choose(ctx, 'free-shop', shops[index])
    await choose(ctx, 'difficulty', 0)
    await choose(ctx, 'event', 'rainbow')
    await hit('launch-free')
    await at('counter')
    const run = (await state()).run
    assert.equal(run.plan.shop, shops[index])
    assert.equal(run.plan.day.event, 'rainbow')
    const orders = await bot.win()
    const after = await state()
    assert.equal(after.friends.freeDays, 1)
    assert.equal(after.reputation, 0)
    assert.equal(after.cleared, goal)
    assert.ok(after.payout.success && after.payout.free)
    assert.equal(after.payout.served, orders)
    assert.deepEqual(after.marks, before.marks)
    await shot('first-free-' + shops[index])
    console.log('Unlocked via fixture and real final shifts', goal, orders, after.payout.coins)
    await page.close()
  }
}
await inBrowser(options.gates ? gates : options.views ? screens : walkthrough, { folder: directory })
