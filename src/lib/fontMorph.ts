import { configureFontMorph } from 'glyphflux'
import outlineWorkerUrl from '../../repos/glyphflux/src/outline.worker.ts?worker&url'
import {
  glyphfluxManifestByKey,
  glyphfluxManifestUrlsByText,
} from '../generated/glyphfluxManifests'
import { createPreparedGlyphfluxLoader } from './preparedGlyphflux'

// Only Vite's bundled worker can be used through this policy. Keep the
// default policy closed to arbitrary script and worker URLs.
const workerPolicy = (
  globalThis as {
    trustedTypes?: {
      createPolicy(
        name: string,
        rules: { createScriptURL(): string },
      ): {
        createScriptURL(input: string): unknown
      }
    }
  }
).trustedTypes?.createPolicy('glyphflux-worker', { createScriptURL: () => outlineWorkerUrl })
const workerUrl = workerPolicy?.createScriptURL('') ?? outlineWorkerUrl

const loadPreparedOutlines = createPreparedGlyphfluxLoader(
  glyphfluxManifestByKey,
  glyphfluxManifestUrlsByText,
)

configureFontMorph({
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
  createWorker: () => new Worker(workerUrl as string, { type: 'module' }),
})

export {
  FONT_MORPH_EVENT_TAG,
  FONT_MORPH_RECORD_EVENT,
  beginFontMorph,
  prepareFontMorph,
} from 'glyphflux'
