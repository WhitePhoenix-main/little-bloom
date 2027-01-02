import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser } from './lb10-browser.mjs'

// A real touch viewport, including the scrollable left column of the request board.
const samples = {}
const issues = []
const sizes = [
  [568, 320],
  [844, 390],
  [1024, 768],
]
const requestsOnly = process.argv.includes('--requests')
const prefix = requestsOnly ? 'requests' : 'touch'
const visitHint = (ru) =>
  ru
    ? /Смена 1.*Не раньше чем через 20 с.*освобожусь.*будет место/
    : /Shift 1.*At least 20s.*free.*room/

async function inspect(ctx, label, save = false) {
  await ctx.audit(label)
  const metrics = await ctx.top.evaluate((host) => {
    const rect = (el) => el.getBoundingClientRect()
    const round = (n) => Math.round(n * 10) / 10
    const problems = []
    const fonts = {}
    const controls = {}
    for (const selector of [
      '.pv-note > span:not(.pv-face,.pv-pin)',
      '.pv-count',
      '.pv-letter header small',
      '.pv-letter p',
      '.pv-letter aside',
      '.pv-flower span',
      '.pv-prize b',
      '.pv-step > b',
      '.pv-member small',
      '.pv-member b',
      '.pv-bridge p',
      '.pv-record small',
      '.pv-story p',
      '.pv-perk b',
      '.pv-thanks p',
      '.pv-letter h2',
    ]) {
      const nodes = [...host.querySelectorAll(selector)]
      if (!nodes.length) continue
      const fontSize = Math.min(...nodes.map((el) => parseFloat(getComputedStyle(el).fontSize)))
      fonts[selector] = round(fontSize)
      if (fontSize < 9.95) problems.push(['small text', selector, round(fontSize)])
      for (const node of nodes) {
        const r = rect(node),
          parent = rect(node.parentElement)
        if (node.scrollWidth > node.clientWidth + 1 && node.clientWidth)
          problems.push(['text width', node.textContent, node.scrollWidth, node.clientWidth])
        if (
          r.left < parent.left - 1 ||
          r.right > parent.right + 1 ||
          r.top < parent.top - 2 ||
          r.bottom > parent.bottom + 2
        )
          problems.push(['outside panel', selector, node.textContent])
      }
    }
    for (const selector of [
      '.pv-stack nav button',
      '.pv-note',
      '.pv-letter footer button',
      '.pv-board-hearts',
      '.pv-record',
      '.pv-member',
      '.pv-flower',
      '.pv-bridge button',
      '.pv-place button',
      '.pv-thanks button',
      '.pv-festival footer button',
      '.pv-sheet .close',
    ]) {
      const nodes = [...host.querySelectorAll(selector)]
      if (!nodes.length) continue
      const width = Math.min(...nodes.map((b) => rect(b).width))
      const height = Math.min(...nodes.map((b) => rect(b).height))
      controls[selector] = [round(width), round(height)]
      if (Math.min(width, height) < 31.95) problems.push(['touch area', selector, controls[selector]])
    }
    for (const selector of [
      '.pv-letter',
      '.pv-track',
      '.pv-member',
      '.pv-story',
      '.pv-flower',
      '.pv-thanks',
    ]) {
      for (const group of host.querySelectorAll(selector)) {
        const cells = [...group.children].filter((el) => !el.matches('.lock,.mark'))
        for (let i = 1; i < cells.length; i++) {
          const gap = rect(cells[i]).top - rect(cells[i - 1]).bottom
          if (gap < -1) problems.push(['rows overlap', selector, i, round(gap)])
        }
      }
    }
    const selected = host.querySelector('.pv-current')
    if (selected) {
      if (
        !selected.matches('[aria-pressed=true]') ||
        host.querySelectorAll('.pv-stack nav [aria-pressed=true]').length !== 1
      )
        problems.push(['selection state'])
      const item = rect(selected),
        list = rect(selected.parentElement)
      if (item.top < list.top - 1 || item.bottom > list.bottom + 1)
        problems.push([
          'offscreen selection',
          selected.dataset.id,
          round(item.top),
          round(item.bottom),
          round(list.top),
          round(list.bottom),
        ])
      const ready = selected.querySelector('.pv-ready')
      if (ready) {
        const r = rect(ready)
        if (
          Math.min(r.width, r.height) < 14 ||
          r.left < list.left ||
          r.top < list.top - 1 ||
          r.right > list.right + 1 ||
          r.bottom > list.bottom + 1
        )
          problems.push(['clipped delivery signal', selected.dataset.id, r.toJSON()])
      }
    }
    return { fonts, controls, problems }
  })
  samples[label] = metrics
  for (const issue of metrics.problems) issues.push([label, ...issue])
  if (save) await ctx.shot(prefix + '-' + label)
}

async function checkEstateBadges(c, tag, ready) {
  const { page, find, at, hit } = c
  const signal = async (action) => {
    const dot = find(action).locator('.alert-dot')
    assert.equal(await dot.count(), Number(ready))
    if (!ready) return
    const r = await dot.boundingBox()
    const { width, height } = page.viewportSize()
    assert.ok(r && r.x >= 0 && r.y >= 0 && r.x + r.width <= width && r.y + r.height <= height, action)
  }
  await page.keyboard.press('Escape')
  await at('garden')
  await signal('board')
  if (ready) await c.shot(prefix + '-ready-garden-' + tag)
  await page.keyboard.press('Escape')
  await at('world')
  await signal('board')
  await signal('garden')
  if (ready) {
    assert.match(await find('board').getAttribute('aria-label'), /Можно вручить цветы|Flowers ready to give/)
    await c.shot(prefix + '-ready-world-' + tag)
  }
  await hit('garden')
  await at('garden')
}

// The album fixture has every ingredient, but no requests accepted.
// Everything after opening the fixture goes through the actual controls.
async function checkRequestRoute(c, tag, ru) {
  const { hit, at, find, page, top, state } = c
  const id = 'letter-67'
  const marker = (action) => find(action).locator('.alert-dot').count()
  const back = async (target) => {
    await page.keyboard.press('Escape')
    await at(target)
  }
  const rik = async (ready) => {
    await hit('friends')
    await hit('meet', 'rik')
    await at('meet')
    const text = await top.locator('.pv-story p').textContent()
    if (ready) assert.match(text, ru ? /Вручить/ : /Deliver/)
    else assert.match(text, ru ? /повтори смену 1 уровня 47/ : /replay level 47, shift 1/)
    await inspect(c, (ready ? 'rik-ready-' : 'rik-visit-') + tag, true)
  }
  await at('world')
  assert.deepEqual([await marker('garden'), await marker('board')], [0, 0])
  await hit('garden')
  await at('garden')
  assert.equal(await marker('board'), 0)
  await hit('board')
  await hit('read-letter', id)
  assert.equal(await top.locator('.pv-ready').count(), 0)
  await hit('accept-letter', id)
  assert.equal(await find('read-letter', id).locator('.pv-ready').count(), 1)
  await checkEstateBadges(c, tag, true)

  await c.reload()
  await at('world')
  const before = await state()
  assert.deepEqual(before.friends.active, [id])
  assert.deepEqual([await marker('garden'), await marker('board')], [1, 1])
  assert.match(await find('board').getAttribute('aria-label'), ru ? /Можно вручить/ : /Flowers ready/)
  await hit('garden')
  await at('garden')
  assert.equal(await marker('board'), 1)
  await hit('board')
  await at('board')
  assert.equal(await find('read-letter', id).getAttribute('aria-pressed'), 'true')
  assert.equal(await find('deliver-letter', id).count(), 1)
  await inspect(c, 'restored-' + tag)
  await rik(true)
  await back('friends')
  await back('board')
  await hit('deliver-letter', id)
  await at('delivery')
  const after = await state()
  assert.deepEqual(after.friends.active, [])
  assert.deepEqual(after.friends.letters, [67])
  assert.equal(after.sun, before.sun + 3)
  await back('board')
  assert.equal(await top.locator('.pv-ready').count(), 0)
  await checkEstateBadges(c, tag, false)
  await rik(false)
  await hit('board', 'visit-47')
  await at('board')
  assert.equal(await find('visit-level', 'visit-47').count(), 1)
  await hit('read-letter', 'visit-68')
  assert.equal(await top.locator('.pv-letter header small').textContent(), ru ? 'Оли' : 'Oli')
  assert.match(await top.locator('.pv-letter p').textContent(), visitHint(ru))
  await inspect(c, 'oli-visit-' + tag, true)
  await page.close()
  console.log(tag, 'ready letter, reload, delivery, Rik and Oli')
}

// Two active letters. Only the second request can be delivered. A previous
// visit also opens Lea’s optional follow-up without adding another heart.
async function checkReadyLetter(c, tag, ru, save) {
  const { page, find, at, hit, top } = c
  const hasReady = () =>
    page.evaluate(async () => (await import('/src/lb10/peopleView.ts')).hasReadyLetter(window.bloom.p))
  const ids = () => find('read-letter').evaluateAll((buttons) => buttons.map((b) => b.dataset.id))
  await page.evaluate(async () => {
    const { addVariety } = await import('/src/lb10/garden.ts')
    const { syncFriends } = await import('/src/lb10/friends.ts')
    const { people } = await import('/src/lb10/catalog.ts')
    const ui = window.bloom
    for (const id of people.letters.find((l) => l.after === 18).needs) addVariety(ui.p, id)
    ui.p.friends.visits.push(8)
    syncFriends(ui.p)
    ui.change()
  })
  await hit('board')
  await at('board')
  const order = await ids()
  await hit('read-letter', 'letter-10')
  await hit('accept-letter', 'letter-10')
  assert.equal(await hasReady(), false)
  await hit('read-letter', 'letter-18')
  assert.equal(await hasReady(), false, 'An unaccepted letter has no delivery action')
  await hit('accept-letter', 'letter-18')
  assert.equal(await hasReady(), true)
  assert.equal(await top.locator('.pv-ready').count(), 1)
  assert.equal(await find('read-letter', 'letter-18').locator('.pv-ready').count(), 1)
  assert.match(
    await find('read-letter', 'letter-18').getAttribute('aria-label'),
    ru ? /можно вручить/ : /ready to deliver/,
  )
  if (save) {
    await checkEstateBadges(c, tag, true)
    await hit('board')
    await at('board')
    assert.equal(await find('deliver-letter', 'letter-18').count(), 1)
  }
  await hit('read-letter', 'letter-10')
  assert.equal(await find('defer-letter', 'letter-10').count(), 1, 'Explicit selection wins')
  await hit('friends')
  await hit('meet', 'lea')
  await at('meet')
  const followup = find('board', 'visit-53')
  assert.match(await followup.textContent(), ru ? /Ещё на №53/ : /Extra at Lv\. 53/)
  assert.equal(await followup.isEnabled(), true)
  await hit('board', 'visit-53')
  await at('board')
  assert.match(
    await top.locator('.pv-letter header small').textContent(),
    ru ? /Сердце уже получено/ : /Heart already earned/,
  )
  assert.equal(await top.locator('.pv-ready').count(), 0, 'A saved visit is not a deliverable letter')
  await inspect(c, 'extra-visit-' + tag, save)
  await hit('request-tab', 'letters')
  assert.deepEqual(await ids(), order)
  assert.equal(await find('deliver-letter', 'letter-18').count(), 1)
  await inspect(c, 'ready-' + tag, save)
  await hit('defer-letter', 'letter-18')
  assert.equal(await hasReady(), false)
  await hit('read-letter', 'letter-18')
  await hit('accept-letter', 'letter-18')
  assert.equal(await hasReady(), true)
  await hit('deliver-letter', 'letter-18')
  await at('delivery')
  assert.equal(await hasReady(), false)
  await page.keyboard.press('Escape')
  await at('board')
  await hit('read-letter', 'letter-10')
  await hit('defer-letter', 'letter-10')
  if (save) await checkEstateBadges(c, tag, false)
  else {
    await page.keyboard.press('Escape')
    await at('garden')
  }
}

async function checkPhoto(c, tag, ru, save) {
  const { hit, at, page, find, top, state } = c
  const photo = top.locator('.pv-step:last-child')
  await hit('friends')
  await at('friends')
  assert.equal((await state()).friends.photo, false)
  assert.equal(await photo.locator('.pic-star').count(), 1)
  assert.equal(await photo.locator('.mark, .lock').count(), 0)
  assert.match(await top.locator('.pv-bridge p').textContent(), ru ? /общее фото/ : /group photo/)
  await inspect(c, 'invited-' + tag, save)
  await hit('festival')
  await at('festival')
  await inspect(c, 'festival-' + tag, save)
  await page.keyboard.press('Escape')
  await at('friends')
  assert.equal((await state()).friends.photo, false)
  assert.equal(await photo.locator('.mark').count(), 0)
  await hit('festival')
  await hit('take-photo')
  assert.equal((await state()).friends.photo, true)
  await page.keyboard.press('Escape')
  await at('friends')
  assert.equal(await photo.locator('.mark').count(), 1)
  assert.equal(await photo.locator('.pic-star, .lock').count(), 0)
  assert.equal(await find('festival').innerText(), ru ? 'Общее фото' : 'Group photo')
  await inspect(c, 'earned-' + tag, save)
  await hit('festival')
  await at('festival')
  assert.equal(await find('take-photo').count(), 0)
  await inspect(c, 'replay-photo-' + tag)
}

await inBrowser(
  async ({ open, folder }) => {
    for (const size of sizes) {
      if (requestsOnly && size[0] !== 844) continue
      for (const lang of ['ru', 'en']) {
        const tag = lang + '-' + size[0]
        const short = size[0] === 568
        const ru = lang === 'ru'
        if (size[0] === 844) {
          await checkRequestRoute(await open({ size, lang, fixture: 'album' }), tag, ru)
          if (requestsOnly) continue
        }
        if (short) {
          const early = await open({ size, lang, fixture: 'level-10' })
          await early.hit('garden')
          await early.hit('friends')
          await early.at('friends')
          assert.ok(await early.top.locator('.pv-unmet').count())
          await inspect(early, 'locked-' + tag, true)
          await early.page.evaluate(async () => {
            const { addVariety } = await import('/src/lb10/garden.ts')
            const { syncFriends } = await import('/src/lb10/friends.ts')
            const ui = window.bloom
            addVariety(ui.p, 'daisy.yellow')
            ui.p.friends.visits.push(8)
            syncFriends(ui.p)
            ui.change()
          })
          await early.hit('meet', 'lea')
          await early.at('meet')
          const extra = early.find('board', 'visit-53')
          assert.ok(await extra.isDisabled())
          assert.match(await extra.getAttribute('aria-label'), ru ? /сердце получено/ : /heart earned/)
          assert.match(await extra.textContent(), ru ? /Ещё на №53/ : /Extra at Lv\. 53/)
          await inspect(early, 'extra-locked-' + tag, true)
          await early.page.close()
        }
        const c = await open({ size, lang, fixture: 'level-75' })
        const { hit, at, page, find } = c
        await hit('garden')
        await hit('board')
        await at('board')
        if (short) {
          const letters = await find('read-letter').evaluateAll((nodes) => nodes.map((n) => n.dataset.id))
          assert.equal(letters.length, 9)
          for (const id of letters) {
            await hit('read-letter', id)
            await inspect(c, id + '-' + tag)
          }
        }
        await hit('read-letter', 'letter-67')
        await hit('accept-letter', 'letter-67')
        await inspect(c, 'letter-' + tag, true)
        await hit('request-tab', 'visits')
        if (short) {
          const visits = await find('read-letter').evaluateAll((nodes) => nodes.map((n) => n.dataset.id))
          assert.equal(visits.length, 12)
          for (const id of visits) {
            await hit('read-letter', id)
            await inspect(c, id + '-' + tag)
          }
        }
        await hit('read-letter', 'visit-8')
        assert.match(await c.top.locator('.pv-letter p').textContent(), visitHint(ru))
        await inspect(c, 'visits-' + tag, short)
        await hit('read-letter', 'visit-14')
        await hit('request-tab', 'letters')
        await inspect(c, 'return-' + tag)
        await hit('request-tab', 'visits')
        await inspect(c, 'revisit-' + tag)
        await hit('request-tab', 'letters')
        await hit('defer-letter', 'letter-67')
        await hit('request-tab', 'visits')
        await hit('read-letter', 'visit-14')
        await hit('request-tab', 'letters')
        await inspect(c, 'switch-' + tag, short)
        await hit('friends')
        await at('friends')
        assert.equal(await c.top.locator('.pv-step:last-child .lock').count(), 1)
        assert.match(await c.top.locator('.pv-step:last-child').textContent(), /75/)
        await inspect(c, 'friends-' + tag, true)
        await hit('meet', 'flora')
        await at('meet')
        await inspect(c, 'profile-' + tag, short)
        await page.keyboard.press('Escape')
        if (short) {
          for (const id of ['lea', 'rik', 'marta', 'mei', 'oli']) {
            await hit('meet', id)
            await at('meet')
            await inspect(c, 'profile-' + id + '-' + tag)
            await page.keyboard.press('Escape')
          }
        }
        await page.keyboard.press('Escape')
        await at('board')
        await page.keyboard.press('Escape')
        await at('garden')
        await checkReadyLetter(c, tag, ru, short)
        await page.evaluate(async () => {
          const { people, garden } = await import('/src/lb10/catalog.ts')
          const { addVariety } = await import('/src/lb10/garden.ts')
          const { syncFriends } = await import('/src/lb10/friends.ts')
          const ui = window.bloom
          const p = ui.p
          garden.varieties.forEach((v) => addVariety(p, v.id))
          p.friends.visits = people.visits.map((v) => v.level)
          p.friends.letters = people.letters.map((l) => l.after).filter((n) => n !== 67)
          syncFriends(p)
          ui.change()
        })
        await hit('board')
        await hit('accept-letter', 'letter-67')
        await hit('deliver-letter', 'letter-67')
        await at('delivery')
        assert.equal((await c.state()).friends.photo, false)
        assert.equal(await c.top.locator('.pv-new b').innerText(), ru ? 'Праздник открыт' : 'Party unlocked')
        await inspect(c, 'unlocked-' + tag, short)
        await page.keyboard.press('Escape')
        await at('board')
        await page.keyboard.press('Escape')
        await at('garden')
        await page.evaluate(async () => {
          const { freeDay } = await import('/src/lb10/requests.ts')
          const ui = window.bloom
          const p = ui.p
          for (let i = 0; i < 5; i++) {
            p.attempts++
            freeDay(p, {
              status: 'won',
              score: { served: 1 },
              attempt: p.attempts,
              plan: { free: true, required: 1 },
            })
          }
          ui.change()
        })
        await hit('board')
        assert.equal(await find('swap-letter').innerText(), ru ? 'Заменить 1 раз' : 'Swap once')
        await hit('accept-letter')
        assert.equal(await c.top.locator('.pv-letter footer button').count(), 3)
        assert.equal(await find('swap-letter').innerText(), ru ? 'Заменить 1 раз' : 'Swap once')
        assert.match(await c.top.locator('.pv-letter aside').textContent(), ru ? /Без сердец/ : /No hearts/)
        await inspect(c, 'repeat-' + tag, short)
        await hit('swap-letter')
        assert.equal(await find('swap-letter').count(), 0)
        assert.equal(await find('deliver-letter').count(), 1)
        assert.equal((await c.state()).friends.repeat.swapped, true)
        await inspect(c, 'swapped-' + tag, short)
        await hit('read-letter', 'letter-67')
        assert.equal(await find('read-thanks').count(), 1)
        await inspect(c, 'delivered-' + tag)
        await hit('read-thanks')
        await at('delivery')
        await inspect(c, 'thanks-' + tag)
        await page.keyboard.press('Escape')
        await at('board')
        await checkPhoto(c, tag, ru, short)
        await page.close()
        console.log(tag, 'board, visits, album, profile, repeat, delivery and photo')
      }
    }
    await writeFile(folder + '/' + prefix + '.json', JSON.stringify(samples, null, 2) + '\n')
    assert.equal(issues.length, 0, JSON.stringify(issues.slice(0, 8)))
  },
  { folder: requestsOnly ? 'requests' : 'people' },
)
