import { pageHead } from '../lib/seo'
import { createFileRoute } from '@tanstack/react-router'
import { pageMdxComponents } from '../components/MdxContent'
import { NavmemoDemo } from '../components/NavmemoDemo'
import { ToolPage, PackageLinks } from '../components/ToolPage'
import Heading from '../content/mdx/Navmemo.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'

export const Route = createFileRoute('/$locale_/projects/navmemo')({
  head: pageHead('projects/navmemo'),
  component: NavmemoPage,
})
const copy = ui.navmemo

function NavmemoPage() {
  return (
    <ToolPage
      page="navmemo"
      name={invariant.navmemo}
      heading={<Heading components={pageMdxComponents} />}
      intro={[copy.lead, copy.intro]}
      href="https://navmemo.logflash.dev"
      guide={copy.guide}
      features={[copy.visit, copy.site, copy.panels, copy.anchor, copy.session]}
      code={<PackageLinks repo={invariant.navmemoRepo} pkg={invariant.navmemoPackage} />}
    >
      <NavmemoDemo />
    </ToolPage>
  )
}
