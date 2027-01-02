import { invariant } from '../content/ui/invariants'
import type { InvariantText } from '../lib/displayText'
import ui from '../content/ui/labels'
import { useTranslate } from '../lib/i18n'
import { Link, getRouteApi } from '@tanstack/react-router'
import { useContext, useLayoutEffect, useRef } from 'react'
import { SitePageContext } from './SitePageContext'
import { mobileNavItems, pageNavItems } from '../data/site'
import { useActiveFontMorphNavigation } from '../hooks/useFontMorphNavigation'
import { Identity } from './Identity'
import { LocaleSwitcher } from './LocaleSwitcher'
import { NavLinks } from './NavLinks'
import { ThemeToggle } from './ThemeToggle'
import { SITE_URL } from '../lib/seo'

interface MobileTopBarProps {
  onToggleTheme: () => void
  suppressLocaleInteraction?: boolean
}

const rootRoute = getRouteApi('__root__')

/**
 * Mobile-only top bar + pill nav. The selected pill
 * follows the hash route directly — a tap highlights immediately, and no
 * pill is selected while the page is at the top (no hash).
 */
export function MobileTopBar({ onToggleTheme, suppressLocaleInteraction }: MobileTopBarProps) {
  const page = useContext(SitePageContext)
  const { locale } = rootRoute.useLoaderData()
  const nav = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const bar = nav.current
    if (!bar) return
    const edges = () => {
      bar.toggleAttribute('data-left', bar.scrollLeft > 1)
      bar.toggleAttribute('data-right', bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 1)
    }
    // Only move the horizontal scroller. The page position belongs to Navmemo.
    const reveal = () => {
      const link = bar.querySelector('a:focus-visible') ?? bar.querySelector('a[aria-current]')
      if (link && bar.clientWidth) {
        const bounds = bar.getBoundingClientRect()
        const { left, right } = link.getBoundingClientRect()
        if (left < bounds.left + 20) bar.scrollLeft += left - bounds.left - 20
        else if (right > bounds.right - 20) bar.scrollLeft += right - bounds.right + 20
      }
      edges()
    }
    const resize = new ResizeObserver(reveal)
    resize.observe(bar)
    for (const link of bar.children) resize.observe(link)
    const current = new MutationObserver(reveal)
    current.observe(bar, { subtree: true, attributes: true, attributeFilter: ['aria-current'] })
    bar.addEventListener('focusin', reveal)
    bar.addEventListener('scroll', edges)
    reveal()
    return () => {
      current.disconnect()
      resize.disconnect()
      bar.removeEventListener('focusin', reveal)
      bar.removeEventListener('scroll', edges)
    }
  }, [page, locale])
  const gt = useTranslate()
  const activeMorphHandlers = useActiveFontMorphNavigation()
  const pageItems = pageNavItems(`/${page}`)
  const items = pageItems
    ? pageItems.filter((item) => item.id !== 'home' && !item.returnTo)
    : page === 'home'
      ? mobileNavItems
      : mobileNavItems.filter((item) => !item.to)
  return (
    <div className="mobile-top">
      <header className="mobile-header">
        <div className="identity-link">
          <Identity
            renderWho={(who) => (
              <Link
                className="identity-text-link"
                activeOptions={{ exact: true }}
                to="/$locale"
                params={{ locale }}
                {...(pageItems?.some((item) => item.returnTo) ? {} : activeMorphHandlers)}
              >
                {who}
              </Link>
            )}
          />
        </div>
        <div className="spacer" />
        {page === 'resume' && (
          <div className="print-contact">
            <span>{invariant.email}</span>
            <a href={SITE_URL}>{new URL(SITE_URL).hostname as InvariantText}</a>
          </div>
        )}
        <LocaleSwitcher suppressInteraction={suppressLocaleInteraction} />
        <ThemeToggle onToggle={onToggleTheme} />
      </header>
      {items.length > 0 && (
        <nav ref={nav} className="pill-nav" aria-label={gt(ui.navigation.primary)}>
          <NavLinks items={items} surface="topbar" />
        </nav>
      )}
    </div>
  )
}
