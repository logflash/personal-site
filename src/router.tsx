import { createRouter } from '@tanstack/react-router'
import { createIsomorphicFn, getGlobalStartContext } from '@tanstack/react-start'
import { historyLocale, localeFromPath, pathnameForLocale } from './lib/localePath'
import { CSP_NONCE_META_SELECTOR } from './lib/security'
import { routeTree } from './routeTree.gen'

const getCspNonce = createIsomorphicFn()
  .server(() => (getGlobalStartContext() as { cspNonce?: string } | undefined)?.cspNonce)
  .client(() => document.querySelector<HTMLMetaElement>(CSP_NONCE_META_SELECTOR)?.content)

// Normalize traversals before the router reads them, without emitting a
// second REPLACE navigation or changing the destination's key and state.
function localizeHistory() {
  const locale = historyLocale()
  const previous = localeFromPath(location.pathname)
  if (!previous || !locale || locale === previous) return
  const path = pathnameForLocale(location.pathname, locale)
  History.prototype.replaceState.call(
    history,
    history.state,
    '',
    path + location.search + location.hash,
  )
}

export function getRouter() {
  if (typeof window !== 'undefined') window.addEventListener('popstate', localizeHistory, true)
  return createRouter({
    routeTree,
    ssr: { nonce: getCspNonce() },
    defaultPreload: 'intent',
  })
}
