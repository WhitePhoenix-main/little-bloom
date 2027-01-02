import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setLanguage } from '../src/i18n'
import { actionKey, bouquet, total, validBouquet, type Bouquet } from '../src/lb10/bouquet'
import { goalLines, levelGoalLines } from '../src/lb10/campaign'
import { campaign, config, garden, kind, shapes, studio, sum, supplies } from '../src/lb10/catalog'
import { createRun, validateRun, type Plan } from '../src/lb10/counter'
import { through } from '../src/lb10/fixtures'
import { addVariety, setWorking } from '../src/lb10/garden'
import { basePrice, defaultFinale, planFor } from '../src/lb10/plan'
import { focus, levelTitle, period, periodName, story, storyLead } from '../src/lb10/story'
import { serve } from './lb10-pace'

const orders = (plan: Plan) => plan.guests.flatMap((g) => g.orders)
const bouquets = (plan: Plan) => orders(plan).map((o) => o.bouquet)
const first = (plan: Plan) => bouquets(plan)[0]
const last = (plan: Plan) => bouquets(plan).at(-1)!

test('E · 75 levels, 15 events, 144 distinct playable queues even without guest identities, colours or timings', () => {
  assert.equal(campaign.length, 75)
  assert.equal(campaign.filter((l) => l.event).length, 15)
  assert.deepEqual(
    campaign.map((l) => l.level),
    Array.from({ length: 75 }, (_, i) => i + 1),
  )
  const ids = new Set<string>(),
    queues = new Set<string>(),
    goals = new Set<string>()
  const chapters = [0, 0, 0],
    targets = [0, 0, 0],
    prizes = [0, 0, 0]
  let scheduled = 0,
    timed = 0
  for (const l of campaign) {
    const p = through(l.level - 1)
    assert.equal(l.event, l.level % 5 === 0)
    assert.equal(levelGoalLines(p, l.level).length, 3)
    for (const [part, s] of l.shifts.entries()) {
      const plan = planFor(p, l.level, part)
      assert.deepEqual(plan, planFor(p, l.level, part))
      assert.equal(s.sequence, ids.size + 1)
      assert.ok(!ids.has(plan.id))
      ids.add(plan.id)
      assert.equal(plan.id, s.id)
      assert.equal(plan.shop, s.shop)
      assert.equal(plan.goals.length, l.shifts.length === 1 ? 2 : 1)
      for (const objective of plan.goals) {
        assert.ok(objective)
        goals.add(objective.kind)
      }
      assert.equal(plan.guests[0].at, 0)
      assert.equal(plan.guests[0].friend, storyLead(l.level, part))
      assert.ok(plan.seats > 0 && plan.seats <= 3)
      assert.equal(
        plan.buckets.length,
        garden.unlockAtLevel.filter(
          (at, i) =>
            i >= ['forest', 'lake', 'east'].indexOf(plan.shop) * 3 &&
            i < (['forest', 'lake', 'east'].indexOf(plan.shop) + 1) * 3 &&
            at <= l.level,
        ).length,
      )
      assert.ok(plan.buckets.every((b) => p.garden.known.includes(b.id) && b.seconds > 0 && b.capacity > 0))
      const queue = plan.guests.map((g) =>
        g.orders.map((o) => o.bouquet.stems.map((stem) => [kind(stem.id) % 3, stem.count])),
      )
      assert.ok(!queues.has(JSON.stringify(queue)), s.id)
      queues.add(JSON.stringify(queue))
      for (const [i, g] of plan.guests.entries()) {
        const meet: Record<string, number> = config.service.meet
        assert.ok(meet[g.friend] <= l.level, g.friend + ' at ' + s.id)
        assert.ok(g.orders.length >= 1 && g.orders.length <= 3)
        assert.ok(g.at >= (plan.guests[i - 1]?.at ?? 0) && g.patience > 0)
      }
      for (const { bouquet: b, price } of orders(plan)) {
        assert.ok(validBouquet(b, p.garden.known))
        assert.ok(supplies('paper', l.level).includes(b.paper))
        assert.ok(supplies('ribbon', l.level).includes(b.ribbon))
        assert.ok(!b.charm || supplies('charm', l.level).includes(b.charm))
        assert.ok(studio.shapeAt[shapes.indexOf(b.shape)] <= l.level)
        assert.ok(Number.isInteger(price) && price >= 1)
      }
      assert.ok(plan.required > 0 && plan.required <= orders(plan).length)
      assert.ok(sum(orders(plan).map((o) => o.price)) <= s.firstWinTargetCoins)
      if (plan.limit) timed++
      const snapshot = createRun(plan)
      validateRun(snapshot)
      assert.deepEqual(bouquets(snapshot.plan).map(actionKey), bouquets(plan).map(actionKey))
      scheduled += orders(plan).length
      chapters[l.chapter - 1]++
      targets[l.chapter - 1] += s.targetSeconds
      prizes[l.chapter - 1] += s.firstWinTargetCoins
    }
  }
  assert.equal(queues.size, 144)
  assert.deepEqual(Object.keys(config.queues), [...ids])
  assert.deepEqual(chapters, [44, 48, 52])
  assert.deepEqual(targets, [66 * 60, 80 * 60, 95 * 60])
  assert.deepEqual(prizes, [7000, 10500, 14000])
  assert.equal(scheduled, 1788)
  assert.ok(timed > 0 && timed < queues.size / 4)
  assert.equal(goals.size, 10)
})

test('E · every title, focus, period, goal and all 144 shift lines are localised', () => {
  const p = through(75)
  try {
    for (const locale of ['ru', 'en'] as const) {
      setLanguage(locale)
      const storyLines = new Set<string>()
      for (const l of campaign) {
        for (const [i, s] of l.shifts.entries()) {
          const lines = [
            levelTitle(l.level),
            focus(l.level),
            story(l.level, i),
            periodName(l.level, i),
            ...goalLines(planFor(p, l.level, i)),
            ...levelGoalLines(p, l.level),
          ]
          assert.ok(
            lines.every((t) => t.length && !/undefined|NaN/.test(t)),
            s.id,
          )
          assert.ok(
            lines.every((t) => (locale === 'en' ? !/[А-Яа-яЁё]/.test(t) : /[А-Яа-яЁё]/.test(t))),
            s.id,
          )
          storyLines.add(story(l.level, i))
        }
      }
      assert.equal(storyLines.size, 144)
    }
  } finally {
    setLanguage('ru')
  }
  assert.equal(period(1), 'day')
  assert.deepEqual(
    [0, 1].map((i) => period(5, i)),
    ['morning', 'evening'],
  )
  assert.deepEqual(
    [0, 1, 2].map((i) => period(25, i)),
    ['morning', 'day', 'evening'],
  )
})

test('E · story introductions, six tickets, paired ribbons and rehearsals survive counter normalisation', () => {
  const p = through(75)
  const open = (n: number, i = 0) => createRun(planFor(p, n, i)).plan
  assert.deepEqual(
    bouquets(open(1)).map((b) => b.bySlot),
    [['daisy.white'], ['daisy.white'], ['daisy.white']],
  )
  assert.equal(new Set(bouquets(open(2)).map((b) => b.ribbon)).size, 2)
  assert.equal(first(open(3)).main, 'tulip.red')
  assert.equal(first(open(4)).stems.length, 2)
  assert.equal(first(open(8)).charm, 'leaf')
  assert.equal(open(9).seats, 3)
  assert.equal(first(open(11)).main, p.garden.active[2])
  assert.equal(first(open(12)).stems[0].count, 2)
  assert.equal(first(open(13)).stems.length, 3)
  assert.equal(open(14).guests[0].orders.length, 2)
  assert.equal(first(open(15)).shape, 'cloud')
  assert.equal(total(first(open(19))), 4)
  assert.equal(total(first(open(24))), 5)
  assert.deepEqual(last(open(24)), last(open(25, 2)))
  assert.equal(open(34).guests[0].orders.length, 3)
  assert.equal(first(open(40)).shape, 'waterfall')
  assert.deepEqual(
    open(43)
      .guests.slice(0, 3)
      .map((g) => g.orders.length),
    [2, 1, 3],
  )
  assert.deepEqual(last(open(49, 1)), last(open(50, 2)))
  for (const part of [0, 1])
    for (const g of open(59, part).guests) {
      const [a, b] = g.orders.map((o) => o.bouquet)
      assert.notEqual(a.ribbon, b.ribbon)
      assert.deepEqual({ ...a, ribbon: b.ribbon }, b)
    }
  assert.equal(first(open(65)).shape, 'crown')
  for (const part of [0, 1]) assert.equal(new Set(open(72, part).guests.map((g) => g.friend)).size, 8)
  assert.deepEqual(
    [0, 1, 2].map((i) => open(75, i).shop),
    ['forest', 'lake', 'east'],
  )
  const final = defaultFinale(p)
  assert.deepEqual({ ...last(open(74, 1)), name: final.name }, final)
  assert.deepEqual(last(open(75, 2)), final)
})

test('E · supporting cast and materials can vary without changing a rehearsal or the paired-ribbon challenge', () => {
  const p = through(75)
  for (let seed = 0; seed < 64; seed++) {
    const open = (level: number, part: number) => createRun(planFor(p, level, part, { seed })).plan
    assert.deepEqual(last(open(24, 0)), last(open(25, 2)))
    assert.deepEqual(last(open(49, 1)), last(open(50, 2)))
    for (const part of [0, 1])
      for (const g of open(59, part).guests) {
        const [a, b] = g.orders.map((o) => o.bouquet)
        assert.notEqual(a.ribbon, b.ribbon)
        assert.deepEqual({ ...a, ribbon: b.ribbon }, b)
      }
  }
})

test('D · a change of active variety carries through buckets and tickets without changing rank or price', () => {
  const p = through(5)
  const white = planFor(p)
  assert.ok(addVariety(p, 'daisy.yellow'))
  assert.ok(setWorking(p, 'daisy.yellow'))
  const yellow = planFor(p)
  assert.equal(yellow.buckets[0].id, 'daisy.yellow')
  assert.deepEqual(yellow.buckets[0], { ...white.buckets[0], id: 'daisy.yellow' })
  assert.deepEqual(
    orders(white).map((o) => o.price),
    orders(yellow).map((o) => o.price),
  )
  assert.ok(bouquets(yellow).some((b) => b.bySlot.includes('daisy.yellow')))
  assert.ok(!bouquets(yellow).some((b) => b.bySlot.includes('daisy.white')))
  assert.deepEqual(
    bouquets(planFor(p, 1)).map((b) => b.main),
    Array(3).fill('daisy.yellow'),
  )
  assert.ok(setWorking(p, 'daisy.white'))
  assert.deepEqual(planFor(p), white)
})

test('E · L75-S3 accepts a creative bouquet even from other shops, including five stems from an unupgraded bucket', () => {
  const p = through(74)
  const [daisy, , , lily, , , peony] = p.garden.active
  const samples: Bouquet[] = [
    bouquet([daisy], { name: 'Лея' }),
    bouquet(Array(5).fill(daisy), { name: 'Пять ромашек', shape: 'cloud' }),
    bouquet(Array(5).fill(peony), { name: 'Пять пионов', shape: 'crown' }),
    bouquet([daisy, lily, peony, lily, daisy], {
      name: 'Три главы',
      main: lily,
      shape: 'waterfall',
      paper: 'mint',
      ribbon: 'green',
      charm: 'leaf',
    }),
  ]
  for (const finale of samples) {
    const run = createRun(planFor(p, 75, 2, { finale }))
    const active = p.garden.active.slice()
    assert.deepEqual(last(run.plan), finale)
    assert.ok(
      validBouquet(
        finale,
        run.buckets.map((b) => b.id),
      ),
    )
    assert.equal(run.buckets.length, 3)
    serve(run, 0.75)
    assert.equal(run.status, 'won')
    assert.equal(run.score.lost, 0)
    assert.deepEqual(p.garden.active, active)
  }
  const locked = bouquet(['daisy.yellow'])
  assert.throws(() => planFor(p, 75, 2, { finale: locked }), /Unavailable/)
  assert.throws(() => planFor(p, 75, 2, { finale: bouquet([daisy], { paper: 'signature' }) }), /Unavailable/)
  assert.throws(() => planFor(p, 75, 2, { finale: bouquet([daisy], { charm: 'emblem' }) }), /Unavailable/)
})

test('E · prices for the first three stem counts and pin match all three shops', () => {
  for (const [i, prices] of [
    [5, 10, 19, 3],
    [8, 15, 28, 5],
    [10, 20, 38, 6],
  ].entries()) {
    for (let n = 1; n <= 3; n++) {
      const ids = Array(n).fill('daisy.white')
      assert.equal(basePrice(i, bouquet(ids)), prices[n - 1])
      assert.equal(basePrice(i, bouquet(ids, { charm: 'leaf' })), prices[n - 1] + prices[3])
    }
  }
})
