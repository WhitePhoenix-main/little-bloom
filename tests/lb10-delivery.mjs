// Open the two delivered ZIPs on their own, without reading dist or the unpacked release folder.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'
import { preview } from 'vite'
import { frame, launch, loaded, withRelease } from './lb10-offline.mjs'

const title = 'Little-Bloom-1.0'
async function zip(name) {
  const file = 'release/' + name
  const body = await readFile(file)
  const hash = createHash('sha256').update(body).digest('hex')
  assert.equal((await readFile(file + '.sha256', 'utf8')).trim(), hash + '  ' + name)
  return body
}

await withRelease('delivery', async ({ dir, report, create }) => {
  const game = 'Little-Bloom.html'
  const portable = unzipSync(await zip(title + '.zip'))
  const webPath = title + '/Little-Bloom-web.zip'
  const htmlPath = title + '/' + game
  const full = unzipSync(await zip(title + '-full.zip'), {
    filter: ({ name }) => name === webPath || name === htmlPath,
  })
  assert.deepEqual(full[htmlPath], portable[game])
  const web = unzipSync(full[webPath])
  const root = resolve(dir, '../polish')
  await mkdir(root, { recursive: true })
  const folder = await mkdtemp(root + '/Проверка игры ')
  await writeFile(folder + '/' + game, portable[game])
  await mkdir(folder + '/web/assets', { recursive: true })
  for (const [file, bytes] of Object.entries(web)) {
    assert.match(file, /^(?:index\.html|NOTICE\.txt|assets\/[a-zA-Z0-9_-]+\.(?:js|css|woff2?|svg|webp))$/)
    await writeFile(folder + '/web/' + file, bytes)
  }
  report.build = 'release/' + title
  report.webFiles = Object.keys(web).length
  report.requests = {}
  async function check(kind, url) {
    const offline = kind === 'file'
    const page = await create({ hasTouch: offline, offline, viewport: { width: 844, height: 390 } })
    const http = []
    await page.route('**/*', (route) => {
      const target = route.request().url()
      if (target === url || (!offline && target.startsWith(url)) || /^(blob|data):/.test(target))
        return route.continue()
      report.errors.push('Unexpected request: ' + target)
      return route.abort()
    })
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) http.push(r.url())
    })
    page.on('response', (r) => {
      if (r.status() >= 400) report.errors.push(r.url() + ' ' + r.status())
    })
    await page.goto(url)
    await loaded(page)
    await launch(page)
    await frame(page, dir, kind)
    report.requests[kind] = http.length
    if (offline) assert.equal(http.length, 0)
    else assert.ok(http.some((entry) => entry.includes('/garden/assets/')))
    await page.close()
  }
  await check('file', pathToFileURL(folder + '/' + game).href)
  const server = await preview({
    configFile: false,
    root: folder,
    base: '/garden/',
    build: { outDir: 'web' },
    preview: { host: '127.0.0.1', port: 0, open: false },
    logLevel: 'error',
  })
  try {
    await check('http', server.resolvedUrls.local[0])
  } finally {
    await server.close()
  }
  console.log('Both ZIPs opened at the first counter.', report.webFiles, 'web files.', report.requests)
})
