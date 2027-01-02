import { LinkArrow } from '../components/LinkArrow'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Copy } from '../components/Copy'
import { pageMdxComponents } from '../components/MdxContent'
import { SiteShell } from '../components/SiteShell'
import { Section } from '../components/ToolPage'
import { Animation, Slides } from '../components/TranslationExamples'
import Heading from '../content/mdx/GeneralTranslation.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { useRememberedState } from '../hooks/usePageMemory'
import type { SourceText } from '../lib/displayText'
import { useLocale } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'

export const Route = createFileRoute('/$locale_/resume_/general-translation')({
  head: () => ({ meta: [{ name: 'robots', content: 'noindex' }] }),
  component: GeneralTranslation,
})

const c = ui.gt
const docs = 'https://generaltranslation.com/en-US/'

type Note = SourceText | [SourceText, SourceText, SourceText]

function Notes({ heading, items }: { heading: SourceText; items: Note[] }) {
  return (
    <>
      <h4>
        <Copy text={heading} />
      </h4>
      <ul>
        {items.map((item) => {
          const [start, emphasis, end] = Array.isArray(item) ? item : [item]
          return (
            <li key={translationHash(start)}>
              <Copy text={start} />
              {emphasis && (
                <em>
                  <Copy text={emphasis} />
                </em>
              )}
              {end && <Copy text={end} />}
            </li>
          )
        })}
      </ul>
    </>
  )
}

function GeneralTranslation() {
  useClearHashAtTop()
  useDeepLinkScroll()
  const locale = useLocale()
  const [language, choose] = useRememberedState('gt:example', '')
  const example = { language: language || locale, choose }
  return (
    <SiteShell page="general-translation" mainClassName="resume-page">
      <title>{`${invariant.gt} – ${invariant.name}`}</title>
      <Heading components={pageMdxComponents} />
      <div className="resume-copy walkthrough gt-article">
        <p>
          <Copy text={c.intro} />
        </p>
        <Section id="slides" source={c.slides}>
          <p>
            <Copy text={c.deck} />
          </p>
          <Slides {...example} />
          <Notes heading={c.challenges} items={[c.slideNames, c.slideSpace, c.slideHierarchy]} />
          <Notes heading={c.solutions} items={[c.slideMatch, c.slideFit, c.slideSizing]} />
          <a href={docs + 'kb/translate-google-slides'} target="_blank" rel="noreferrer">
            <Copy text={c.slidesLink} /> <LinkArrow />
          </a>
        </Section>
        <Section id="lottie" source={c.lottie}>
          <p>
            <Copy text={c.motion} />
          </p>
          <Animation {...example} />
          <Notes heading={c.challenges} items={[c.labelRepeat, c.labelTime, c.labelOverlap]} />
          <Notes
            heading={c.solutions}
            items={[c.labelMatch, [c.labelReview, c.keyframes, c.reviewEnd], c.labelFix]}
          />
          <a href={docs + 'kb/translate-lottie-animations'} target="_blank" rel="noreferrer">
            <Copy text={c.lottieLink} /> <LinkArrow />
          </a>
        </Section>
        <Section id="replay" source={c.replay}>
          <p>
            <Copy text={c.recording} />
          </p>
          <Link to="/$locale/projects/gt-rrweb" params={{ locale }} search={{ topic: undefined }}>
            <Copy text={c.replayLink} /> <LinkArrow />
          </Link>
        </Section>
      </div>
    </SiteShell>
  )
}
