import { createFileRoute } from '@tanstack/react-router'
import { Copy } from '../components/Copy'
import { ProbeChain, RobotSteering } from '../components/Interp'
import { Demonstration } from '../components/LeKiwi'
import { pageMdxComponents, ResourceLink } from '../components/MdxContent'
import { SiteShell } from '../components/SiteShell'
import { Section } from '../components/ToolPage'
import Heading from '../content/mdx/Interp.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { useTranslate } from '../lib/i18n'
import '../styles/interp.css'

export const Route = createFileRoute('/$locale_/projects/interp')({ component: InterpPage })
const c = ui.interp
const datasets = 'https://huggingface.co/datasets?search=TagAggDann%2Flekiwi'

function InterpPage() {
  const gt = useTranslate()
  useClearHashAtTop()
  useDeepLinkScroll()
  return (
    <SiteShell page="interp" mainClassName="resume-page">
      <title>{`${gt(c.title)} — ${invariant.name}`}</title>
      <Heading components={pageMdxComponents} />
      <div className="resume-copy walkthrough interp-page" data-project-topic="ml-robotics">
        <p>
          <Copy text={c.intro} />
          <em>
            <Copy text={c.bc} />
          </em>
        </p>
        <p>
          <Copy text={c.question} />
        </p>
        <Section id="approach" source={ui.navigation.approach}>
          <p>
            <Copy text={c.dataLead} />
            <a href={datasets} target="_blank" rel="noreferrer">
              {invariant.huggingFace}
            </a>
            <Copy text={c.dataEnd} />
          </p>
          <Demonstration />
          <p>
            <Copy text={c.model} />
          </p>
          <p>
            <Copy text={c.probe} />
            <em>
              <Copy text={c.probeTerm} />
            </em>
            <Copy text={c.probeEnd} />
          </p>
          <p>
            <Copy text={c.steer} />
            <em>
              <Copy text={c.steerTerm} />
            </em>
            <Copy text={c.steerEnd} />
          </p>
        </Section>
        <Section id="evaluation" source={ui.navigation.evaluation}>
          <p>
            <Copy text={c.finding} />
          </p>
          <ProbeChain />
          <p>
            <Copy text={c.patch} />
            <em>
              <Copy text={c.patchTerm} />
            </em>
            <Copy text={c.patchEnd} />
          </p>
          <p>
            <Copy text={c.real} />
          </p>
          <RobotSteering />
          <p>
            <Copy text={c.interpretation} />
          </p>
        </Section>
        <Section id="code" source={ui.slides.code}>
          <ResourceLink
            code
            name={invariant.interpRepo}
            description={c.source}
            url={`https://github.com/${invariant.interpRepo}`}
          />
          <ResourceLink
            datasetHost={invariant.huggingFace}
            translatedName={c.dataset}
            description={c.datasetDesc}
            url={datasets}
          />
          <ResourceLink
            translatedName={ui.solar.report}
            description={c.report}
            url="/behavior_cloning.pdf"
          />
        </Section>
      </div>
    </SiteShell>
  )
}
