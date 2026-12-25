import { createFileRoute } from '@tanstack/react-router'
import { pageMdxComponents, ResourceLink } from '../components/MdxContent'
import Heading from '../content/mdx/Slideshows.mdx'
import { SectionHeading } from '../components/SectionHeading'
import { SiteShell } from '../components/SiteShell'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { invariant } from '../content/ui/invariants'
import type { InvariantText, SourceText } from '../lib/displayText'
import ui from '../content/ui/labels'
import { useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'
import '../styles/slides.css'

export const Route = createFileRoute('/$locale_/projects/slideshows')({
  loader: ({ preload }) => {
    if (!preload || typeof window === 'undefined') return
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
      return
    const suffix = document.documentElement.dataset.theme === 'dark' ? '-dark' : ''
    for (const { id } of decks) {
      const href = `/slide-previews/${id}${suffix}.svg`
      if (document.head.querySelector(`link[rel="preload"][href="${href}"]`)) continue
      const preview = document.createElement('link')
      preview.rel = 'preload'
      preview.as = 'image'
      preview.fetchPriority = 'low'
      preview.href = href
      document.head.append(preview)
    }
  },
  component: SlideshowsPage,
})

const decks = [
  {
    id: 'llm-arch',
    title: invariant.languageDeck,
    description: ui.slides.language,
    count: ui.slides.languageCount,
  },
  {
    id: 'mmsleep',
    title: invariant.sleepDeck,
    description: ui.slides.sleep,
    count: ui.slides.sleepCount,
  },
]

function SlideCard({
  id,
  title,
  description,
  count,
}: {
  id: string
  title?: InvariantText
  description: SourceText
  count?: SourceText
}) {
  const gt = useTranslate()
  return (
    <article
      className="slide-entry"
      onClick={(event) => {
        if ((event.target as Element).closest('a') || event.defaultPrevented) return
        const selection = window.getSelection()
        if (
          selection &&
          !selection.isCollapsed &&
          selection.containsNode(event.currentTarget, true)
        )
          return
        event.currentTarget.querySelector('a')?.click()
      }}
    >
      <a
        className="slide-cover"
        href={`/slides/${id}`}
        rel="nofollow"
        data-deck={id}
        aria-labelledby={`deck-${id}`}
      />
      <h2
        lang={title ? 'en' : undefined}
        id={`deck-${id}`}
        data-_gt-hash={title ? undefined : translationHash(ui.slides.example)}
      >
        {title ?? gt(ui.slides.example)}
      </h2>
      <p data-_gt-hash={translationHash(description)}>{gt(description)}</p>
      {count && <small data-_gt-hash={translationHash(count)}>{gt(count)}</small>}
    </article>
  )
}

function SlideshowsPage() {
  useClearHashAtTop()
  useDeepLinkScroll()
  const gt = useTranslate()
  return (
    <SiteShell page="slideshows" mainClassName="resume-page">
      <title>{`${gt(ui.navigation.slideshows)} — ${invariant.name}`}</title>
      <meta name="robots" content="noindex,nofollow" />
      <Heading components={pageMdxComponents} />
      <div className="resume-copy slide-gallery">
        <p className="slide-credit">
          <span data-_gt-hash={translationHash(ui.slides.credit)}>{gt(ui.slides.credit)}</span>{' '}
          <a href="https://sli.dev/" target="_blank" rel="noreferrer">
            {invariant.slidev}
          </a>
          <span data-_gt-hash={translationHash(ui.slides.creditEnd)}>
            {gt(ui.slides.creditEnd)}
          </span>
        </p>
        <section className="section" id="decks" data-reading-anchor="section:decks">
          <SectionHeading
            level={3}
            id="decks"
            title={gt(ui.slides.decks)}
            translationHash={translationHash(ui.slides.decks)}
          />
          <div className="slide-shelf">
            {decks.map((deck) => (
              <SlideCard key={deck.id} {...deck} />
            ))}
          </div>
        </section>
        <section className="section" id="template" data-reading-anchor="section:template">
          <SectionHeading
            level={3}
            id="template"
            title={gt(ui.slides.template)}
            translationHash={translationHash(ui.slides.template)}
          />
          <div className="slide-shelf">
            <SlideCard id="template" description={ui.slides.preview} />
          </div>
        </section>
        <section className="section" id="code" data-reading-anchor="section:code">
          <SectionHeading
            level={3}
            id="code"
            title={gt(ui.slides.code)}
            translationHash={translationHash(ui.slides.code)}
          />
          <ResourceLink
            code
            name={invariant.slideRepo}
            description={ui.slides.customize}
            url="https://github.com/logflash/slideshows"
          />
        </section>
      </div>
    </SiteShell>
  )
}
