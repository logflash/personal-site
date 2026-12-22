import { useCallback, useEffect, useLayoutEffect, type MouseEvent } from 'react'
import { scrollToSection, sectionDestination } from '../lib/sectionScroll'
import { pageScroller } from '../lib/pageScroll'

// A repeated link has no router transition, but the reader may have moved.
export function revisitSection(event: MouseEvent<HTMLAnchorElement>) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.currentTarget.href !== location.href
  )
    return
  event.preventDefault()
  scrollToSection({ y: 0, section: location.hash.slice(1) })
}

function replaceHash(target: string) {
  if (window.location.hash === target) return
  history.replaceState(
    history.state,
    '',
    window.location.pathname + window.location.search + target,
  )
  // replaceState doesn't emit hashchange; broadcast so useHash stays in sync.
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/**
 * Clears the #section hash when the viewport reaches the very top of the
 * page (restoring Home as the highlighted nav item). This is the sole
 * scroll-driven hash update — the hash otherwise changes only through
 * explicit navigation (sidebar/pill/heading clicks, back-to-top).
 */
export function useClearHashAtTop() {
  useEffect(() => {
    let ticking = false
    const update = () => {
      ticking = false
      if (
        document.documentElement.hasAttribute('data-initial-reading') ||
        document.documentElement.hasAttribute('data-initial-hash')
      )
        return
      if (sectionDestination() || pageScroller().scrollTop > 0 || window.location.hash === '')
        return
      replaceHash('')
    }
    const onScroll = () => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(update)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    return () => {
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [])
}

/**
 * Honors a #section deep link on mount: the app renders after the async
 * i18n boot, so the browser's native anchor jump has already given up by
 * the time the sections exist.
 */
export function useDeepLinkScroll() {
  useLayoutEffect(() => {
    if (!window.location.hash) return
    // The parser-time script owns initial fragment loads, including its font
    // wait. Hydration must not jump again after that document is revealed.
    if (document.documentElement.dataset.initialHashTarget === location.hash) return
    // '#home' means the top of the page — a fresh load is already there,
    // so scrolling to the section's offset would only shift the view down.
    if (window.location.hash !== '#home') {
      const target = document.getElementById(window.location.hash.slice(1))
      target?.scrollIntoView({ behavior: 'instant' })
    }
    document.documentElement.removeAttribute('data-initial-hash')
  }, [])
}

/** Returns a callback that scrolls to the top and clears any #section hash. */
export function useBackToTop() {
  return useCallback(() => {
    scrollToSection({ y: 0 })
    replaceHash('')
  }, [])
}
