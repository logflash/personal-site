import ui from '../content/ui/labels'
import type { GTReplayerBundle } from 'gt-rrweb/replay'
import type { DragEvent } from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslate } from '../lib/i18n'
import { parseRecording } from '../lib/recordingDrop'

export const loadReplay = () => import('./ReplayOverlay')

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
  const [player, setPlayer] = useState<Awaited<ReturnType<typeof loadReplay>> | null | undefined>()
  useEffect(() => {
    if (player !== undefined) return
    let active = true
    void loadReplay().then(
      (module) => {
        if (active) setPlayer(module)
      },
      () => {
        if (active) setPlayer(null)
      },
    )
    return () => {
      active = false
    }
  }, [player])
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [replacement, setReplacement] = useState<GTReplayerBundle>()
  const [invalid, setInvalid] = useState(false)
  // Validate before the player's debug handler can replace a working replay.
  const validateDrop = (event: DragEvent<HTMLDialogElement>) => {
    event.preventDefault()
    event.stopPropagation()
    const file = event.dataTransfer?.files?.[0]
    if (!file) return
    const inside = event.target !== event.currentTarget
    void file
      .text()
      .then(parseRecording, () => null)
      .then((next) => {
        setInvalid(!next)
        if (next && inside) setReplacement(next)
      })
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
      {invalid && player && (
        <div className="replay-error" role="alert">
          {gt(ui.recording.invalid)}
        </div>
      )}
      {player ? (
        <player.ReplayOverlay bundle={replacement ?? bundle} initialLocale={initialLocale} />
      ) : player === null ? (
        <div className="replay-error" role="alert">
          {gt(ui.recording.unavailable)}
          <button type="button" onClick={() => setPlayer(undefined)}>
            {gt(ui.recording.retry)}
          </button>
        </div>
      ) : (
        <div role="status" aria-busy="true">
          {gt(ui.recording.loading)}
        </div>
      )}
    </dialog>
  )
}
