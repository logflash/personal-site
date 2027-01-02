import { profile } from '../data/site'
import ui from '../content/ui/labels'
import { useTranslate } from '../lib/i18n'
import { useRouterState } from '@tanstack/react-router'
import { useLayoutEffect } from 'react'
import MissingContent from '../content/mdx/Missing.mdx'
import { sanitizeDisplayPath } from '../lib/sanitizeDisplayPath'
import { SiteShell } from './SiteShell'
import { sharedMdxComponents } from './MdxContent'
import { NotFoundSpecimen } from './NotFoundSpecimen'

export function NotFoundPage() {
  const gt = useTranslate()
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.activeSection = 'not-found'

    return () => {
      root.dataset.activeSection = 'home'
    }
  }, [])

  return (
    <SiteShell page="not-found" mainClassName="not-found-page">
      <title>{`${gt(ui.metadata.missing)} – ${profile.name}`}</title>
      <meta name="robots" content="noindex, nofollow" />
      <div className="not-found-frame">
        <div className="not-found-path">{sanitizeDisplayPath(pathname)}</div>
        <NotFoundSpecimen />
        <MissingContent components={sharedMdxComponents} />
      </div>
    </SiteShell>
  )
}
