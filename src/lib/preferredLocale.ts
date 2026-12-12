import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from './localePath'

function localeFromCookie(cookie: string) {
  const value = cookie
    .split(';')
    .map((part) => part.trim().split('='))
    .find(([name]) => name === 'generaltranslation.locale')?.[1]
  return value && SUPPORTED_LOCALES.includes(value) ? value : DEFAULT_LOCALE
}

/** Use the explicit saved choice; a new visitor starts in English. */
export const preferredLocale = createIsomorphicFn()
  .server(() => localeFromCookie(getRequest().headers.get('cookie') ?? ''))
  .client(() => {
    try {
      return localeFromCookie(document.cookie)
    } catch {
      return DEFAULT_LOCALE
    }
  })
