import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { scenes, sections, sources } from './lb10-gallery-data.mjs'

const read = (file) => readFile(file, 'utf8')
const url = async (path, mime) => 'data:' + mime + ';base64,' + (await readFile(path)).toString('base64')
const font = (subset) =>
  url('node_modules/@fontsource/nunito/files/nunito-' + subset + '-900-normal.woff2', 'font/woff2')
const png = '89504e470d0a1a0a0000000d49484452'
export const qaCommands = [...new Set(Object.values(sources).map(([, command]) => command))]

export function galleryList() {
  const keys = new Set()
  const records = scenes.map(([chapter, key, name, title, description, lang = 'RU']) => {
    assert.ok(Object.hasOwn(sections, chapter) && Object.hasOwn(sources, key), name)
    assert.match(name, /^[a-z0-9][a-z0-9.-]*$/i)
    assert.ok(!name.includes('..') && !/failure|before|pre-finish/i.test(name), name)
    assert.ok(['RU', 'EN'].includes(lang) && title.trim() && description.trim(), name)
    const [source, command, folder] = sources[key]
    assert.match(folder, /^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/)
    const id = key + '-' + name.replaceAll('.', '-').toLowerCase()
    assert.ok(!keys.has(id), 'Duplicate capture ' + id)
    keys.add(id)
    return {
      id,
      file: 'screens/' + id + '.png',
      chapter,
      title,
      description,
      source,
      lang,
      command,
      capture: 'qa/lb10/' + folder + '/' + name + '.png',
    }
  })
  for (const key of Object.keys(sections)) assert.ok(records.some((o) => o.chapter === key))
  return records
}
export function dimensions(buf, label) {
  assert.equal(buf.subarray(0, 16).toString('hex'), png, label)
  const width = buf.readUInt32BE(16),
    height = buf.readUInt32BE(20)
  assert.ok(width >= 320 && height >= 320, label)
  assert.equal(buf.subarray(-8, -4).toString('ascii'), 'IEND', label)
  return { width, height }
}

export async function albumHTML(photos, cues) {
  const values = {
    'font-ru': await font('cyrillic'),
    'font-latin': await font('latin'),
    icon: await url('bloom.svg', 'image/svg+xml'),
    script: await read('tools/lb10-gallery.js'),
    data: JSON.stringify({ sections, photos, cues }).replaceAll('<', '\\u003c'),
  }
  const insert = (text) =>
    text.replace(/%%([a-z-]+)%%/g, (_, name) => {
      assert.ok(Object.hasOwn(values, name), 'Unknown album placeholder ' + name)
      return values[name]
    })
  values.css = insert(await read('tools/lb10-gallery.css'))
  const html = insert(await read('tools/lb10-gallery.html'))
  assert.ok(!html.includes('%%'))
  return Buffer.from(html)
}
export async function buildGallery(cues) {
  const photos = [],
    files = {}
  for (const row of galleryList()) {
    const data = await readFile(row.capture)
    files[row.file] = data
    const { id, file, chapter, title, description, source, lang } = row
    photos.push({ id, file, chapter, title, description, source, lang, ...dimensions(data, file) })
  }
  for (const pair of [
    [1920, 1080],
    [1440, 810],
    [1024, 768],
    [844, 390],
    [390, 844],
  ]) {
    assert.ok(
      photos.some((p) => p.width === pair[0] && p.height === pair[1]),
      'Missing ' + pair.join('×'),
    )
  }
  for (const lang of ['RU', 'EN'])
    assert.ok(
      photos.some((p) => p.lang === lang),
      'No ' + lang + ' captures',
    )
  files['gallery.html'] = await albumHTML(photos, cues)
  return files
}
const progressFiles = { has: existsSync, json: async (file) => JSON.parse(await read(file)) }

// These routes publish a report at the start and after every shift. A report
// alone cannot distinguish a completed run from a paused or interrupted one.
async function finishedRoute(files, prefix, collection) {
  const marker = collection ? 'proof-after-reload.png' : 'rank-after-replay.png'
  if (!files.has(prefix + marker)) return false
  const { summary, ...log } = await files.json(prefix + 'report.json')
  const last = log.sessions?.at(-1)
  if (!summary || !last) return false
  if (collection) {
    if (
      !last.stopped ||
      summary.shifts !== 144 ||
      summary.known !== 117 ||
      summary.harmonies !== 23 ||
      !summary.photo
    )
      return false
  } else {
    if (!last.finished || summary.rank !== 10 || !(summary.reputation >= 1600) || log.replays?.length !== 1)
      return false
    assert.equal('collection/' + log.source, sources.growth[2], 'Wrong source for ' + prefix)
  }
  // The checkpoint is written first. A crash between the two atomic renames
  // leaves the report one step behind. Resume from the saved game in that case.
  const saved = await files.json(prefix + 'checkpoint.json')
  return isDeepStrictEqual(saved.log, log)
}

// Resolve commands from the developer manifest. Don't invoke a shell or
// treat arbitrary package scripts as test names. Fail before any long run if
// a route no longer exists or a checkpoint would be overwritten.
export async function capturePlan(resume = false, files = progressFiles) {
  const { scripts } = JSON.parse(await read('package.json'))
  const plan = []
  for (const command of qaCommands) {
    const [, name] = /^pnpm run (qa:[a-z:-]+)$/.exec(command) ?? []
    assert.ok(name && Object.hasOwn(scripts, name), command)
    const raw = scripts[name]
    assert.match(raw, /^node tests\/lb10-[a-z-]+\.mjs(?: --[a-z-]+ [a-z0-9-]+)*$/)
    const args = raw.split(' ').slice(1)
    assert.ok(existsSync(args[0]), args[0])
    if (name === 'qa:campaign' && files.has('qa/lb10/campaign/finish.json')) {
      assert.ok(resume, 'Existing campaign. Use --resume to reuse this route.')
      const { route, summary } = await files.json('qa/lb10/campaign/ledger.json')
      assert.equal(route, 'campaign')
      assert.equal(new Set(summary.map((s) => s.id)).size, 144)
      continue
    }
    const folder =
      name === 'qa:collection' ? sources.growth[2] : name === 'qa:rank:story' ? sources.free[2] : ''
    if (folder) {
      const prefix = 'qa/lb10/' + folder + '/'
      const checkpoint = files.has(prefix + 'checkpoint.json')
      const report = files.has(prefix + 'report.json')
      assert.ok(!report || checkpoint, 'Missing ' + prefix + 'checkpoint.json')
      if (checkpoint) {
        assert.ok(resume, 'Existing ' + prefix + 'checkpoint.json. Use --resume to reuse this route.')
        if (report && (await finishedRoute(files, prefix, name === 'qa:collection'))) continue
        args.push('--resume')
      }
    }
    plan.push({ command, args })
  }
  return plan
}
async function capture(resume) {
  const plan = await capturePlan(resume)
  for (const [i, { command, args }] of plan.entries()) {
    console.log(
      '[' + (i + 1) + '/' + plan.length + '] ' + command + (args.includes('--resume') ? ' --resume' : ''),
    )
    await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, args, { stdio: 'inherit', windowsHide: true })
      child.once('error', reject)
      child.once('exit', (code, signal) =>
        code === 0 ? resolve() : reject(new Error(command + ' stopped with ' + (signal ?? code))),
      )
    })
  }
  const files = await buildGallery()
  console.log(Object.keys(files).length - 1 + ' кадров проверено')
}
if (import.meta.main) {
  const { values } = parseArgs({ options: { capture: { type: 'boolean' }, resume: { type: 'boolean' } } })
  assert.ok(!values.resume || values.capture, 'Use --capture --resume')
  const list = galleryList()
  console.log(list.length + ' снимков в ' + Object.keys(sections).length + ' разделах')
  console.log('Команды для получения исходных кадров\n' + qaCommands.join('\n'))
  if (values.capture) await capture(!!values.resume)
}
