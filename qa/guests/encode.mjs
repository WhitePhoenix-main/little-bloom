import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import ffmpeg from '@ffmpeg-installer/ffmpeg'

// Each pipe contains an uninterrupted sequence from a single guest's visit.
export async function encode(clips, fps, file, crop = '528:634:24:30') {
  const pipes = [0, 3, 4, 5]
  const inputs = pipes.flatMap((id) => [
    '-f',
    'image2pipe',
    '-framerate',
    String(fps),
    '-vcodec',
    'mjpeg',
    '-i',
    'pipe:' + id,
  ])
  const graph = [
    ...clips.map((_, i) => '[' + i + ':v]crop=' + crop + ',pad=iw+12:ih+12:6:6:color=0xfff8ec[v' + i + ']'),
    '[v0][v1]hstack[top]',
    '[v2][v3]hstack[bottom]',
    '[top][bottom]vstack',
  ].join(';')
  const ff = spawn(
    ffmpeg.path,
    [
      '-loglevel',
      'error',
      '-y',
      ...inputs,
      '-filter_complex',
      graph,
      '-an',
      '-vcodec',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      file,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit', 'pipe', 'pipe', 'pipe'] },
  )
  const done = once(ff, 'exit')
  pipes.forEach((id, kind) => ff.stdio[id].end(Buffer.concat(clips[kind])))
  assert.equal((await done)[0], 0)
}
