import { createFileRoute } from '@tanstack/react-router'
import { Copy } from '../components/Copy'
import { pageMdxComponents, ResourceLink } from '../components/MdxContent'
import { SiteShell } from '../components/SiteShell'
import { Guidance, Planning, SolveRates, TimeWeight } from '../components/Timeskip'
import { Section } from '../components/ToolPage'
import Heading from '../content/mdx/Timeskip.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { useTranslate } from '../lib/i18n'
import '../styles/timeskip.css'

export const Route = createFileRoute('/$locale_/projects/timeskip')({ component: TimeskipPage })
const c = ui.timeskip

function TimeskipPage() {
  const gt = useTranslate()
  useClearHashAtTop()
  useDeepLinkScroll()
  return (
    <SiteShell page="timeskip" mainClassName="resume-page">
      <title>{`${gt(c.title)} — ${invariant.name}`}</title>
      <Heading components={pageMdxComponents} />
      <div className="resume-copy walkthrough timeskip-page" data-project-topic="ml-robotics">
        <p>
          <Copy text={c.intro} />
        </p>
        <p>
          <Copy text={c.contribution} />
        </p>
        <Section id="approach" source={ui.navigation.approach}>
          <p>
            <Copy text={c.plannerLead} />
            <em>
              <Copy text={c.plannerTerm} />
            </em>
            <Copy text={c.denoise} />
          </p>
          <p>
            <Copy text={c.trainingLead} />
            <em>
              <Copy text={c.trainingTerm} />
            </em>
            <Copy text={c.trainingEnd} />
          </p>
          <p>
            <Copy text={c.guide} />
          </p>
          <Planning />
          <p>
            <Copy text={c.outcome} />
          </p>
        </Section>
        <Section id="evaluation" source={ui.navigation.evaluation}>
          <p>
            <Copy text={c.rates} />
          </p>
          <SolveRates />
          <p>
            <Copy text={c.finding} />
          </p>
          <p>
            <Copy text={c.comparisonLead} />
            <em>
              <Copy text={c.composition} />
            </em>
            <Copy text={c.comparisonEnd} />
          </p>
          <h4>
            <Copy text={c.guidance} />
          </h4>
          <p>
            <Copy text={c.reward} />
          </p>
          <p>
            <Copy text={c.penaltyLead} />
            <TimeWeight />
            <Copy text={c.penaltyEnd} />
          </p>
          <Guidance />
          <p>
            <Copy text={c.lesson} />
            <TimeWeight />
            <Copy text={c.zeroWeight} />
          </p>
        </Section>
        <Section id="code" source={ui.slides.code}>
          <ResourceLink
            code
            name={invariant.timeskipRepo}
            description={c.source}
            url={`https://github.com/${invariant.timeskipRepo}`}
          />
          <ResourceLink
            translatedName={ui.solar.report}
            description={c.report}
            url="/timeskip_diffuser.pdf"
          />
        </Section>
      </div>
    </SiteShell>
  )
}
