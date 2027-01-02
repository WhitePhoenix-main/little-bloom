import { drawLandscape } from './meadow'

// A one-shot, self-contained worker. Its only inputs are map dimensions.
self.onmessage = ({ data }: MessageEvent<[number, number, number]>) => {
  const soil = drawLandscape(...data)
  if (!(soil instanceof OffscreenCanvas)) throw Error('Offscreen rendering unavailable')
  const pixels = soil.transferToImageBitmap()
  self.postMessage(pixels, { transfer: [pixels] })
}
