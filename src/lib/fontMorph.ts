import { configureFontMorph } from 'glyphflux'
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
        rules: { createScriptURL(): string },
      ): {
        createScriptURL(input: string): unknown
      }
    }
  }
).trustedTypes
// The document keeps its policy across Vite updates, including manifest rebuilds.
function createWorkerUrl() {
  const policy = trustedTypes?.createPolicy('glyphflux-worker', {
    createScriptURL: () => outlineWorkerUrl,
  })
  return policy?.createScriptURL('') ?? outlineWorkerUrl
}
const workerUrl = import.meta.hot?.data.workerUrl ?? createWorkerUrl()
if (import.meta.hot) import.meta.hot.data.workerUrl = workerUrl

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
