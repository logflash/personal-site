import ui from '../content/ui/labels'
import type { GTReplayerBundle } from 'gt-rrweb/replay'
import type { DragEvent } from 'react'
import { lazy, Suspense, useLayoutEffect, useRef } from 'react'
import { useTranslate } from '../lib/i18n'
import { parseRecording } from '../lib/recordingDrop'

export const loadReplay = () => import('./ReplayOverlay')
const ReplayOverlay = lazy(() => loadReplay().then((module) => ({ default: module.ReplayOverlay })))

export function LazyReplayOverlay({
  bundle,
  initialLocale,
  onClose,
}: {
  bundle: GTReplayerBundle
  initialLocale?: string
  onClose: () => void
}) {
  const gt = useTranslate()
  const dialogRef = useRef<HTMLDialogElement>(null)
  // Own drops at the full-screen dialog boundary, including its backdrop and
  // loading state. The player's debug listener still handles valid replacements.
  const validateDrop = (event: DragEvent<HTMLDialogElement>) => {
    event.preventDefault()
    const file = event.dataTransfer?.files?.[0]
    if (!file) return
    void file.text().then(
      (text) => {
        if (!parseRecording(text)) window.location.reload()
      },
      () => window.location.reload(),
    )
  }
  useLayoutEffect(() => {
    const dialog = dialogRef.current!
    const opener = document.activeElement as HTMLElement | null
    dialog.showModal()
    return () => {
      dialog.close()
      if (opener?.isConnected) opener.focus({ preventScroll: true })
      else
        [...document.querySelectorAll<HTMLElement>('.identity-tools button:not(:disabled)')]
          .find((element) => element.getClientRects().length > 0)
          ?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={dialogRef}
      className="replay-overlay"
      aria-label={gt(ui.recording.replay)}
      onDragOver={(event) => event.preventDefault()}
      onDropCapture={validateDrop}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <button
        className="replay-close"
        type="button"
        aria-label={gt(ui.recording.close)}
        onClick={onClose}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="m6 6 12 12M18 6 6 18"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <Suspense
        fallback={
          <div role="status" aria-busy="true">
            {gt(ui.recording.loading)}
          </div>
        }
      >
        <ReplayOverlay bundle={bundle} initialLocale={initialLocale} />
      </Suspense>
    </dialog>
  )
}
