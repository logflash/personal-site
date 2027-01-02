import { invariant } from '../content/ui/invariants'
import type { InvariantText, SourceText } from '../lib/displayText'
import ui from '../content/ui/labels'
import { useLayoutEffect, useRef, useState } from 'react'
import { publications } from '../data/publications'
import { useTranslate } from '../lib/i18n'
import { Copy } from './Copy'
import { copyText } from '../lib/copyText'

export function PublicationTools({
  publicationId,
  authors,
}: {
  publicationId: keyof typeof publications
  authors: readonly string[]
}) {
  const gt = useTranslate()
  const [format, setFormat] = useState<'citation' | 'bibtex' | 'link'>('citation')
  const [status, setStatus] = useState<SourceText | ''>('')
  const [link, setLink] = useState('')
  const output = useRef<HTMLTextAreaElement>(null)
  const pendingCopy = useRef(0)
  const metadata = publications[publicationId]
  const publication = { citation: metadata.citation(authors), bibtex: metadata.bibtex(authors) }
  const value = (format === 'link' ? link : publication[format]) as InvariantText

  // Run after React mounts the fallback. A queued animation frame can precede
  // that commit after a touch click in Firefox, leaving the text unfocused.
  useLayoutEffect(() => {
    if (status !== ui.publication.manual) return
    output.current?.focus({ preventScroll: true })
    output.current?.select()
  }, [status, value])

  useLayoutEffect(() => {
    if (status !== ui.publication.copied) return
    const timer = window.setTimeout(() => setStatus(''), 1800)
    return () => window.clearTimeout(timer)
  }, [status, format])

  const copy = async (next: typeof format) => {
    const request = ++pendingCopy.current
    const url = new URL(window.location.href)
    url.hash = publicationId
    const text = (next === 'link' ? url.href : publication[next]) as InvariantText
    setFormat(next)
    setLink(url.href)
    setStatus('')
    try {
      await copyText(text)
      if (request === pendingCopy.current) setStatus(ui.publication.copied)
    } catch {
      if (request !== pendingCopy.current) return
      setStatus(ui.publication.manual)
      // The text remains available if clipboard permissions are denied.
    }
  }

  return (
    <div className="publication-tools">
      <div className="publication-actions">
        {(
          [
            ['citation', ui.publication.copyCitation],
            ['bibtex', ui.publication.copyBibtex],
            ['link', ui.publication.copyLink],
          ] as const
        ).map(([key, label]) => (
          <button type="button" key={key} onClick={() => void copy(key)}>
            <span className="copy-label">
              <Copy text={label} />
            </span>
            <span
              className="copy-confirm"
              aria-hidden="true"
              data-visible={format === key && status === ui.publication.copied}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path
                  d="m2 8 4 4 8-8"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <Copy text={ui.publication.copied} />
            </span>
          </button>
        ))}
      </div>
      {status === ui.publication.manual && (
        <textarea
          ref={output}
          className="citation-text"
          aria-label={
            format === 'bibtex'
              ? invariant.bibtex
              : gt(format === 'link' ? ui.publication.copyLink : ui.publication.citation)
          }
          readOnly
          value={value}
          rows={format === 'bibtex' ? 10 : 4}
          spellCheck={false}
        />
      )}
      <span
        className={status === ui.publication.manual ? 'copy-status' : 'copy-status sr-only'}
        role="status"
        aria-live="polite"
      >
        {status && <Copy text={status} />}
      </span>
    </div>
  )
}
