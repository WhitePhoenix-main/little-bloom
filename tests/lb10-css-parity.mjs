// Diagnostic fixture. Compare *the same mounted nodes* before and after the
// production stylesheet is substituted, without advancing the simulation.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { createHash } from 'node:crypto'
import { inBrowser } from './lb10-browser.mjs'

const { values } = parseArgs({
  options: {
    label: { type: 'string', default: 'release' },
    focus: { type: 'boolean', default: false },
  },
})
assert.match(values.label, /^[A-Za-z0-9_-]+$/)
const folder = 'css-parity/' + values.label
const source = await readFile(join(process.env.LB_BUILD || 'dist', 'Little-Bloom.html'), 'utf8')
const style = [...source.matchAll(/<style>([\s\S]*?)<\/style>/g)]
  .map((match) => match[1])
  .find((s) => s.includes('.studio-layout'))
assert.ok(style && style.includes('.day-flowers') && style.includes('.sb-board'))
const css = style.replace(/@font-face\s*\{[^}]*\}/g, '')
const totals = {
  sha256: createHash('sha256').update(source).digest('hex'),
  samples: [],
  nodes: 0,
  differences: [],
}

function install(css) {
  const built = new CSSStyleSheet()
  built.replaceSync(css)
  const originals = [...document.styleSheets].filter((s) => {
    const id = s.ownerNode?.getAttribute('data-vite-dev-id')
    return id?.replaceAll('\\', '/').includes('/src/lb10/') && !s.disabled
  })
  if (!originals.length || !built.cssRules.length) throw Error('Game styles missing')
  const baseline = [...document.adoptedStyleSheets]
  window.measureCompiledStyles = () => {
    const host = window.bloom.screen
    const elements = [host, ...host.querySelectorAll('*')]
    const snapshots = () =>
      elements.map((el) => {
        const r = el.getBoundingClientRect()
        return [r.left, r.top, r.right, r.bottom, el.scrollWidth, el.scrollHeight]
      })
    const before = snapshots()
    try {
      for (const sheet of originals) sheet.disabled = true
      document.adoptedStyleSheets = [...baseline, built]
      const after = snapshots()
      const differences = []
      for (let i = 0; i < before.length; i++) {
        const d = Math.max(...after[i].map((n, j) => Math.abs(n - before[i][j])))
        if (d <= 0.5) continue
        const e = elements[i]
        differences.push({
          tag: e.tagName.toLowerCase(),
          cls: e.getAttribute('class'),
          act: e.dataset?.act,
          dev: before[i],
          production: after[i],
          d,
        })
      }
      return { nodes: elements.length, differences }
    } finally {
      document.adoptedStyleSheets = baseline
      for (const sheet of originals) sheet.disabled = false
      void host.offsetWidth
    }
  }
}

await inBrowser(
  async ({ open, folder }) => {
    const setups = values.focus
      ? [['en', [844, 390]]]
      : [
          ['en', [844, 390]],
          ['ru', [1440, 810]],
        ]
    for (const [lang, size] of setups) {
      const launch = async (fixture) => {
        const c = await open({ lang, size, fixture, extra: '&clock=manual' })
        await c.page.evaluate(install, css)
        return c
      }
      const check = async (c, scene) => {
        await c.at(scene)
        await c.ready()
        const result = await c.page.evaluate(() => window.measureCompiledStyles())
        const row = { lang, size, scene, nodes: result.nodes, mismatches: result.differences.length }
        totals.samples.push(row)
        totals.nodes += row.nodes
        if (row.mismatches) totals.differences.push({ ...row, details: result.differences })
      }
      const editor = await launch('studio')
      await check(editor, 'editor')
      if (!values.focus) {
        for (const [action, id, scene] of [
          ['pricing', '', 'pricing'],
          ['back', '', 'editor'],
          ['flowers', 'daisy.white', 'colors'],
          ['color', 'daisy.coral', 'recipe'],
          ['to-house', 'daisy.coral', 'greenhouse'],
        ]) {
          await editor.hit(action, id)
          await check(editor, scene)
        }
      }
      await editor.page.context().close()

      const c = await launch('album')
      await c.at('world')
      if (!values.focus) await check(c, 'world')
      const routes = values.focus
        ? []
        : [
            ['settings'],
            ['map'],
            ['garden'],
            ['album'],
            ['friends'],
            ['mail'],
            ['fountain'],
            ['upgrades', '1'],
            ['prepare', '25'],
            ['pavilion'],
            ['display'],
            ['reputation'],
          ]
      routes.push(['free', 'own.1'])
      for (const [action, id = ''] of routes) {
        await c.page.evaluate(
          ([action, id]) => {
            const ui = window.bloom
            if (ui.top.page !== 'world') ui.until('world')
            ui.act(action, id)
          },
          [action, id],
        )
        await check(c, action)
      }
      await c.page.context().close()
      if (values.focus) continue
      const shop = await launch('orders')
      await check(shop, 'counter')
      await shop.find('order').first().click()
      await check(shop, 'ticket')
      await shop.page.context().close()
    }
    await writeFile(folder + '/results.json', JSON.stringify(totals, null, 2) + '\n')
    console.log(
      totals.samples.length,
      'screens ·',
      totals.nodes,
      'elements ·',
      totals.differences.length,
      'affected screens',
    )
    assert.equal(totals.samples.length, setups.length * (values.focus ? 2 : 22))
    assert.equal(totals.differences.length, 0, 'Inspect ' + folder + '/results.json')
  },
  { folder },
)
