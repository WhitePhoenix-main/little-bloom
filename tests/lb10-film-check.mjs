// Rebuild the 20-frame QA contact sheet from the actual MP4, without playing a shift.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import ffmpeg from '@ffmpeg-installer/ffmpeg'

const dir = 'qa/lb10/films/'
const video = dir + 'Little-Bloom.mp4'
const report = JSON.parse(await readFile(dir + 'timeline.json', 'utf8'))
assert.equal(
  createHash('sha256')
    .update(await readFile(video))
    .digest('hex'),
  report.sha256,
)
assert.equal(report.fps, 30)
const [studio, garden, counter] = report.chapters
const moments = (chapter) => chapter.steps.flatMap((step) => (step.still ? [step.still.frame + 11] : []))
const [ticket] = moments(counter)
const action = (act, occurrence, offset) => {
  const step = counter.steps.filter((step) => step.act === act)[occurrence]
  assert.ok(step, 'missing ' + act)
  return counter.atFrame + Math.round((step.ms * report.fps) / 1000) + offset
}
const frames = [
  studio.atFrame + 15,
  ...moments(studio),
  ...moments(garden),
  counter.atFrame + 15,
  ticket,
  ticket + 19,
  action('stem', 1, 15),
  action('paper', 0, 18),
  action('ribbon', 0, 24),
  action('order', 1, 12),
]
assert.equal(frames.length, 20)
assert.ok(frames.every((n, i) => n >= 0 && n < report.frames && (!i || n > frames[i - 1])))
const select = frames.map((n) => 'eq(n,' + n + ')').join('+')
const result = spawnSync(
  ffmpeg.path,
  [
    '-v',
    'error',
    '-xerror',
    '-threads',
    '2',
    '-i',
    video,
    '-filter_threads',
    '1',
    '-vf',
    "select='" + select + "',scale=400:-1,tile=4x5",
    '-frames:v',
    '1',
    '-f',
    'image2pipe',
    '-vcodec',
    'png',
    '-',
  ],
  { windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
)
if (result.error) throw result.error
assert.equal(result.status, 0, result.stderr.toString())
const png = result.stdout
assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1600, 1125])
await writeFile(dir + 'release-check.png', png)
console.log(dir + 'release-check.png', frames.join(', '))
