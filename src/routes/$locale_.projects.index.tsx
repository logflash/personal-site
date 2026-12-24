import { createFileRoute } from '@tanstack/react-router'
import { useLayoutEffect } from 'react'
import { SiteShell } from '../components/SiteShell'
import { pageMdxComponents } from '../components/MdxContent'
import ProjectsContent from '../content/mdx/Projects.mdx'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'
import { localeHead, rootCatalog } from '../lib/seo'

export const Route = createFileRoute('/$locale_/projects/')({
  head: ({ params, matches }) => localeHead(params.locale, rootCatalog(matches), 'projects'),
  component: ProjectsPage,
})

function ProjectsPage() {
  useClearHashAtTop()
  useDeepLinkScroll()
  useLayoutEffect(() => {
    document.documentElement.dataset.activeSection = window.location.hash.slice(1) || 'projects'
    return () => {
      document.documentElement.dataset.activeSection = 'home'
    }
  }, [])
  return (
    <SiteShell page="projects" mainClassName="resume-page collection-page">
      <ProjectsContent components={pageMdxComponents} />
    </SiteShell>
  )
}
