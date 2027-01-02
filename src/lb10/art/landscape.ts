import { config } from '../catalog'
import { canvas } from './brush'
import { drawLandscape } from './meadow'

const { width, height, extra } = config.world
let cached: HTMLCanvasElement | undefined

function keep(layer: HTMLCanvasElement) {
  layer.className = 'estate-soil'
  layer.dataset.pooled = ''
  cached = layer
  return layer
}

// The portable edition also works where embedded workers or offscreen
// drawing are unavailable. The same geometry is used on either path.
export function landscape() {
  if (cached) return cached
  const layer = drawLandscape(width, height, extra)
  if (!(layer instanceof HTMLCanvasElement)) throw Error('Expected the estate canvas')
  return keep(layer)
}

export async function prepareLandscape(Terrain: new () => Worker) {
  if (
    cached ||
    typeof Worker === 'undefined' ||
    typeof OffscreenCanvas === 'undefined' ||
    typeof OffscreenCanvas.prototype.transferToImageBitmap !== 'function'
  )
    return
  let worker: Worker
  try {
    worker = new Terrain()
  } catch {
    return
  }
  await new Promise<void>((ready) => {
    const timer = setTimeout(finish, config.runtime.terrainWorkerMs)
    function finish() {
      clearTimeout(timer)
      worker.terminate()
      ready()
    }
    worker.onerror = (error) => {
      error.preventDefault()
      finish()
    }
    worker.onmessageerror = finish
    worker.onmessage = ({ data: bitmap }: MessageEvent<ImageBitmap>) => {
      try {
        if (cached || bitmap.width !== width + 2 * extra || bitmap.height !== height) return
        const layer = canvas(bitmap.width, bitmap.height)
        const surface = layer.getContext('2d', { alpha: false, willReadFrequently: true })
        if (!surface) return
        surface.drawImage(bitmap, 0, 0)
        keep(layer)
      } catch {
        // A failed transfer falls back to the main thread at the first mount.
      } finally {
        bitmap?.close?.()
        finish()
      }
    }
    try {
      worker.postMessage([width, height, extra])
    } catch {
      finish()
    }
  })
}
