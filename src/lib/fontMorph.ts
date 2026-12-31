import { configureFontMorph, type FontMorphDecodedSdfManifest } from 'glyphflux'
import decodeWorkerUrl from './glyphDecode.worker.ts?worker&url'
import type { DrawJob } from './glyphDecode.worker'
import type { RasterRequest, RasterResult } from 'glyphflux/worker'
import outlineWorkerUrl from '../../repos/glyphflux/src/outline.worker.ts?worker&url'
import {
  glyphfluxManifestByKey,
  glyphfluxManifestUrlsByText,
} from '../generated/glyphfluxManifests'
import { createPreparedGlyphfluxLoader } from './preparedGlyphflux'

// Only Vite's bundled worker can be used through this policy. Keep the
// default policy closed to arbitrary script and worker URLs.
const trustedTypes = (
  globalThis as {
    trustedTypes?: {
      createPolicy(
        name: string,
        rules: { createScriptURL(input: string): string },
      ): {
        createScriptURL(input: string): unknown
      }
    }
  }
).trustedTypes
// The document keeps its policy across Vite updates, including manifest rebuilds.
function createWorkerUrls() {
  const policy = trustedTypes?.createPolicy('glyphflux-worker', {
    createScriptURL: (name) => (name === 'decode' ? decodeWorkerUrl : outlineWorkerUrl),
  })
  return {
    outline: policy?.createScriptURL('outline') ?? outlineWorkerUrl,
    decode: policy?.createScriptURL('decode') ?? decodeWorkerUrl,
  }
}
const urls = import.meta.hot?.data.workerUrls ?? createWorkerUrls()
if (import.meta.hot) import.meta.hot.data.workerUrls = urls

let decoder: Worker | null | undefined
let sequence = 0
type WorkerResult = FontMorphDecodedSdfManifest | RasterResult | ImageBitmap
const pending = new Map<number, (result?: WorkerResult) => void>()
function stopDecoder() {
  decoder?.terminate()
  decoder = null
  for (const resolve of pending.values()) resolve()
  pending.clear()
}
import.meta.hot?.dispose(stopDecoder)

function runWorker(input: Blob): Promise<FontMorphDecodedSdfManifest | undefined>
function runWorker(input: RasterRequest): Promise<RasterResult | undefined>
function runWorker(input: DrawJob): Promise<ImageBitmap | undefined>
async function runWorker(input: Blob | RasterRequest | DrawJob) {
  if (decoder === undefined) {
    try {
      decoder = new Worker(urls.decode, { type: 'module' })
      decoder.onerror = decoder.onmessageerror = stopDecoder
      decoder.onmessage = ({ data: { id, result } }) => {
        pending.get(id)?.(result)
        pending.delete(id)
      }
    } catch {
      stopDecoder()
    }
  }
  const worker = decoder
  if (worker) {
    return new Promise<WorkerResult | undefined>((resolve) => {
      const id = ++sequence
      const timer = setTimeout(stopDecoder, 3000)
      pending.set(id, (result) => {
        clearTimeout(timer)
        resolve(result)
      })
      try {
        worker.postMessage({ id, input })
      } catch {
        stopDecoder()
      }
    })
  }
}

async function decodeManifest(response: Response) {
  // Keep the original bytes available for synchronous fallback.
  const blob = await response.blob()
  return (await runWorker(blob)) ?? JSON.parse(await blob.text())
}

const loadPreparedOutlines = createPreparedGlyphfluxLoader(
  glyphfluxManifestByKey,
  glyphfluxManifestUrlsByText,
  fetch,
  decodeManifest,
)

configureFontMorph({
  compactSdfLayer: true,
  createSdfPainter(fields) {
    if (
      !decoder ||
      typeof OffscreenCanvas === 'undefined' ||
      !OffscreenCanvas.prototype.transferToImageBitmap
    )
      return
    try {
      decoder.postMessage({ input: { fields } })
    } catch {
      return
    }
    return {
      paint(frame) {
        return runWorker({ frame })
      },
      dispose() {
        decoder?.postMessage({ input: null })
      },
    }
  },
  calibrateSdf: (request) =>
    typeof OffscreenCanvas === 'undefined' ? Promise.resolve(undefined) : runWorker(request),
  fontFiles: {
    sans: ['/fonts/ibm-plex-sans-400-outline.ttf', '/fonts/noto-sans-jp-400-outline.ttf'],
    serif: ['/fonts/source-serif-4-600-outline.ttf', '/fonts/noto-serif-jp-600-outline.ttf'],
  },
  recordingClass: 'gt-recording',
  captureSelector: '.layout',
  transientClass: 'rr-block',
  resolveFontRole: (fontFamily) =>
    fontFamily.toLowerCase().includes('source serif') ||
    fontFamily.toLowerCase().includes('noto serif')
      ? 'serif'
      : 'sans',
  resolveTextIdentity: (element) => element.dataset._gtHash,
  loadPreparedOutlines,
  createWorker: () => new Worker(urls.outline, { type: 'module' }),
})

export {
  FONT_MORPH_EVENT_TAG,
  FONT_MORPH_RECORD_EVENT,
  beginFontMorph,
  prepareFontMorph,
} from 'glyphflux'
