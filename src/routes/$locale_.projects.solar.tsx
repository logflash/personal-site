import { createFileRoute } from '@tanstack/react-router'
import { Copy } from '../components/Copy'
import { pageMdxComponents, ResourceLink } from '../components/MdxContent'
import { SiteShell } from '../components/SiteShell'
import { SolarBreadboard } from '../components/SolarBreadboard'
import { SolarCircuit } from '../components/SolarCircuit'
import { SolarSweep, SolarTrials } from '../components/SolarSweep'
import { Section } from '../components/ToolPage'
import Heading from '../content/mdx/Solar.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { useTranslate } from '../lib/i18n'
import '../styles/solar.css'

export const Route = createFileRoute('/$locale_/projects/solar')({ component: SolarPage })
const copy = ui.solar
const repo = `https://github.com/${invariant.solarRepo}`

function SolarPage() {
  const gt = useTranslate()
  useClearHashAtTop()
  useDeepLinkScroll()
  return (
    <SiteShell page="solar" mainClassName="resume-page">
      <title>{`${gt(copy.title)} – ${invariant.name}`}</title>
      <Heading components={pageMdxComponents} />
      <div className="resume-copy walkthrough solar-page" data-project-topic="systems">
        <p>
          <Copy text={copy.intro} />
        </p>
        <Section id="schematic" source={copy.hardware}>
          <p>
            <Copy text={copy.circuit} />
          </p>
          <p className="solar-result">
            <Copy text={copy.pump} />
          </p>
          <SolarCircuit />
        </Section>
        <Section id="breadboard" source={copy.board}>
          <p>
            <Copy text={copy.benchSetup} />
          </p>
          <SolarBreadboard />
        </Section>
        <Section id="validation" source={copy.bench}>
          <p>
            <Copy text={copy.guide} />
          </p>
          <SolarSweep />
          <p className="solar-result">
            <Copy text={copy.resultLead} />{' '}
            <em>
              <Copy text={copy.tracking} />
            </em>
            <Copy text={copy.abbreviation} /> <em>{invariant.mppt}</em>
            <Copy text={copy.resultEnd} />
          </p>
          <SolarTrials />
          <p className="solar-result">
            <Copy text={copy.lesson} />
          </p>
          <div className="stack solar-resources">
            <ResourceLink code name={invariant.solarRepo} description={copy.source} url={repo} />
            <ResourceLink
              translatedName={copy.report}
              description={copy.summary}
              url={`https://raw.githubusercontent.com/${invariant.solarRepo}/main/project_paper.pdf`}
            />
          </div>
        </Section>
      </div>
    </SiteShell>
  )
}
