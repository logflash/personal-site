import { createFileRoute } from '@tanstack/react-router'
import { useLayoutEffect } from 'react'
import { SiteShell } from '../components/SiteShell'
import { pageMdxComponents } from '../components/MdxContent'
import PublicationsContent from '../content/mdx/Publications.mdx'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { localeHead, rootCatalog } from '../lib/seo'

export const Route = createFileRoute('/$locale_/publications')({
  head: ({ params, matches }) => localeHead(params.locale, rootCatalog(matches), 'publications'),
  component: PublicationsPage,
})

function PublicationsPage() {
  useClearHashAtTop()
  useDeepLinkScroll()
  useLayoutEffect(() => {
    document.documentElement.dataset.activeSection = window.location.hash.slice(1) || 'publications'
    return () => {
      document.documentElement.dataset.activeSection = 'home'
    }
  }, [])
  return (
    <SiteShell page="publications" mainClassName="resume-page collection-page">
      <PublicationsContent components={pageMdxComponents} />
    </SiteShell>
  )
}
