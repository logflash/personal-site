import { useLayoutEffect } from 'react'
import { createPageHooks } from '../../repos/navmemo/src/react'
import { connectTanStack } from '../../repos/navmemo/src/tanstack'
import { useHydrated, useLocation, useRouter } from '@tanstack/react-router'
import type { ProjectTopic } from '../components/ProjectExplorer'
import { localeFromPath, pathnameForLocale } from '../lib/localePath'

import { scrollToSection, sectionDestination, stopSectionScroll } from '../lib/sectionScroll'
import { readingAssetsReady } from '../lib/readingAssets'
import { fitPublicationAuthors } from '../lib/publicationAuthors'
import {
  memory,
  viewport,
  capturePosition,
  initialSnapshot,
  READING_LAYOUT_READY_EVENT,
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

export const { useRememberedState, useRememberedDisclosure } = createPageHooks(memory)

function move(position: ReadingPosition, behavior: 'smooth' | 'instant') {
  const graph = document.querySelector<HTMLElement>('.cg-scroller')
  if (graph && position.graphX !== undefined) graph.scrollLeft = position.graphX
  scrollToSection(position, behavior)
}

export function usePageMemory() {
  const router = useRouter()
  // Navmemo asks both questions during onBeforeNavigate, while the
  // resolved location still describes the page we're leaving.
  const sameTopic = () =>
    router.state.resolvedLocation?.search.topic === router.latestLocation.search.topic
  useLayoutEffect(
    () =>
      connectTanStack(router, memory, {
        viewport,
        capture: capturePosition,
        move,
        motion: { destination: sectionDestination, stop: stopSectionScroll },
        equivalent(from, to) {
          const locale = localeFromPath(to)
          return !!locale && pathnameForLocale(from, locale) === to
        },
        // A filter change starts at the top instantly, even when it clears a fragment.
        preserveSearch: sameTopic,
        restoreFrom: (state) => state.restoreFrom,
        animateHash: (hash) => hash !== 'main-content' && sameTopic(),
        topHash: 'home',
        onHashChange: () => window.dispatchEvent(new HashChangeEvent('hashchange')),
        transient: () =>
          Boolean(document.documentElement.style.getPropertyValue('--gt-capture-scale')),
        suspended: () => Boolean(document.querySelector('.replay-overlay')),
        initial: initialSnapshot,
        initialHash: () => document.documentElement.dataset.initialHashTarget?.slice(1),
        clearInitialHash: () => {
          delete document.documentElement.dataset.initialHashTarget
        },
        hydration: {
          pending: () => document.documentElement.hasAttribute('data-initial-reading'),
          ready: () => Boolean(document.querySelector('main[data-reading-ready]')),
          async wait() {
            await readingAssetsReady()
            fitPublicationAuthors()
          },
          reveal: () => document.documentElement.removeAttribute('data-initial-reading'),
          subscribe(listener) {
            document.addEventListener(READING_LAYOUT_READY_EVENT, listener)
            return () => document.removeEventListener(READING_LAYOUT_READY_EVENT, listener)
          },
        },
      }),
    [router],
  )
}
