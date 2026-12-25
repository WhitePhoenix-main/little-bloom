import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { tsImport } from 'tsx/esm/api'
import balance from '../../BALANCE.json' with { type: 'json' }

// The collar can stay perfectly still while the artwork jumps. Measure
// the rendered noses in the four fixed crops of record-walk --60fps.
const { counterFrame } = await tsImport('../../src/counter.ts', import.meta.url)
const { armPose, guestMotion, guestPosition, guestUnit } = await tsImport(
  '../../src/scene/guest-motion.ts',
  import.meta.url,
)
const { walkIn, handoff, guests } = balance.counter
const fps = 60
const scene = counterFrame(1280, 1066)
const unit = 1066 / scene.h
// record-walk concatenates arrival + greeting, then the sale from age 0.
// The stagger and turnaround delays have already been trimmed from each tile.
const sale = Math.ceil((walkIn + 0.8) * fps)
const turnFrame = (phase) => sale + Math.ceil((handoff + guests.thanks * phase) * fps)
const anchor = 140
const width = 1128,
  frameSize = width * 696
// Nose on arrival, then nose and top flower at frame 140, before the turn.
// The coin notification covers the ribbon as the two visitors cross.
const landmarks = [
  [
    [422, 205],
    [417, 198],
    [383, 245],
  ],
  [
    [716, 218],
    [698, 217],
    [723, 249],
  ],
  [
    [418, 525],
    [426, 529],
    [400, 600],
  ],
  [
    [735, 563],
    [740, 576],
    [735, 594],
  ],
]

function decode(file, start, end) {
  const decoded = spawnSync(
    ffmpeg.path,
    [
      '-loglevel',
      'error',
      '-i',
      file,
      '-vf',
      `trim=start_frame=${start}:end_frame=${end + 1}`,
      '-an',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'gray',
      '-',
    ],
    { windowsHide: true, maxBuffer: 40e6 },
  )
  assert.equal(decoded.status, 0, decoded.stderr?.toString())
  const pixels = decoded.stdout
  assert.equal(pixels.length, (end - start + 1) * frameSize, 'Expected four tiles from record-walk --60fps')
  return pixels
}

// Find the best luminance match in the adjacent frame. On departure prefer
// nearby matches when another guest passes directly behind the muzzle.
function match(pixels, frame, point, travel, [rx, ry, mx, my]) {
  const forward = travel !== undefined
  const origin = Math.round(travel ?? 0)
  const center = frame * frameSize + point[1] * width + point[0]
  let best = Infinity,
    dx = 0,
    dy = 0
  for (let j = -my; j <= my; j++)
    for (let i = origin - mx; i <= origin + mx; i++) {
      const offset = j * width + i + (forward ? frameSize : -frameSize)
      let error = 0
      for (let v = -ry; v <= ry; v++) {
        const row = center + v * width
        for (let u = -rx; u <= rx; u++) error += Math.abs(pixels[row + u] - pixels[row + u + offset])
      }
      if (forward) error = error / ((2 * rx + 1) * (2 * ry + 1)) + Math.hypot(i - origin, j) / 4
      if (error < best) {
        best = error
        dx = i
        dy = j
      }
    }
  point[0] += dx
  point[1] += dy
  return { dx, dy }
}

// Use the gait only to subtract travel across the fixed camera. The two
// landmarks themselves are tracked independently in the decoded video.
function position(kind, frame) {
  const age = (frame - sale) / fps
  const ticket = { guest: kind, need: [1], packed: [1], design: {}, wrapping: 0, patience: null }
  const visit = { kind, lane: kind % 2, ticket, start: 0, stop: 0 }
  const p = guestMotion(visit, age, age, { flowerAge: Infinity, readyAge: Infinity }, false)
  const { x, facing } = guestPosition(scene, visit, p)
  const a = armPose(p, kind, -1).wrist
  const b = armPose(p, kind, 1).wrist
  const scale = (guestUnit(scene) * unit) / 2
  return { x: x * unit, gripX: x * unit + facing * (a.x + b.x) * scale, gripY: (a.y + b.y) * scale }
}

function measure(file, arrival, turn) {
  const start = Math.floor((walkIn - arrival.at(-1)) * fps)
  const end = Math.ceil((walkIn - arrival[0]) * fps)
  const first = turnFrame(turn[0])
  const lastProfile = turnFrame(turn.at(-1))
  assert.ok(first > anchor)
  const entering = decode(file, start, end)
  const leaving = decode(file, anchor, lastProfile + 1)
  console.log(file, 'arrival', start, end, 'departure', first - 1, lastProfile + 1, '(zero-based frames, px)')
  const result = landmarks.map(([front, face, flower], kind) => {
    // Keep the original 25 x 21 backwards track from the front pose.
    const arriving = [...front]
    let peak = 0,
      last = 0
    for (let frame = end; frame > start; frame--) {
      const { dx, dy } = match(entering, frame - start, arriving, undefined, [12, 10, 34, 14])
      const step = Math.hypot(dx, dy)
      peak = Math.max(peak, step)
      if (frame === end) last = step
    }

    const nose = [...face]
    const bud = [...flower]
    let previous = position(kind, anchor)
    let exitPeak = 0,
      at = 0,
      exitFirst = 0,
      gripStep = 0,
      sweep = 0
    for (let frame = anchor + 1; frame <= lastProfile + 1; frame++) {
      const current = position(kind, frame)
      const travel = current.x - previous.x
      const index = frame - anchor - 1
      const head = match(leaving, index, nose, travel, [8, 7, 34, 16])
      const bloom = match(leaving, index, bud, travel, [9, 7, 10, 5])
      // The visible flower should follow the midpoint of the wrists. Allow
      // some rotation around the knot and a different idle breathing phase.
      const gap = Math.hypot(
        bloom.dx - (current.gripX - previous.gripX),
        bloom.dy - (current.gripY - previous.gripY),
      )
      gripStep = Math.max(gripStep, gap)
      previous = current
      if (frame < first) continue
      const step = Math.hypot(head.dx - travel, head.dy)
      if (frame === first) exitFirst = step
      if (step > exitPeak) {
        exitPeak = step
        at = frame
      }
      sweep += (kind % 2 ? 1 : -1) * (head.dx - travel)
      if (process.argv.includes('--steps')) {
        console.log(
          `Guest ${kind} frame ${frame} nose ${nose} flower ${bud} travel ${travel.toFixed(1)}`,
          `step ${step.toFixed(1)} grip ${gap.toFixed(1)}`,
        )
      }
    }
    return { peak, last, exitPeak, at, exitFirst, sweep, gripStep }
  })
  console.table(
    result.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, +v.toFixed(2)]))),
  )
  return result
}

const result = measure('qa/guests/walk-60.mp4', guests.walk.arrival.views, guests.walk.turn.views)
// The old clip used shorter turns. Including its walking frames would
// inflate the arrival peak before the guest had reached the tray.
if (process.argv.includes('--compare')) measure('qa/guests/before-orbit-60.mp4', [0.036, 0.27], [0.94, 1.62])
for (const [kind, { peak, last, exitPeak, sweep, gripStep }] of result.entries()) {
  assert.ok(peak < 16 && last < 8, 'Check turn and portrait alignment for guest ' + kind)
  assert.ok(sweep > 60 && sweep < 165, 'Check outgoing profile or tracking for guest ' + kind)
  assert.ok(exitPeak < 16, 'Check outgoing turn for guest ' + kind)
  assert.ok(gripStep < 5, 'Check bouquet against wrist motion for guest ' + kind)
}
