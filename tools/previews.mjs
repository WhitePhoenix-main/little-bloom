import { mkdir } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import ffmpeg from '@ffmpeg-installer/ffmpeg'

const out = 'qa/catalog/'
await mkdir(out, { recursive: true })
// The store can request a square or vertical video. Keep the entire playable
// landscape frame visible, filling the margins with a blurred copy.
for (const [name, width, height, duration, fps] of [
  ['landscape', 1920, 1080, 15, 30],
  ['portrait', 1080, 1620, 15, 30],
  ['poki', 1080, 1080, 5, 60],
]) {
  const size = width + ':' + height
  const filter =
    width > height
      ? 'scale=' + size
      : 'split=2[base][frame];[base]scale=' +
        size +
        ':force_original_aspect_ratio=increase,' +
        'crop=' +
        size +
        ',boxblur=32:2[bg];[frame]scale=' +
        width +
        ':-2[game];' +
        '[bg][game]overlay=(W-w)/2:(H-h)/2'
  // Leave one second at the end of the 17 s clip for frame-rate conversion.
  const result = spawnSync(
    ffmpeg.path,
    [
      '-v',
      'error',
      '-y',
      '-ss',
      String(16 - duration),
      '-i',
      'qa/supply/garden.mp4',
      '-filter_complex',
      filter,
      '-t',
      String(duration),
      '-r',
      String(fps),
      '-an',
      '-c:v',
      'libx264',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      out + name + '.mp4',
    ],
    { windowsHide: true, encoding: 'utf8' },
  )
  if (result.status !== 0) throw result.error ?? new Error(result.stderr)
}
