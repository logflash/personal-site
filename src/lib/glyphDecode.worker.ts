import type { FontMorphPreparedSdfManifest } from 'glyphflux'
import {
  calibrate,
  createPainter,
  decodeBase64,
  type Fields,
  type PaintRequest,
  type RasterRequest,
} from 'glyphflux/worker'

export type DrawJob = { frame: PaintRequest }
let paint: ReturnType<typeof createPainter> | undefined
let surface: OffscreenCanvas | undefined

self.onmessage = async ({
  data: { id, input },
}: MessageEvent<{
  id: number
  input: Blob | RasterRequest | DrawJob | { fields: Fields } | null
}>) => {
  try {
    if (!input) {
      paint = surface = undefined
      return
    }
    if ('fields' in input) {
      paint = undefined
      paint = createPainter(input.fields, (size) => new OffscreenCanvas(size, size))
      return
    }
    if ('frame' in input) {
      const { frame } = input
      if (!surface || surface.width !== frame.width || surface.height !== frame.height) {
        surface = new OffscreenCanvas(frame.width, frame.height)
      }
      const ctx = surface.getContext('2d')
      if (!ctx || !paint) throw new Error('No worker canvas')
      paint(ctx, frame)
      const result = surface.transferToImageBitmap()
      self.postMessage({ id, result }, { transfer: [result] })
      return
    }
    if (!(input instanceof Blob)) {
      const result = calibrate(input, (w, h) => new OffscreenCanvas(w, h))
      const masks = result.masks
      self.postMessage(
        { id, result },
        {
          transfer: masks ? [masks.add.data.buffer, masks.remove.data.buffer] : [],
        },
      )
      return
    }
    const manifest: FontMorphPreparedSdfManifest = JSON.parse(await input.text())
    const buffers: Transferable[] = []
    for (const morph of Object.values(manifest.sdfMorphs)) {
      for (const glyph of Object.values(morph.glyphs)) {
        for (const endpoint of [glyph.source, glyph.target]) {
          const distance = decodeBase64(endpoint.distanceBase64)
          buffers.push(distance.buffer)
          Object.assign(endpoint, { distance })
          Reflect.deleteProperty(endpoint, 'distanceBase64')
        }
      }
    }
    self.postMessage({ id, result: manifest }, { transfer: buffers })
  } catch {
    self.postMessage({ id })
  }
}
