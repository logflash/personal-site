import { createFileRoute } from '@tanstack/react-router'
import { Copy } from '../components/Copy'
import { pageMdxComponents, ResourceLink } from '../components/MdxContent'
import { PacbotDiagram, PacbotPath } from '../components/PacbotDiagram'
import { SiteShell } from '../components/SiteShell'
import { Section } from '../components/ToolPage'
import Heading from '../content/mdx/Pacbot.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { useTranslate } from '../lib/i18n'
import '../styles/pacbot.css'

export const Route = createFileRoute('/$locale_/projects/pacbot')({ component: PacbotPage })
const copy = ui.pacbot
const repo = `https://github.com/${invariant.pacbotRepo}`

const components = {
  tracker: [copy.tracking, copy.projection],
  engine: [copy.engine, copy.engineInfo],
  broadcast: [copy.broadcast, copy.brokerInfo],
  bot: [copy.bot, copy.botDetail],
  console: [copy.console, copy.consoleInfo],
} as const

function ComponentCard({ id }: { id: keyof typeof components }) {
  const [name, detail] = components[id]
  return (
    <div className="pac-node">
      <h4>
        <Copy text={name} />
      </h4>
      <p>
        <Copy text={detail} />
      </p>
      {id === 'tracker' && <PacbotDiagram />}
    </div>
  )
}

function PacbotPage() {
  const gt = useTranslate()
  useClearHashAtTop()
  useDeepLinkScroll()
  return (
    <SiteShell page="pacbot" mainClassName="resume-page">
      <title>{`${gt(copy.title)} – ${invariant.name}`}</title>
      <Heading components={pageMdxComponents} />
      <div className="resume-copy walkthrough">
        <p>
          <Copy text={copy.intro} />
        </p>
        <Section id="architecture" source={copy.architecture}>
          <div className="pac-system" data-project-topic="systems">
            <ComponentCard id="tracker" />
            <div className="pac-message">
              <Copy text={copy.position} />
            </div>
            <div className="pac-node">
              <h4>
                <Copy text={copy.movement} />
              </h4>
              <PacbotPath />
            </div>
            <div className="pac-connector" />
            <ComponentCard id="engine" />
            <div className="pac-message">
              <Copy text={copy.snapshot} />
            </div>
            <ComponentCard id="broadcast" />
            <div className="pac-connector" />
            <div className="pac-clients">
              {/* Anchor the fork to the first row so it follows the card's
                  height when its text wraps. Only the straight runs stretch. */}
              <svg
                className="pac-fork"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <g style={{ transform: 'translateX(100%)' }}>
                  <path d="M6 -36V-22Q6 -16 0 -16" />
                </g>
                <line y1="-16" x2="100%" y2="-16" />
                <path d="M0 -16Q-6 -16 -6 -10V0M-6 23H9M5 19L9 23L5 27" />
                <line x1="-6" x2="-6" y2="100%" />
                <g style={{ transform: 'translateY(100%)' }}>
                  <path d="M-6 0V33Q-6 39 0 39H9M5 35L9 39L5 43" />
                </g>
              </svg>
              <ComponentCard id="bot" />
              <ComponentCard id="console" />
            </div>
          </div>
        </Section>
        <Section id="code" source={ui.slides.code}>
          <ResourceLink code name={invariant.pacbotRepo} description={copy.source} url={repo} />
        </Section>
      </div>
    </SiteShell>
  )
}
