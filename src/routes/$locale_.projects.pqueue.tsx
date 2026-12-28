import { createFileRoute } from '@tanstack/react-router'
import { Copy } from '../components/Copy'
import { pageMdxComponents } from '../components/MdxContent'
import { PriorityQueueDemo, QueueArchitecture } from '../components/PriorityQueueDemo'
import { QueuePerformance } from '../components/QueuePerformance'
import { SiteShell } from '../components/SiteShell'
import { Section } from '../components/ToolPage'
import Heading from '../content/mdx/Pqueue.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { useTranslate } from '../lib/i18n'
import '../styles/pqueue.css'

export const Route = createFileRoute('/$locale_/projects/pqueue')({ component: PriorityQueuePage })
const copy = ui.pqueue

function PriorityQueuePage() {
  const gt = useTranslate()
  useClearHashAtTop()
  useDeepLinkScroll()
  return (
    <SiteShell page="pqueue" mainClassName="resume-page">
      <title>{`${gt(copy.title)} — ${invariant.name}`}</title>
      <Heading components={pageMdxComponents} />
      <div className="resume-copy walkthrough heap-page" data-project-topic="systems">
        <p>
          <Copy text={copy.lead} />
          <em>
            <Copy text={copy.term} />
          </em>
          <Copy text={copy.intro} />
        </p>
        <Section id="architecture" source={copy.architecture}>
          <p>
            <Copy text={copy.project} />
          </p>
          <p>
            <Copy text={copy.design} />
          </p>
          <QueueArchitecture />
        </Section>
        <Section id="pipelining" source={copy.pipeline}>
          <p>
            <Copy text={copy.overlapIntro} />
          </p>
          <PriorityQueueDemo />
        </Section>
        <Section id="performance" source={copy.performance}>
          <p>
            <Copy text={copy.model} />
          </p>
          <QueuePerformance />
          <p>
            <Copy text={copy.result} />
          </p>
          <p>
            <Copy text={copy.tradeoff} />
          </p>
        </Section>
      </div>
    </SiteShell>
  )
}
