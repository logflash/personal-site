import { useRouter } from '@tanstack/react-router'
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

/**
 * Clears the #section hash when the viewport reaches the very top of the
 * page (restoring Home as the highlighted nav item). This is the sole
 * scroll-driven hash update — the hash otherwise changes only through
 * explicit navigation (sidebar/pill/heading clicks, back-to-top).
 */
export function useClearHashAtTop() {
  const router = useRouter()
  const backToTop = useBackToTop()
  useEffect(() => {
    let frame = 0
    // A restored top position isn't a scroll up. Only arm the auto-clear
    // after this entry has actually been viewed below the top.
    let belowTop = pageScroller().scrollTop > 0
    const reset = () => {
      cancelAnimationFrame(frame)
      frame = 0
      belowTop = false
    }
    const before = router.subscribe('onBeforeNavigate', reset)
    const positioned = () => {
      belowTop = pageScroller().scrollTop > 0
    }
    const onScroll = (event: Event) => {
      const scroller = pageScroller()
      if (event.target !== (scroller === document.scrollingElement ? document : scroller)) return
      if (
        document.documentElement.hasAttribute('data-initial-reading') ||
        document.documentElement.hasAttribute('data-initial-hash')
      )
        return
      if (sectionDestination() || router.state.status === 'pending') return
      if (scroller.scrollTop > 0) {
        belowTop = true
        return
      }
      // Closing a disclosure can eliminate the scroll range. The browser
      // clamps the offset to zero without a navigation gesture.
      if (scroller.scrollHeight <= scroller.clientHeight) {
        belowTop = false
        return
      }
      if (!belowTop || frame || !location.hash) return
      // A Back, Forward or another link can win before the next paint.
      // Never remove a fragment belonging to a different history entry.
      const entry = history.state?.__TSR_key
      frame = requestAnimationFrame(() => {
        frame = 0
        if (history.state?.__TSR_key !== entry || !location.hash || sectionDestination()) return
        if (
          scroller === pageScroller() &&
          scroller.scrollTop <= 0 &&
          scroller.scrollHeight > scroller.clientHeight
        )
          backToTop()
      })
    }
    window.addEventListener('site:scroll-positioned', positioned)
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    return () => {
      before()
      reset()
      window.removeEventListener('site:scroll-positioned', positioned)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [backToTop, router])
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

/** Only leaving a fragment creates a new history entry. Page memory owns
 * the scroll on navigation, including interruptions and Back/Forward. */
export function useBackToTop() {
  const router = useRouter()
  return useCallback(() => {
    if (!location.hash) {
      scrollToSection({ y: 0 })
      return
    }
    void router.navigate({
      to: '.',
      state: true,
      search: true,
      hash: '',
      resetScroll: false,
      hashScrollIntoView: false,
    })
  }, [router])
}
