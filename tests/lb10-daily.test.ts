import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setLanguage } from '../src/i18n'
import { availableBoosters, newBoosters } from '../src/lb10/boosters'
import { campaign, cap, chapter, config, sum, varieties } from '../src/lb10/catalog'
import { act, advance, createRun } from '../src/lb10/counter'
import {
  claimCalendar,
  mailDay,
  mailDecorations,
  mailEvent,
  mailOpen,
  mailView,
  newMail,
  postalDecorName,
  rerollTask,
  updateMail,
  validateMail,
  type MailReward,
} from '../src/lb10/daily'
import { through } from '../src/lb10/fixtures'
import { addVariety, grow, harvest, plant, setWorking } from '../src/lb10/garden'
import { planFor } from '../src/lb10/plan'
import { fresh, restoreBloom, type Bloom } from '../src/lb10/profile'
import { startShift, finishShift } from '../src/lb10/session'
import {
  advanceCounter,
  categories,
  done,
  emptyCursor,
  taskAvailable,
  taskName,
  type Task,
  type TaskKey,
} from '../src/lb10/tasks'
import { serve } from './lb10-pace'

const time = (day: number, hour = 4) => new Date(2027, 0, 1 + day, hour, 0, 0, 0).getTime()
const reload = (p: Bloom) => restoreBloom(JSON.parse(JSON.stringify(p)))
const inventory = (p: Bloom) => sum(Object.values(p.boosters))

function clean(level: number) {
  const p = through(level)
  p.coins = p.sun = 0
  // The seven-day ledger starts at zero, excluding the story's six-heart reward.
  p.boosters = newBoosters()
  p.boosterChoices = 0
  assert.equal(inventory(p), 0)
  return p
}

function findDay(p: Bloom, id: TaskKey, after = 0) {
  for (let d = after; d < after + 30; d++) if (mailView(p, time(d)).tasks.some((t) => t.id === id)) return d
  throw Error('Unavailable mail goal ' + id)
}

// Exercise the counter itself. Only mail credits reach the wallet in this
// fixture, keeping the seven-day totals independent of shift pay and quests.
function earnDay(p: Bloom, now: number) {
  const rewards: MailReward[] = []
  for (const level of [4, 1, 3, 2, 6, 8, 11, 13, 14, 15, 19, 26, 51, 4, 8, 15, 19, 26, 51, 4, 4, 4]) {
    if (level > cap(p.cleared)) continue
    const run = createRun(planFor(p, level, 0), ++p.attempts)
    serve(run, 0.5)
    assert.equal(run.status, 'won')
    rewards.push(...mailEvent(p, now, { type: 'counter', run }))
    assert.deepEqual(mailEvent(p, now, { type: 'counter', run }), [])
    rewards.push(...mailEvent(p, now, { type: 'win', run }))
    assert.deepEqual(mailEvent(p, now, { type: 'win', run }), [])
    if (mailView(p, now).completed >= 2) return rewards
  }
  throw Error('Unreachable daily tasks ' + JSON.stringify(mailView(p, now).tasks))
}

test('G · reload during the last hand-off retains mail details without paying again', () => {
  let p = clean(9)
  const now = time(findDay(p, 'streak'))
  assert.ok(startShift(p, planFor(p, 9)))
  serve(p.run!, 0.5)
  assert.equal(p.run!.status, 'won')
  const rewards = mailEvent(p, now, { type: 'counter', run: p.run! })
  assert.ok(rewards.some((x) => x.kind === 'coins'))
  const paid = p.coins
  const bad = structuredClone(p)
  bad.run!.post![0].amount = -1
  assert.throws(() => reload(bad), /Invalid postal reward/)
  p = reload(p)
  assert.deepEqual(p.run?.post, rewards)
  assert.deepEqual(mailEvent(p, now, { type: 'counter', run: p.run! }), [])
  assert.equal(p.coins, paid)
  const total = [...rewards, ...mailEvent(p, now, { type: 'win', run: p.run! })]
  const prior = p.coins
  const payout = finishShift(p)!
  assert.deepEqual(payout.post, total)
  p = reload(p)
  assert.deepEqual(p.payout?.post, total)
  assert.equal(finishShift(p), undefined)
  assert.equal(p.coins, prior + payout.coins)
})

test('G · local 04:00 boundary, one claim after long absences, no calendar rewind on a clock rollback', () => {
  const locked = fresh()
  assert.equal(mailOpen(locked), false)
  assert.equal(updateMail(locked, time(0)), false)
  assert.equal(claimCalendar(locked, time(0)), undefined)
  assert.equal(mailView(locked, time(0)).open, false)
  assert.deepEqual(locked.mail, newMail())
  let p = clean(4)
  assert.equal(mailOpen(p), true)
  assert.equal(mailDay(time(0) - 1), mailDay(time(-1)))
  assert.equal(mailDay(time(0)), mailDay(time(-1)) + 1)
  assert.equal(updateMail(p, time(0) - 1), true)
  assert.deepEqual(claimCalendar(p, time(0) - 1), { kind: 'coins', amount: 30 })
  assert.equal(claimCalendar(p, time(0) - 1), undefined)
  p = reload(p)
  assert.deepEqual(claimCalendar(p, time(0)), { kind: 'booster', id: 'clock', amount: 1 })
  assert.equal(claimCalendar(p, time(-365)), undefined)
  assert.equal(mailView(p, time(-1)).loginDay, 2)
  assert.equal(mailView(p, time(500)).loginDay, 3)
  assert.deepEqual(claimCalendar(p, time(500)), { kind: 'coins', amount: 60 })
  assert.equal(claimCalendar(reload(p), time(1)), undefined)
  assert.equal(claimCalendar(p, time(500)), undefined)
  assert.equal(p.coins, 90)
  assert.equal(p.boosters.clock, 1)
  assert.equal(p.mail.activeDays, 0)
  assert.throws(() => mailDay(NaN))
})

test('G · local dates remain stable through short and long daylight-saving days', () => {
  const prior = process.env.TZ
  try {
    process.env.TZ = 'America/New_York'
    for (const [month, day] of [
      [2, 10],
      [10, 3],
    ]) {
      const before = new Date(2024, month, day, 3, 59, 59, 999).getTime()
      const boundary = new Date(2024, month, day, 4, 0, 0, 0).getTime()
      const previous = new Date(2024, month, day - 1, 4, 0, 0, 0).getTime()
      assert.equal(mailDay(before), mailDay(previous))
      assert.equal(mailDay(boundary), mailDay(previous) + 1)
    }
  } finally {
    if (prior === undefined) delete process.env.TZ
    else process.env.TZ = prior
  }
})

test('G · sums at seven visits from zero in each chapter with all tasks auto-paid and no energy or purchases', () => {
  for (const [i, level] of [4, 25, 50].entries()) {
    let p = clean(level)
    for (let d = 0; d < 7; d++) {
      const now = time(d)
      const view = mailView(p, now)
      assert.equal(view.loginDay, d + 1)
      assert.equal(view.calendar.length, 7)
      assert.equal(view.tasks.length, 3)
      assert.equal(view.canClaim, true)
      const choice = availableBoosters(p).at(-1)
      assert.ok(claimCalendar(p, now, choice))
      assert.equal(claimCalendar(p, now, choice), undefined)
      const rewards = earnDay(p, now)
      assert.equal(rewards.filter((r) => r.kind === 'stamp').length, 1)
      assert.equal(rewards.filter((r) => r.kind === 'coins').length, 1)
      assert.equal(rewards.filter((r) => r.kind === 'sun').length, 1)
      assert.equal(p.mail.activeDays, d + 1)
      assert.equal(mailView(p, now).stamps, (d + 1) % 4)
      validateMail(p)
      p = reload(p)
    }
    assert.equal(p.coins, [320, 480, 640][i])
    assert.equal(p.sun, 9)
    assert.equal(inventory(p), 4)
    if (i === 0) assert.equal(p.boosters.clock, 4)
    assert.equal(p.mail.activeDays, 7)
    assert.deepEqual(mailDecorations(p), ['sign'])
    assert.equal(mailView(p, time(6)).canClaim, false)
    const next = mailView(p, time(7))
    assert.equal(next.loginDay, 1)
    assert.equal(next.stamps, 3)
    assert.equal(next.canClaim, true)
  }
})

test('G · late claims follow the current chapter, already earned gifts and same-day tasks are preserved', () => {
  let p = clean(24)
  const day = mailView(p, time(0))
  assert.equal(day.taskCoins, 20)
  claimCalendar(p, time(0))
  const stage = p.mail
  const next = clean(25)
  next.mail = stage
  p = reload(next)
  const updated = mailView(p, time(0))
  assert.equal(updated.taskCoins, 30)
  assert.deepEqual(
    updated.tasks.map((t) => t.target),
    day.tasks.map((t) => t.target),
  )
  assert.deepEqual(updated.calendar[0].gift, { kind: 'coins', amount: 30 })
  assert.equal(claimCalendar(p, time(0)), undefined)
  claimCalendar(p, time(1))
  assert.deepEqual(claimCalendar(p, time(2)), { kind: 'coins', amount: 90 })
  claimCalendar(p, time(3))
  claimCalendar(p, time(4))
  assert.equal(claimCalendar(p, time(5)), undefined)
  assert.equal(claimCalendar(p, time(5), 'magic'), undefined)
  assert.equal(mailView(p, time(5)).canClaim, true)
  assert.deepEqual(claimCalendar(p, time(5), 'bee'), { kind: 'booster', id: 'bee', amount: 1 })
  assert.equal(claimCalendar(p, time(5), 'cookie'), undefined)
  assert.equal(p.boosters.bee, 1)
  assert.equal(p.boosters.cookie, 1)
})

test('G · exactly one free swap of an unfinished task, no replay after a clock rollback or reload', () => {
  let p = clean(25)
  const initial = mailView(p, time(0))
  assert.equal(rerollTask(p, time(0), -1), false)
  assert.equal(rerollTask(p, time(0), 3), false)
  assert.equal(rerollTask(p, time(0), 1), true)
  assert.notEqual(mailView(p, time(0)).tasks[1].id, initial.tasks[1].id)
  assert.equal(rerollTask(p, time(0), 0), false)
  p = reload(p)
  assert.equal(rerollTask(p, time(-1), 2), false)
  assert.equal(rerollTask(p, time(1), 0), true)
  assert.equal(p.sun + p.coins, 0)
  earnDay(p, time(2))
  const done = mailView(p, time(2)).tasks.findIndex((t) => t.done)
  assert.equal(rerollTask(p, time(2), done), false)
  assert.equal(p.mail.replaced, false)
})

test('G · the eighth parcel unlocks the golden postbox and the ninth still grants a booster with no duplicate decor', () => {
  let p = clean(4)
  for (let day = 1; day <= 36; day++) {
    const now = time(day * 3)
    const credits = earnDay(p, now)
    assert.equal(credits.filter((r) => r.kind === 'booster').length, Number(day % 4 === 0))
    assert.equal(credits.filter((r) => r.kind === 'decor').length, Number(day % 4 === 0 && day <= 32))
    assert.equal(mailDecorations(p).length, Math.min(8, Math.floor(day / 4)))
    if (day === 32) assert.equal(mailDecorations(p).at(-1), 'goldenPost')
    p = reload(p)
  }
  assert.equal(p.mail.activeDays, 36)
  assert.equal(inventory(p), 9)
  assert.equal(p.coins, 36 * 20)
  assert.equal(p.sun, 36)
  assert.equal(mailView(p, time(108)).parcels, 9)
  assert.deepEqual(mailDecorations(p), config.mail.parcels)
  assert.equal(mailView(p, time(108)).loginDay, 1)
})

test('G · all three tasks give exactly two wallet rewards and one thank-you in any completion order', () => {
  const p = clean(10)
  const day = findDay(p, 'album')
  assert.deepEqual(mailEvent(p, time(day), { type: 'album' }), [{ kind: 'coins', amount: 20 }])
  assert.deepEqual(mailEvent(p, time(day), { type: 'album' }), [])
  const rewards = earnDay(p, time(day))
  for (let i = 0; i < 5 && mailView(p, time(day)).completed < 3; i++) {
    for (const level of [1, 2, 3, 4, 6, 8]) {
      const run = createRun(planFor(p, level, 0), ++p.attempts)
      serve(run, 0.5)
      rewards.push(...mailEvent(p, time(day), { type: 'win', run }))
    }
  }
  assert.equal(mailView(p, time(day)).thanks, true)
  assert.equal(rewards.filter((r) => r.kind === 'thanks').length, 1)
  assert.equal(p.coins, 20)
  assert.equal(p.sun, 1)
  assert.equal(p.mail.activeDays, 1)
})

test('G · real free planting, growth, harvest, working colour and garden arrangements meet their own objectives', () => {
  const p = clean(5)
  let d = findDay(p, 'plant')
  const before = p.sun
  assert.equal(plant(p, 'daisy.yellow'), 'planted')
  mailEvent(p, time(d), { type: 'plant', cost: before - p.sun })
  assert.equal(p.mail.tasks[1].progress, 1)
  d = findDay(p, 'harvest', d + 1)
  assert.ok(grow(p.garden, ++p.attempts))
  assert.equal(harvest(p, p.garden.pots[0].serial), 'daisy.yellow')
  mailEvent(p, time(d), { type: 'harvest' })
  assert.equal(p.mail.tasks[1].progress, 1)
  d = findDay(p, 'working', d + 1)
  assert.ok(setWorking(p, 'daisy.yellow'))
  mailEvent(p, time(d), { type: 'working' })
  assert.equal(p.mail.tasks[1].progress, 1)
  assert.equal(p.sun, 0)
  assert.equal(p.coins, 60)
  const q = clean(15)
  for (const id of ['bed', 'fullBed', 'harmony'] as const) {
    d = findDay(q, id, d + 1)
    const before = structuredClone(q.garden.beds)
    q.garden.beds[0] = q.garden.known.slice(0, 3)
    mailEvent(q, time(d), { type: 'bed', before })
    assert.equal(q.mail.tasks[1].progress, 1, id)
    q.garden.beds[0] = []
  }
  assert.equal(q.coins, 60)
  assert.equal(q.sun, 0)
})

test('G · a full album never receives unachievable seed or harvest goals, even on a reroll', () => {
  const p = clean(75)
  for (const v of varieties) addVariety(p, v.id)
  assert.equal(p.garden.known.length, 117)
  p.sun = 0
  for (let day = 0; day < 35; day++) {
    const view = mailView(p, time(day))
    assert.ok(view.tasks.every((t) => taskAvailable(p, t.id)))
    assert.ok(!['harvest', 'plant'].includes(view.tasks[1].id))
    assert.ok(rerollTask(p, time(day), 1))
    assert.ok(!['harvest', 'plant'].includes(mailView(p, time(day)).tasks[1].id))
    if (day < 7) earnDay(p, time(day))
  }
  assert.equal(p.sun, 7)
  const q = clean(5)
  assert.equal(plant(q, 'daisy.yellow'), 'planted')
  const d = findDay(q, 'harvest')
  grow(q.garden, ++q.attempts)
  assert.ok(harvest(q, q.garden.pots[0].serial))
  assert.notEqual(mailView(q, time(d)).tasks[1].id, 'harvest')
  assert.equal(q.mail.replaced, false)
})

test('G · any newly unlocked level can earn an active day using only available ordinary bouquets', () => {
  for (let n = 4; n <= 75; n++) {
    const p = clean(n)
    for (const day of [0, 1, 5, 8, 11]) {
      const view = mailView(p, time(day))
      assert.ok(view.tasks.every((t) => taskAvailable(p, t.id)))
      const rewards = earnDay(p, time(day))
      assert.equal(rewards.filter((r) => r.kind === 'stamp').length, 1)
      validateMail(p)
    }
    assert.equal(p.mail.activeDays, 5)
  }
})

test('G · an idle free shift, failed run and stale deliveries grant no tasks', () => {
  const p = clean(25)
  const now = time(0)
  updateMail(p, now)
  const empty = createRun({ ...planFor(p, 1), free: true }, ++p.attempts)
  advance(empty, 1e4)
  assert.equal(empty.status, 'won')
  assert.equal(empty.score.served, 0)
  assert.deepEqual(mailEvent(p, now, { type: 'win', run: empty }), [])
  const stale = createRun(planFor(p, 1), ++p.attempts)
  serve(stale, 0.5)
  const failed = createRun(planFor(p, 1), ++p.attempts)
  advance(failed, 1e4)
  assert.equal(failed.status, 'failed')
  assert.deepEqual(mailEvent(p, now, { type: 'win', run: failed }), [])
  assert.deepEqual(mailEvent(p, now, { type: 'counter', run: stale }), [])
  assert.deepEqual(mailEvent(p, now, { type: 'win', run: stale }), [])
  assert.ok(p.mail.tasks.every((t) => t.progress === 0))
  assert.equal(p.coins + p.sun, 0)
})

test('G · all 30 task templates are reachable and translated, including minimum unlocks in each chapter', () => {
  const keys = categories.flatMap((category) => Object.keys(config.mail.templates[category])) as TaskKey[]
  assert.equal(keys.length, 30)
  assert.equal(new Set(keys).size, keys.length)
  const targets = {
    ...config.mail.templates.shop,
    ...config.mail.templates.garden,
    ...config.mail.templates.mastery,
  }
  for (const level of [4, 7, 12, 13, 14, 18, 24, 25, 49, 50, 75]) {
    const p = clean(level),
      index = chapter(level) - 1
    const tasks: Task[] = keys
      .filter(
        (id) =>
          taskAvailable(p, id) &&
          !['harvest', 'plant', 'working', 'bed', 'fullBed', 'harmony', 'album'].includes(id),
      )
      .map((id) => ({ id, target: targets[id][index], progress: 0, seen: [] }))
    const cursor = emptyCursor()
    for (const l of campaign.slice(0, cap(level))) {
      const run = createRun(planFor(p, l.level, 0), ++p.attempts)
      serve(run, 0.5)
      advanceCounter(tasks, cursor, index, run, true)
    }
    assert.deepEqual(
      tasks.filter((t) => !done(t)).map((t) => t.id),
      [],
      'Unreachable goals at ' + level,
    )
  }
  try {
    for (const locale of ['ru', 'en'] as const) {
      setLanguage(locale)
      const texts = [...keys.map((k) => taskName(k, 0)), ...config.mail.parcels.map(postalDecorName)]
      assert.ok(texts.every((t) => (locale === 'en' ? !/[А-Яа-яЁё]/.test(t) : /[А-Яа-яЁё]/.test(t))))
    }
  } finally {
    setLanguage('ru')
  }
})

test('G · a shift across the 04:00 boundary uses only new receipts and cannot count an old win twice', () => {
  const p = clean(4)
  const d = findDay(p, 'customers')
  const now = time(d)
  const run = createRun(planFor(p, 1), ++p.attempts)
  for (const action of [
    { type: 'stem', id: 'daisy.white' },
    { type: 'paper', id: 'cream' },
    { type: 'ribbon', id: 'red' },
    { type: 'give', guest: 1 },
  ] as const) {
    assert.ok(act(run, action).ok)
    advance(run, run.tray.left)
  }
  mailEvent(p, now, { type: 'counter', run })
  assert.equal(p.mail.tasks[0].progress, 1)
  const after = time(findDay(p, 'customers', d + 1))
  assert.equal(p.mail.tasks[0].progress, 0)
  assert.deepEqual(mailEvent(p, after, { type: 'counter', run }), [])
  serve(run, 0.75)
  mailEvent(p, after, { type: 'win', run })
  assert.equal(p.mail.tasks[0].progress, 2)
  assert.deepEqual(mailEvent(p, after, { type: 'win', run }), [])
  assert.deepEqual(mailEvent(p, after, { type: 'counter', run }), [])
  assert.equal(p.mail.tasks[0].progress, 2)
})

test('G · corrupt rewards, receipt cursors and impossible task counters are rejected on load', () => {
  const p = clean(25)
  claimCalendar(p, time(0))
  for (const corrupt of [
    (x: Bloom) => {
      x.mail.history[0].amount = 1000000
    },
    (x: Bloom) => {
      x.mail.tasks[0].progress = -1
    },
    (x: Bloom) => {
      x.mail.tasks[1].target++
    },
    (x: Bloom) => {
      x.mail.cursor.attempt = x.attempts + 1
    },
    (x: Bloom) => {
      x.mail.tasks.reverse()
    },
    (x: Bloom) => {
      x.mail.activeDays = -1
    },
    (x: Bloom) => {
      x.mail.day = NaN
    },
  ]) {
    const copy = structuredClone(p)
    corrupt(copy)
    assert.throws(() => validateMail(copy))
  }
})
