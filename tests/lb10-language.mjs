import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import data from '../BALANCE.json' with { type: 'json' }
import { inBrowser } from './lb10-browser.mjs'

// node tests/lb10-language.mjs
// Screens are opened directly in the QA build. Only the last check starts a shift.
// The earned save stays on disk unchanged. No persistent user browser is involved.
const { free, counter, boosters, social, studio } = data.bloom
const extra = '&clock=manual'
const mobile = [844, 390]
const locales = ['ru', 'en']
const views = [
  ['world', ''],
  ['settings', 'settings'],
  ['recovery', 'settings,saves'],
  ['mail', 'mail,mailTab:calendar'],
  ['mail', 'mail,mailTab:tasks'],
  ['mail', 'mail,mailTab:parcels'],
  ['board', 'board'],
  ['friends', 'friends'],
  ['meet', 'friends,meet:lea'],
  ['garden', 'garden'],
  ['workGarden', 'garden,work-garden'],
  ['album', 'garden,album'],
  ['fountain', 'garden,fountain'],
  ['breeding', 'garden,breeding'],
  ['decor', 'garden,decor:0'],
  ['trade', 'garden,decor:0,trade:0'],
  ['harmonies', 'garden,decor:0,harmonies:0'],
  ['greenhouse', 'garden,greenhouse'],
  ['colors', 'garden,catalogue'],
  ['upgrades', 'upgrades:0'],
  ['upgrades', 'upgrades:2'],
  ['prepare', 'prepare:2.0'],
  ['prepare', 'prepare:75.2'],
  ['free', 'free:own.2,event:flora'],
  ['day-info', 'free:own.2,day-info'],
  ['boosters', 'free:own.2,boosters:prep'],
  ['pavilion', 'pavilion'],
  ['display', 'pavilion,display'],
  ['stock', 'pavilion,stock'],
  ['sets', 'pavilion,sets'],
  ['shop-decor', 'pavilion,shop-decor'],
  ['reputation', 'pavilion,reputation'],
  ['invest', 'pavilion,invest'],
  ['rename-shop', 'pavilion,rename-shop'],
]
const summary = { states: [], days: [] }
const language = async (page, lang) =>
  page.evaluate((lang) => {
    if (document.documentElement.lang !== lang) window.bloom.act('language')
    if (document.documentElement.lang !== lang) throw Error('Language did not switch')
  }, lang)

async function scan(open) {
  const s = await open({ size: mobile, fixture: 'level-75', extra })
  // This fixture has no player-authored captions and uses the default shop sign.
  for (const lang of locales) {
    await language(s.page, lang)
    const result = await s.page.evaluate((views) => {
      const ui = window.bloom
      return views.map(([page, path]) => {
        ui.until('world')
        if (path)
          for (const key of path.split(',')) {
            const [action, id = ''] = key.split(':')
            ui.act(action, id)
          }
        if (ui.top.page !== page) throw Error(path + ' opened ' + ui.top.page)
        const h = ui.screen
        const values = [
          h.innerText,
          ...Array.from(h.querySelectorAll('[title],[aria-label],[aria-description],[placeholder]')).flatMap((e) =>
            ['title', 'aria-label', 'aria-description', 'placeholder'].map((k) => e.getAttribute(k) || ''),
          ),
        ]
        const lang = document.documentElement.lang
        if (path === 'mail,mailTab:calendar') {
          for (const n of [1, 3, 5, 7]) {
            const tile = h.querySelector('[data-day="' + n + '"]')
            const name = tile.getAttribute('aria-label')
            const currency =
              n === 7 ? (lang === 'ru' ? 'Солнышки' : 'Sunshine') : lang === 'ru' ? 'Монеты' : 'Coins'
            if (name !== tile.title || !name.includes(currency + ' · ' + tile.querySelector('strong').innerText))
              throw Error('Calendar label · ' + name)
          }
        }
        if (path === 'mail,mailTab:tasks') {
          for (const row of h.querySelectorAll('.post-task')) {
            const label = row.querySelector('.post-meter').getAttribute('aria-label')
            if (label !== row.querySelector('.post-title').textContent) throw Error('Task label · ' + label)
          }
        }
        const mismatches = values.filter((x) =>
          lang === 'en' ? /[\u0400-\u04ff]/.test(x) : /[a-z]{3}/i.test(x.replaceAll('Little Bloom', '')),
        )
        const controls = Array.from(h.querySelectorAll('button:enabled,input:not([disabled])')).filter(
          (e) => e.clientWidth > 0,
        )
        const missing = controls
          .filter(
            (e) =>
              !/[a-z\u0400-\u04ff]/i.test(
                e.getAttribute('aria-label') ||
                  e.innerText?.trim() ||
                  e.getAttribute('title') ||
                  e.getAttribute('placeholder') ||
                  '',
              ),
          )
          .map((e) => [e.dataset.act, e.dataset.id])
        return { lang, page, path, controls: controls.length, mismatches, missing }
      })
    }, views)
    for (const state of result) {
      assert.deepEqual(state.mismatches, [], JSON.stringify(state))
      assert.deepEqual(state.missing, [], JSON.stringify(state))
    }
    summary.states.push(...result)
  }
  await s.page.close()
}

const clock = (seconds) => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
const click = (s, action, id = '') =>
  s
    .find(action, id)
    .first()
    .evaluate((button) => {
      if (button.disabled) throw Error(button.dataset.act + ' disabled')
      button.click()
    })
// Labels that depend on the current state are checked against what is visible.
async function stateLabels(open, lang) {
  const s = await open({ lang, size: [568, 320], fixture: 'level-10', extra })
  const { page, find, top } = s
  const ru = lang === 'ru'
  const read = (button) =>
    button.evaluate((e) => ({
      label: e.getAttribute('aria-label'),
      title: e.title,
      pressed: e.getAttribute('aria-pressed'),
      text: e.innerText.trim(),
      id: e.dataset.id,
    }))
  const check = (button, label) => {
    assert.equal(button.label, label)
    assert.equal(button.title, label)
    assert(label.includes(button.text) && button.text.length)
  }
  await page.evaluate(() => window.bloom.act('settings'))
  const toggles = []
  for (const [action, name] of [
    ['music', ru ? 'Музыка' : 'Music'],
    ['effects', ru ? 'Звуки' : 'Effects'],
  ]) {
    for (const on of [true, false]) {
      const current = await read(find(action))
      const state = ru ? (on ? 'Вкл.' : 'Выкл.') : on ? 'On' : 'Off'
      check(current, name + ' · ' + state)
      assert.equal(current.pressed, String(on))
      toggles.push(current)
      await click(s, action)
    }
  }
  await page.evaluate(() => {
    window.bloom.until('world')
    window.bloom.act('zone', '0')
  })
  const rail = top.locator('.level-rail:not([hidden])')
  await rail.waitFor({ state: 'visible' })
  const sealed = rail.locator('[data-act="locked"]')
  if (!(await sealed.count())) await click(s, 'later')
  const medal = await read(sealed.first())
  assert.equal(Number(medal.id) + 1, Number(medal.text))
  assert.equal(medal.title, medal.label)
  assert(medal.label.startsWith(medal.text + ' · '))
  assert(
    medal.label.endsWith(
      ru ? 'Откроется после уровня ' + medal.id : 'Complete level ' + medal.id + ' to unlock',
    ),
  )

  await page.evaluate(() => window.bloom.act('greenhouse'))
  await click(s, 'gift-seed')
  await click(s, 'plant', 'daisy.yellow')
  const growing = await read(find('pot', '0'))
  check(growing, ru ? 'Жёлтая ромашка · 1 смена' : 'Yellow daisy · 1 shift')
  await click(s, 'quicken', '0')
  const ready = await read(find('pot', '0'))
  check(ready, ru ? 'Жёлтая ромашка · Созрело' : 'Yellow daisy · Ready')
  await s.shot('ready-' + lang + '-568')
  await page.evaluate(() => window.bloom.act('catalogue'))
  const recipe = async (id, heading) => {
    await click(s, 'color', id)
    await s.at('recipe')
    assert.equal(await top.locator('h1 > span').textContent(), heading)
    assert.equal(await top.getAttribute('aria-label'), heading)
    await click(s, 'back')
  }
  await recipe('daisy.yellow', ru ? 'Подарок Леи' : 'Lea’s gift')
  await click(s, 'species', '1')
  await recipe('tulip.white', ru ? 'Перенос оттенка' : 'Color transfer')
  const legend = await read(find('color', 'tulip.legend'))
  assert.equal(legend.text, ru ? 'Легендарный' : 'Legendary')
  assert(legend.label.startsWith(legend.text + ' '))
  assert.equal(legend.title, legend.label)
  await s.shot('legend-' + lang + '-568')
  await page.close()
  return { lang, toggles, medal, growing, ready, legend }
}

async function inspect(s, name) {
  await s.audit(name)
  const clipped = await s.top.evaluate((h) =>
    Array.from(
      h.querySelectorAll(
        '.day-goal,.day-goal > span,.day-event p,.day-difficulty button,.day-difficulty b,.day-difficulty span,.day-info .panel-body,.day-info p,.day-info h2',
      ),
    )
      .filter((e) => {
        if (e.matches('.day-goal > span,.day-difficulty b,.day-difficulty span,.day-info h2,.day-info p')) {
          // A glyph can extend past its line box. Check the actual enclosing
          // button or panel, and the panel's scroll range below.
          const box = e.closest('button,.day-info').getBoundingClientRect()
          const range = document.createRange()
          range.selectNodeContents(e)
          const text = range.getBoundingClientRect()
          return (
            text.left < box.left || text.right > box.right || text.top < box.top || text.bottom > box.bottom
          )
        }
        return e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 2
      })
      .map((e) => [e.className, e.textContent, e.clientWidth, e.scrollWidth, e.clientHeight, e.scrollHeight]),
  )
  assert.deepEqual(clipped, [], name + ' ' + JSON.stringify(clipped))
  await s.shot(name)
}
async function preview(s, lang, width) {
  const tag = lang + '-' + width
  const d = free.seconds.length - 1
  const { page, top, find } = s
  await language(page, lang)
  await page.evaluate((d) => {
    const ui = window.bloom
    ui.until('world')
    ui.act('free', 'own.' + d)
  }, d)
  await click(s, 'event', 'flora')
  const headline = () => top.locator('.day-event p').innerText()
  const flora = await headline()
  assert.ok(flora.includes(free.floraChance + '%'))
  assert.match(flora, lang === 'ru' ? /шанс/ : /chance/)
  const before = await page.evaluate(() => {
    const { p } = window.bloom
    const backup = {
      entries: p.display.entries,
      featured: p.display.featured,
      clocks: p.boosters.clock,
      choices: p.boosterChoices,
      sun: p.sun,
    }
    // Exercise the no-match text and the sunshine purchase path in isolation.
    p.display.entries = []
    p.display.featured = ''
    p.boosters.clock = 0
    p.boosterChoices = 0
    window.bloom.draw()
    return backup
  })
  assert(!(await headline()).includes('%'))
  await click(s, 'day-info')
  const signature = lang === 'ru' ? 'Фирменные' : 'Signatures'
  assert(!(await top.innerText()).includes(signature))
  if (width === mobile[0]) await inspect(s, 'no-signatures-' + tag)
  await click(s, 'back')
  await click(s, 'boosters', 'prep')
  const names = () => find('pickBoost', 'clock').evaluate((e) => [e.title, e.getAttribute('aria-label')])
  const buy = await names()
  assert(buy.every((x) => x.includes(String(boosters.cost))))
  await click(s, 'pickBoost', 'clock')
  const remove = await names()
  assert(remove.every((x) => x.startsWith(lang === 'ru' ? 'Убрать' : 'Remove') && !/\d/.test(x)))
  if (width === mobile[0]) await inspect(s, 'clock-' + tag)
  await click(s, 'pickBoost', 'clock')
  assert.deepEqual(await names(), buy)
  assert.equal(await page.evaluate(() => window.bloom.p.sun), before.sun)
  await click(s, 'back')
  await page.evaluate((b) => {
    const { p } = window.bloom
    p.display.entries = b.entries
    p.display.featured = b.featured
    p.boosters.clock = b.clocks
    p.boosterChoices = b.choices
    window.bloom.draw()
  }, before)
  // With the real save restored, the first Calm show has two signatures.
  // The Festival bee day has three. Neither case needs a modified order queue.
  if (width === mobile[0]) {
    await click(s, 'difficulty', '0')
    assert((await headline()).includes(free.floraChance + '%'))
    await click(s, 'day-info')
    assert(!(await top.innerText()).includes(signature))
    await inspect(s, 'under-goal-' + tag)
    await click(s, 'back')
    await click(s, 'difficulty', String(d))
    await click(s, 'event', 'busya')
    await click(s, 'day-info')
    assert((await top.innerText()).includes(signature + ' ×' + free.signatures))
    await click(s, 'back')
    await click(s, 'event', 'flora')
  }
  const times = () =>
    top
      .locator('.day-difficulty button')
      .evaluateAll((nodes) => nodes.map((e) => [e.innerText, e.getAttribute('aria-label')]))
  async function checkTimes(extra) {
    for (const [i, [text, label]] of (await times()).entries()) {
      const seconds = free.seconds[i] + (i === d ? extra : 0)
      assert(text.includes(clock(seconds)))
      assert(label.includes(String(seconds)))
    }
  }
  await checkTimes(0)
  const equip = async (id) => {
    await click(s, 'boosters', 'prep')
    await click(s, 'pickBoost', id)
    await click(s, 'back')
  }
  const details = []
  for (const item of ['cookie', 'basket', 'clock']) {
    await equip(item)
    const extra = item === 'clock' ? counter.clockSeconds : 0
    await checkTimes(extra)
    if (item === 'clock') {
      await inspect(s, 'flora-' + tag)
      if (width === mobile[0]) {
        await page.setViewportSize({ width: 568, height: 320 })
        await inspect(s, 'minimum-' + lang + '-568')
        await page.setViewportSize({ width, height: mobile[1] })
      }
    }
    await click(s, 'day-info')
    const info = (await top.innerText()).replace(/\s+/g, ' ')
    const patience = free.patience[d] + social.bonuses.lea + (item === 'cookie' ? counter.cookiePercent : 0)
    const rate =
      social.bonuses.marta +
      social.bonuses.rik +
      studio.price.festival +
      (item === 'basket' ? counter.basketPercent : 0)
    assert(info.includes(clock(free.seconds[d] + extra)), info)
    assert(info.includes((patience > 0 ? '+' : '') + patience + '%'), info)
    assert(info.includes('+' + rate + '%'), info)
    assert(info.includes(signature + ' ×' + free.signatures), info)
    assert(info.includes('+' + free.points[d]) && info.includes('+' + free.bonus), info)
    details.push({ item, info })
    if (item === 'clock' || (item === 'cookie' && width === mobile[0]))
      await inspect(s, item + '-info-' + tag)
    await click(s, 'back')
  }
  const minimum = await find('day-info').evaluate((e) => ({
    text: e.firstElementChild.textContent.trim().replace(/\s+/g, ' '),
    aria: e.getAttribute('aria-label'),
    title: e.title,
  }))
  summary.days.push({ lang, width, flora, buy, remove, minimum, details })
}

await inBrowser(
  async ({ open, root, browser, folder }) => {
    await scan(open)
    summary.controls = []
    for (const lang of locales) summary.controls.push(await stateLabels(open, lang))
    const { storage: storageState } = JSON.parse(
      await readFile('tests/fixtures/lb10/earned-v17.json', 'utf8'),
    )
    storageState.origins[0].origin = new URL(root).origin
    const context = await browser.newContext({
      storageState,
      viewport: { width: mobile[0], height: mobile[1] },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
    })
    const s = await open({ size: mobile, extra, context })
    s.page.setDefaultTimeout(30000)
    for (const [width, height] of [mobile, [1024, 768]]) {
      await s.page.setViewportSize({ width, height })
      for (const lang of locales) await preview(s, lang, width)
    }
    await click(s, 'launch-free')
    await s.at('counter')
    const { run } = await s.state()
    const orders = run.plan.guests.flatMap((g) => g.orders)
    const signatures = orders.filter((o) => o.signature).length
    assert.equal(run.plan.prep, 'clock')
    assert.equal(run.limit, run.plan.limit + counter.clockSeconds)
    assert(signatures * 100 > free.floraChance * orders.length)
    for (const { details, minimum, lang } of summary.days) {
      const metric = run.plan.required + (lang === 'ru' ? ' из ' : ' of ') + orders.length
      assert.equal(
        minimum.text,
        lang === 'ru' ? 'Для наград нужно ' + metric : 'Deliver ' + metric + ' for rewards',
      )
      assert.equal(minimum.aria, minimum.title)
      assert(minimum.aria.endsWith((lang === 'ru' ? 'Выдайте минимум ' : 'Deliver at least ') + metric))
      for (const { info } of details) {
        assert(info.includes(run.plan.required + '/' + orders.length), info)
        assert(info.includes(run.plan.goals[0].value + '/' + orders.length), info)
      }
    }
    summary.launched = { seconds: run.limit, signatures, total: orders.length }
    await context.close()
    await writeFile(folder + '/summary.json', JSON.stringify(summary, null, 2) + '\n')
    console.log({
      states: summary.states.length,
      controls: summary.states.reduce((n, x) => n + x.controls, 0),
      layouts: summary.days.length,
      ...summary.launched,
    })
  },
  { folder: 'language' },
)
