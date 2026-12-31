import gtConfig from '../../gt.config.json'

export const DEFAULT_LOCALE: string = gtConfig.defaultLocale
export const SUPPORTED_LOCALES: string[] = [gtConfig.defaultLocale, ...gtConfig.locales]
export { languageNames as LOCALE_NATIVE_NAMES } from '../content/ui/invariants'

/** '/es' or '/es#about' → 'es'; null when the path has no locale prefix. */
export function localeFromPath(pathname: string): string | null {
  const first = pathname.split('/')[1]
  return SUPPORTED_LOCALES.includes(first) ? first : null
}

/** Replaces only the locale prefix while preserving the locale-independent route. */
export function pathnameForLocale(pathname: string, locale: string): string {
  const currentLocale = localeFromPath(pathname)
  if (!currentLocale) return `/${locale}${pathname === '/' ? '' : pathname}`
  return `/${locale}${pathname.slice(currentLocale.length + 1)}`
}

// A traversal can interrupt a language switch after the URL changes but
// before React commits the new <html lang>. Keep the choice local to this tab.
let selectedLocale: string | undefined

export function historyLocale() {
  return selectedLocale ?? document.documentElement.lang
}

/**
 * Mirrors an explicit locale choice into GT's conventional cookie so a later
 * visit to an unprefixed path redirects to the locale the visitor picked last.
 */
export function persistLocaleCookie(locale: string) {
  selectedLocale = locale
  const secure = location.protocol === 'https:' ? '; secure' : ''
  document.cookie = `generaltranslation.locale=${locale}; path=/; max-age=31536000; samesite=lax${secure}`
}
