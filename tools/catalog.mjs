import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { zipSync, unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import ffmpeg from '@ffmpeg-installer/ffmpeg'

const directory = 'qa/stage4/catalog/'
const files = { 'LISTING.md': await readFile('docs/LISTING.md') }
const read = async (name) => (files[name] = await readFile(directory + name))
for (const [name, w, h] of [
  ['square', 800, 800],
  ['portrait', 800, 1200],
  ['landscape', 1920, 1080],
  ['yandex-icon', 512, 512],
  ['yandex-cover', 800, 470],
]) {
  const png = await read(name + '.png')
  assert.equal(png.readUInt32BE(16), w)
  assert.equal(png.readUInt32BE(20), h)
}
for (const [name, w, h, duration] of [
  ['landscape', 1920, 1080, 15],
  ['portrait', 1080, 1620, 15],
  ['poki', 1080, 1080, 5],
]) {
  const file = name + '.mp4'
  const bytes = await read(file)
  assert.ok(bytes.length > 0 && bytes.length < 50_000_000)
  const probe = spawnSync(ffmpeg.path, ['-hide_banner', '-i', directory + file, '-f', 'null', '-'], {
    encoding: 'utf8',
    windowsHide: true,
  })
  assert.equal(probe.status, 0, probe.stderr)
  assert.ok(probe.stderr.includes('Video: h264') && probe.stderr.includes(w + 'x' + h))
  assert.ok(!probe.stderr.includes('Audio:'))
  assert.ok(probe.stderr.includes('Duration: 00:00:' + String(duration).padStart(2, '0') + '.00'))
  if (name === 'poki') assert.ok(probe.stderr.includes('60 fps'))
}
for (const lang of ['ru', 'en'])
  for (const device of ['mobile', 'desktop'])
    for (const name of ['bear', 'team', 'bouquet']) {
      const img = await read('screens/' + lang + '-' + device + '-' + name + '.jpg')
      assert.ok(img.length < 5 * 1024 * 1024 && img.readUInt16BE() === 0xffd8)
    }
const archive = zipSync(files, { level: 0 })
assert.equal(Object.keys(unzipSync(archive)).length, 21)
await mkdir('dist', { recursive: true })
await writeFile('dist/Little-Bloom-media.zip', archive)
console.log(Object.keys(files).length, 'catalog files,', archive.length, 'bytes')
