import { createFileRoute } from '@tanstack/react-router'
import { Copy } from '../components/Copy'
import { pageMdxComponents, ResourceLink } from '../components/MdxContent'
import { SiteShell } from '../components/SiteShell'
import { FlightReplay, CrashRates, FlightModel, Scan, SearchTree } from '../components/Swarm'
import { Section } from '../components/ToolPage'
import Heading from '../content/mdx/Astar.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { useTranslate } from '../lib/i18n'
import '../styles/astar.css'

export const Route = createFileRoute('/$locale_/projects/astar')({ component: AstarPage })
const copy = ui.astar
const repo = `https://github.com/${invariant.astarRepo}`

function AstarPage() {
  const gt = useTranslate()
  useClearHashAtTop()
  useDeepLinkScroll()
  return (
    <SiteShell page="astar" mainClassName="resume-page">
      <title>{`${gt(copy.title)} — ${invariant.name}`}</title>
      <Heading components={pageMdxComponents} />
      <div className="resume-copy walkthrough swarm-page" data-project-topic="ml-robotics">
        <p>
          <Copy text={copy.intro} />
        </p>
        <Section id="approach" source={ui.navigation.approach}>
          <p>
            <Copy text={copy.experiment} />
          </p>
          <FlightReplay />
          <p>
            <Copy text={copy.clearance} />
          </p>
          <h4>
            <Copy text={copy.physics} />
          </h4>
          <p>
            <Copy text={copy.search} />
          </p>
          <p>
            <Copy text={copy.model} />
          </p>
          <FlightModel />
          <p>
            <Copy text={copy.hover} />
          </p>
          <h4>
            <Copy text={copy.sensing} />
          </h4>
          <p>
            <Copy text={copy.lidar} />
          </p>
          <Scan />
          <p>
            <Copy text={copy.penalty} />
          </p>
          <h4>
            <Copy text={copy.tree} />
          </h4>
          <p>
            <Copy text={copy.plan} />
          </p>
          <p>
            <Copy text={copy.score} />
          </p>
          <p>
            <Copy text={copy.explain} />
          </p>
          <SearchTree />
        </Section>
        <Section id="evaluation" source={ui.navigation.evaluation}>
          <p>
            <Copy text={copy.tests} />
          </p>
          <CrashRates />
          <p>
            <Copy text={copy.takeaway} />
          </p>
          <p>
            <Copy text={copy.result} />
          </p>
        </Section>
        <Section id="code" source={ui.slides.code}>
          <ResourceLink code name={invariant.astarRepo} description={copy.source} url={repo} />
          <ResourceLink
            translatedName={ui.solar.report}
            description={copy.findings}
            url={`${repo}/blob/main/docs/ap_research_paper.pdf`}
          />
        </Section>
      </div>
    </SiteShell>
  )
}
