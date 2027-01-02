// Check the actual CSS background and hit target at all five uses of glass.svg.
// Keep the original frames intact under polish/glass-before.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { inBrowser, sizes } from './lb10-browser.mjs'
import { player } from './lb10-play.mjs'

const small = [568, 320]
const phone = sizes[0]
const extra = '&clock=manual'
const controls = { recipe: 'to-house', seeds: 'gift-now', board: 'letter-flower', breeding: 'pair-house', result: '' }
const report = []

async function inspect(ctx, lang, scene, size, shot) {
  const [width,height] = size
  await ctx.page.setViewportSize({width,height})
  await ctx.at(scene)
  const icon = ctx.top.locator('.pic-greenhouse')
  assert.equal(await icon.count(),1)
  await icon.waitFor({state:'visible'})
  const result = await icon.evaluate(async (node) => {
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    const button = node.closest('button')
    const box = button ?? node.parentElement
    const r = node.getBoundingClientRect()
    const frame = box.getBoundingClientRect()
    const css = getComputedStyle(node)
    const source = css.backgroundImage.match(/^url\(["']?([^"']+)["']?\)$/)?.[1]
    if (!source) throw new Error('Missing greenhouse artwork')
    const image = new Image()
    image.src = source
    await image.decode()
    const scan = (w,h) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const c = canvas.getContext('2d')
      c.drawImage(image, 0, 0, w, h)
      const data = c.getImageData(0,0,w,h).data
      let clipped = 0, glass = 0, metal = 0, green = 0, pink = 0, opaque = 0
      for(let i=0;i<data.length;i+=4) {
        const a = data[i+3]
        if (a < 128) continue
        opaque++
        const x = (i >> 2) % w
        const y = Math.floor((i >> 2) / w)
        if (!x || x === w-1 || !y || y === h-1) clipped++
        const r=data[i], g=data[i+1], b=data[i+2]
        if (g > 104 && b > 110 && g-r > 33 && b-r > 25) glass++
        if (r > 165 && g > 82 && g-b > 38 && r-b > 84) metal++
        if (g > 65 && g-r > 14 && g-b > 38) green++
        if (r > 163 && b > 61 && r-g > 33 && b-g > 6) pink++
      }
      return { w, h, clipped, glass, metal, green, pink, fill: opaque/(w*h) }
    }
    const scale = Math.min(r.width/160,r.height/108)
    return {
      action: button?.dataset.act ?? '',
      contain: css.backgroundSize === 'contain',
      inFrame: r.left>=frame.left-1 && r.top>=frame.top-1 && r.right<=frame.right+1 && r.bottom<=frame.bottom+1,
      visible: r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight,
      control: !button || (!button.disabled && button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))),
      actual: scan(Math.round(scale*160),Math.round(scale*108)),
      model: scan(160,108),
    }
  })
  const note = JSON.stringify({lang,scene,width,result})
  if (shot) await ctx.shot(shot)
  assert.equal(result.action,controls[scene],note)
  assert.ok(result.visible && result.inFrame && result.control && result.contain,note)
  assert.equal(result.model.clipped,0,note)
  assert.ok(result.model.pink > 140,note)
  for(const sample of [result.model,result.actual]) {
    assert.ok(sample.h >= 10 && sample.fill > .45 && sample.fill < .9,note)
    assert.ok(sample.glass && sample.metal && sample.green,note)
  }
  report.push({lang,scene,width,height,shot,result})
}

async function press(ctx,next) {
  const target = ctx.top.locator('.pic-greenhouse')
  const box = await target.boundingBox()
  await ctx.page.touchscreen.tap(box.x + box.width/2, box.y + box.height/2)
  await ctx.at(next)
}

await inBrowser(async ({open,folder,browser})=>{
  for (const lang of ['ru','en']) {
    const ru = lang === 'ru'
    const studio = await open({fixture:'studio',lang,size:phone})
    await studio.hit('flowers','')
    await studio.hit('color','daisy.coral')
    for (const size of [small,...sizes]) {
      const keep = size[0] <= 844 || (ru ? size[0] >= 1440 : size[0]===1024)
      await inspect(studio,lang,'recipe',size,keep ? 'recipe-'+lang+'-'+size.join('x') : '')
    }
    await press(studio,'greenhouse')
    assert.equal((await studio.state()).garden.pots.length,0)
    await studio.page.close()

    const c = await open({fixture:'level-75',lang,size:phone})
    await c.top.locator('.seed-shortcut [data-act="seeds"]').tap()
    await inspect(c,lang,'seeds',small)
    await inspect(c,lang,'seeds',phone,ru?'05-j-gift':'')
    await press(c,'greenhouse')
    await c.page.keyboard.press('Escape')
    await c.at('world')
    await c.hit('garden')
    await c.hit('board')
    await c.hit('read-letter','letter-67')
    await c.hit('accept-letter','letter-67')
    for(const size of [small,phone,sizes[1]]) {
      const keep = ru ? size[0] !== 844 : size[0] === 844
      await inspect(c,lang,'board',size,keep?'touch-letter-'+lang+'-'+size[0]:'')
    }
    await press(c,'recipe')
    for(const view of ['board','garden']) {
      await c.page.keyboard.press('Escape')
      await c.at(view)
    }
    await c.hit('breeding')
    await inspect(c,lang,'breeding',small)
    await inspect(c,lang,'breeding',phone,ru?'10-j-breeding':'')
    await press(c,'greenhouse')
    await c.page.close()
  }

  // The fifth use is the small unlock badge after the last shift of level 10.
  const level = await open({fixture:'level-9',lang:'ru',size:phone,extra})
  await level.hit('prepare',10)
  const user = player(level)
  for (let i=0;i<3;i++) {
    await level.at('prepare')
    await level.hit('launch')
    await level.at('counter')
    await level.page.locator('#bloom:not([inert])>.counter:not(.sb-paused)').waitFor()
    await user.win()
    if((await level.state()).cleared===10)break
    await level.hit('more')
  }
  assert.equal((await level.state()).cleared,10)
  await inspect(level,'ru','result',phone,'10-g-finish')
  await level.page.close()
  await writeFile(folder+'/checks.json',JSON.stringify({browser:browser.version(),report},null,2)+'\n')
  console.log('Greenhouse icon verified in '+report.length+' states including all four actionable controls')
},{folder:'polish/glass-after'})
