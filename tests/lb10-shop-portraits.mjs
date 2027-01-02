// Compare the same 23 views with the archived game frames. The canvases we
// instrument are detached test targets. No runtime caches or CSS are patched.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import baseline from './fixtures/lb10/portraits-before.json' with { type: 'json' }
import { player } from './lb10-play.mjs'

const before = 'qa/lb10/polish/portraits-before'
const output = 'polish/portraits-after'
const originals = Object.keys(baseline).sort()
assert.equal(originals.length, 23)
const painted = ['squirrel', 'duck', 'oli', 'mei', 'flora']
const phone = [844, 390]
const small = [568, 320]
const desktop = [1440, 810]
const extra = '&clock=manual'
const resize = (c, [width, height]) => c.page.setViewportSize({ width, height })

async function checkFrame(folder, name, original) {
  const expected = baseline[name]
  assert.ok(expected, 'Unexpected portrait frame ' + name)
  assert.match(expected.sha256, /^[0-9a-f]{64}$/, name)
  const png = await readFile(folder + '/' + name)
  assert.equal(png.toString('hex', 0, 16), '89504e470d0a1a0a0000000d49484452', name + ' PNG header')
  const dimensions = [png.readUInt32BE(16), png.readUInt32BE(20)]
  assert.deepEqual(dimensions, [expected.width, expected.height], name)
  const sha256 = createHash('sha256').update(png).digest('hex')
  if (original) assert.equal(sha256, expected.sha256, name + ' archived original changed')
  else assert.notEqual(sha256, expected.sha256, name + ' unchanged')
  return dimensions
}

async function checkArchive(folder, original) {
  let names
  try {
    names = await readdir(folder)
  } catch (error) {
    // The local archive is ignored by Git. A partial archive is still an error.
    if (original && error.code === 'ENOENT') return 0
    throw error
  }
  assert.deepEqual(names.filter((name) => /\.png$/i.test(name)).sort(), originals, folder)
  for (const name of originals) await checkFrame(folder, name, original)
  return originals.length
}

async function checkCopies(page) {
  const traces = await page.evaluate(async (names) => {
    const { friendArt, paintFriends } = await import('/src/lb10/shopFriends.ts')
    const host = document.createElement('div')
    host.innerHTML = [...names, 'lea', 'rik', 'marta'].map(friendArt).join('')
    const copies = [...host.querySelectorAll('canvas')].map((target) => {
      const inputs = []
      const ctx = target.getContext('2d')
      const draw = ctx.drawImage.bind(ctx)
      ctx.drawImage = (source, ...args) => {
        inputs.push(source)
        draw(source, ...args)
      }
      return { inputs, target, ctx }
    })
    for (let pass = 0; pass < 2; pass++) paintFriends(host)
    return {
      raster: [...host.querySelectorAll('img')].map((el) => el.parentNode.dataset.friend),
      distinct: new Set(copies.map(({ inputs }) => inputs[0])).size,
      models: copies.map(({ target, inputs, ctx }) => {
        const { width, height } = target
        const data = ctx.getImageData(0, 0, width, height).data
        const padding = [width, height, width, height]
        let filled = 0
        // Ignore the translucent cast shadow. The silhouette itself must
        // leave transparent pixels at all four edges, including the ear tufts.
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] < 128) continue
          const x = (i >> 2) % width
          const y = Math.floor((i >> 2) / width)
          filled++
          padding[0] = Math.min(padding[0], x)
          padding[1] = Math.min(padding[1], y)
          padding[2] = Math.min(padding[2], width - 1 - x)
          padding[3] = Math.min(padding[3], height - 1 - y)
        }
        // Check the actual painted pupils and catchlights at both CSS anchors.
        const eyes = [...target.parentElement.querySelectorAll('.friend-lid')].map(({ style }) => {
          const cx = Math.round(parseFloat(style.left) * width / 100)
          const cy = Math.round(parseFloat(style.top) * height / 100)
          const r = Math.round(width * 0.057)
          let dark = 0, light = 0, area = 0
          for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) {
            if (x*x + y*y > r*r) continue
            const i = ((cy + y) * width + cx + x) * 4
            if (Math.max(data[i], data[i+1], data[i+2]) < 100) dark++
            if (Math.min(data[i], data[i+1], data[i+2]) > 219) light++
            area++
          }
          return { cx, cy, dark: dark / area, light: light / area }
        })
        return {
          id: target.dataset.portrait, size: [width, height], padding, filled: filled / (width * height), eyes,
          reused: inputs.length === 2 && inputs[0] === inputs[1] && inputs[0] !== target,
        }
      }),
    }
  }, painted)
  assert.deepEqual(traces.raster, ['lea','rik','marta'])
  assert.deepEqual(traces.models.map((m) => m.id), painted)
  assert.equal(traces.distinct, painted.length)
  for (const model of traces.models) {
    const note = JSON.stringify(model)
    assert.equal(model.reused, true, note)
    assert.deepEqual(model.size, [384,384], note)
    assert.ok(model.filled > 0.3 && Math.min(...model.padding) >= 1, note)
    assert.equal(model.eyes.length, 2, note)
    assert.ok(model.eyes.every((e) => e.dark > 0.15 && e.light > 0.01), note)
  }
  return traces
}

async function motion(page, scope, count, state) {
  const snapshot = await page.locator(scope+' .friend-lid').evaluateAll(async (lids) => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    await frame()
    const active = lids.flatMap((node) => node.getAnimations().filter((a) => a.animationName === 'lb-wink'))
    await Promise.all(active.map((a) => a.ready))
    const times = active.map((a) => a.currentTime)
    await frame()
    await frame()
    return {
      count: lids.length,
      states: active.map((a) => a.playState),
      moved: active.map((a,i) => a.currentTime !== times[i]),
      delays: [...new Set(lids.map((el) => getComputedStyle(el).animationDelay))],
      lidsHidden: lids.every((el) => getComputedStyle(el).opacity === '0'),
    }
  })
  assert.equal(snapshot.count, count)
  assert.deepEqual(snapshot.states, state === 'none' ? [] : Array(count).fill(state))
  if (state === 'none') assert.equal(snapshot.lidsHidden, true)
  else assert.deepEqual(snapshot.moved, Array(count).fill(state === 'running'))
  return snapshot
}

async function boosters(c) {
  await c.hit('boosters', 'prep')
  await c.hit('pickBoost','clock')
  await c.hit('boostTab','active')
  await c.hit('pickBoost','bee')
  await c.hit('back')
  await c.at('prepare')
}

async function openShop(open, level, size = small) {
  const c = await open({fixture:'level-'+(level - 1), size, extra, reduced:false})
  c.page.setDefaultTimeout(18000)
  await c.hit('prepare',level)
  await c.at('prepare')
  if (level === 45) await boosters(c)
  await c.hit('launch')
  await c.at('counter')
  await c.page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
  return {...c,...player(c)}
}

async function shopPairs(open,pair,report) {
  const c = await openShop(open,63)
  await c.tick(3.4)
  const { page, hit, at } = c
  const scope = '.counter .sb-person'
  const guests = (await c.read()).guests
  assert.deepEqual(guests.map(g=>g.friend), ['oli','squirrel','mei'])
  await page.waitForTimeout(540)
  await pair(c,'touch-568','oli','squirrel','mei')
  await resize(c,phone)
  await pair(c,'touch-844','oli','squirrel','mei')
  const anim = report.motion
  anim.idle = await motion(page, scope,6,'running')
  assert.equal(anim.idle.delays.length,3)
  await hit('pause')
  await at('pause')
  anim.paused = await motion(page,scope,6,'paused')
  await hit('back')
  await at('counter')
  anim.resume = await motion(page,scope,6,'running')
  await page.emulateMedia({reducedMotion:'reduce'})
  anim.reduce = await motion(page,scope,6,'none')
  await page.emulateMedia({reducedMotion:'no-preference'})
  anim.restore = await motion(page,scope,6,'running')

  // Observe the existing motion triggered by real wrong and successful handoffs.
  // Read animationstart events instead of racing a short CSS transition.
  await page.evaluate(() => {
    window.reactions = []
    document.addEventListener('animationstart',e=>{
      const face = e.target.closest('.sb-person')?.querySelector('[data-friend]')
      if (face) window.reactions.push([face.dataset.friend, e.animationName])
    })
  })
  const reaction = (id,name) => page.waitForFunction(([id,name]) =>
    window.reactions.some(([who,action]) => who === id && action === name), [id,name])
  const order = guests[0].orders[0]
  await c.assemble(order)
  await hit('order',guests[1].orders[0].id)
  await reaction('squirrel','sb-demur')
  await hit('order',order.id)
  await reaction('oli','sb-happy')
  assert.equal((await c.read()).score.served,1)
  const impatient = (await c.read()).guests[0]
  await c.tick(impatient.left - impatient.patience * 0.26)
  await reaction(impatient.friend, 'sb-fidget')
  anim.reactions = await page.evaluate(()=>window.reactions)
  await page.close()

  const timer = await openShop(open,45)
  await timer.tick(8)
  await timer.page.waitForTimeout(540)
  for(const size of [phone,desktop]) {
    await resize(timer,size)
    await pair(timer,'timer-45-'+size[0]+'-ru','oli','flora')
  }
  await timer.page.close()

  const first = await openShop(open,3,phone)
  await first.page.waitForTimeout(500)
  await first.hit('stem','daisy.white')
  await first.hit('stem','tulip.red')
  await first.hit('paper','cream')
  await pair(first,'third-paper-ru','squirrel')
  await first.page.close()

  const second = await openShop(open,59)
  await second.page.waitForTimeout(500)
  await second.hit('stem','peony.pink')
  await second.hit('paper','cream')
  await second.hit('stem','chrysanthemum.yellow')
  await second.choose('paper',(await second.read()).guests[0].orders[0].bouquet.paper)
  await second.tick((await second.read()).tray.left + 0.01)
  await second.hit('ribbon','red')
  await pair(second,'pair-options-ru','mei','flora')
  await second.page.close()
}

async function friends(open,pair,report) {
  const c = await open({fixture:'level-75', size:desktop, extra})
  const { page, hit, at, top } = c
  report.copies = await checkCopies(page)
  // Seed the isolated QA journal with prerequisites. The same stage and
  // gifts are visible, but the campaign totals behind the panel may differ.
  await page.evaluate(async () => {
    const { garden } = await import('/src/lb10/catalog.ts')
    const { syncFriends } = await import('/src/lb10/friends.ts')
    const { addVariety } = await import('/src/lb10/garden.ts')
    const ui = window.bloom
    garden.varieties.forEach(v=>addVariety(ui.p,v.id))
    ui.p.friends.visits = [8,14,22,28,33,39]
    ui.p.friends.letters = [10]
    syncFriends(ui.p)
    ui.change()
  })
  await hit('board')
  await at('board')
  for(const [n,id] of [[18,'squirrel'],[36,'duck'],[44,'oli'],[54,'mei'],[61,'flora']]) {
    if(n===54 || n===61) await page.evaluate(async n => {
      const { syncFriends } = await import('/src/lb10/friends.ts')
      const ui = window.bloom
      if(n===54){
        ui.p.friends.visits.push(47,53)
        ui.p.friends.letters.push(27)
      } else ui.p.friends.visits.push(58)
      syncFriends(ui.p)
      ui.change()
    },n)
    const letter = 'letter-'+n
    await hit('read-letter',letter)
    await hit('accept-letter',letter)
    await hit('deliver-letter',letter)
    await at('delivery')
    const inset = await top.locator('.pv-presentation canvas[data-portrait="'+id+'"]').evaluate((portrait)=>{
      const r = portrait.getBoundingClientRect()
      const frame = portrait.closest('.pv-stage').getBoundingClientRect()
      return [r.left-frame.left, r.top-frame.top, frame.right-r.right, frame.bottom-r.bottom]
    })
    assert.ok(Math.min(...inset)>0,id+' clipped at '+JSON.stringify(inset))
    report.stage[id] = inset
    await pair(c,'thanks-'+letter,id)
    await page.keyboard.press('Escape')
    await at('board')
  }
  await page.evaluate(async()=>{
    const { people } = await import('/src/lb10/catalog.ts')
    const { syncFriends } = await import('/src/lb10/friends.ts')
    const ui = window.bloom
    ui.p.friends.visits = people.visits.map(v=>v.level)
    ui.p.friends.letters = people.letters.map(l=>l.after)
    syncFriends(ui.p)
    ui.change()
  })
  await resize(c,phone)
  await hit('friends')
  await at('friends')
  for (const id of ['oli','mei','flora']) {
    await hit('meet',id)
    await at('meet')
    await pair(c,'story-'+id,id)
    await page.keyboard.press('Escape')
    await at('friends')
  }
  await hit('festival')
  await at('festival')
  await pair(c,'festival-ru-844x390','oli','mei','flora')
  await page.emulateMedia({reducedMotion:'no-preference'})
  report.motion.group = await motion(page,'.pv-shot .pv-row',12,'running')
  assert.equal(report.motion.group.delays.length,6)
  await page.emulateMedia({reducedMotion:'reduce'})
  await hit('take-photo')
  await resize(c,desktop)
  await pair(c,'festival-photo','oli','mei','flora')
  await page.emulateMedia({reducedMotion:'no-preference'})
  report.motion.print = await motion(page,'.pv-print .pv-row',12,'none')
  await page.close()
}

async function morePairs(open,pair) {
  const scenes = await open({fixture:'level-75',size:phone})
  for (const [level,id,...ids] of [[25,'wedding','squirrel','flora'],[50,'lanterns','oli','duck'],[75,'opening','flora','oli','mei']]) {
    await scenes.hit('memories',level)
    await scenes.at('party')
    await pair(scenes,id+'-ru-844',...ids)
    await scenes.hit('home')
    await scenes.at('world')
  }
  await scenes.hit('free')
  await scenes.at('free')
  await pair(scenes,'initial-844','flora')
  await scenes.page.close()

  const mail = await open({
    fixture:'level-55',size:phone,extra,
    before:async page=>{
      const epoch = await page.evaluate(()=>new Date(2027,0,2,3,59).getTime())
      await page.clock.setFixedTime(new Date(epoch))
    },
  })
  await mail.hit('mail')
  await mail.at('mail')
  await pair(mail,'calendar-ru-844','mei')
  await mail.page.close()

  // Match the preparation fixtures for the final evening and the boosted replay.
  const final = await open({fixture:'level-74', size:phone, extra})
  await final.page.evaluate(async()=>{
    const { campaign } = await import('/src/lb10/catalog.ts')
    const p = window.bloom.p
    for(const s of campaign.at(-1).shifts.slice(0,2)) {
      p.marks[s.id] = {a:true,b:false,paid:s.firstWinTargetCoins,seconds:s.targetSeconds}
      p.attempts++
      p.wins++
    }
    window.bloom.act('prepare','75')
  })
  await final.at('prepare')
  await pair(final,'final-first-ru-mobile','mei')
  await final.page.close()

  const replay = await open({fixture:'level-75',size:phone,lang:'en',extra})
  await replay.page.evaluate(()=>{
    const p = window.bloom.p
    p.marks['L30-S2'].a = false
    p.boosters.clock = 1
    p.boosters.bee = 1
    window.bloom.act('prepare','30.1')
  })
  await replay.at('prepare')
  await boosters(replay)
  await pair(replay,'goal-clock-brief-en-mobile','oli')
  await replay.page.close()
}

async function checkPortraits({open,browser,folder}) {
  const report = {browser:browser.version(),pairs:[],stage:{},motion:{}}
  async function pair(c,name,...expected) {
    await c.shot(name,150)
    const nodes = await c.top.locator('canvas[data-portrait]').evaluateAll(canvases=>canvases.map(node=>{
      const rect = node.getBoundingClientRect()
      const data = node.getContext('2d').getImageData(0,0,node.width,node.height).data
      const opaque = data.some((v,i)=>i%4===3 && v>=128)
      return {id:node.dataset.portrait,width:rect.width,height:rect.height,opaque}
    }).filter(r=>r.width>0 && r.height>0))
    assert.deepEqual(nodes.map(node=>node.id).sort(),expected.sort(),name)
    assert.ok(nodes.every(n=>n.opaque),name+' has an empty guest')
    const size = await checkFrame(folder, name + '.png', false)
    report.pairs.push({name, size, nodes})
  }
  await friends(open,pair,report)
  await shopPairs(open,pair,report)
  await morePairs(open,pair)
  assert.deepEqual(report.pairs.map(row=>row.name+'.png').sort(),originals)
  await writeFile(folder+'/checks.json',JSON.stringify(report,null,2)+'\n')
  console.log('Verified five portrait caches, eye anchors, animation states and '+originals.length+' paired frames')
}

const archived = await checkArchive(before, true)
if (process.argv.includes('--check-frames')) {
  const saved = await checkArchive('qa/lb10/' + output, false)
  console.log('Verified ' + archived + ' archived originals and ' + saved + ' updated portraits against fixture')
} else {
  const { inBrowser } = await import('./lb10-browser.mjs')
  await inBrowser(checkPortraits, { folder: output })
}
