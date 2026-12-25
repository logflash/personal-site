import { useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useHydrated, useLocation, useRouter } from '@tanstack/react-router'
import type { ProjectTopic } from '../components/ProjectExplorer'
import { localeFromPath, pathnameForLocale } from '../lib/localePath'
import {
  readingTop,
  scrollToSection,
  sectionDestination,
  stopSectionScroll,
} from '../lib/sectionScroll'
import { pageScroller, syncScrollControls } from '../lib/pageScroll'
import { readingAssetsReady } from '../lib/readingAssets'
import { fitPublicationAuthors } from '../lib/publicationAuthors'
import {
  capturePosition,
  captureSnapshot,
  storeSnapshot,
  initialSnapshot,
  pageMemory,
  persistPageMemory,
  readValue,
  rememberValue,
  restoreValues,
  RESTORE_VALUES_EVENT,
  READING_LAYOUT_READY_EVENT,
  type ReadingSnapshot,
  type ReadingPosition,
} from '../lib/pageMemory'

declare module '@tanstack/react-router' {
  interface HistoryState {
    projectOrigin?: { key?: string; topic?: ProjectTopic; hash: string }
    restoreFrom?: string
  }
}

// Keep the list URL off the detail URL. Each visit points to its own list,
// even if the same project appears several times in the history stack.
export function useProjectOrigin() {
  return useLocation({
    select: ({ state, search, hash }) => ({ key: state.__TSR_key, topic: search.topic, hash }),
  })
}

export function useProjectReturn() {
  const origin = useLocation({ select: (location) => location.state.projectOrigin })
  // A reload's history state is unavailable to the server-rendered link.
  if (!useHydrated() || !origin) return
  return {
    search: { topic: origin.topic },
    hash: origin.hash,
    state: { restoreFrom: origin.key },
  }
}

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
    let currentHash = router.state.location.hash
    let currentEntry = router.state.location.state.__TSR_key ?? currentPath
    let frame = 0
    let restoring = false
    let disposed = false
    let generation = 0
    let pending = initialSnapshot()
    let sameEntry = false
    let animate = false
    let resumeFrom: ReadingPosition | undefined
    const previousRestoration = history.scrollRestoration
    history.scrollRestoration = 'manual'

    // A recording has its own viewport and history. Never persist its offsets
    // over the positions from the reader's normal browser viewport.
    const recorded = new Map<string, ReadingSnapshot>()
    const recording = () =>
      Boolean(document.documentElement.style.getPropertyValue('--gt-capture-scale'))
    const save = () => {
      if (restoring || document.querySelector('.replay-overlay')) return
      const destination = sectionDestination()
      const snapshot = captureSnapshot(destination)
      // Manual scrolling reaches zero before the fragment is cleared. Back
      // should land at the old section, not at a second copy of the top.
      if (!destination && currentHash && snapshot.position.y <= 0)
        snapshot.position.section = currentHash
      if (recording()) {
        storeSnapshot(recorded, currentEntry, snapshot)
        return snapshot
      }
      recorded.clear()
      storeSnapshot(memory, currentEntry, snapshot)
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
        if (position) {
          // Restoring a remounted column also needs a replay anchor: a seek
          // may apply the raw scroll event before the column has its height.
          scrollToSection(position, 'instant')
        } else if (hash) {
          let target: HTMLElement | null = null
          try {
            target = document.getElementById(decodeURIComponent(hash))
          } catch {
            /* Invalid hash. */
          }
          if (hash !== 'home' && target) target.scrollIntoView({ behavior: 'instant' })
          else if (hash === 'home') pageScroller().scrollTo({ top: 0, behavior: 'instant' })
        } else {
          pageScroller().scrollTo({ top: 0, behavior: 'instant' })
        }
        // Scroll and reveal in the same frame: the translated top/closed-card
        // layout must never be painted before the saved reading position.
        if (!position) syncScrollControls()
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
        const moving = sectionDestination()
        ++generation
        cancelAnimationFrame(frame)
        delete document.documentElement.dataset.initialHashTarget
        const key = toLocation.state.__TSR_key ?? ''
        const entries = recording() ? recorded : memory
        const saved = entries.get(key)
        // Updating filters in place should not interrupt manual scrolling.
        sameEntry =
          !pathChanged && !hashChanged && fromLocation?.searchStr !== toLocation.searchStr && !saved
        if (!sameEntry) stopSectionScroll()
        const locale = localeFromPath(toLocation.pathname)
        const switching =
          pathChanged && locale && pathnameForLocale(currentPath, locale) === toLocation.pathname
        resumeFrom = switching && moving ? capturePosition() : undefined
        animate = Boolean(
          resumeFrom || (!pathChanged && hashChanged && toLocation.hash !== 'main-content'),
        )
        // Explicit returns seed a new entry. Once visited, its own snapshot
        // always wins on Back/Forward, including after a filter change.
        const source = pathChanged && toLocation.state.restoreFrom
        pending = switching
          ? (outgoing ?? captureSnapshot())
          : (saved ?? (source ? entries.get(source) : undefined))
        // Explicit hash links preserve the current page's disclosures.
        // A newly pushed page starts fresh; history entries restore their own state.
        if (!sameEntry && (pathChanged || pending)) restoreValues(pending, !pathChanged)
        restoring = true
      },
    )
    const rendered = router.subscribe('onRendered', ({ toLocation, hashChanged }) => {
      currentPath = toLocation.pathname
      currentHash = toLocation.hash
      currentEntry = toLocation.state.__TSR_key ?? currentPath
      // Router links use pushState, which does not emit hashchange. Keep the
      // existing section highlight and hash-driven disclosures synchronized.
      if (hashChanged) window.dispatchEvent(new HashChangeEvent('hashchange'))
      if (sameEntry) {
        restoring = false
        return
      }
      if (animate) {
        animate = false
        const destination = pending?.position ?? { y: 0, section: toLocation.hash }
        const graph = document.querySelector<HTMLElement>('.cg-scroller')
        if (graph && destination.graphX !== undefined) graph.scrollLeft = destination.graphX
        if (resumeFrom)
          pageScroller().scrollTo({ top: readingTop(resumeFrom), behavior: 'instant' })
        resumeFrom = undefined
        restoring = false
        scrollToSection(destination)
        return
      }
      restore(pending, toLocation.hash)
    })
    // Same-document navigation reads the live map. Serialize only when the
    // document may go away, including backgrounding on mobile.
    let flushed = false
    const flush = () => {
      if (flushed) return
      save()
      persistPageMemory()
      flushed = true
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
      else flushed = false
    }
    // A cross-origin navigation can swap processes before writes made in
    // pagehide reach the returning document. Save while the link is active.
    const onExternalLink = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (
        link instanceof HTMLAnchorElement &&
        (!link.target || link.target === '_self') &&
        !link.hasAttribute('download') &&
        link.origin !== location.origin &&
        /^https?:$/.test(link.protocol) &&
        !recording() &&
        save()
      )
        persistPageMemory()
    }
    const onLayoutReady = () => {
      if (document.documentElement.hasAttribute('data-initial-reading'))
        restore(pending, location.hash.slice(1))
    }
    window.addEventListener('pagehide', flush)
    window.addEventListener('click', onExternalLink)
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener(READING_LAYOUT_READY_EVENT, onLayoutReady)
    restore(pending, location.hash.slice(1))
    return () => {
      save()
      stopSectionScroll()
      disposed = true
      cancelAnimationFrame(frame)
      before()
      rendered()
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('click', onExternalLink)
      document.removeEventListener('visibilitychange', onVisibility)
      document.removeEventListener(READING_LAYOUT_READY_EVENT, onLayoutReady)
      history.scrollRestoration = previousRestoration
    }
  }, [router])
}
