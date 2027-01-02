import { pageHead } from '../lib/seo'
import { createFileRoute } from '@tanstack/react-router'
import { pageMdxComponents } from '../components/MdxContent'
import { ToolPage, PackageLinks } from '../components/ToolPage'
import { GlyphfluxDemo } from '../components/GlyphfluxDemo'
import Heading from '../content/mdx/Glyphflux.mdx'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useLocale } from '../lib/i18n'

export const Route = createFileRoute('/$locale_/projects/glyphflux')({
  head: pageHead('projects/glyphflux'),
  component: GlyphfluxPage,
})
const copy = ui.tools
function GlyphfluxPage() {
  const locale = useLocale()
  return (
    <ToolPage
      page="glyphflux"
      name={invariant.glyphflux}
      heading={<Heading components={pageMdxComponents} />}
      intro={[copy.developed, copy.glyphEnd]}
      href={`https://glyphflux.logflash.dev/${locale}`}
      guide={copy.glyphGuide}
      features={[copy.geometry, copy.motion, copy.site]}
      code={<PackageLinks repo={invariant.glyphfluxRepo} pkg={invariant.glyphfluxPackage} />}
    >
      <GlyphfluxDemo />
    </ToolPage>
  )
}
