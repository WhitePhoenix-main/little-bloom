// Real touch interactions in the game. Only the clock and starting journal
// are supplied by the dev fixture. No edits to gameplay state.
import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'
import data from '../BALANCE.json' with { type: 'json' }

const small = [568, 320],
  phone = [844, 390]
async function begin(open, lang, n, { size = phone, clock = false, bee = false } = {}) {
  const g = await open({
    size,
    lang,
    fixture: n === 1 ? '' : 'level-' + (n - 1),
    extra: '&clock=manual',
    reduced: false,
  })
  const { page, at, hit } = g
  page.setDefaultTimeout(18000)
  await at('world')
  await hit('prepare', n)
  await at('prepare')
  if (clock || bee) {
    await hit('boosters', clock ? 'prep' : 'active')
    if (clock) await hit('pickBoost', 'clock')
    if (bee) {
      if (clock) await hit('boostTab', 'active')
      await hit('pickBoost', 'bee')
    }
    await hit('back')
  }
  await hit('launch')
  await at('counter')
  await page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  await page.waitForTimeout(500)
  const check = async (name, delay = 130, width) => {
    await g.shot([name, lang, width].filter(Boolean).join('-'), delay)
    const bad = await g.top.evaluate((host) => {
      const ctrl = '.sb-wallet,.sb-level,.sb-clock,.sb-status,.sb-boost,.sb-pause,.sb-guide,.sb-flash'
      const visibles = (css) =>
        [...host.querySelectorAll(css)].filter((n) => n.getBoundingClientRect().width > 0)
      const issues = []
      const ui = visibles(ctrl)
      const panels = visibles('.sb-ticket,.sb-stem,.sb-bell,.sb-slot,.sb-tray')
      for (const [i, n] of ui.entries()) {
        const a = n.getBoundingClientRect()
        if (a.x < -0.5 || a.right > innerWidth + 0.5 || a.top < -0.5 || a.bottom > innerHeight + 0.5)
          issues.push([n.className, 'offscreen'])
        if (
          n.matches('.sb-flash,.sb-guide,.sb-clock') &&
          (n.scrollWidth > n.clientWidth + 2 || n.scrollHeight > n.clientHeight + 2)
        )
          issues.push([n.className, 'clipped', n.innerText])
        for (const other of [...ui.slice(i + 1), ...panels]) {
          const b = other.getBoundingClientRect()
          const w = Math.min(a.right, b.right) - Math.max(a.left, b.left),
            h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
          if (w > 2 && h > 2) issues.push([n.className, other.className, Math.round(w), Math.round(h)])
        }
      }
      return issues
    })
    assert.deepEqual(bad, [], name + '-' + lang)
  }
  const show = async (w, h) => {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(250)
  }
  return { ...g, ...player(g), check, show }
}
const time = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')

async function lesson(open, lang) {
  const g = await begin(open, lang, 1, { size: small })
  await g.hit('order', 1)
  await g.at('ticket')
  await g.shot('first-reader-' + lang)
  const hidden = await g.page.evaluate(() => {
    const lesson = document.querySelector('.counter .sb-lesson')
    return [
      getComputedStyle(document.querySelector('.counter .sb-guide')).display,
      getComputedStyle(lesson, '::after').display,
      getComputedStyle(lesson).filter,
    ]
  })
  assert.deepEqual(hidden, ['none', 'none', 'none'])
  await g.hit('back')
  assert.ok(await g.top.locator('.sb-guide').isVisible())
  await g.page.close()
}

async function ribbon(open, lang) {
  const { page, hit, at, top, read, tick, sell, state, check, show } = await begin(open, lang, 2, {
    size: small,
  })
  const ru = lang === 'ru'
  assert.equal(await top.locator('.sb-deadline').count(), 0)
  const goal = top.locator('.sb-time-goal')
  const deadline = (await state()).run.plan.goals.find((g) => g.kind === 'time').value
  assert.equal(await goal.innerText(), time(deadline))
  assert.match(await top.locator('.sb-guide').innerText(), ru ? /заказ/ : /order/)
  await check('second-open-568')
  await hit('stem', 'daisy.white')
  assert.match(await top.locator('.sb-guide').innerText(), ru ? /Колокольчик/ : /bell/)
  await hit('hint')
  const flash = top.locator('.sb-flash')
  assert.match(await flash.innerText(), ru ? /Кремовая/ : /Cream/)
  await check('second-bell-568')
  await hit('paper', 'cream')
  await tick((await read()).tray.left + 0.01)
  await hit('ribbon', 'red')
  assert.match(await flash.innerText(), ru ? /Розовая/ : /Pink/)
  assert.equal((await read()).score.errors, 1)
  assert.equal((await read()).tray.paper, 'cream')
  await check('second-correction-568')
  await show(...phone)
  await hit('hint')
  await check('second-bell-844')
  await hit('ribbon', 'pink')
  await tick((await read()).tray.left + 0.01)
  await hit('guest', 1)
  assert.equal((await read()).score.served, 1)
  assert.equal(await top.locator('.sb-guide').isVisible(), false)
  // Cross the star deadline while the guests are still willing to wait.
  for (let i = 0; i < 3; i++) {
    await tick(8)
    const r = await read()
    await sell(r.guests[0].orders[0])
  }
  const t = await read()
  assert.ok(t.elapsed < deadline)
  await tick(deadline - t.elapsed + 0.15)
  assert.equal((await read()).status, 'playing')
  assert.equal(await goal.innerText(), '0:00')
  assert.ok(await goal.evaluate((n) => n.classList.contains('sb-expired')))
  await check('second-star-expired', 450)
  await page.close()
}
async function flowers(open, lang) {
  const { page, hit, top, read, tick, win, check } = await begin(open, lang, 3)
  const flash = top.locator('.sb-flash')
  await hit('stem', 'daisy.white')
  assert.match(await flash.innerText(), lang === 'ru' ? /красный тюльпан/i : /red tulip/i)
  assert.equal((await read()).tray.stems.length, 0)
  await check('third-flower')
  await hit('stem', 'tulip.red')
  await hit('paper', 'cream')
  assert.match(await flash.innerText(), lang === 'ru' ? /Голубая/ : /Sky/)
  assert.equal((await read()).tray.paper, null)
  await check('third-paper')
  await hit('paper', 'sky')
  await tick((await read()).tray.left + 0.01)
  await hit('ribbon', 'red')
  await tick((await read()).tray.left + 0.01)
  await hit('order', 1)
  const count = async (extra) => {
    assert.equal(await top.locator('.sb-total').innerText(), '6/6')
    assert.equal(await top.locator('.sb-extra').innerText(), extra)
    await check(extra ? 'third-extra' : 'third-minimum', 120)
  }
  await win({ 4: { afterGive: () => count('') }, 5: { afterGive: () => count('+1') } })
  await page.close()
}
async function pairs(open, lang) {
  const { page, hit, top, read, tick, choose, check, show, find } = await begin(open, lang, 59, {
    size: small,
  })
  const flash = top.locator('.sb-flash')
  // An error only says where to look. Ringing the bell turns that shelf.
  const pageHint = async (group, wrong, correct, expected) => {
    const position = top.locator('[data-shelf="' + group + '"] .sb-pager span')
    for (const [width, height] of [small, phone]) {
      await show(width, height)
      const pages = Number((await position.innerText()).split('/')[1])
      for (let i = 0; i < pages && !(await find(group, wrong).count()); i++) await hit('nextMaterial', group)
      assert.equal(await find(group, correct).count(), 0)
      const previous = await position.innerText()
      const errors = (await read()).score.errors
      await hit(group, wrong)
      assert.equal((await read()).score.errors, errors + 1)
      const text = await flash.innerText()
      assert.match(text, expected)
      const number = text.match(/\d\/\d$/)?.[0]
      assert.ok(number)
      assert.equal(await position.innerText(), previous)
      await check('page-' + group, 100, width)
      await hit('hint')
      assert.equal(await position.innerText(), number)
      assert.equal(await find(group, correct).count(), 1)
      assert.doesNotMatch(await flash.innerText(), /\d\/\d/)
      if (group === 'charm' && width === small[0]) await check('page-charm-bell')
    }
    await show(...small)
  }
  const [first, other] = (await read()).guests[0].orders
  assert.notEqual(first.bouquet.ribbon, other.bouquet.ribbon)
  await hit('stem', 'peony.pink')
  await hit('paper', 'cream')
  assert.match(await flash.innerText(), lang === 'ru' ? /жёлтая хризантема/i : /yellow chrysanthemum/i)
  await check('pair-flower')
  await hit('stem', 'chrysanthemum.yellow')
  await pageHint('paper', 'cream', first.bouquet.paper, lang === 'ru' ? /Бордовая/ : /Burgundy/)
  await choose('paper', first.bouquet.paper)
  await tick((await read()).tray.left + 0.01)
  await hit('ribbon', 'red')
  assert.match(await flash.innerText(), lang === 'ru' ? /Розовая/ : /Pink/)
  assert.doesNotMatch(await flash.innerText(), /Мэй|Mei|\d\/\d/)
  await check('pair-options')
  await pageHint('ribbon', 'blue', first.bouquet.ribbon, lang === 'ru' ? /Розовая/ : /Pink/)
  // The other ribbon is just as valid. The suggestion must leave both open.
  await choose('ribbon', other.bouquet.ribbon)
  await tick((await read()).tray.left + 0.01)
  await pageHint('charm', 'heart', other.bouquet.charm, lang === 'ru' ? /Брошь «Бабочка»/ : /Butterfly charm/)
  await choose('charm', other.bouquet.charm)
  await hit('order', first.id)
  assert.equal((await read()).score.served, 0)
  assert.match(await flash.innerText(), lang === 'ru' ? /галочкой/ : /check mark/)
  await check('pair-receiver')
  await hit('order', other.id)
  assert.equal((await read()).score.served, 1)
  await page.close()
}
async function timed(open, lang, level) {
  const both = level === 45
  const { page, hit, top, read, tick, state, check, show } = await begin(open, lang, level, {
    size: small,
    clock: true,
    bee: both,
  })
  const { run } = await state()
  assert.equal(run.plan.prep, 'clock')
  const grace = data.bloom.counter.clockSeconds
  assert.equal(run.limit, run.plan.limit + grace)
  const hard = top.locator('.sb-deadline b'),
    soft = top.locator('.sb-time-goal b')
  const target = run.plan.goals.find((g) => g.kind === 'time')
  assert.equal(await hard.innerText(), time(run.limit))
  assert.equal(await soft.count(), both ? 1 : 0)
  if (both) assert.equal(await soft.innerText(), time(target.value + grace))
  const spent = 8
  await tick(spent)
  assert.equal(await hard.innerText(), time(run.limit - spent))
  if (both) assert.equal(await soft.innerText(), time(target.value + grace - spent))
  for (const [w, h] of both ? [small, phone, [1024, 768], [1440, 810]] : [small, phone]) {
    await show(w, h)
    await check('timer-' + level + '-' + w)
  }
  await hit('pause')
  const elapsed = (await read()).elapsed
  await tick(28)
  assert.equal((await read()).elapsed, elapsed)
  await hit('back')
  assert.equal(await hard.innerText(), time(run.limit - spent))
  if (both) assert.equal(await soft.innerText(), time(target.value + grace - spent))
  await page.close()
}
await inBrowser(
  async ({ open }) => {
    for (const lang of ['ru', 'en']) {
      for (const [label, run] of Object.entries({
        lesson,
        ribbon,
        flowers,
        pairs,
        five: (o, l) => timed(o, l, 5),
        both: (o, l) => timed(o, l, 45),
      })) {
        if (process.argv.length > 2 && !process.argv.slice(2).includes(label)) continue
        await run(open, lang)
        console.log(label, lang, 'OK')
      }
    }
  },
  { folder: 'shop' },
)
