import { createFileRoute } from '@tanstack/react-router'
import { Copy } from '../components/Copy'
import { pageMdxComponents, ResourceLink } from '../components/MdxContent'
import { SiteShell } from '../components/SiteShell'
import { Junction, Results, Stalemate } from '../components/Safety'
import { Section } from '../components/ToolPage'
import Heading from '../content/mdx/Safety.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { useTranslate } from '../lib/i18n'
import '../styles/safety.css'

export const Route = createFileRoute('/$locale_/projects/safety')({ component: SafetyPage })
const c = ui.pacman

function SafetyPage() {
  const gt = useTranslate()
  useClearHashAtTop()
  useDeepLinkScroll()
  return (
    <SiteShell page="safety" mainClassName="resume-page">
      <title>{`${gt(c.title)} – ${invariant.name}`}</title>
      <Heading components={pageMdxComponents} />
      <div className="resume-copy walkthrough safety-page" data-project-topic="ml-robotics">
        <p>
          <Copy text={c.intro} />
        </p>
        <p>
          <Copy text={c.pelletsLead} />
          <em>
            <Copy text={c.pelletsTerm} />
          </em>
          <Copy text={c.pelletsEnd} />
        </p>
        <Section id="approach" source={ui.navigation.approach}>
          <h4>
            <Copy text={c.iteration} />
          </h4>
          <p>
            <Copy text={c.iterationLead} />
            <em>
              <Copy text={c.iterationTerm} />
            </em>
            <Copy text={c.stateLead} />
            <em>
              <Copy text={c.stateTerm} />
            </em>
            <Copy text={c.stateEnd} />
          </p>
          <p>
            <Copy text={c.rule} />
          </p>
          <p>
            <Copy text={c.guarantee} />
          </p>
          <h4>
            <Copy text={c.filter} />
          </h4>
          <p>
            <Copy text={c.result} />
          </p>
          <p>
            <Copy text={c.choice} />
          </p>
          <p>
            <Copy text={c.example} />
          </p>
          <Junction />
        </Section>
        <Section id="evaluation" source={ui.navigation.evaluation}>
          <p>
            <Copy text={c.baselines} />
            <em>
              <Copy text={c.reachableTerm} />
            </em>
            <Copy text={c.reachableEnd} />
          </p>
          <p>
            <Copy text={c.opponents} />
          </p>
          <p>
            <Copy text={c.runs} />
          </p>
          <Results />
          <p>
            <Copy text={c.outcome} />
          </p>
          <p>
            <Copy text={c.why} />
          </p>
          <h4>
            <Copy text={c.stalemate} />
          </h4>
          <p>
            <Copy text={c.loop} />
          </p>
          <Stalemate />
        </Section>
        <Section id="code" source={ui.slides.code}>
          <ResourceLink
            code
            name={invariant.pacmanRepo}
            description={c.source}
            url={`https://github.com/${invariant.pacmanRepo}`}
          />
          <ResourceLink
            translatedName={ui.solar.report}
            description={c.report}
            url="/SafePacMan.pdf"
          />
        </Section>
      </div>
    </SiteShell>
  )
}
