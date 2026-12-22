import { dailyHash } from '../generated/translationHashes'
import { createServerFn } from '@tanstack/react-start'
import { getCookie, getRequest, setCookie } from '@tanstack/react-start/server'
import { decodeContributionSession, encodeContributionSession } from './contributionSession'
import { CONTRIBUTION_SESSION_COOKIE } from './contributions'
import { decodeGitHubStatsSession, encodeGitHubStatsSession } from './githubStatsSession'
import {
  decodeProjectStarSession,
  decodeProjectStarSnapshot,
  encodeProjectStarSession,
} from './projectStarSession'
import { PROJECT_STARS_SESSION_COOKIE } from './projectStars'
import loadTranslations from '../loadTranslations'
import { calendarFormatter } from './contributionLabels'
import { SUPPORTED_LOCALES } from './localePath'

const SESSION_COOKIE = 'github-stats-v1'

/** Keep both sets of public GitHub data in the initial SSR response. */
export const fetchGitHubStats = createServerFn({ method: 'GET' }).handler(async () => {
  const request = getRequest()
  const { readSharedContributions, readSharedProjectStars } =
    await import('./sharedGitHubStats.server')
  const savedCookie = getCookie(SESSION_COOKIE)
  const saved = decodeGitHubStatsSession(savedCookie)
  const contributionFallback =
    saved.contributions ?? decodeContributionSession(getCookie(CONTRIBUTION_SESSION_COOKIE))
  const starFallback =
    saved.projectStars ?? decodeProjectStarSession(getCookie(PROJECT_STARS_SESSION_COOKIE))
  const [contributionCookie, starSnapshot] = await Promise.all([
    readSharedContributions(
      contributionFallback ? encodeContributionSession(contributionFallback) : null,
    ),
    readSharedProjectStars(starFallback ? JSON.stringify(starFallback) : null),
  ])
  const projectStars = decodeProjectStarSnapshot(starSnapshot) ?? {}
  const encoded = encodeGitHubStatsSession(
    contributionCookie,
    encodeProjectStarSession(projectStars),
  )
  if (encoded && encoded !== savedCookie) {
    setCookie(SESSION_COOKIE, encoded, {
      httpOnly: true,
      sameSite: 'lax',
      secure: new URL(request.url).protocol === 'https:',
      path: '/',
    })
  }

  return {
    contributions: decodeContributionSession(contributionCookie ?? undefined),
    projectStars,
  }
})

/** Reuse SSR's localized calendar labels during hydration instead of formatting
 * every date a second time on the browser's main thread. */
export const fetchHomeGitHubStats = createServerFn({ method: 'GET' })
  .validator((locale: string) => {
    if (!SUPPORTED_LOCALES.includes(locale)) throw new Error('Unsupported locale')
    return locale
  })
  .handler(async ({ data: locale }) => {
    const [stats, translations] = await Promise.all([fetchGitHubStats(), loadTranslations(locale)])
    const format = calendarFormatter(translations[dailyHash], locale)
    const dailySummaries = Object.fromEntries(
      (stats.contributions?.contributions ?? []).map((day) => [
        day.date,
        format({ count: day.count, date: Date.parse(day.date) }),
      ]),
    )
    return { ...stats, dailySummaries }
  })
