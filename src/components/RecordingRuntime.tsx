import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { stopSectionScroll } from '../lib/sectionScroll'
import { syncScrollControls } from '../lib/pageScroll'
import { record } from '@rrweb/record'
import { harvestMessages } from '../lib/harvest'
import { GT_EVENT, GTRecorder, useRecorder } from 'gt-rrweb'
import type { HarvestOptions, RecorderBundle } from 'gt-rrweb'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RecordingRequest, RecordingRuntimeStatus } from '../hooks/useRecordingRuntime'
import { useRecordingRuntime } from '../hooks/useRecordingRuntime'
import loadTranslations from '../loadTranslations'
import { FONT_MORPH_EVENT_TAG, FONT_MORPH_RECORD_EVENT } from '../lib/fontMorph'
import { SKILL_CARD_RECORD_EVENT } from '../lib/skillCardAnimation'
import { useTranslate } from '../lib/i18n'

const harvest: HarvestOptions = { loadTranslations, ...harvestMessages }

const MOBILE_VIEWPORT = '(max-width: 880px)'
const DESKTOP_ASPECT = 16 / 9
const MOBILE_ASPECT = 3 / 4
const MOBILE_FRAME = { aspect: MOBILE_ASPECT } as const

// While recording, recording.css scales the whole site (.layout) down into the
// capture frame. The aspect is supplied by ResponsiveRecorder and remains
// fixed for the entire recording.
function CaptureScale({ aspect }: { aspect: number }) {
  useLayoutEffect(() => {
    const update = () => {
      const frameWidth = Math.min(0.94 * window.innerWidth, (window.innerHeight - 144) * aspect)
      document.documentElement.style.setProperty(
        '--gt-capture-scale',
        String(frameWidth / window.innerWidth),
      )
      document.documentElement.style.setProperty('--gt-capture-height-ratio', String(1 / aspect))
    }
    // Keep the framed layout through both sides of rrweb's snapshot.
    // Switching to fixed positioning otherwise discards the window offset.
    stopSectionScroll()
    const top = window.scrollY
    const entry = history.state?.__TSR_key
    update()
    document.documentElement.classList.add('site-capture')
    const column = document.querySelector('.content')
    column?.scrollTo({ top, behavior: 'instant' })
    const framedTop = column?.scrollTop
    syncScrollControls()
    window.addEventListener('resize', update)
    return () => {
      stopSectionScroll()
      // A taller capture viewport may have clamped the original offset.
      const current = document.querySelector('.content')
      const unchanged = entry === history.state?.__TSR_key && current?.scrollTop === framedTop
      const finalTop = unchanged ? top : (current?.scrollTop ?? 0)
      document.documentElement.classList.remove('site-capture')
      window.removeEventListener('resize', update)
      document.documentElement.style.removeProperty('--gt-capture-scale')
      document.documentElement.style.removeProperty('--gt-capture-height-ratio')
      window.scrollTo({ top: finalTop, behavior: 'instant' })
      syncScrollControls()
    }
  }, [aspect])

  return null
}

/** Uses the same breakpoint as the site's mobile layout and locks that choice
 * while recording so the overlay, pointer bounds, and virtual viewport agree. */
function ResponsiveRecorder({ onComplete }: { onComplete: (bundle: RecorderBundle) => void }) {
  const gt = useTranslate()
  const { status } = useRecorder()
  const { status: siteStatus } = useRecordingRuntime()
  const [mobile, setMobile] = useState(() => window.matchMedia(MOBILE_VIEWPORT).matches)

  useEffect(() => {
    const query = window.matchMedia(MOBILE_VIEWPORT)
    const update = () => {
      if (status === 'idle') setMobile(query.matches)
    }
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [status])

  const aspect = mobile ? MOBILE_ASPECT : DESKTOP_ASPECT

  return (
    <>
      <GTRecorder
        contentSelector=".layout"
        frame={mobile ? MOBILE_FRAME : '16:9'}
        expose={siteStatus === 'demo' || siteStatus === 'replay' ? false : 'gtRecorder'}
        harvest={harvest}
        labels={{
          rec: mobile ? invariant.portrait : invariant.landscape,
          stop: gt(ui.recording.stop),
        }}
        onComplete={onComplete}
      />
      {status !== 'idle' && <CaptureScale aspect={aspect} />}
    </>
  )
}

/** Bridges a lightweight app request into gt-rrweb after GTRecorder has
 * mounted and configured the package-level recorder core. */
function RuntimeBridge({
  request,
  onStatusChange,
}: {
  request: RecordingRequest | null
  onStatusChange: (status: RecordingRuntimeStatus) => void
}) {
  const { status, start } = useRecorder()
  const handledRequest = useRef(0)

  useEffect(() => onStatusChange(status), [onStatusChange, status])

  useEffect(() => {
    if (!request || request.id === handledRequest.current) return
    handledRequest.current = request.id
    void start({ locales: request.locales })
  }, [request, start])

  return null
}

/** Converts compact, app-authored animation descriptions into rrweb custom
 * events. Per-frame renderer output stays blocked from capture. */
function SemanticEventBridge() {
  useEffect(() => {
    const captureFontMorph = (event: Event) => {
      try {
        record.addCustomEvent(FONT_MORPH_EVENT_TAG, (event as CustomEvent).detail)
      } catch {
        // The animation also runs outside an active recording.
      }
    }
    const captureSkillCardAnimation = (event: Event) => {
      try {
        record.addCustomEvent(GT_EVENT.animation, (event as CustomEvent).detail)
      } catch {
        // The animation also runs outside an active recording.
      }
    }
    window.addEventListener(FONT_MORPH_RECORD_EVENT, captureFontMorph)
    window.addEventListener(SKILL_CARD_RECORD_EVENT, captureSkillCardAnimation)
    return () => {
      window.removeEventListener(FONT_MORPH_RECORD_EVENT, captureFontMorph)
      window.removeEventListener(SKILL_CARD_RECORD_EVENT, captureSkillCardAnimation)
    }
  }, [])

  return null
}

export function RecordingRuntime({
  request,
  onStatusChange,
  onComplete,
}: {
  request: RecordingRequest | null
  onStatusChange: (status: RecordingRuntimeStatus) => void
  onComplete: (bundle: RecorderBundle) => void
}) {
  return (
    <>
      <ResponsiveRecorder onComplete={onComplete} />
      <RuntimeBridge request={request} onStatusChange={onStatusChange} />
      <SemanticEventBridge />
    </>
  )
}
