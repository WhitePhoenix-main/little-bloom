import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { setLanguage } from '../src/i18n'
import { harmonyName, harmonyHint, placeFlower } from '../src/lb10/beds'
import { goalLines } from '../src/lb10/campaign'
import {
  campaign,
  catalog,
  config,
  harmonyKeys,
  materialIds,
  materialName,
  sections,
  shapeName,
  shapes,
  shiftsText,
  species,
  varietyName,
} from '../src/lb10/catalog'
import { advance, createRun } from '../src/lb10/counter'
import { buy, gearFor } from '../src/lb10/equipment'
import { through } from '../src/lb10/fixtures'
import { freePlan } from '../src/lb10/free'
import { friendIds, friendInfo } from '../src/lb10/friends'
import { goalHint } from '../src/lb10/goalHints'
import { planFor } from '../src/lb10/plan'
import { board } from '../src/lb10/requests'
import { focus, levelTitle, periodName, story } from '../src/lb10/story'
import { installStudio } from '../src/lb10/studio'
import { categories, taskName, type TaskKey } from '../src/lb10/tasks'
import { UI } from '../src/lb10/ui'

const hooks = registerHooks({
  load(url, context, next) {
    return url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context)
  },
})
const [{ failureSummary }, { installWorld }, { installEstateGarden }, { installFree }] = await Promise.all([
  import('../src/lb10/shiftFeedback'),
  import('../src/lb10/world'),
  import('../src/lb10/estateGarden'),
  import('../src/lb10/freeView'),
]).finally(() => hooks.deregister())

const locales = ['ru', 'en'] as const
afterEach(() => setLanguage('ru'))
const visible = (raw: string) =>
  raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

test('locale • campaign, goals, garden, mail templates and friends follow the active language', () => {
  const profile = through(campaign.length)
  const plans = campaign.flatMap(({ level, shifts }) =>
    shifts.map((_, part) => planFor(profile, level, part)),
  )
  const tasks = categories.flatMap((category) => Object.keys(config.mail.templates[category]) as TaskKey[])
  const materials = sections.flatMap((group) => materialIds(group).map((id) => ({ group, id })))
  for (const language of locales) {
    setLanguage(language)
    const data = {
      titles: campaign.map(({ level }) => levelTitle(level)),
      focus: campaign.map(({ level }) => focus(level)),
      stories: plans.map((plan) => story(plan.level, plan.part)),
      periods: plans.map((plan) => periodName(plan.level, plan.part)),
      goals: plans.flatMap(goalLines),
      hints: plans.flatMap((plan) => plan.goals.flatMap((t) => (t ? [goalHint(t, plan)] : []))),
      varieties: [...catalog.keys()].map(varietyName),
      shapes: shapes.map(shapeName),
      materials: materials.map(({ group, id }) => materialName(group, id)),
      harmonies: harmonyKeys.map(harmonyName),
      bedHints: harmonyKeys.map(harmonyHint),
      letters: board(profile).map((card) => card.title),
      tasks: [0, 1, 2].flatMap((index) => tasks.map((id) => taskName(id, index))),
      friends: friendIds.flatMap((id) => {
        const { line, place, bonus } = friendInfo(id)
        return [line, place, bonus]
      }),
      counts: [0, 1, 2, 4, 5, 11, 12, 13, 14, 21, 22, 25, 101, 112].map(shiftsText),
    }

    for (const [section, entries] of Object.entries(data)) {
      assert(entries.length > 0, section)
      for (const [i, text] of entries.entries()) {
        const key = language + ' ' + section + ' ' + i
        assert(text?.trim(), key)
        assert.doesNotMatch(text, /undefined|\bnull\b|NaN/, key)
        // Only built-in text. Player names and custom bouquet titles stay unchanged.
        assert.doesNotMatch(text, language === 'en' ? /[а-яё]/i : /[a-z]/i, key + ' ' + text)
      }
    }
    assert.equal(new Set(data.varieties).size, catalog.size)
    for (const id of ['shifts', 'precision', 'hospitality'] as const) {
      assert.match(taskName(id, 0), language === 'ru' ? /успешные смены/i : /productive shifts/i)
    }
    if (language === 'en') assert.doesNotMatch(data.stories.join(' '), /\bpins?\b/i)
    assert.deepEqual(
      [1, 2, 11, 21].map(shiftsText),
      language === 'ru'
        ? ['1 смена', '2 смены', '11 смен', '21 смена']
        : ['1 shift', '2 shifts', '11 shifts', '21 shifts'],
    )
  }
})

test('locale • the failure heading counts guests who left, independently of seats', () => {
  const p = through(campaign.length)
  const finales = campaign.filter(({ level }) => level % config.rules.chapterSize === 0)
  // The third level allows one departure. Finales all allow none.
  for (const { level, shifts } of [...finales, campaign[2]]) {
    const run = createRun(planFor(p, level, shifts.length - 1))
    assert(run.plan.seats > 1)
    advance(run, 1000)
    assert.equal(run.failure, 'lost', run.plan.id)
    assert.equal(run.score.lost, level === 3 ? 2 : 1, run.plan.id)
    for (const lang of locales) {
      setLanguage(lang)
      const single = lang === 'ru' ? 'Гость не дождался' : 'The guest ran out of patience'
      const plural = lang === 'ru' ? 'Гости не дождались' : 'Guests ran out of patience'
      assert(
        failureSummary(run, p.wins).includes('<h2>' + (run.score.lost === 1 ? single : plural) + '</h2>'),
      )
    }
  }
})

// Render the real views in memory. No animation, timers, storage or browser are needed.
function screen() {
  const profile = through(campaign.length)
  const ui: UI = Object.assign(Object.create(UI.prototype), { views: {}, actions: {}, p: profile, stack: [] })
  installStudio(ui)
  installWorld(ui)
  installEstateGarden(ui)
  installFree(ui, () => false)
  const html = (page: string, id = '0', pick = '') => ui.views[page].html({ page, id, pick, scroll: {} })
  return { profile, html }
}

test('locale • the last swatch agrees with the flower name in all nine album pages', () => {
  const { html } = screen()
  for (const lang of locales) {
    setLanguage(lang)
    for (const [i, id] of species.entries()) {
      const card = html('colors', 'album:' + i).match(
        /<button[^>]+data-id="[^"]+\.legend"[^>]*>.*?<\/button>/s,
      )?.[0]
      assert(card, id)
      const masculine = ['tulip', 'iris', 'peony'].includes(id)
      const expected = lang === 'en' ? 'Legendary' : masculine ? 'Легендарный' : 'Легендарная'
      assert.equal(visible(card), expected)
      assert(card.includes('aria-label="' + expected + ' '))
    }
  }
})

test('locale • decimal separator, partly filled flower beds and removal controls', () => {
  const { profile, html } = screen()
  assert(buy(profile, 'bed', 0))
  const [bucket] = gearFor(profile, 'forest', ['daisy.white']).buckets
  assert(!Number.isInteger(bucket.seconds))
  for (const [i, id] of ['daisy.white', 'tulip.red'].entries()) {
    assert(placeFlower(profile, 0, id, i))
    for (const lang of locales) {
      setLanguage(lang)
      const ru = lang === 'ru'
      const display = html('decor')
      const remove = ru ? 'Убрать сорт «Белая ромашка»' : 'Remove White daisy'
      assert(display.includes('aria-label="' + remove + '" title="' + remove + '"'))
      assert(
        visible(display).includes(
          (ru ? 'Выбрано сортов' : 'Varieties chosen') + ' · ' + (i + 1) + '/' + config.rules.maxTypes,
        ),
      )
      const refill = String(bucket.seconds).replace('.', ru ? ',' : '.') + (ru ? ' с' : ' s')
      assert(visible(html('working')).includes(refill))
    }
  }
})

test('locale • the free shop preview states the required deliveries, separately from current progress', () => {
  const { profile, html } = screen()
  for (const difficulty of [0, 1, 2] as const) {
    const plan = freePlan(profile, 'own', difficulty, 'flora')
    const count = plan.guests.flatMap((g) => g.orders).length
    for (const lang of locales) {
      setLanguage(lang)
      const markup = html('free', 'own', difficulty + '.flora')
      const button = markup.match(/<button[^>]+data-act="day-info"[\s\S]*?<\/button>/)?.[0]
      assert(button)
      const ru = lang === 'ru'
      const metric = plan.required + (ru ? ' из ' : ' of ') + count
      const goal = ru ? 'Для наград нужно ' + metric : 'Deliver ' + metric + ' for rewards'
      const label =
        (ru ? 'Награды за смену · Выдайте минимум ' : 'Shift rewards · Deliver at least ') + metric
      assert(visible(button).startsWith(goal))
      assert(button.includes('aria-label="' + label + '" title="' + label + '"'))
    }
  }
})
