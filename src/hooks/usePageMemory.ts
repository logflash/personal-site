import { useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useRouter } from '@tanstack/react-router'
import { localeFromPath, pathnameForLocale } from '../lib/localePath'
import { syncScrollControls } from '../lib/pageScroll'
import { readingAssetsReady } from '../lib/readingAssets'
import { fitPublicationAuthors } from '../lib/publicationAuthors'
import {
  captureSnapshot,
  initialSnapshot,
  pageMemory,
  persistPageMemory,
  readValue,
  rememberValue,
  restoreValues,
  RESTORE_VALUES_EVENT,
  READING_LAYOUT_READY_EVENT,
  type ReadingSnapshot,
} from '../lib/pageMemory'

/** Restore after hydration, so the server and client's first render agree. */
export function useRememberedState<T extends string | boolean>(key: string, initial: T) {
  const [value, setValue] = useState(initial)
  const current = useRef(value)
  current.current = value
  useLayoutEffect(() => {
    const restore = () => {
      const saved = readValue(key)
      const next = typeof saved === typeof initial ? (saved as T) : initial
      current.current = next
      setValue(next)
    }
    restore()
    document.addEventListener(RESTORE_VALUES_EVENT, restore)
    return () => document.removeEventListener(RESTORE_VALUES_EVENT, restore)
  }, [key, initial])
  const remember: Dispatch<SetStateAction<T>> = (next) => {
    const resolved = typeof next === 'function' ? next(current.current) : next
    current.current = resolved
    rememberValue(key, resolved)
    setValue(resolved)
  }
  return [value, remember] as const
}

export function useRememberedDisclosure(key: string) {
  const ref = useRef<HTMLDetailsElement>(null)
  useLayoutEffect(() => {
    if (!ref.current) return
    const element = ref.current
    const restore = () => {
      const saved = readValue(key)
      element.open =
        saved === true ||
        (saved === undefined && Boolean(element.id && location.hash === `#${element.id}`))
    }
    restore()
    document.addEventListener(RESTORE_VALUES_EVENT, restore)
    return () => {
      document.removeEventListener(RESTORE_VALUES_EVENT, restore)
    }
  }, [key])
  return ref
}

/** One owner of restoration; UI state is restored by child layout effects first. */
export function usePageMemory() {
  const router = useRouter()
  useLayoutEffect(() => {
    const memory = pageMemory()
    let currentPath = location.pathname
    let currentEntry = router.state.location.state.__TSR_key ?? currentPath
    let frame = 0
    let restoring = false
    let disposed = false
    let generation = 0
    let pending = initialSnapshot()
    let sameEntry = false
    const previousRestoration = history.scrollRestoration
    history.scrollRestoration = 'manual'

    const save = () => {
      if (restoring || document.querySelector('.replay-overlay')) return
      // The recorder uses a scaled, separately scrolling content frame.
      // Do not replace a normal reading position with its temporary geometry.
      if (document.documentElement.style.getPropertyValue('--gt-capture-scale')) return
      const snapshot = captureSnapshot()
      memory.entries[currentEntry] = snapshot
      persistPageMemory()
      return snapshot
    }

    const restore = (snapshot: ReadingSnapshot | undefined, hash: string) => {
      // Initial fragments are positioned from SSR, before its first visible
      // frame. Do not repeat that work when hydration or onRendered runs.
      if (!snapshot && document.documentElement.dataset.initialHashTarget === `#${hash}`) {
        restoring = false
        return
      }
      const position = snapshot?.position
      const run = ++generation
      restoring = true
      const apply = () => {
        if (disposed || run !== generation) return
        const graph = document.querySelector<HTMLElement>('.cg-scroller')
        if (graph && position?.graphX !== undefined) graph.scrollLeft = position.graphX
        let y = position?.y ?? 0
        if (position?.atBottom) {
          y = document.documentElement.scrollHeight - window.innerHeight
        } else if (position?.anchor && position.offset !== undefined && position.y > 0) {
          const anchor = [
            ...document.querySelectorAll<HTMLElement>('main [data-reading-anchor]'),
          ].find((element) => element.dataset.readingAnchor === position.anchor)
          if (anchor?.getClientRects().length) {
            y = window.scrollY + anchor.getBoundingClientRect().top - position.offset
          }
        }
        if (!position && hash) {
          let target: HTMLElement | null = null
          try {
            target = document.getElementById(decodeURIComponent(hash))
          } catch {
            /* Invalid hash. */
          }
          if (hash !== 'home' && target) target.scrollIntoView({ behavior: 'instant' })
          else if (hash === 'home') window.scrollTo({ top: 0, behavior: 'instant' })
        } else {
          window.scrollTo({ top: y, behavior: 'instant' })
        }
        // Scroll and reveal in the same frame: the translated top/closed-card
        // layout must never be painted before the saved reading position.
        syncScrollControls()
        document.documentElement.removeAttribute('data-initial-reading')
        restoring = false
      }
      cancelAnimationFrame(frame)
      // Reposition in the route commit, before the first translated paint.
      // Re-measure after nested layout effects update filters and skill cards.
      if (position && !document.documentElement.hasAttribute('data-initial-reading')) {
        apply()
        restoring = true
      }
      // Cross-document history also waits for hydration, fonts and images.
      frame = requestAnimationFrame(() => {
        if (disposed || run !== generation) return
        if (document.documentElement.hasAttribute('data-initial-reading')) {
          if (!document.querySelector('main[data-reading-ready]')) return
          // Flush layout before reading fonts.ready, including newly open cards.
          document.documentElement.getBoundingClientRect()
          void readingAssetsReady().then(() => {
            if (!disposed && run === generation) {
              fitPublicationAuthors()
              frame = requestAnimationFrame(apply)
            }
          })
        } else apply()
      })
    }

    const before = router.subscribe(
      'onBeforeNavigate',
      ({ fromLocation, toLocation, pathChanged, hashChanged }) => {
        const outgoing = save()
        ++generation
        cancelAnimationFrame(frame)
        delete document.documentElement.dataset.initialHashTarget
        const saved = memory.entries[toLocation.state.__TSR_key ?? '']
        // Filter changes and clearing a hash update the current view in place.
        // Restoring a scroll position here would interrupt the user's scroll.
        sameEntry =
          !pathChanged &&
          (hashChanged
            ? !toLocation.hash && toLocation.state.__TSR_key === currentEntry
            : fromLocation?.searchStr !== toLocation.searchStr && !saved)
        const locale = localeFromPath(toLocation.pathname)
        const switching =
          pathChanged && locale && pathnameForLocale(currentPath, locale) === toLocation.pathname
        pending = switching ? (outgoing ?? captureSnapshot()) : saved
        // Explicit hash links preserve the current page's disclosures.
        // A newly pushed page starts fresh; history entries restore their own state.
        if (!sameEntry && (pathChanged || pending)) restoreValues(pending, !pathChanged)
        restoring = true
      },
    )
    const rendered = router.subscribe('onRendered', ({ toLocation, hashChanged }) => {
      currentPath = toLocation.pathname
      currentEntry = toLocation.state.__TSR_key ?? currentPath
      // Router links use pushState, which does not emit hashchange. Keep the
      // existing section highlight and hash-driven disclosures synchronized.
      if (hashChanged) window.dispatchEvent(new HashChangeEvent('hashchange'))
      if (sameEntry) {
        restoring = false
        return
      }
      restore(pending, toLocation.hash)
    })
    const onScroll = () => {
      if (!restoring) save()
    }
    const onHidden = () => {
      if (document.visibilityState === 'hidden') save()
    }
    const onLayoutReady = () => {
      if (document.documentElement.hasAttribute('data-initial-reading'))
        restore(pending, location.hash.slice(1))
    }
    document.addEventListener('scrollend', onScroll, true)
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', onHidden)
    document.addEventListener(READING_LAYOUT_READY_EVENT, onLayoutReady)
    // Capture before native links or the router change the active history entry.
    document.addEventListener('click', save, true)
    persistPageMemory()
    restore(pending, location.hash.slice(1))
    return () => {
      save()
      disposed = true
      cancelAnimationFrame(frame)
      before()
      rendered()
      document.removeEventListener('scrollend', onScroll, true)
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', onHidden)
      document.removeEventListener(READING_LAYOUT_READY_EVENT, onLayoutReady)
      document.removeEventListener('click', save, true)
      history.scrollRestoration = previousRestoration
    }
  }, [router])
}
