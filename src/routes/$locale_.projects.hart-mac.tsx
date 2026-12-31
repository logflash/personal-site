import { createFileRoute } from '@tanstack/react-router'
import { Copy } from '../components/Copy'
import { Generation, Replay, Pruning, Timings, Guidance } from '../components/Hart'
import { pageMdxComponents, ResourceLink } from '../components/MdxContent'
import { SiteShell } from '../components/SiteShell'
import { Section } from '../components/ToolPage'
import Heading from '../content/mdx/Hart.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { useTranslate } from '../lib/i18n'
import '../styles/hart.css'

export const Route = createFileRoute('/$locale_/projects/hart-mac')({ component: HartPage })
const c = ui.hart
function HartPage() {
  const gt = useTranslate()
  useClearHashAtTop()
  useDeepLinkScroll()
  return (
    <SiteShell page="hart-mac" mainClassName="resume-page">
      <title>{`${gt(c.title)} – ${invariant.name}`}</title>
      <Heading components={pageMdxComponents} />
      <div className="resume-copy walkthrough hart-page" data-project-topic="ml-robotics">
        <p>
          <Copy text={c.intro} />
        </p>
        <Section id="approach" source={ui.navigation.approach}>
          <p>
            <Copy text={c.process} />
          </p>
          <Generation />
          <p>
            <Copy text={c.port} />
          </p>
          <p>
            <Copy text={c.stages} />
          </p>
          <p>
            <Copy text={c.verify} />
          </p>
          <Replay />
          <p>
            <Copy text={c.agreement} />
          </p>
          <p>
            <Copy text={c.prune} />
          </p>
          <Pruning />
        </Section>
        <Section id="evaluation" source={ui.navigation.evaluation}>
          <p>
            <Copy text={c.measure} />
          </p>
          <Timings />
          <p>
            <Copy text={c.memory} />
          </p>
          <p>
            <Copy text={c.mlx} />
          </p>
          <p>
            <Copy text={c.quality} />
          </p>
          <Guidance />
          <p>
            <Copy text={c.cost} />
          </p>
        </Section>
        <Section id="code" source={ui.slides.code}>
          <ResourceLink
            code
            name={invariant.hartRepo}
            description={c.source}
            url={`https://github.com/${invariant.hartRepo}`}
          />
          <ResourceLink
            translatedName={ui.solar.report}
            description={c.report}
            url="/hart_mac.pdf"
          />
          <ResourceLink translatedName={c.poster} description={c.summary} url="/hart_poster.pdf" />
        </Section>
      </div>
    </SiteShell>
  )
}
