import { invariant } from '../content/ui/invariants'
import type { InvariantText, SourceText } from '../lib/displayText'
import ui from '../content/ui/labels'
import { useLayoutEffect, useRef, useState } from 'react'
import { publications } from '../data/publications'
import { useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'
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
  })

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
            <span data-_gt-hash={translationHash(label)}>{gt(label)}</span>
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
      <span className="copy-status" role="status" aria-live="polite">
        {status && <span data-_gt-hash={translationHash(status)}>{gt(status)}</span>}
      </span>
    </div>
  )
}
