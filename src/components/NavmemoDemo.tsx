import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReadingPosition } from '../../repos/navmemo/src/index'
import { useRememberedState } from '../hooks/usePageMemory'
import { memory } from '../lib/pageMemory'
import { departureViewport } from '../lib/timetable'
import { TranslationProvider, useLocale, useTranslate } from '../lib/i18n'
import { SUPPORTED_LOCALES } from '../lib/localePath'
import { loadPageTranslations, type PageCatalog } from '../loadTranslations'
import { invariant, languageNames } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import type { SourceText } from '../lib/displayText'
import { translationHash } from '../lib/translationHash'
import { Copy } from './Copy'
import '../styles/timetable.css'

const copy = ui.navmemo
const departures = [
  [5, copy.park, copy.park],
  [15, copy.local, copy.local],
  [20, copy.airport, copy.airportStop],
  [30, copy.park, copy.park],
  [40, copy.local, copy.local],
  [50, copy.airport, copy.airportStop],
  [55, copy.park, copy.park],
] as const
type Train = (typeof departures)[number]
const stops = (train: Train) => [copy.central, copy.museum, train[2]]
const key = 'timetable:browser'
type Visit = { train?: number; position?: ReadingPosition; open?: number[] }
type Browser = { pages: Visit[]; index: number; added: boolean }
const initial: Browser = { pages: [{}], index: 0, added: false }

function readBrowser(value: string): Browser {
  if (value)
    try {
      const saved = JSON.parse(value)
      if (Array.isArray(saved?.pages) && saved.pages[saved.index]) return saved
    } catch {
      /* Ignore incomplete session data. */
    }
  return initial
}

function Time({ minute }: { minute: number }) {
  return (
    <time>
      {10 + Math.floor(minute / 60)}:{minute % 60 < 10 && 0}
      {minute % 60}
    </time>
  )
}

// After an explicit language choice the nested page has its own locale.
// Scope its GT identities so replaying the outer site cannot translate it again.
const PinnedLanguage = createContext(false)
function TrainLabel({ text }: { text: SourceText }) {
  const pinned = useContext(PinnedLanguage)
  const locale = useLocale()
  const gt = useTranslate()
  return pinned ? (
    <span data-_gt-hash={locale + ':' + translationHash(text)}>{gt(text)}</span>
  ) : (
    <Copy text={text} />
  )
}

function TrainPage({ train, back }: { train: Train; back: () => void }) {
  return (
    <>
      <div className="train-heading">
        <TrainLabel text={train[1]} />
        <button type="button" onClick={back}>
          <span aria-hidden="true">← </span>
          <TrainLabel text={copy.return} />
        </button>
      </div>
      <div className="train-route">
        {stops(train).map((stop, index) => (
          <div key={index}>
            <Time minute={train[0] + [0, 8, 25][index]} />
            <i aria-hidden="true" />
            <TrainLabel text={stop} />
          </div>
        ))}
      </div>
    </>
  )
}

export function NavmemoDemo() {
  const gt = useTranslate()
  const locale = useLocale()
  const [language, setLanguage] = useState<{ locale: string; translations: PageCatalog }>()
  const [pinned, setPinned] = useRememberedState('timetable:locale', '')
  const [languageFailed, setLanguageFailed] = useState(false)
  const request = useRef(0)
  useLayoutEffect(() => {
    const id = ++request.current
    if (!pinned || !SUPPORTED_LOCALES.includes(pinned)) {
      setLanguage(undefined)
      return
    }
    if (language?.locale === pinned) return
    void loadPageTranslations(pinned).then(
      (translations) => {
        if (id === request.current) setLanguage({ locale: pinned, translations })
      },
      () => {
        if (id !== request.current) return
        setLanguageFailed(true)
        setPinned('')
      },
    )
  }, [pinned, language])
  const [reset, setReset] = useState(0)
  const [saved, setSaved] = useRememberedState(key, '')
  const browser = useMemo(() => readBrowser(saved), [saved])
  const { pages, index, added } = browser
  const current = pages[index]
  const train = departures.find(([minute]) => minute === current.train)
  const list = useRef<HTMLDivElement>(null)
  const view = useRef<ReturnType<typeof departureViewport> | null>(null)
  const focusTrain = useRef<number | null>(null)
  const route = useRef<HTMLDivElement>(null)
  const [notice, setNotice] = useState<'added' | 'restored' | 'translated'>()
  const [ready, setReady] = useState(false)

  // A mini-browser visit has its own Navmemo anchor and disclosure state.
  // Only the enclosing site's history needs a serialized copy of the stack.
  const capture = useMemo(
    () => (minute?: number) => {
      if (!list.current || !view.current) return browser
      const open = Array.from(
        list.current.querySelectorAll<HTMLDetailsElement>('details[open]'),
        (el) => Number(el.dataset.minute),
      )
      const entries = pages.slice()
      const selected = minute && list.current.querySelector(`[data-departure="${minute}"]`)
      const viewport = selected ? departureViewport(list.current, selected) : view.current
      entries[index] = { position: viewport.capture(), open }
      return { ...browser, pages: entries }
    },
    [browser, index, pages],
  )
  // A catalogue may finish loading after another mini-browser navigation.
  const latest = useRef(capture)
  useLayoutEffect(() => {
    latest.current = capture
  }, [capture])
  useLayoutEffect(() => {
    const unsubscribe = memory.onCapture((values) => {
      values[key] = JSON.stringify(latest.current())
    })
    return () => {
      request.current++
      unsubscribe()
    }
  }, [])

  useLayoutEffect(() => {
    setReady(true)
    const el = list.current
    const focus = focusTrain.current
    focusTrain.current = null
    if (!el) {
      view.current = null
      if (focus) route.current?.querySelector('button')?.focus({ preventScroll: true })
      return
    }
    // Keep any native disclosures opened while the page was hydrating.
    if (current.position || el.hasAttribute('data-position')) {
      for (const panel of el.querySelectorAll('details'))
        panel.open = current.open?.includes(Number(panel.dataset.minute)) ?? false
    }
    el.dataset.position = ''
    view.current = departureViewport(el)
    const position = current.position
    if (
      position?.y === 0 &&
      position.anchor &&
      position.anchor !== '5' &&
      position.offset !== undefined
    ) {
      // At the list boundary Navmemo normally preserves the top. Here the
      // selected departure takes precedence when a new row appears above it.
      el.scrollTop =
        view.current.top({ y: 0, section: 'departure-' + position.anchor }) - position.offset
    } else view.current.restore(position ?? { section: 'first-departure', y: 0 })
    el.dataset.position = JSON.stringify(view.current.capture())
    if (focus) {
      const button = el.querySelector<HTMLButtonElement>(`[data-departure="${focus}"] button`)
      const rect = button?.getBoundingClientRect()
      const bounds = el.getBoundingClientRect()
      const visible = rect && rect.top >= bounds.top && rect.bottom <= bounds.bottom
      const target = button && visible ? button : el
      target.focus({ preventScroll: true })
    }
  }, [current, language, locale, reset])

  function visit(next: Browser) {
    setLanguageFailed(false)
    // The extra train persists in history, but its announcement only belongs
    // to the first detour and the first return to the timetable.
    if (!added && next.added) setNotice('added')
    else if (next.added && notice === 'added') setNotice('restored')
    else setNotice(undefined)
    setSaved(JSON.stringify(next))
  }
  function traverse(to: number) {
    // At either end the active arrow becomes disabled and loses focus.
    if (to === 0 || to === pages.length - 1)
      focusTrain.current = current.train ?? pages[to].train ?? null
    visit({ ...capture(), index: to })
  }
  function push(minute?: number) {
    focusTrain.current = minute ?? current.train ?? null
    const entries = capture(minute).pages.slice(0, index + 1)
    // Returning via the page link seeds a new visit from the originating list.
    entries.push(minute === undefined ? { ...entries[index - 1] } : { train: minute })
    const pages = entries.slice(-40)
    visit({ pages, index: pages.length - 1, added: true })
  }
  async function switchLanguage(next: string) {
    const id = ++request.current
    const translations = await loadPageTranslations(next).catch(() => null)
    if (id !== request.current) return
    setLanguageFailed(!translations)
    if (!translations) return
    const snapshot = latest.current()
    setSaved(JSON.stringify(snapshot))
    setPinned(next)
    setLanguage({ locale: next, translations })
    if (!snapshot.pages[snapshot.index].train) setNotice('translated')
  }
  const page = train ? (
    <TrainPage train={train} back={() => push()} />
  ) : (
    <>
      <div className="train-heading" id="train-departures">
        <TrainLabel text={copy.departures} />
      </div>
      <div
        className="train-list"
        ref={list}
        tabIndex={0}
        role="region"
        aria-labelledby="train-departures"
        onScroll={(e) => {
          if (view.current)
            e.currentTarget.dataset.position = JSON.stringify(view.current.capture())
        }}
      >
        {departures.map((departure) => {
          const [minute, name] = departure
          if (minute === 15 && !added) return null
          return (
            <div
              key={minute}
              data-departure={minute}
              id={minute === 5 ? 'first-departure' : `departure-${minute}`}
            >
              <div className="train-time">
                <span id={`time-${minute}`}>
                  <Time minute={minute} />
                </span>
                {minute === 15 && (
                  <small>
                    <TrainLabel text={copy.newTrain} />
                  </small>
                )}
              </div>
              <div>
                <button
                  type="button"
                  id={`train-${minute}`}
                  aria-labelledby={`time-${minute} train-${minute}`}
                  disabled={!ready}
                  onClick={() => push(minute)}
                >
                  <TrainLabel text={name} />
                  <span aria-hidden="true"> →</span>
                </button>
                <details data-minute={minute}>
                  <summary
                    id={`stops-${minute}`}
                    aria-labelledby={`time-${minute} stops-${minute}`}
                  >
                    <TrainLabel text={copy.stops} />
                  </summary>
                  {stops(departure).map((stop, i) => (
                    <span key={i}>
                      {i > 0 && ' → '}
                      <TrainLabel text={stop} />
                    </span>
                  ))}
                </details>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
  return (
    <div className="tool-demo timetable" role="group" aria-label={gt(copy.browser)}>
      <div className="train-toolbar">
        <div className="train-arrows">
          <button
            type="button"
            disabled={index === 0}
            aria-label={gt(ui.tools.back)}
            title={gt(ui.tools.back)}
            onClick={() => traverse(index - 1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 12H4m7-7-7 7 7 7" />
            </svg>
          </button>
          <button
            type="button"
            disabled={index === pages.length - 1}
            aria-label={gt(copy.forward)}
            title={gt(copy.forward)}
            onClick={() => traverse(index + 1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 12h16m-7-7 7 7-7 7" />
            </svg>
          </button>
          <button
            type="button"
            aria-label={gt(ui.tools.restart)}
            title={gt(ui.tools.restart)}
            onClick={() => {
              request.current++
              setReset((value) => value + 1)
              setPinned('')
              setLanguage(undefined)
              visit(initial)
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 4v6h6M4 10a8.25 8.25 0 1 1 .65 6" />
            </svg>
          </button>
        </div>
        <div className="train-address">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <ellipse cx="12" cy="12" rx="4" ry="9" />
            <path d="M3 12h18" />
          </svg>
          <code>
            {invariant.trainHost}
            <span>/{train && <Time minute={train[0]} />}</span>
          </code>
        </div>
        <select
          aria-label={gt(ui.navigation.language)}
          value={language?.locale ?? locale}
          onChange={(e) => void switchLanguage(e.target.value)}
        >
          {SUPPORTED_LOCALES.map((l) => (
            <option key={l} lang={l} value={l}>
              {languageNames[l]}
            </option>
          ))}
        </select>
      </div>
      <div
        ref={route}
        key={language?.locale ?? 'site'}
        lang={language?.locale ?? locale}
        data-train-language={language?.locale}
      >
        {language ? (
          <TranslationProvider {...language}>
            <PinnedLanguage.Provider value={true}>{page}</PinnedLanguage.Provider>
          </TranslationProvider>
        ) : (
          page
        )}
      </div>
      <div className="tool-notes" role="status">
        {languageFailed ? (
          <Copy text={copy.unavailable} />
        ) : train ? (
          <div>
            {notice === 'added' && (
              <>
                <Copy text={copy.added} />{' '}
              </>
            )}
            <Copy text={copy.route} />
          </div>
        ) : (
          <Copy key={notice ?? 'start'} text={notice ? copy[notice] : copy.remember} />
        )}
      </div>
    </div>
  )
}
