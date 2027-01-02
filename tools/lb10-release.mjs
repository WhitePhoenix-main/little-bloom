import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { lstatSync } from 'node:fs'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { zipSync, unzipSync } from 'fflate'
import { buildGallery } from './lb10-gallery.mjs'
import { sources } from './lb10-gallery-data.mjs'
import { portalScripts } from './portals.mjs'

export const title = 'Little-Bloom-1.0'
export const dir = 'release/' + title + '/'
export const portals = Object.keys(portalScripts)
const play = 'Little-Bloom.html'
const files = ['index.html', 'NOTICE.txt']
const totals = 'SHA256SUMS.txt'
const read = (file) => readFile('dist/' + file)
const json = async (file) => JSON.parse(await readFile('qa/lb10/' + file + '.json', 'utf8'))
const sha = (data) => createHash('sha256').update(data).digest('hex')

function manifest(files) {
  return Buffer.from(
    Object.keys(files)
      .sort()
      .map((key) => sha(files[key]) + '  ' + key + '\n')
      .join(''),
  )
}
function pack(entries, mtime, level) {
  const archive = Buffer.from(zipSync(entries, { mtime, level }))
  const decoded = unzipSync(archive)
  assert.deepEqual(Object.keys(decoded).sort(), Object.keys(entries).sort())
  for (const [key, data] of Object.entries(entries)) assert.equal(sha(decoded[key]), sha(data), key)
  return archive
}
// Follow references from index.html, including srcset, CSS URLs and Vite's
// new URL(..., import.meta.url). A loose PNG, WebP or script is not a dependency.
export function checkWebFiles(entries) {
  const used = new Set(['index.html'])
  for (const file of used) {
    assert.ok(Object.hasOwn(entries, file), 'Missing web dependency ' + file)
    if (!/\.(?:html|css|js)$/.test(file)) continue
    const source = entries[file].toString('utf8')
    for (const [, name] of source.matchAll(/["'`/(]([\w-]{1,149}-[\w-]{8}\.(?:js|css|woff2?|svg|webp))\b/gi))
      used.add('assets/' + name)
  }
  assert.deepEqual(Object.keys(entries).sort(), [...used, 'NOTICE.txt'].sort(), 'Unexpected web assets')
}
async function web(mtime) {
  const entries = {}
  for (const file of files) entries[file] = await read(file)
  for (const asset of (await readdir('dist/assets', { withFileTypes: true })).sort((a, b) =>
    a.name.localeCompare(b.name, 'en'),
  )) {
    const name = asset.name
    assert.ok(
      asset.isFile() && /^[a-z0-9_-]+\.(?:js|css|woff2?|svg|webp)$/i.test(name),
      'Unexpected web file ' + name,
    )
    entries['assets/' + name] = await read('assets/' + name)
  }
  const html = entries['index.html'].toString('utf8')
  checkWebFiles(entries)
  for (const [, name] of html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g))
    assert.ok(name in entries, name)
  assert.ok(html.includes('type="module"') && html.includes('assets/') && !html.includes('id="portal-sdk"'))
  return pack(entries, mtime, 6)
}
async function platform(target, base) {
  const file = 'Little-Bloom-' + target + '.zip'
  const data = await read(file)
  const unpacked = unzipSync(data)
  assert.deepEqual(Object.keys(unpacked), ['index.html'])
  const html = Buffer.from(unpacked['index.html']).toString('utf8')
  assert.ok(html.includes('data-portal="' + target + '"'))
  // Catch stale combinations of otherwise valid portal and standalone files.
  const script = '<script async id="portal-sdk" src="' + portalScripts[target] + '"></script>'
  assert.ok(html.includes(script + '</head>'), 'Missing or unexpected SDK for ' + target)
  const neutral = html.replace(' data-portal="' + target + '"', '').replace(script, '')
  assert.ok(base.equals(Buffer.from(neutral)), file + ' is from a different build')
  return ['portals/' + file, data]
}

async function recording(base) {
  const report = await json('films/timeline')
  const video = await readFile('qa/lb10/films/Little-Bloom.mp4')
  assert.equal(sha(base), report.game, 'The recording must come from this game build')
  assert.equal(sha(video), report.sha256)
  assert.equal(video.length, report.bytes)
  assert.equal(video.toString('ascii', 4, 8), 'ftyp')
  assert.deepEqual([report.width, report.height, report.fps], [1440, 810, 30])
  assert.deepEqual(
    report.chapters.map((c) => c.name),
    ['studio', 'garden', 'counter'],
  )
  // The compositor alone can miss a fully static view such as a paused ticket.
  const views = report.chapters.map((c) => c.steps.flatMap((s) => (s.still ? [s.still.scene] : [])))
  assert.deepEqual(views, [
    ['editor', 'editor', 'editor', 'editor', 'colors', 'recipe', 'greenhouse', 'greenhouse'],
    ['crop', 'colors', 'editor', 'display'],
    ['ticket'],
  ])
  let count = 0
  for (const chapter of report.chapters) {
    assert.equal(chapter.atFrame, count)
    for (const step of chapter.steps) {
      if (!step.still) continue
      assert.ok(step.still.ms >= step.ms && step.still.frame < count + chapter.count)
      // Times are rounded to the nearest millisecond, frame numbers up.
      const { frame, ms } = step.still
      const firstFrame = (t) => count + Math.ceil((t * report.fps) / 1000)
      assert.ok(frame >= firstFrame(ms - 0.5) && frame <= firstFrame(ms + 0.5))
    }
    assert.ok(chapter.ms > 0 && chapter.distinct > chapter.steps.length)
    assert.equal(sha(await readFile('qa/lb10/summer/scene-' + chapter.name + '.json')), chapter.input)
    count += chapter.count
  }
  assert.equal(count, report.frames)
  return { video, cues: report.chapters.map((c) => c.atFrame / report.fps) }
}

async function evidence() {
  const { summary } = await json('campaign/ledger')
  assert.equal(summary.length, 144)
  assert.equal(new Set(summary.map((row) => row.id)).size, 144)
  assert.equal(
    summary.reduce((s, row) => s + row.starsGained, 0),
    225,
  )
  const summer = await json('summer/report')
  assert.equal(summer.sales, 6)
  assert.equal(summer.revenue, 210)
  const { summary: garden } = await json(sources.growth[2] + '/report')
  assert.deepEqual(
    [
      garden.levels,
      garden.shifts,
      garden.stars,
      garden.known,
      garden.harmonies,
      garden.spent,
      garden.visits,
      garden.letters,
    ],
    [75, 144, 225, 117, 23, 163, 12, 9],
  )
  const { summary: own, source } = await json(sources.free[2] + '/report')
  assert.equal('collection/' + source, sources.growth[2])
  assert.equal(own.rank, 10)
  assert.ok(own.reputation >= 1600)
  const max = await json('mastery/report')
  assert.equal('free/' + max.source, sources.free[2])
  assert.equal(max.begin.coins, own.wallet)
  assert.equal(max.begin.coins - max.afterPurchases.coins, 42300)
  assert.equal(
    max.days.some((o) => o.signatures > 0),
    true,
  )
  assert.deepEqual(
    [max.upgrades.length, max.additions.length, max.entries.length, max.book.length],
    [99, 6, 5, 6],
  )
}

// Reject extra files in the unpacked handoff as well. Never remove local files.
async function checkFolder(expected, folder = '') {
  const items = await readdir(dir + folder, { withFileTypes: true })
  const names = new Set(
    expected.filter((f) => f.startsWith(folder)).map((f) => f.slice(folder.length).split('/')[0]),
  )
  assert.deepEqual(items.map((e) => e.name).sort(), [...names].sort(), dir + folder)
  for (const item of items) {
    const path = folder + item.name
    if (expected.includes(path)) assert.ok(item.isFile(), path)
    else {
      assert.ok(item.isDirectory(), path)
      await checkFolder(expected, path + '/')
    }
  }
}
// Only approved assets enter either archive. Never recurse through dist/, qa/,
// a username-dependent path, a worktree or the previous release directory.
export async function assemble({ portable = false, verify = false } = {}) {
  const paths = []
  const store = async (path, bytes) => {
    assert.ok(/^release\/[\w./-]+$/.test(path) && !path.includes('..'), path)
    let prefix = ''
    for (const name of path.split('/')) {
      prefix += (prefix ? '/' : '') + name
      const info = lstatSync(prefix, { throwIfNoEntry: false })
      if (!info) break
      assert.ok(prefix === path ? info.isFile() && info.nlink === 1 : info.isDirectory(), prefix)
    }
    if (!verify) {
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, bytes)
    }
    const reread = await readFile(path)
    assert.equal(sha(reread), sha(bytes), 'Different output ' + path)
    paths.push({ path, bytes: bytes.length })
  }
  const mtime = (await stat('dist/' + play)).mtime
  const base = await read(play)
  const html = base.toString('utf8')
  assert.ok(
    html.includes('type="module"') && !html.includes('id="portal-sdk"') && !html.includes('src="./assets/'),
  )
  const essentials = {
    [play]: base,
    'NOTICE.txt': await read('NOTICE.txt'),
    'PLAY.txt': await readFile('tools/lb10-play.txt'),
  }
  const saveZip = async (name, bytes) => {
    await store('release/' + name, bytes)
    await store('release/' + name + '.sha256', manifest({ [name]: bytes }))
  }
  await saveZip(title + '.zip', pack({ ...essentials, [totals]: manifest(essentials) }, mtime, 6))
  if (!portable) {
    await evidence()
    const files = { ...essentials, 'README.txt': await readFile('tools/lb10-package.txt') }
    files['Little-Bloom-web.zip'] = await web(mtime)
    for (const target of portals) {
      const [path, bytes] = await platform(target, base)
      files[path] = bytes
    }
    const { video, cues } = await recording(base)
    files['Little-Bloom.mp4'] = video
    Object.assign(files, await buildGallery(cues))
    files[totals] = manifest(files)
    for (const [key, data] of Object.entries(files)) await store(dir + key, data)
    await checkFolder(Object.keys(files))
    // Already compressed archives, video and PNGs. Store as-is to avoid wasting
    // resources, and compress the standalone game and accompanying text.
    const tree = Object.fromEntries(Object.entries(files).map(([key, data]) => [title + '/' + key, data]))
    const full = Object.fromEntries(
      Object.entries(tree).map(([key, data]) => [
        key,
        [data, { level: /\.(?:png|zip|mp4)$/.test(key) ? 0 : 6 }],
      ]),
    )
    const archive = Buffer.from(zipSync(full, { mtime }))
    const expanded = unzipSync(archive)
    assert.deepEqual(Object.keys(expanded).sort(), Object.keys(tree).sort())
    for (const [key, file] of Object.entries(tree)) assert.equal(sha(expanded[key]), sha(file), key)
    await saveZip(title + '-full.zip', archive)
  }
  return paths
}
if (import.meta.main) {
  const { values } = parseArgs({ options: { portable: { type: 'boolean' }, verify: { type: 'boolean' } } })
  const paths = await assemble(values)
  console.log(values.verify ? 'Verified' : 'Packed and verified', paths.length, 'files')
  for (const item of paths.filter(({ path }) => path.endsWith('.html') || path.endsWith('.zip')))
    console.log(item.path, item.bytes, 'bytes')
}
