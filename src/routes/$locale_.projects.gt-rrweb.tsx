import { createFileRoute } from '@tanstack/react-router'
import { pageMdxComponents, ResourceLink } from '../components/MdxContent'
import { ToolPage } from '../components/ToolPage'
import { Walkthrough } from '../components/Walkthrough'
import Heading from '../content/mdx/Walkthrough.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useLocale } from '../lib/i18n'

export const Route = createFileRoute('/$locale_/projects/gt-rrweb')({ component: WalkthroughPage })
const copy = ui.walkthrough
function WalkthroughPage() {
  const locale = useLocale()
  return (
    <ToolPage
      page="gt-rrweb"
      name={invariant.replay}
      heading={<Heading components={pageMdxComponents} />}
      intro={[copy.intro, copy.introEnd]}
      href="https://generaltranslation.com/en-US/docs/integrations/rrweb/v12/quickstart"
      guide={copy.guide}
      features={[copy.local, copy.pointer, copy.avatar]}
      code={
        <>
          <ResourceLink
            code
            name={invariant.replayRepo}
            description={copy.fork}
            url="https://github.com/logflash/gt-rrweb"
          />
          <ResourceLink
            code
            name={invariant.upstream}
            description={copy.upstream}
            url="https://github.com/generaltranslation/gt"
          />
        </>
      }
    >
      <Walkthrough key={locale} />
    </ToolPage>
  )
}
