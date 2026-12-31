import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { GTReplayerBundle } from 'gt-rrweb/replay'
import ui from '../content/ui/labels'
import { useRecordingRuntime } from '../hooks/useRecordingRuntime'
import { TranslationProvider, useTranslationContext, useTranslate } from '../lib/i18n'
import { SUPPORTED_LOCALES } from '../lib/localePath'
import { installForecastFrame } from '../lib/forecastFrame'
import { translationHash } from '../lib/translationHash'
import loadTranslations from '../loadTranslations'
import { Forecast, useForecast } from './Forecast'

type Stop = () => GTReplayerBundle['events']
type Playback = { Player: typeof import('gt-rrweb/replay').GTReplayer; bundle: GTReplayerBundle }
type Session = 'idle' | 'loading' | 'recording' | 'preparing' | Playback
const copy = ui.walkthrough

export function Walkthrough() {
  const gt = useTranslate()
  const forecast = useForecast()
  const language = useTranslationContext()
  // One source catalog per recording, even if the host changes languages.
  const [source, setSource] = useState(language)
  const { status, beginDemo, endDemo } = useRecordingRuntime()
  const [session, setSession] = useState<Session>('idle')
  const [failed, setFailed] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const stop = useRef<Stop | null>(null)
  const active = session !== 'idle'
  const capturing = session === 'loading' || session === 'recording'
  const blocked = status !== 'idle' && status !== 'demo'
  const playing = typeof session === 'object'

  useLayoutEffect(() => {
    if (!active) return
    return () => endDemo()
  }, [active, endDemo])

  useLayoutEffect(() => {
    if (!capturing) return
    const doc = frame.current!.contentDocument!
    // about:blank has no doctype. Include it in the snapshot so rrweb
    // reconstructs HTML5 without writing a legacy quirks-mode document.
    if (!doc.doctype)
      doc.insertBefore(doc.implementation.createDocumentType('html', '', ''), doc.documentElement)
    doc.documentElement.lang = source.locale
    const syncTheme = () => {
      doc.documentElement.dataset.theme = document.documentElement.dataset.theme
    }
    syncTheme()
    const observer = new MutationObserver(syncTheme)
    observer.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    doc.body.style.margin = '0'
    setTarget(doc.body)
    return () => {
      observer.disconnect()
      stop.current?.()
      stop.current = null
      setTarget(null)
    }
  }, [capturing, source.locale])

  useLayoutEffect(() => {
    if (!target) return
    const doc = target.ownerDocument
    const timeout = setTimeout(() => {
      setFailed(true)
      setSession('idle')
    }, 12000)
    const ready = (event: Event) => {
      clearTimeout(timeout)
      stop.current = (event as CustomEvent<Stop>).detail
      setSession('recording')
    }
    doc.addEventListener('forecast-ready', ready, { once: true })
    installForecastFrame(doc)
    return () => {
      clearTimeout(timeout)
      doc.removeEventListener('forecast-ready', ready)
    }
  }, [target])

  const finish = async () => {
    if (!stop.current) return
    const events = stop.current()
    stop.current = null
    setSession('preparing')
    const locales = [source.locale, ...SUPPORTED_LOCALES.filter((l) => l !== source.locale)]
    try {
      const [{ harvestLocales }, { GTReplayer }] = await Promise.all([
        import('gt-rrweb/harvest'),
        import('gt-rrweb/replay'),
      ])
      const overlay = await harvestLocales(events, locales, {
        sourceLocale: source.locale,
        loadTranslations,
      })
      setSession({ Player: GTReplayer, bundle: { events, locales, overlay } })
    } catch {
      setFailed(true)
      setSession('idle')
    }
  }
  const label = playing
    ? copy.again
    : session === 'recording'
      ? ui.recording.stop
      : active
        ? copy.preparing
        : ui.recording.start
  return (
    <div className="walkthrough-demo">
      {playing ? (
        <session.Player
          style={{ height: 'calc(var(--forecast-height) + var(--player-controls))' }}
          bundle={session.bundle}
          frameTitle={gt(ui.recording.replay)}
          initialLocale={language.locale}
        />
      ) : capturing ? (
        <div className="rr-block">
          <iframe ref={frame} title={gt(copy.forecast)} className="forecast-frame" />
          {target &&
            createPortal(
              <TranslationProvider {...source}>
                <Forecast forecast={forecast} disabled={session !== 'recording'} />
              </TranslationProvider>,
              target,
            )}
        </div>
      ) : (
        <Forecast forecast={forecast} disabled={blocked || active} />
      )}
      <button
        type="button"
        className="colophon-record"
        disabled={blocked || session === 'loading' || session === 'preparing'}
        onClick={() => {
          if (session === 'recording') {
            void finish()
            return
          }
          if (playing || beginDemo()) {
            setSource(language)
            setFailed(false)
            setSession('loading')
          }
        }}
      >
        <span
          aria-hidden="true"
          className={session === 'recording' ? 'record-stop' : 'record-dot'}
        />
        <span data-_gt-hash={translationHash(label)}>{gt(label)}</span>
      </button>
      {playing && (
        <button
          className="forecast-close"
          type="button"
          aria-label={gt(ui.recording.close)}
          onClick={() => setSession('idle')}
        >
          ×
        </button>
      )}
      {failed && <p role="alert">{gt(copy.failed)}</p>}
    </div>
  )
}
