import { createFileRoute } from '@tanstack/react-router'
import { useLayoutEffect } from 'react'
import { SiteShell } from '../components/SiteShell'
import { resumeMdxComponents } from '../components/mdx/MdxContent'
import ResumeContent from '../content/Resume.mdx'
import { profile } from '../data/site'
import { useClearHashAtTop, useDeepLinkScroll } from '../hooks/useHashRoute'

export const Route = createFileRoute('/$locale_/resume')({
  head: () => ({
    meta: [{ title: `Resume — ${profile.name}` }, { name: 'robots', content: 'noindex' }],
  }),
  component: ResumePage,
})

function ResumePage() {
  useClearHashAtTop()
  useDeepLinkScroll()

  // The pre-paint script handles direct loads. A layout effect keeps the SPA
  // route's sidebar state in the same commit that the morph target is sampled.
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.activeSection = window.location.hash.slice(1) || 'resume'

    return () => {
      root.dataset.activeSection = 'home'
    }
  }, [])

  return (
    <SiteShell page="resume" mainClassName="resume-page">
      <ResumeContent components={resumeMdxComponents} />
    </SiteShell>
  )
}
