import { invariant } from '../content/ui/invariants'
import type { PageDestination } from '../data/site'
import type { SourceText, LocalizedText, InvariantText } from '../lib/displayText'
import ui from '../content/ui/labels'
import { Link, getRouteApi } from '@tanstack/react-router'
import {
  Children,
  Fragment,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import { externalProps } from '../lib/links'
import { useCoupledDisclosureActions } from '../hooks/useCoupledDisclosureActions'
import { useFontMorphNavigation } from '../hooks/useFontMorphNavigation'
import { useLocale, useTranslate } from '../lib/i18n'
import { emitSkillCardAnimation, SKILL_CARD_ANIMATION_MS } from '../lib/skillCardAnimation'
import { translationHash } from '../lib/translationHash'
import { githubRepositoryKey } from '../lib/projectRepositories'
import { SectionHeading } from './SectionHeading'
import { ProjectStarsContext } from './ProjectStarsContext'
import { CollapseLabel, DisclosureCloseButton, DisclosureLabel } from './DisclosureLabel'
import { TransitionPageHeading, UndoIcon } from './TransitionPageHeading'
import { ProjectExplorer, ProjectGroup, ProjectPreload, type ProjectTopic } from './ProjectExplorer'
import { PublicationTools } from './PublicationTools'
import { PublicationAuthors } from './PublicationAuthors'
import { NamePronunciation } from './NamePronunciation'
import { Copy } from './Copy'
import { readValue } from '../lib/pageMemory'
import {
  useProjectOrigin,
  useProjectReturn,
  useRememberedDisclosure,
  useRememberedState,
} from '../hooks/usePageMemory'
import type { publications } from '../data/publications'

interface SectionContextValue {
  id: string
  tight: boolean
}

const SectionContext = createContext<SectionContextValue | null>(null)
const rootRoute = getRouteApi('__root__')
const RESUME_SKILL_MIGRATION_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'

function text(children: ReactNode, component: string): SourceText {
  if (typeof children === 'string') return children.trim() as SourceText
  if (Array.isArray(children) && children.every((child) => typeof child === 'string')) {
    return children.join('').trim() as SourceText
  }
  throw new Error(`${component} only accepts plain text so translation node boundaries stay stable`)
}

function elements(children: ReactNode) {
  return Children.toArray(children).filter(isValidElement)
}

const TRANSLATABLE_INLINE_ELEMENTS = new Set([
  'a',
  'abbr',
  'b',
  'code',
  'em',
  'i',
  'small',
  'span',
  'strong',
])

function translatedInline(
  children: ReactNode,
  gt: (source: SourceText) => LocalizedText,
): (ReactElement | InvariantText)[] | null | undefined {
  return Children.map(children, (child) => {
    if (typeof child === 'string') {
      const parts = child.match(/^(\s*)([\s\S]*?\S)(\s*)$/)
      if (!parts) return child as InvariantText
      const [, leading, source, trailing] = parts as unknown as [
        string,
        InvariantText,
        SourceText,
        InvariantText,
      ]
      return (
        <Fragment>
          {leading}
          <span data-_gt-hash={translationHash(source)} style={{ display: 'contents' }}>
            {gt(source)}
          </span>
          {trailing}
        </Fragment>
      )
    }

    if (
      isValidElement(child) &&
      typeof child.type === 'string' &&
      TRANSLATABLE_INLINE_ELEMENTS.has(child.type)
    ) {
      const element = child as ReactElement<{ children?: ReactNode }>
      return cloneElement(element, undefined, translatedInline(element.props.children, gt))
    }

    return isValidElement(child) ? child : null
  })
}

function MdxSection({
  id,
  tight = false,
  className,
  coupleDisclosureActions,
  children,
}: {
  id: string
  tight?: boolean
  className?: string
  coupleDisclosureActions?: 'auto' | 'wrapped'
  children: ReactElement | ReactElement[]
}) {
  const sectionRef = useRef<HTMLElement>(null)
  useCoupledDisclosureActions(sectionRef, Boolean(coupleDisclosureActions))
  const value = { id, tight }
  return (
    <SectionContext.Provider value={value}>
      <section
        ref={sectionRef}
        id={id}
        data-reading-anchor={`section:${id}`}
        className={className ? `section ${className}` : 'section'}
        data-coupled-disclosure-wrapped={coupleDisclosureActions === 'wrapped' ? '' : undefined}
      >
        {children}
      </section>
    </SectionContext.Provider>
  )
}

function MdxHeading({ children }: ComponentPropsWithoutRef<'h2'>) {
  const section = useContext(SectionContext)
  const gt = useTranslate()
  if (!section) throw new Error('MDX headings must be inside MdxSection')
  const source = text(children, 'MDX headings')

  return (
    <SectionHeading
      id={section.id}
      title={gt(source)}
      tight={section.tight}
      translationHash={translationHash(source)}
    />
  )
}

function ContextText({ text, context }: { text: string; context: string }) {
  const gt = useTranslate()
  const source = { text, context } as SourceText
  return <span data-_gt-hash={translationHash(source)}>{gt(source)}</span>
}

function MdxParagraph({ children }: ComponentPropsWithoutRef<'p'>) {
  const section = useContext(SectionContext)
  const gt = useTranslate()
  if (!section) throw new Error('MDX paragraphs must be inside MdxSection')
  if (
    Children.toArray(children).some((child) => isValidElement(child) && child.type === ContextText)
  ) {
    return (
      <p className={section.id === 'home' ? 'intro' : 'body-text'}>
        {translatedInline(children, gt)}
      </p>
    )
  }
  const source = text(children, 'MDX paragraphs')

  return (
    <p
      className={section.id === 'home' ? 'intro' : 'body-text'}
      data-_gt-hash={translationHash(source)}
    >
      {gt(source)}
    </p>
  )
}

function NameIntroduction({
  translatedName,
  translatedLabel,
}: {
  translatedName: SourceText
  translatedLabel: SourceText
}) {
  const gt = useTranslate()
  return (
    <p className="intro">
      <span data-_gt-hash={translationHash(translatedName)}>{gt(translatedName)}</span>{' '}
      <NamePronunciation />
      <span data-_gt-hash={translationHash(translatedLabel)}>{gt(translatedLabel)}</span>
    </p>
  )
}

function NotFoundHomeLink({ translatedLabel }: { translatedLabel: SourceText }) {
  const gt = useTranslate()
  const { locale } = rootRoute.useLoaderData()

  return (
    <Link className="not-found-home-link" to="/$locale" params={{ locale }}>
      <UndoIcon />
      <span data-_gt-hash={translationHash(translatedLabel)}>{gt(translatedLabel)}</span>
    </Link>
  )
}

function TransitionHeading({
  transition,
  returnTo,
  returnLabel,
  translatedLabel,
}: {
  transition: string
  returnTo: '/$locale' | '/$locale/projects' | '/$locale/resume'
  returnLabel: SourceText
  translatedLabel: SourceText
}) {
  const gt = useTranslate()
  const { locale } = rootRoute.useLoaderData()
  const projectReturn = useProjectReturn()

  return (
    <TransitionPageHeading
      transitionKey={transition}
      title={gt(translatedLabel)}
      translationHash={translationHash(translatedLabel)}
      renderAction={(handlers) => (
        <Link
          className="heading-control transition-page-heading-action-control"
          to={returnTo}
          activeOptions={{ exact: true }}
          params={{ locale }}
          {...(returnTo !== '/$locale' && projectReturn)}
          title={gt(returnLabel)}
          aria-label={gt(returnLabel)}
          {...handlers}
        >
          <UndoIcon />
        </Link>
      )}
    />
  )
}

function ResumeCopy({ children }: { children: ReactElement | ReactElement[] }) {
  return <div className="resume-copy">{children}</div>
}

// PDF-only content is authored alongside the shared résumé, but is never
// mounted into the website, accessibility tree, or gt-rrweb recordings.
function ResumePdfOnly() {
  return null
}

function ResumeSectionHeading({ children }: ComponentPropsWithoutRef<'h3'>) {
  const section = useContext(SectionContext)
  const gt = useTranslate()
  if (!section) throw new Error('Resume headings must be inside MdxSection')
  const source = text(children, 'Resume headings')

  return (
    <SectionHeading
      level={3}
      id={section.id}
      title={gt(source)}
      tight={section.tight}
      translationHash={translationHash(source)}
    />
  )
}

function ResumeParagraph({ children }: ComponentPropsWithoutRef<'p'>) {
  const gt = useTranslate()
  return <p className="resume-copy-paragraph">{translatedInline(children, gt)}</p>
}

function ResumeListItem({ children }: ComponentPropsWithoutRef<'li'>) {
  const gt = useTranslate()
  return <li>{translatedInline(children, gt)}</li>
}

function LinkArrow() {
  return (
    <svg
      className="link-arrow"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2 8h12m-5-5 5 5-5 5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function QuickLinks({ children }: { children: ReactElement | ReactElement[] }) {
  return <div className="quick-links">{elements(children)}</div>
}

function QuickLink({
  label,
  translatedLabel,
  href,
  external,
  description,
}: {
  label?: InvariantText
  translatedLabel?: SourceText
  href?: string
  external?: boolean
  description?: SourceText
}) {
  const gt = useTranslate()
  const source = translatedLabel ?? label ?? ''
  const translatedContent = translatedLabel ? gt(translatedLabel) : label
  const translationProps = translatedLabel ? { 'data-_gt-hash': translationHash(source) } : {}

  return (
    <a className="quick-link" href={href} {...externalProps(external)}>
      <span className="quick-link-copy">
        <span {...translationProps}>{translatedContent}</span>
        {description && (
          <span className="quick-link-description" data-_gt-hash={translationHash(description)}>
            {gt(description)}
          </span>
        )}
      </span>
      <LinkArrow />
    </a>
  )
}

function TransitionLink({
  transition,
  to,
  translatedLabel,
  description,
}: {
  transition: string
  to: PageDestination
  translatedLabel: SourceText
  description?: SourceText
}) {
  const gt = useTranslate()
  const { locale } = rootRoute.useLoaderData()
  const handlers = useFontMorphNavigation(transition, 'card')

  return (
    <Link to={to} params={{ locale }} {...handlers} className="transition-link">
      <span className="quick-link-copy">
        <span data-font-morph={transition} data-_gt-hash={translationHash(translatedLabel)}>
          {gt(translatedLabel)}
        </span>
        {description && (
          <span className="quick-link-description" data-_gt-hash={translationHash(description)}>
            {gt(description)}
          </span>
        )}
      </span>
      <LinkArrow />
    </Link>
  )
}

// GitHub mark from Carbon Icons (IBM, Apache-2.0).
function GitHubIcon() {
  return (
    <svg className="doc-icon" width="21" height="21" viewBox="0 0 32 32" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M16 2a14 14 0 0 0-4.43 27.28c.7.13 1-.3 1-.67v-2.38c-3.89.84-4.71-1.88-4.71-1.88a3.7 3.7 0 0 0-1.62-2.05c-1.27-.86.1-.85.1-.85a2.94 2.94 0 0 1 2.14 1.45a3 3 0 0 0 4.08 1.16a2.93 2.93 0 0 1 .88-1.87c-3.1-.36-6.37-1.56-6.37-6.92a5.4 5.4 0 0 1 1.44-3.76a5 5 0 0 1 .14-3.7s1.17-.38 3.85 1.43a13.3 13.3 0 0 1 7 0c2.67-1.81 3.84-1.43 3.84-1.43a5 5 0 0 1 .14 3.7a5.4 5.4 0 0 1 1.44 3.76c0 5.38-3.27 6.56-6.39 6.91a3.33 3.33 0 0 1 .95 2.59v3.84c0 .46.25.81 1 .67A14 14 0 0 0 16 2"
      />
    </svg>
  )
}

function PaperIcon() {
  return (
    <svg
      className="doc-icon"
      width="17"
      height="21"
      viewBox="0 0 17 21"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M1 1.5h9.5L16 6.8v12.7a.5.5 0 0 1-.5.5h-14a.5.5 0 0 1-.5-.5v-18Z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M10.3 1.6v5.3H15.8" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path
        className="doc-lines"
        d="M4.2 11.6h8.6M4.2 14.4h8.6M4.2 17.2h5.4"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function Stack({ children }: { children: ReactElement | ReactElement[] }) {
  return <div className="stack">{elements(children)}</div>
}

function PublicationGroup({
  year,
  children,
}: {
  year: InvariantText
  children: ReactElement | ReactElement[]
}) {
  return (
    <div className="publication-group">
      <h3>{year}</h3>
      <Stack>{children}</Stack>
    </div>
  )
}

function PublicationEntry({
  publicationId,
  authors,
  name,
  venue,
  description,
  url,
  translatedLabel,
}: {
  publicationId?: keyof typeof publications
  authors: readonly InvariantText[]
  name: InvariantText
  venue: SourceText
  description: SourceText
  url: string
  translatedLabel: SourceText
}) {
  const gt = useTranslate()
  const entry = useRememberedDisclosure(`publication:${publicationId ?? name}`)
  const locale = useLocale()
  useLayoutEffect(() => {
    if (!publicationId) return
    const reveal = () => {
      if (window.location.hash !== `#${publicationId}` || !entry.current) return
      if (readValue('publication:' + publicationId) === false) return
      entry.current.open = true
      entry.current.scrollIntoView({ behavior: 'instant', block: 'start' })
    }
    reveal()
    window.addEventListener('hashchange', reveal)
    return () => window.removeEventListener('hashchange', reveal)
  }, [publicationId])
  return (
    <details
      ref={entry}
      id={publicationId}
      data-reading-anchor={`publication:${publicationId ?? name}`}
      className="resume-entry publication-entry"
    >
      <summary className="resume-entry-toggle">
        <span className="resume-entry-overview">
          <strong className="resume-entry-title">{name}</strong>
          {authors && publicationId && <PublicationAuthors id={publicationId} authors={authors} />}
          <span className="publication-entry-meta">
            <span data-_gt-hash={translationHash(venue)}>{gt(venue)}</span>
            <DisclosureLabel />
          </span>
        </span>
      </summary>
      <div className="resume-entry-details">
        <p className="resume-copy-paragraph" data-_gt-hash={translationHash(description)}>
          {gt(description)}
        </p>
        <a href={url} target="_blank" rel="noreferrer">
          <span data-_gt-hash={translationHash(translatedLabel)}>{gt(translatedLabel)}</span>{' '}
          <LinkArrow />
        </a>
        {publicationId && (
          <PublicationTools key={locale} publicationId={publicationId} authors={authors} />
        )}
        <DisclosureCloseButton />
      </div>
    </details>
  )
}

function RepositoryStars({ url }: { url: string }) {
  const gt = useTranslate()
  const projectStars = useContext(ProjectStarsContext)
  const key = githubRepositoryKey(url)
  const starCount = key === null ? undefined : projectStars[key]
  if (starCount === undefined || starCount <= 0) return null
  return (
    <span className="project-stars">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="m12 2.5 2.96 6 6.62.96-4.79 4.67 1.13 6.59L12 17.61l-5.92 3.11 1.13-6.59L2.42 9.46l6.62-.96L12 2.5Z" />
      </svg>
      <span aria-hidden="true">{starCount}</span>
      <span className="project-stars-label">
        <span data-_gt-hash={translationHash(ui.projects.stars)}>{gt(ui.projects.stars)}</span>:{' '}
        {starCount}
      </span>
    </span>
  )
}

export function ResourceLink({
  name,
  translatedName,
  venue,
  description,
  url,
  localizedResume = false,
  code = false,
  npm = false,
  datasetHost,
}: {
  name?: InvariantText
  translatedName?: SourceText
  venue?: InvariantText
  description: SourceText
  url: string
  localizedResume?: boolean
  code?: boolean
  npm?: boolean
  datasetHost?: InvariantText
}) {
  const gt = useTranslate()
  const locale = useLocale()
  const href = localizedResume && locale !== 'en' ? url.replace(/\.pdf$/, `_${locale}.pdf`) : url
  const displayName = translatedName ?? name
  if (!displayName) throw new Error('ResourceLink requires name or translatedName')
  return (
    <a className="row-link pub" href={href} target="_blank" rel="noreferrer">
      {code ? (
        <GitHubIcon />
      ) : datasetHost ? (
        <svg
          className="doc-icon"
          aria-hidden="true"
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <ellipse cx="12" cy="5" rx="8" ry="3" />
          <path d="M4 5v14a8 3 0 0 0 16 0V5M4 12a8 3 0 0 0 16 0" />
        </svg>
      ) : npm ? (
        <svg
          className="doc-icon"
          aria-hidden="true"
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path fillRule="evenodd" d="M1 1h22v22H1zM6 6v12h6V9h3v9h3V6z" />
        </svg>
      ) : (
        <PaperIcon />
      )}
      <span className={code ? 'pub-body repo-body' : 'pub-body'}>
        <span className="title-row">
          <span
            className="item-name"
            {...(translatedName ? { 'data-_gt-hash': translationHash(translatedName) } : {})}
          >
            {translatedName ? gt(translatedName) : name}
          </span>
          <span className="pdf-chip">
            {code ? invariant.github : npm ? invariant.npm : (datasetHost ?? invariant.pdf)}
          </span>
          {venue && <span className="venue">{venue}</span>}
        </span>
        {code && <RepositoryStars url={url} />}
        <span className="item-desc" data-_gt-hash={translationHash(description)}>
          {gt(description)}
        </span>
        {venue && <span className="venue venue-sm">{venue}</span>}
      </span>
    </a>
  )
}

const LANGUAGE_COLORS: Record<string, string> = {
  Python: '#3572A5',
  C: '#555555',
  'C++': '#f34b7d',
  Bash: '#89e051',
  Assembly: '#6E4C13',
  Verilog: '#b2b7f8',
  Rust: '#dea584',
  SQL: '#e38c00',
  CUDA: '#3A4E3A',
  Go: '#00ADD8',
  Java: '#b07219',
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Dart: '#00B4AB',
  CSS: '#563d7c',
  HTML: '#e34c26',
  Svelte: '#ff3e00',
  Jupyter: '#DA5B0B',
}

function resumeSkillColor(label: string, language: boolean) {
  return language ? (LANGUAGE_COLORS[label] ?? 'var(--acc)') : 'var(--mut)'
}

function ResumeEntry({
  logo,
  translatedName,
  translatedLabel,
  transition,
  to,
  title,
  date,
  fact,
  gpa,
  languages,
  children,
}: {
  logo: string
  translatedName?: SourceText
  translatedLabel?: SourceText
  transition?: string
  to?: PageDestination
  title: SourceText
  date: SourceText
  fact: SourceText
  gpa?: SourceText
  languages?: string
  children: ReactElement | ReactElement[]
}) {
  const gt = useTranslate()
  const memoryKey = `resume:${title}:${date}`
  const entry = useRememberedDisclosure(memoryKey)
  const languageChips = languages?.split(' · ').map((language) => ({
    language: language as InvariantText,
    color: LANGUAGE_COLORS[language] ?? 'var(--mut)',
  }))

  return (
    <details ref={entry} data-reading-anchor={memoryKey} className="resume-entry">
      <summary className="resume-entry-toggle">
        <span className="resume-entry-logo" aria-hidden="true">
          <img src={logo} alt="" width="48" height="48" loading="eager" decoding="sync" />
        </span>
        <span className="resume-entry-overview">
          <span
            className={`resume-entry-facts${gpa ? ' resume-entry-facts-with-gpa' : ''}${!languageChips ? ' resume-entry-facts-with-action' : ''}`}
          >
            <strong className="resume-entry-title">
              {translatedName && translatedLabel && transition ? (
                <>
                  <Copy text={translatedName} />{' '}
                  <span
                    className="resume-company"
                    data-font-morph={transition}
                    data-_gt-hash={translationHash(translatedLabel)}
                  >
                    {gt(translatedLabel)}
                  </span>
                </>
              ) : (
                <Copy text={title} />
              )}
            </strong>
            <em className="resume-entry-date" data-_gt-hash={translationHash(date)}>
              {gt(date)}
            </em>
            <span className="resume-entry-fact" data-_gt-hash={translationHash(fact)}>
              {gt(fact)}
            </span>
            {gpa ? (
              <em className="resume-entry-gpa" data-_gt-hash={translationHash(gpa)}>
                {gt(gpa)}
              </em>
            ) : null}
            {!languageChips && (
              <span className="resume-entry-action">
                <DisclosureLabel />
              </span>
            )}
          </span>
          {languageChips ? (
            <span className="chips resume-entry-languages">
              {languageChips.map(({ language, color }) => (
                <span key={language} className="chip">
                  <span className="lang-dot" style={{ background: color }} aria-hidden="true" />
                  {language}
                </span>
              ))}
              <DisclosureLabel />
            </span>
          ) : null}
        </span>
      </summary>
      <div className="resume-entry-details">
        {children}
        {to && transition && (
          <ProjectLink to={to} transition={transition} className="resume-contributions">
            <>
              <Copy text={ui.gt.contributions} /> <LinkArrow />
            </>
          </ProjectLink>
        )}
        <DisclosureCloseButton />
      </div>
    </details>
  )
}

type ResumeSkillProps = (
  | { label: InvariantText; language: true }
  | { label: SourceText & string; language?: false }
) & {
  // Consumed by the PDF parser; deliberately omitted from the website DOM.
  pdfDetail?: string
}

function ResumeSkill({ label, language }: ResumeSkillProps) {
  const gt = useTranslate()
  const color = resumeSkillColor(label, !!language)
  return (
    <li className="resume-skill-item">
      <span className="lang-dot" style={{ background: color }} aria-hidden="true" />
      <span {...(language ? {} : { 'data-_gt-hash': translationHash(label) })}>
        {language ? label : gt(label)}
      </span>
    </li>
  )
}

interface SkillDotMigration {
  animations: Animation[]
  layer: HTMLDivElement
}

function createSkillDotMigration(
  sourceDots: HTMLElement[],
  destinationDots: HTMLElement[],
): SkillDotMigration {
  const layer = document.createElement('div')
  // The animation is purely presentational. Keeping its transient clones out of
  // rrweb snapshots avoids recording locale-specific coordinates.
  layer.className = 'rr-block resume-skill-migration-layer'
  layer.setAttribute('aria-hidden', 'true')
  const coordinateRoot = sourceDots[0]?.closest<HTMLElement>('.resume-skill-card')
  const animationRoot = coordinateRoot ?? document.body
  animationRoot.append(layer)
  const layerRect = layer.getBoundingClientRect()

  const animations: Animation[] = []
  sourceDots.forEach((sourceDot, index) => {
    const destinationDot = destinationDots[index]
    if (!destinationDot) return

    const sourceRect = sourceDot.getBoundingClientRect()
    const destinationRect = destinationDot.getBoundingClientRect()
    // Normalize visual rectangles into the card's local coordinate system. The
    // recording frame scales `.layout`, and the card lives inside its own scroll
    // container there; keeping the layer with the card handles both automatically.
    const scaleX = sourceDot.offsetWidth > 0 ? sourceRect.width / sourceDot.offsetWidth : 1
    const scaleY = sourceDot.offsetHeight > 0 ? sourceRect.height / sourceDot.offsetHeight : 1
    const source = {
      left: (sourceRect.left - layerRect.left) / scaleX,
      top: (sourceRect.top - layerRect.top) / scaleY,
      width: sourceRect.width / scaleX,
      height: sourceRect.height / scaleY,
    }
    const destination = {
      left: (destinationRect.left - layerRect.left) / scaleX,
      top: (destinationRect.top - layerRect.top) / scaleY,
      width: destinationRect.width / scaleX,
      height: destinationRect.height / scaleY,
    }
    const clone = document.createElement('span')
    clone.className = 'resume-skill-migrating-dot'
    const color = getComputedStyle(sourceDot).backgroundColor
    clone.style.setProperty('--resume-skill-dot-color', color)
    Object.assign(clone.style, {
      left: `${source.left}px`,
      top: `${source.top}px`,
      width: `${source.width}px`,
      height: `${source.height}px`,
    })
    layer.append(clone)

    animations.push(
      clone.animate(
        [
          { transform: 'translate3d(0, 0, 0) scale(1)' },
          {
            transform: `translate3d(${destination.left - source.left}px, ${destination.top - source.top}px, 0) scale(${destination.width / source.width}, ${destination.height / source.height})`,
          },
        ],
        {
          duration: SKILL_CARD_ANIMATION_MS,
          easing: RESUME_SKILL_MIGRATION_EASING,
          fill: 'forwards',
        },
      ),
    )
  })

  // Hide only the two real sets of dots while their document-positioned copies move.
  // Web Animations are not DOM mutations, so rrweb receives the semantic open
  // state without an incomplete animation scaffold.
  new Set([...sourceDots, ...destinationDots]).forEach((dot) => {
    animations.push(
      dot.animate([{ opacity: 0 }, { opacity: 0 }], {
        duration: SKILL_CARD_ANIMATION_MS,
        fill: 'both',
      }),
    )
  })

  return { animations, layer }
}

function ResumeSkillCard({
  title,
  children,
}: {
  title: SourceText
  children: ReactElement | ReactElement[]
}) {
  const gt = useTranslate()
  const contentId = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const summaryDotsRef = useRef<HTMLSpanElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const cleanupRef = useRef<(() => void) | null>(null)
  const transitioningRef = useRef(false)
  const [open, setOpen] = useRememberedState<boolean>(`skill:${title}`, false)
  const skills = elements(children) as ReactElement<ResumeSkillProps>[]
  const titleHash = translationHash(title)

  useEffect(
    () => () => {
      cleanupRef.current?.()
    },
    [],
  )

  const toggle = () => {
    const content = contentRef.current
    const summaryDots = summaryDotsRef.current
    if (!content || !summaryDots || transitioningRef.current) return

    const nextOpen = !open
    const returnFocus = !nextOpen && content.contains(document.activeElement)
    if (returnFocus) toggleRef.current?.focus({ preventScroll: true })
    const sourceHeight = content.getBoundingClientRect().height
    // The hidden content retains its final width, so scrollHeight includes
    // every locale-specific line wrap. Read it exactly once before migration.
    const destinationHeight = nextOpen ? content.scrollHeight : 0
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const canMigrate = !reducedMotion && typeof content.animate === 'function'

    if (!canMigrate) {
      flushSync(() => setOpen(nextOpen))
      if (returnFocus) toggleRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      return
    }

    const compactDots = Array.from(summaryDots.querySelectorAll<HTMLElement>('.lang-dot'))
    const expandedDots = Array.from(content.querySelectorAll<HTMLElement>('.lang-dot'))
    const sourceDots = nextOpen ? compactDots : expandedDots
    const destinationDots = nextOpen ? expandedDots : compactDots
    emitSkillCardAnimation(titleHash, nextOpen)
    const migration = createSkillDotMigration(sourceDots, destinationDots)

    transitioningRef.current = true
    flushSync(() => setOpen(nextOpen))
    const heightAnimation = content.animate(
      [
        { height: `${sourceHeight}px`, visibility: 'visible' },
        { height: `${destinationHeight}px`, visibility: 'visible' },
      ],
      {
        duration: SKILL_CARD_ANIMATION_MS,
        easing: RESUME_SKILL_MIGRATION_EASING,
      },
    )
    const animations = [...migration.animations, heightAnimation]
    let cleaned = false
    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      animations.forEach((animation) => animation.cancel())
      migration.layer.remove()
      if (cleanupRef.current === cleanup) cleanupRef.current = null
      transitioningRef.current = false
      if (returnFocus && toggleRef.current?.isConnected) {
        toggleRef.current.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      }
    }
    cleanupRef.current = cleanup

    void Promise.allSettled(animations.map((animation) => animation.finished)).then(cleanup)
  }

  return (
    <section
      className="resume-skill-card"
      data-reading-anchor={`skill:${title}`}
      data-gt-skill-card={titleHash}
      data-gt-skill-animation="explicit"
      data-open={open || undefined}
    >
      <button
        ref={toggleRef}
        type="button"
        className="resume-skill-card-toggle"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={toggle}
      >
        <span className="resume-skill-card-overview">
          <strong className="resume-skill-card-title" data-_gt-hash={titleHash}>
            {gt(title)}
          </strong>
          <span ref={summaryDotsRef} className="resume-skill-card-dots" aria-hidden="true">
            {skills.map(({ props }, index) => (
              <span
                key={`${props.label}-${index}`}
                className="lang-dot"
                style={{ background: resumeSkillColor(props.label, Boolean(props.language)) }}
              />
            ))}
            <DisclosureLabel />
          </span>
        </span>
      </button>
      <div
        ref={contentRef}
        id={contentId}
        className="resume-skill-card-content"
        aria-hidden={!open}
        inert={open ? undefined : true}
      >
        <div className="resume-skill-card-details">
          <ul className="resume-skill-list">{skills}</ul>
          <button type="button" className="disclosure-close" onClick={toggle}>
            <CollapseLabel />
          </button>
        </div>
      </div>
    </section>
  )
}

function ProjectLink({
  to,
  transition,
  children,
  ...props
}: {
  to: PageDestination
  transition: string
  children: ReactElement
  className: string
}) {
  const locale = useLocale()
  const handlers = useFontMorphNavigation(transition, 'card')
  const projectOrigin = useProjectOrigin()
  return (
    <Link
      to={to}
      params={{ locale }}
      preload={useContext(ProjectPreload)}
      {...props}
      {...handlers}
      state={{ ...handlers.state, projectOrigin }}
    >
      {children}
    </Link>
  )
}

function Project({
  topic,
  translatedName,
  description,
  url,
  to,
  transition,
  languages,
  color,
}: {
  translatedName: SourceText
  description: SourceText
  languages: string
  color: string
  topic: ProjectTopic
} & (
  | { url: string; to?: never; transition?: never }
  | { url?: string; to: PageDestination; transition: string }
)) {
  const gt = useTranslate()
  const languageChips = languages.split(' · ').map((language) => ({
    language: language as InvariantText,
    color: LANGUAGE_COLORS[language] ?? color,
  }))

  const props = {
    className: 'row-link project',
    'data-project-topic': topic,
    'data-reading-anchor': `project:${url ?? to}`,
  }
  const content = (
    <>
      <span className="title-row">
        <span
          className="item-name"
          data-font-morph={transition}
          data-_gt-hash={translationHash(translatedName)}
        >
          {gt(translatedName)}
        </span>
        {!to && (
          <span className="repo-path">
            {invariant.github} <LinkArrow />
          </span>
        )}
      </span>
      <span className="item-desc" data-_gt-hash={translationHash(description)}>
        {gt(description)}
      </span>
      <span className="project-meta">
        <span className="chips">
          {languageChips.map(({ language, color: chipColor }) => (
            <span key={language} className="chip">
              <span className="lang-dot" style={{ background: chipColor }} />
              {language}
            </span>
          ))}
        </span>
        {url && <RepositoryStars url={url} />}
      </span>
    </>
  )
  if (to)
    return (
      <ProjectLink to={to} transition={transition} {...props}>
        {content}
      </ProjectLink>
    )
  return (
    <a {...props} href={url} target="_blank" rel="noreferrer">
      {content}
    </a>
  )
}

function ContactRows({ children }: { children: ReactElement | ReactElement[] }) {
  return <div className="contact-rows">{elements(children)}</div>
}

function ContactRow({
  label,
  translatedLabel,
  value,
  href,
  external,
}: {
  label?: InvariantText
  translatedLabel?: SourceText
  value: InvariantText
  href?: string
  external?: boolean
}) {
  const gt = useTranslate()
  const labelSource = translatedLabel ?? label ?? ''
  return (
    <div className="contact-row">
      <span
        className="label"
        {...(translatedLabel ? { 'data-_gt-hash': translationHash(labelSource) } : {})}
      >
        {translatedLabel ? gt(translatedLabel) : label}
      </span>
      {href ? (
        <a href={href} {...externalProps(external)}>
          {value}
        </a>
      ) : (
        <span>{value}</span>
      )}
    </div>
  )
}

export const sharedMdxComponents = {
  ContextText,
  NameIntroduction,
  h2: MdxHeading,
  p: MdxParagraph,
  MdxSection,
  QuickLinks,
  QuickLink,
  TransitionHeading,
  TransitionLink,
  Stack,
  Paper: ResourceLink,
  Project,
  ProjectExplorer,
  ProjectGroup,
  ContactRows,
  ContactRow,
  NotFoundHomeLink,
}

export const resumeMdxComponents = {
  ...sharedMdxComponents,
  h3: ResumeSectionHeading,
  li: ResumeListItem,
  p: ResumeParagraph,
  ResumeEntry,
  ResumeSkill,
  ResumeSkillCard,
  ResumeCopy,
  ResumePdfOnly,
  ResumeProjects: ResumePdfOnly,
  ResumeProject: ResumePdfOnly,
}

export const pageMdxComponents = {
  ...sharedMdxComponents,
  PageCopy: ResumeCopy,
  PublicationGroup,
  PublicationEntry,
}
