import assert from 'node:assert/strict'
import { inBrowser } from './lb10-browser.mjs'

// Advance the isolated dev profile to a known garden state. All board,
// character, delivery and photo interactions below run through visible controls.
async function gardenReady(ctx, withLetters = false) {
  return ctx.page.evaluate(async (withLetters) => {
    const { garden, people } = await import('/src/lb10/catalog.ts')
    const { syncFriends } = await import('/src/lb10/friends.ts')
    const { addVariety } = await import('/src/lb10/garden.ts')
    const ui = window.bloom
    garden.varieties.forEach((v) => addVariety(ui.p, v.id))
    ui.p.friends.visits = people.visits.map((v) => v.level)
    if (withLetters) ui.p.friends.letters = people.letters.map((l) => l.after)
    syncFriends(ui.p)
    ui.change()
    return people.letters.map((l) => ({ id: 'letter-' + l.after, sun: l.sun }))
  }, withLetters)
}
async function check(ctx, label) {
  await ctx.audit(label)
  const issues = await ctx.top.evaluate((host) => {
    const out = []
    const paper = host.querySelector('.pv-sheet').getBoundingClientRect()
    for (const node of host.querySelectorAll(
      '.pv-letter > *, .pv-profile .pv-place > *, .pv-story > *, .pv-thanks > *, .pv-bridge > *, .pv-member > *, .pv-festival footer > *, .pv-step > *',
    )) {
      const r = node.getBoundingClientRect(),
        parent = node.parentElement.getBoundingClientRect()
      if (
        r.left < Math.max(paper.left, parent.left) - 2 ||
        r.right > Math.min(paper.right, parent.right) + 2 ||
        r.bottom > Math.min(parent.bottom, paper.bottom) + 2 ||
        r.top < Math.max(parent.top, paper.top) - 2
      )
        out.push([node.className || node.textContent, r.toJSON()])
    }
    for (const node of host.querySelectorAll(
      'h2,.pv-flower span,.pv-note span:not(.lb-friend),.pv-record,.pv-step,.pv-count',
    )) {
      if (node.scrollWidth > node.clientWidth + 2 && node.clientWidth)
        out.push([node.textContent, node.scrollWidth, node.clientWidth])
    }
    return out
  })
  assert.deepEqual(issues, [], label + ' ' + JSON.stringify(issues))
}
const back = (ctx) => ctx.page.keyboard.press('Escape')
await inBrowser(
  async ({ open }) => {
    const phone = [844, 390]
    {
      const c = await open({ size: phone, fixture: 'level-10' })
      const { hit, at, state, find, shot, page } = c
      await at('world')
      await hit('board')
      await at('board')
      await hit('accept-letter', 'letter-10')
      await check(c, 'First active letter')
      assert.equal(await find('deliver-letter').count(), 0)
      assert.deepEqual((await state()).friends.active, ['letter-10'])
      await shot('first-letter')
      await hit('letter-flower', 'tulip.pink')
      await at('recipe')
      await back(c)
      await hit('defer-letter')
      assert.deepEqual((await state()).friends.active, [])
      await page.evaluate(() => window.bloom.p.garden.wishes.push('daisy.yellow'))
      await hit('accept-letter')
      await c.reload()
      await at('world')
      await hit('board')
      assert.equal(await find('defer-letter').count(), 1)
      await hit('request-tab', 'visits')
      assert.equal(await find('read-letter', 'visit-8').locator('.pv-pin').count(), 1)
      await shot('remembered')
      await hit('visit-level', 'visit-8')
      await at('prepare')
      assert.equal(await find('launch', '8.0').count(), 1)
      await back(c)
      await hit('friends')
      await hit('meet', 'lea')
      await check(c, 'Lea')
      await shot('early-lea')
      await hit('board', 'letter-10')
      await at('board')
      assert.deepEqual(await page.evaluate(() => window.bloom.stack.map((f) => f.page)), ['world', 'board'])
      await page.close()
      console.log('Board unlock, missing variety, defer, reload, visits, level and return OK')
    }
    {
      const c = await open({ size: phone, fixture: 'level-75', reduced: false })
      const { hit, at, state, find, shot, page, top } = c
      const story = await gardenReady(c)
      assert.equal(await find('meet').count(), 3)
      const start = await state()
      await hit('board')
      await hit('request-tab', 'visits')
      assert.equal(await find('read-letter').count(), 12)
      await hit('request-tab', 'letters')
      for (const l of story.slice(0, 3)) {
        await hit('read-letter', l.id)
        await hit('accept-letter', l.id)
      }
      await hit('read-letter', story[3].id)
      assert.ok(await find('accept-letter').isDisabled())
      await shot('three-slots')
      let sun = start.sun
      for (const l of story) {
        await hit('read-letter', l.id)
        if (await find('accept-letter', l.id).count()) await hit('accept-letter', l.id)
        await check(c, l.id)
        await hit('deliver-letter', l.id)
        await at('delivery')
        if (l === story[0]) {
          assert.equal(await top.locator('.pv-friend-gain .pv-heart:not(.pv-ghost)').count(), 3)
          await shot('handoff', 470)
          assert.ok((await top.locator('.pv-surprise').evaluate((el) => el.getAnimations().length)) > 0)
        }
        if (l === story.at(-1)) await shot('legend-delivery', 1220)
        if (l === story.at(-1)) {
          const visible = await top.locator('.pv-presentation').evaluate((stage) => {
            const hero = stage.querySelector('.lb-friend').getBoundingClientRect()
            const frame = stage.getBoundingClientRect()
            return hero.right < frame.right && hero.left > frame.left && hero.top > frame.top
          })
          assert.ok(visible, 'Swaying character remains within the photo')
        }
        await check(c, 'Thank you ' + l.id)
        sun += l.sun
        assert.equal((await state()).sun, sun)
        await back(c)
        assert.equal(await find('deliver-letter').count(), 0)
      }
      assert.equal(sun - start.sun, 18)
      assert.deepEqual((await state()).garden.known, start.garden.known)
      await hit('read-thanks')
      await back(c)
      assert.equal((await state()).sun, sun)
      await c.reload()
      await at('world')
      assert.equal((await state()).friends.letters.length, 9)
      assert.equal((await state()).sun, sun)
      await hit('board')
      await hit('friends')
      await at('friends')
      for (const id of ['lea', 'rik', 'marta', 'flora', 'oli', 'mei']) {
        await hit('meet', id)
        await at('meet')
        await check(c, id)
        await shot('story-' + id)
        await hit('friend-scene', id)
        if (id === 'marta') {
          await at('festival')
          await shot('wedding')
          await back(c)
        }
        if (id === 'rik') {
          await at('colors')
          await hit('species', 1)
          await hit('color', 'tulip.pink')
          await hit('choose', 'tulip.pink')
          await at('meet')
          assert.equal((await state()).friends.gallery, 'tulip.pink')
          assert.deepEqual((await state()).garden.active, start.garden.active)
        }
        if (id === 'flora') {
          assert.equal((await state()).friends.landscape, 1)
          await hit('friend-scene', 'flora')
          assert.equal((await state()).friends.landscape, 2)
        }
        await back(c)
      }
      await hit('festival')
      await shot('festival')
      await hit('take-photo')
      assert.equal((await state()).friends.photo, true)
      await shot('photo', 680)
      await c.reload()
      await at('world')
      assert.equal((await state()).friends.gallery, 'tulip.pink')
      assert.equal((await state()).friends.landscape, 2)
      await shot('gifts')
      await hit('festival')
      await at('festival')
      assert.equal(await find('take-photo').count(), 0)
      await back(c)
      assert.equal((await state()).sun, sun)
      await page.close()
      console.log(
        'Three slots, twelve visit cards, nine deliveries, exact payouts, gallery, landscapes and photo survive reload',
      )
    }
    {
      const c = await open({ size: phone, fixture: 'level-75', lang: 'en' })
      const { hit, at, state, find, shot, page } = c
      await gardenReady(c, true)
      // The free-day engine counts qualified shifts, independent of system time.
      await page.evaluate(async () => {
        const { freeDay } = await import('/src/lb10/requests.ts')
        const ui = window.bloom
        for (let i = 0; i < 5; i++) {
          ui.p.attempts++
          freeDay(ui.p, {
            status: 'won',
            score: { served: 1 },
            attempt: ui.p.attempts,
            plan: { free: true, required: 1 },
          })
        }
        ui.change()
      })
      await hit('board')
      const before = await state()
      assert.ok(before.friends.repeat)
      await hit('accept-letter')
      await check(c, 'Repeat with three choices')
      await shot('repeat')
      await hit('swap-letter')
      const next = await state()
      assert.equal(next.friends.repeat.swapped, true)
      assert.equal(await find('swap-letter').count(), 0)
      assert.notEqual(before.friends.repeat.friend, next.friends.repeat.friend)
      await c.reload()
      await hit('board')
      assert.equal(await find('swap-letter').count(), 0)
      assert.deepEqual((await state()).friends.repeat, next.friends.repeat)
      await hit('deliver-letter')
      await at('delivery')
      await shot('repeat-delivery')
      const delivered = await state()
      assert.equal(delivered.coins, next.coins + next.friends.repeat.coins)
      assert.equal(delivered.friends.repeat, undefined)
      await back(c)
      assert.equal(await find('read-letter').count(), 9)
      await page.close()
      console.log('Free-day letter, a single replacement, saved request and prize OK')
    }
    for (const [width, height] of [phone, [1024, 768], [1440, 810]]) {
      for (const lang of ['ru', 'en']) {
        const tag = lang + '-' + width + 'x' + height
        const c = await open({ size: [width, height], fixture: 'level-75', lang })
        const { hit, shot, at, page } = c
        await gardenReady(c, true)
        await hit('board')
        await hit('read-letter', 'letter-67')
        await check(c, 'Letter ' + tag)
        await shot('letter-' + tag)
        await hit('read-thanks')
        await check(c, 'Replay ' + tag)
        await shot('thanks-' + tag)
        await back(c)
        await hit('friends')
        await check(c, 'Friends ' + tag)
        await shot('friends-' + tag)
        await hit('meet', 'flora')
        await check(c, 'Flora ' + tag)
        await shot('flora-' + tag)
        await back(c)
        await hit('festival')
        await at('festival')
        await check(c, 'Festival ' + tag)
        await shot('festival-' + tag)
        await page.close()
        console.log(tag, 'letter, replay, album, friend and festival readable')
      }
    }
  },
  { folder: 'people' },
)
