import type { ReactElement } from 'react'
import { Copy } from './Copy'
import { ResourceLink } from './MdxContent'
import { SectionHeading } from './SectionHeading'
import { SiteShell } from './SiteShell'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import type { InvariantText, SourceText } from '../lib/displayText'
import { useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'
import '../styles/walkthrough.css'

export function Section({
  id,
  source,
  children,
}: {
  id: string
  source: SourceText
  children: ReactElement | ReactElement[]
}) {
  const gt = useTranslate()
  return (
    <section className="section" id={id} data-reading-anchor={`section:${id}`}>
      <SectionHeading
        level={3}
        id={id}
        title={gt(source)}
        translationHash={translationHash(source)}
      />
      {children}
    </section>
  )
}

export function ToolPage({
  page,
  name,
  heading,
  intro,
  href,
  guide,
  features,
  code,
  children,
}: {
  page: string
  name: InvariantText
  heading: ReactElement
  intro: [SourceText, SourceText]
  href: string
  guide: SourceText
  features: (SourceText | [command: InvariantText, description: SourceText])[]
  code: ReactElement
  children: ReactElement
}) {
  useClearHashAtTop()
  useDeepLinkScroll()
  return (
    <SiteShell page={page} mainClassName="resume-page">
      <title>{`${name} — ${invariant.name}`}</title>
      {heading}
      <div className="resume-copy walkthrough">
        <p>
          <Copy text={intro[0]} />{' '}
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            onClick={
              page === 'gt-rrweb'
                ? undefined
                : (event) => {
                    event.currentTarget.hash = `theme=${document.documentElement.dataset.theme}`
                  }
            }
          >
            {name}
          </a>{' '}
          <Copy text={intro[1]} />
        </p>
        <Section id="demo" source={ui.walkthrough.demo}>
          <p>
            <Copy text={guide} />
          </p>
          {children}
        </Section>
        <Section id="features" source={ui.walkthrough.features}>
          <ul>
            {features.map((feature) => {
              const [command, text] = Array.isArray(feature) ? feature : [undefined, feature]
              return (
                <li key={translationHash(text)}>
                  {command && <code>{command}</code>}
                  {command && ' '}
                  <Copy text={text} />
                </li>
              )
            })}
          </ul>
        </Section>
        <Section id="code" source={ui.slides.code}>
          {code}
        </Section>
      </div>
    </SiteShell>
  )
}

export function PackageLinks({ repo, pkg }: { repo: InvariantText; pkg: InvariantText }) {
  return (
    <>
      <ResourceLink
        code
        name={repo}
        description={ui.tools.source}
        url={`https://github.com/${repo}`}
      />
      <ResourceLink
        npm
        name={pkg}
        description={ui.tools.versions}
        url={`https://www.npmjs.com/package/${pkg}`}
      />
    </>
  )
}
