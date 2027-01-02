import { pageHead } from '../lib/seo'
import { createFileRoute } from '@tanstack/react-router'
import { useLayoutEffect } from 'react'
import { SiteShell } from '../components/SiteShell'
import { pageMdxComponents } from '../components/MdxContent'
import PublicationsContent from '../content/mdx/Publications.mdx'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'

export const Route = createFileRoute('/$locale_/publications')({
  head: pageHead('publications'),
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
