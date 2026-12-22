import { invariant } from '../content/ui/invariants'
import type { SourceText } from '../lib/displayText'
import ui from '../content/ui/labels'
import { useEffect, useState } from 'react'
import { useFontMorphNavigation } from '../hooks/useFontMorphNavigation'
import { useLocale, useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'
import { SUPPORTED_LOCALES } from '../lib/localePath'
import { useRecordingRuntime } from '../hooks/useRecordingRuntime'
import { useRememberedDisclosure } from '../hooks/usePageMemory'
import { pageScroller } from '../lib/pageScroll'

function Copy({ text }: { text: SourceText }) {
  const gt = useTranslate()
  return <span data-_gt-hash={translationHash(text)}>{gt(text)}</span>
}

function TypeSpecimen() {
  const gt = useTranslate()
  const [serif, setSerif] = useState(false)
  const [fontsReady, setFontsReady] = useState(false)
  useEffect(() => {
    // The page already requests both faces. Avoid measuring a fallback on a cold first tap.
    void document.fonts.ready.then(() => setFontsReady(true))
  }, [])
  const { onClick, onPointerDown, onPointerEnter } = useFontMorphNavigation('colophon-specimen')
  return (
    <button
      type="button"
      className="type-specimen"
      disabled={!fontsReady}
      title={gt(ui.actions.typeface)}
      onPointerDown={onPointerDown}
      onPointerEnter={onPointerEnter}
      onClick={(event) => {
        onClick(event)
        setSerif((value) => !value)
      }}
    >
      <span className="type-specimen-stage">
        <span
          key={String(serif)}
          data-font-morph="colophon-specimen"
          data-_gt-hash={translationHash(ui.navigation.projects)}
          className={serif ? 'specimen-serif transition-page-title' : 'specimen-sans'}
        >
          {gt(ui.navigation.projects)}
        </span>
      </span>
      <span className="type-specimen-caption">
        <span className="type-specimen-instruction">
          <Copy text={ui.actions.typeface} />
        </span>
        <svg
          className="type-specimen-arrow"
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 8h12M5 5 2 8l3 3M11 5l3 3-3 3" />
        </svg>
      </span>
    </button>
  )
}

export function Colophon() {
  const entry = useRememberedDisclosure('colophon')
  const locale = useLocale()
  const { start, status } = useRecordingRuntime()
  const reveal = () => {
    if (entry.current?.open) return
    // Let the native summary action expand first. Only direct activation
    // scrolls; restoring the disclosure during navigation keeps its saved place.
    requestAnimationFrame(() => {
      if (!entry.current?.open) return
      const scroller = pageScroller()
      scroller.scrollTo({
        top: scroller.scrollHeight,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      })
    })
  }
  return (
    <details ref={entry} data-reading-anchor="colophon" className="colophon">
      <summary onClick={reveal}>
        <Copy text={ui.about.title} />
      </summary>
      <div className="colophon-grid">
        <section>
          <h3>
            <Copy text={ui.about.transitions} />
          </h3>
          <p>
            <Copy text={ui.about.demo} />
          </p>
          <TypeSpecimen />
          <a
            className="colophon-source"
            href="https://github.com/logflash/glyphflux"
            target="_blank"
            rel="noreferrer"
          >
            {invariant.glyphflux} ↗
          </a>
        </section>
        <section>
          <h3>
            <Copy text={ui.about.replay} />
          </h3>
          <p>
            <Copy text={ui.about.record} />
          </p>
          <button
            className="colophon-record"
            type="button"
            disabled={status !== 'idle'}
            onClick={() => start([locale, ...SUPPORTED_LOCALES.filter((item) => item !== locale)])}
          >
            <span className="record-dot" aria-hidden="true" />
            <Copy text={ui.recording.start} />
          </button>
          <a
            className="colophon-source"
            href="https://github.com/logflash/personal-site/tree/main/repos/gt-rrweb"
            target="_blank"
            rel="noreferrer"
          >
            {invariant.replay} ↗
          </a>
        </section>
      </div>
    </details>
  )
}
