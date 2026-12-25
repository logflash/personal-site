import { createFileRoute } from '@tanstack/react-router'
import { pageMdxComponents, ResourceLink } from '../components/MdxContent'
import { SectionHeading } from '../components/SectionHeading'
import { SiteShell } from '../components/SiteShell'
import { Walkthrough } from '../components/Walkthrough'
import Heading from '../content/mdx/Walkthrough.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { useLocale, useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'
import '../styles/walkthrough.css'

export const Route = createFileRoute('/$locale_/projects/gt-rrweb')({ component: WalkthroughPage })

const copy = ui.walkthrough

function WalkthroughPage() {
  useClearHashAtTop()
  useDeepLinkScroll()
  const gt = useTranslate()
  const locale = useLocale()
  return (
    <SiteShell page="gt-rrweb" mainClassName="resume-page">
      <title>{`${invariant.replay} — ${invariant.name}`}</title>
      <Heading components={pageMdxComponents} />
      <div className="resume-copy walkthrough">
        <p>
          <span data-_gt-hash={translationHash(copy.intro)}>{gt(copy.intro)}</span>{' '}
          <a
            href="https://generaltranslation.com/en-US/docs/integrations/rrweb/v12/quickstart"
            target="_blank"
            rel="noreferrer"
          >
            {invariant.replay}
          </a>{' '}
          <span data-_gt-hash={translationHash(copy.introEnd)}>{gt(copy.introEnd)}</span>
        </p>
        <section className="section" id="demo" data-reading-anchor="section:demo">
          <SectionHeading
            level={3}
            id="demo"
            title={gt(copy.demo)}
            translationHash={translationHash(copy.demo)}
          />
          <p data-_gt-hash={translationHash(copy.guide)}>{gt(copy.guide)}</p>
          <Walkthrough key={locale} />
        </section>
        <section className="section" id="features" data-reading-anchor="section:features">
          <SectionHeading
            level={3}
            id="features"
            title={gt(copy.features)}
            translationHash={translationHash(copy.features)}
          />
          <ul>
            {[copy.local, copy.pointer, copy.avatar].map((text) => (
              <li key={translationHash(text)} data-_gt-hash={translationHash(text)}>
                {gt(text)}
              </li>
            ))}
          </ul>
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
            name={invariant.replayRepo}
            description={copy.fork}
            url="https://github.com/logflash/gt-rrweb"
          />
          <ResourceLink
            code
            name={invariant.upstream}
            description={copy.upstream}
            url="https://github.com/generaltranslation/gt"
          />
        </section>
      </div>
    </SiteShell>
  )
}
