import assert from 'node:assert/strict'
import { test } from 'node:test'
import { language, setLanguage } from '../src/i18n'
import { config, species } from '../src/lb10/catalog'
import { act, advance, createRun } from '../src/lb10/counter'
import { intervals, mill } from '../src/lb10/counter-helpers'
import { completeAlbum, through } from '../src/lb10/fixtures'
import { letterId, syncFriends } from '../src/lb10/friends'
import { addVariety, setWorking } from '../src/lb10/garden'
import { planFor } from '../src/lb10/plan'
import { restoreBloom } from '../src/lb10/profile'
import {
  acceptLetter,
  board,
  deferLetter,
  deliverLetter,
  requestGreeting,
  visitFor,
  visitTiming,
} from '../src/lb10/requests'
import { story, storyLead } from '../src/lb10/story'

function localized(read: () => string | undefined) {
  const saved = language()
  try {
    setLanguage('ru')
    const ru = read() ?? ''
    setLanguage('en')
    return { ru, en: read() ?? '' }
  } finally {
    setLanguage(saved)
  }
}

const lines = (level: number, part: number) => localized(() => story(level, part))

test('Story · evening requests match the first ticket across seeds and changed working varieties', () => {
  const replay = completeAlbum()
  for (const id of ['daisy.yellow', 'lavender.lilac']) assert.ok(setWorking(replay, id))
  for (const { level, who, needs } of [
    { level: 12, who: 'marta', needs: ['lavender'] },
    { level: 13, who: 'rik', needs: ['daisy', 'lavender'] },
  ]) {
    assert.equal(storyLead(level, 1), who)
    for (const p of [through(level - 1), replay]) {
      const expected = needs.map((name) => p.garden.active[species.indexOf(name)]).sort()
      for (const seed of [config.service.seed, 42]) {
        const run = createRun(planFor(p, level, 1, { seed }), p.attempts + 1)
        const lead = run.guests[0]
        assert.equal(lead.friend, who)
        assert.equal(lead.orders.length, 1)
        assert.deepEqual([...lead.orders[0].bouquet.bySlot].sort(), expected)
      }
    }
  }
  const marta = lines(12, 1)
  assert.match(marta.ru, /веточка лаванды/i)
  assert.match(marta.en, /one lavender sprig/i)
  const rik = lines(13, 1)
  assert.match(rik.ru, /ромашк.*лаванд/i)
  assert.match(rik.en, /daisy.*lavender/i)
})

test('Story · the mill helps refill buckets after the last part of level 35', () => {
  const { ru, en } = lines(35, 2)
  assert.match(ru, /в[её]др/i)
  assert.match(en, /bucket/i)
  assert.equal(planFor(through(34), 35, 2).helpers[1], 0)
  const run = createRun(planFor(through(35), 36))
  assert.equal(run.plan.helpers[1], 1)
  const id = run.guests[0].orders[0].bouquet.bySlot[0]
  const bucket = run.buckets.find((b) => b.id === id)!
  assert.ok(act(run, { type: 'stem', id }).ok)
  // Exercise the same per-sale callback in isolation, with no timed growth.
  const every = intervals(run.plan)[1]
  assert.ok(every > 1)
  for (let i = 1; i < every; i++) mill(run, true)
  assert.equal(bucket.stock, bucket.capacity - 1)
  mill(run, true)
  assert.equal(bucket.stock, bucket.capacity)
})

test('Story · Rik points to the missed visit or the current letter step after reloading', () => {
  const id = letterId(67)
  const late = completeAlbum()
  assert.ok(acceptLetter(late, id))
  assert.ok(deliverLetter(late, id))
  const saved = restoreBloom(JSON.parse(JSON.stringify(late)))
  assert.equal(visitFor(saved, 47)?.friend, 'rik')
  const cue = localized(() => requestGreeting(saved, 'rik'))
  assert.match(cue.ru, /повтори.*1.*47/i)
  assert.match(cue.en, /replay.*47.*1/i)

  const p = through(67)
  addVariety(p, 'tulip.raspberry')
  p.friends.visits.push(47)
  syncFriends(p)
  assert.equal(visitFor(p, 47), undefined)
  const greeting = () => localized(() => requestGreeting(p, 'rik'))
  const waiting = greeting()
  assert.match(waiting.ru, /доск/)
  assert.match(waiting.en, /board/)
  assert.ok(acceptLetter(p, id))
  assert.equal(deliverLetter(p, id), undefined)
  assert.match(greeting().ru, /не хватает/)
  assert.match(greeting().en, /flowers I need/)
  assert.ok(deferLetter(p, id))
  assert.deepEqual(greeting(), waiting)
  assert.ok(acceptLetter(p, id))
  for (const flower of board(p).find((c) => c.id === id)!.missing) addVariety(p, flower)
  const ready = restoreBloom(JSON.parse(JSON.stringify(p)))
  const prompt = localized(() => requestGreeting(ready, 'rik'))
  assert.match(prompt.ru, /Вручить/)
  assert.match(prompt.en, /Deliver/)
  assert.ok(deliverLetter(ready, id))
  assert.equal(requestGreeting(ready, 'rik'), undefined)
})

test('Story · Mei can receive her letter before her first visit without triggering a replay hint', () => {
  const p = through(54)
  const card = board(p).find((c) => c.friend === 'mei')!
  assert.ok(acceptLetter(p, card.id))
  for (const flower of card.missing) addVariety(p, flower)
  assert.ok(deliverLetter(p, card.id))
  assert.equal(visitFor(p, 58), undefined)
  const hint = localized(() => requestGreeting(p, 'mei'))
  assert.match(hint.ru, /Ищи меня.*58/)
  assert.match(hint.en, /Look for me.*58/)
})

test('Story · Oli gives a letter milestone and no fixed deadline for the personal visit', () => {
  const early = through(43)
  addVariety(early, 'iris.peach')
  early.friends.visits.push(39)
  syncFriends(early)
  assert.ok(!board(early).some((c) => c.friend === 'oli'))
  const next = localized(() => requestGreeting(early, 'oli'))
  assert.match(next.ru, /после уровня 44/)
  assert.match(next.en, /after level 44/)

  const p = through(67)
  const specialVisit = visitFor(p, 68)!
  const r = createRun(planFor(p, 68, 0, { specialVisit }), p.attempts + 1)
  assert.equal(specialVisit.friend, 'oli')
  assert.equal(r.plan.guests[6].friend, 'oli')
  advance(r, specialVisit.at)
  assert.equal(r.special, 'pending')
  const first = config.social.arrival[0]
  assert.ok(specialVisit.at >= first)
  const when = localized(visitTiming)
  assert.match(when.ru, new RegExp(`не раньше.*${first}.*освобожусь.*место`, 'i'))
  assert.match(when.en, new RegExp(`at least ${first}.*free.*room`, 'i'))
})
