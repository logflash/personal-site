import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type MouseEvent } from 'react'
import { useRouter } from '@tanstack/react-router'
import { beginFontMorph, prepareFontMorph } from '../lib/fontMorph'
import { afterMorph } from '../lib/afterMorph'
import { localeFromPath } from '../lib/localePath'
import { morphRoutes } from '../data/site'
import {
  destinationMorphKey,
  morphSourceKey,
  rememberMorphCause,
  type FontMorphCause,
} from '../lib/fontMorphCause'

declare module '@tanstack/react-router' {
  interface HistoryState {
    morphCause?: FontMorphCause
  }
}

type KeyResolver = () => string | undefined

function activeDestinationKey() {
  return document.querySelector<HTMLElement>('[data-transition-heading] [data-font-morph]')?.dataset
    .fontMorph
}

// Browser traversal bypasses the click handlers. Capture the old route before
// React replaces it, leaving scroll restoration and endpoint timing to their owners.
export function useHistoryFontMorph() {
  const router = useRouter()
  useLayoutEffect(() => {
    return router.history.subscribe(({ location, action }) => {
      if (action.type === 'PUSH' || action.type === 'REPLACE') return
      const from = router.state.resolvedLocation?.pathname
      const to = location.pathname
      const locale = localeFromPath(to)
      if (!locale || !from || from === to || localeFromPath(from) !== locale) return
      for (const { from: parent, to: child, transition: key } of morphRoutes) {
        const source = parent.replace('$locale', locale)
        const target = child.replace('$locale', locale)
        if (from === target && to === source) {
          const active = activeDestinationKey()
          if (active) beginFontMorph(active)
          return
        }
        if (from !== source || to !== target) continue
        const cause = location.state.morphCause
        if (cause) rememberMorphCause(key, cause)
        beginFontMorph(destinationMorphKey(key))
        return
      }
    })
  }, [router])
}

function useResolvedFontMorphNavigation(resolveKey: KeyResolver, remember?: () => void) {
  const onClick = useCallback(
    (event: MouseEvent<HTMLElement & { target?: string }>) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.currentTarget.target === '_blank'
      ) {
        return
      }
      const key = resolveKey()
      if (key) {
        remember?.()
        beginFontMorph(key)
      }
    },
    [resolveKey, remember],
  )
  const prepare = useCallback(() => {
    const key = resolveKey()
    if (key) void prepareFontMorph(key).catch(() => undefined)
  }, [resolveKey])

  useEffect(() => {
    let cancel: () => void
    const whenIdle = () => {
      if (document.documentElement.hasAttribute('data-font-morph-active')) {
        cancel = afterMorph(schedule)
      } else {
        prepare()
      }
    }
    function schedule() {
      if ('requestIdleCallback' in window) {
        const id = window.requestIdleCallback(whenIdle, { timeout: 1_500 })
        cancel = () => window.cancelIdleCallback(id)
      } else {
        const id = globalThis.setTimeout(whenIdle, 250)
        cancel = () => globalThis.clearTimeout(id)
      }
    }
    schedule()
    return () => {
      cancel()
    }
  }, [prepare])

  return useMemo(
    () => ({ onClick, onPointerDown: prepare, onPointerEnter: prepare }),
    [onClick, prepare],
  )
}

export function useFontMorphNavigation(key: string, cause?: FontMorphCause) {
  const resolveKey = useCallback(() => (cause ? morphSourceKey(key, cause) : key), [key, cause])
  const remember = useCallback(() => {
    if (cause) rememberMorphCause(key, cause)
  }, [key, cause])
  const handlers = useResolvedFontMorphNavigation(resolveKey, remember)
  // Each visit remembers its own link, even during recording or with storage blocked.
  return { ...handlers, ...(cause && { state: { morphCause: cause } }) }
}

export function useDestinationMorphKey(key: string) {
  const [resolved, setResolved] = useState(() => morphSourceKey(key, 'sidebar'))
  useLayoutEffect(() => {
    const root = document.documentElement
    const active = root.dataset.fontMorphActive
    setResolved(
      active === key || active === `${key}::sidebar` || active === `${key}::topbar`
        ? active
        : destinationMorphKey(key),
    )
    const update = () => {
      if (!root.hasAttribute('data-font-morph-active')) setResolved(destinationMorphKey(key))
    }
    const observer = new MutationObserver(update)
    observer.observe(root, { attributes: true, attributeFilter: ['data-font-morph-active'] })
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [key])
  return resolved
}

/** Resolve the transition from content-authored destination markup at the
 * moment of interaction, keeping route chrome independent of page names. */
export function useActiveFontMorphNavigation() {
  return useResolvedFontMorphNavigation(activeDestinationKey)
}
