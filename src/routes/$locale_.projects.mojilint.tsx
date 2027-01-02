import { pageHead } from '../lib/seo'
import { createFileRoute } from '@tanstack/react-router'
import { pageMdxComponents } from '../components/MdxContent'
import { ToolPage, PackageLinks } from '../components/ToolPage'
import { MojilintDemo } from '../components/MojilintDemo'
import Heading from '../content/mdx/Mojilint.mdx'
import { invariant } from '../content/ui/invariants'
import { orbit } from '../content/ui/orbit'
import ui from '../content/ui/labels'

export const Route = createFileRoute('/$locale_/projects/mojilint')({
  head: pageHead('projects/mojilint'),
  component: MojilintPage,
})
const copy = ui.tools
function MojilintPage() {
  return (
    <ToolPage
      page="mojilint"
      name={invariant.mojilint}
      heading={<Heading components={pageMdxComponents} />}
      intro={[copy.built, copy.mojiEnd]}
      href="https://mojilint.logflash.dev"
      guide={copy.mojiGuide}
      features={[
        copy.trace,
        [orbit.commands[0], copy.classify],
        [orbit.commands[1], copy.changes],
        [orbit.commands[2], copy.replace],
      ]}
      code={<PackageLinks repo={invariant.mojilintRepo} pkg={invariant.mojilintPackage} />}
    >
      <MojilintDemo />
    </ToolPage>
  )
}
