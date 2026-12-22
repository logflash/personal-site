import ui from '../content/ui/labels'
import type { GTReplayerBundle } from 'gt-rrweb/replay'
import type { DragEvent, MouseEvent, PointerEvent, ReactElement } from 'react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { openShortcut, useTripleTap } from '../hooks/useTripleTap'
import { profile } from '../data/site'
import { useRecordingRuntime } from '../hooks/useRecordingRuntime'
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, localeFromPath } from '../lib/localePath'
import { parseRecording } from '../lib/recordingDrop'
import { useLocale, useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'
import { LazyReplayOverlay } from './LazyReplayOverlay'

/** Hold duration before the avatar gesture starts a localized recording. */
const HOLD_MS = 1000
/** Ignore ordinary taps before loading the comparatively heavy recorder runtime. */
const PREPARE_DELAY_MS = 150
/**
 * Avatar + name + handle, laid out by the parent container.
 *
 * The avatar doubles as a hidden recording trigger: press and hold for one
 * second (a progress ring charges around it) to put the site into gt-rrweb
 * recording mode. The current locale is recorded as the source; the bundle
 * opens directly in the replay overlay on stop (see RecordingRuntime), where
 * it can still be downloaded as JSON.
 *
 * It is also the replay drop target: drop a recording JSON on it to open a
 * replay overlay (debug mode — another drop on the box swaps the replay);
 * drop a file that isn't a recording and the page refreshes.
 */
export function Identity({ renderWho }: { renderWho?: (who: ReactElement) => ReactElement } = {}) {
  const currentLocale = useLocale()
  const gt = useTranslate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState(false)
  const { status, prepare, start } = useRecordingRuntime()
  const [charging, setCharging] = useState(false)
  const [dropReady, setDropReady] = useState(false)
  const [replay, setReplay] = useState<GTReplayerBundle | null>(null)
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const prepareTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const taps = useTripleTap('/headshot.png')
  useEffect(
    () => () => {
      clearTimeout(holdTimer.current)
      clearTimeout(prepareTimer.current)
    },
    [],
  )

  const startRecording = () => {
    const locale = localeFromPath(window.location.pathname) ?? currentLocale ?? DEFAULT_LOCALE
    start([locale, ...SUPPORTED_LOCALES.filter((l) => l !== locale)])
  }

  const cancelHold = () => {
    clearTimeout(holdTimer.current)
    clearTimeout(prepareTimer.current)
    setCharging(false)
    taps.leave()
  }

  const beginHold = (event: PointerEvent) => {
    if (status !== 'idle' || !taps.begin(event)) {
      cancelHold()
      return
    }
    setCharging(true)
    prepareTimer.current = setTimeout(prepare, PREPARE_DELAY_MS)
    holdTimer.current = setTimeout(() => {
      setCharging(false)
      taps.reset()
      startRecording()
    }, HOLD_MS)
  }

  const finishPress = (event: PointerEvent) => {
    taps.finish(event)
    cancelHold()
  }

  // Keep avatar gestures separate from the identity's back-to-top behavior.
  const suppressAvatarActivation = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
  }

  const onAvatarClick = (event: MouseEvent) => {
    suppressAvatarActivation(event)
    cancelHold()
    if (event.button === 0 && (event.ctrlKey || event.metaKey)) {
      openShortcut('/headshot.png')
    }
  }

  // Drop a recording JSON on the avatar to replay it; anything else refreshes.
  const onDrop = (event: DragEvent<HTMLSpanElement>) => {
    event.preventDefault()
    setDropReady(false)
    const file = event.dataTransfer?.files?.[0]
    if (!file) return
    void file.text().then(
      (text) => {
        const bundle = parseRecording(text)
        if (bundle) setReplay(bundle)
        else window.location.reload()
      },
      () => window.location.reload(),
    )
  }

  const avatarClass = ['avatar-hold', charging && 'charging', dropReady && 'drop-ready']
    .filter(Boolean)
    .join(' ')
  const who = (
    <div className="who">
      <span className="name">{profile.name}</span>
      <span className="handle">{profile.handle}</span>
    </div>
  )

  return (
    <>
      <span
        className={avatarClass}
        onPointerDown={beginHold}
        onPointerUp={finishPress}
        onPointerLeave={cancelHold}
        onPointerCancel={() => {
          cancelHold()
          taps.reset()
        }}
        onContextMenu={suppressAvatarActivation}
        onClickCapture={onAvatarClick}
        onDragOver={(event) => {
          event.preventDefault()
          setDropReady(true)
        }}
        onDragLeave={() => setDropReady(false)}
        onDrop={onDrop}
      >
        <span className="avatar" role="img" aria-label={profile.name} />
        <svg className="avatar-ring" viewBox="0 0 48 48" aria-hidden="true">
          <circle className="ring-track" cx="24" cy="24" r="23" />
          <circle className="ring-progress" cx="24" cy="24" r="23" pathLength={100} />
        </svg>
      </span>
      <div className="identity-tools">
        <button type="button" disabled={status !== 'idle'} onClick={startRecording}>
          <span data-_gt-hash={translationHash(ui.recording.start)}>{gt(ui.recording.start)}</span>
        </button>
        <button type="button" disabled={status !== 'idle'} onClick={() => fileRef.current?.click()}>
          <span data-_gt-hash={translationHash(ui.recording.open)}>{gt(ui.recording.open)}</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (!file) return
            try {
              const bundle = parseRecording(await file.text())
              setImportError(!bundle)
              if (bundle) setReplay(bundle)
            } catch {
              setImportError(true)
            }
          }}
        />
        <span role="status">{importError ? gt(ui.recording.invalid) : ''}</span>
      </div>
      {renderWho ? renderWho(who) : who}
      {replay
        ? createPortal(
            <LazyReplayOverlay
              bundle={replay}
              initialLocale={
                localeFromPath(window.location.pathname) ?? currentLocale ?? DEFAULT_LOCALE
              }
              onClose={() => setReplay(null)}
            />,
            document.body,
          )
        : null}
    </>
  )
}
