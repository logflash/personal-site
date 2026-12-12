import { createFileRoute } from '@tanstack/react-router'
import { useLayoutEffect } from 'react'
import { SiteShell } from '../components/SiteShell'
import { pageMdxComponents } from '../components/mdx/MdxContent'
import PublicationsContent from '../content/Publications.mdx'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { localeHead } from '../lib/seo'

export const Route = createFileRoute('/$locale_/publications')({
  head: ({ params }) => localeHead(params.locale, 'publications'),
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
