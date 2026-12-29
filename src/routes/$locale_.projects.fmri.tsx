import { createFileRoute } from '@tanstack/react-router'
import { Copy } from '../components/Copy'
import { pageMdxComponents, ResourceLink } from '../components/MdxContent'
import { SiteShell } from '../components/SiteShell'
import { CorticalMap, RegionComparison, SceneTimeline } from '../components/Fmri'
import { Section } from '../components/ToolPage'
import Heading from '../content/mdx/Fmri.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { useTranslate } from '../lib/i18n'
import '../styles/fmri.css'

export const Route = createFileRoute('/$locale_/projects/fmri')({ component: FmriPage })
const c = ui.fmri

function FmriPage() {
  const gt = useTranslate()
  useClearHashAtTop()
  useDeepLinkScroll()
  return (
    <SiteShell page="fmri" mainClassName="resume-page">
      <title>{`${gt(c.title)} — ${invariant.name}`}</title>
      <Heading components={pageMdxComponents} />
      <div className="resume-copy walkthrough fmri-page" data-project-topic="ml-robotics">
        <p>
          <Copy text={c.storyLead} />
          <em>
            <Copy text={c.storyTitle} />
          </em>
          <Copy text={c.storyEnd} />
        </p>
        <p>
          <Copy text={c.intro} />
        </p>
        <Section id="approach" source={ui.navigation.approach}>
          <p>
            <Copy text={c.scan} />
          </p>
          <p>
            <Copy text={c.delay} />
          </p>
          <p>
            <Copy text={c.train} />
            <em>
              <Copy text={c.method} />
            </em>
            <Copy text={c.trainEnd} />
          </p>
          <SceneTimeline />
        </Section>
        <Section id="evaluation" source={ui.navigation.evaluation}>
          <p>
            <Copy text={c.result} />
          </p>
          <RegionComparison />
          <p>
            <Copy text={c.finding} />
          </p>
          <p>
            <Copy text={c.map} />
          </p>
          <CorticalMap />
          <p>
            <Copy text={c.caveat} />
          </p>
          <p>
            <Copy text={c.phc} />
          </p>
        </Section>
        <Section id="code" source={ui.slides.code}>
          <ResourceLink
            code
            name={invariant.fmriRepo}
            description={c.source}
            url={`https://github.com/${invariant.fmriRepo}`}
          />
          <ResourceLink
            translatedName={ui.solar.report}
            description={c.report}
            url="/fmri_scene_decoding.pdf"
          />
        </Section>
      </div>
    </SiteShell>
  )
}
