import type { SourceText, LocalizedText } from './displayText'
import ui from '../content/ui/labels'
import { pageTranslation, type PageCatalog as Catalog } from '../loadTranslations'
import { translationHash } from './translationHash'
import { profile } from '../data/site'
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from './localePath'

export const SITE_URL = 'https://ianhenriques.com'

// TanStack types each child head's matches with the child loader's data.
export function rootCatalog(matches: readonly { loaderData?: unknown }[]): Catalog {
  const root = matches[0]?.loaderData
  if (root && typeof root === 'object' && 'translations' in root)
    return root.translations as Catalog
  return []
}

function localized(catalog: Catalog, source: SourceText) {
  const value = pageTranslation(catalog, translationHash(source))
  return (
    typeof value === 'string' ? value : typeof source === 'string' ? source : source.text
  ) as LocalizedText
}

export function pageTitle(catalog: Catalog, page: 'resume' | 'projects' | 'publications') {
  return (localized(catalog, ui.navigation[page]) + ' — ' + profile.name) as LocalizedText
}

const OG_LOCALES: Record<string, string> = {
  en: 'en_US',
  es: 'es_ES',
  ja: 'ja_JP',
}

export function personStructuredData(locale: string, catalog: Catalog) {
  const url = `${SITE_URL}/${locale}`
  const image = `${SITE_URL}${profile.avatar}`

  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.name,
    url,
    image,
    jobTitle: localized(catalog, ui.metadata.jobTitle),
    affiliation: { '@type': 'Organization', name: 'MIT' },
    sameAs: [
      'https://github.com/logflash',
      'https://www.linkedin.com/in/ian-henriques/',
      'https://x.com/logflash_',
      'https://scholar.google.com/citations?user=PfM704AAAAAJ',
    ],
  }
}

/** Route head() payload for a locale page: meta, canonical, and hreflang. */
export function localeHead(
  locale: string,
  catalog: Catalog = [],
  page?: 'publications' | 'projects',
) {
  const description = localized(catalog, ui.metadata.description)
  const suffix = page ? `/${page}` : ''
  const title = page ? pageTitle(catalog, page) : profile.name
  const url = `${SITE_URL}/${locale}${suffix}`
  const image = `${SITE_URL}${profile.avatar}`

  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:type', content: 'profile' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: url },
      { property: 'og:image', content: image },
      { property: 'og:locale', content: OG_LOCALES[locale] ?? OG_LOCALES[DEFAULT_LOCALE] },
      { name: 'twitter:card', content: 'summary' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
      { name: 'twitter:image', content: image },
    ],
    links: [
      { rel: 'canonical', href: url },
      ...SUPPORTED_LOCALES.map((l) => ({
        rel: 'alternate',
        hrefLang: l,
        href: `${SITE_URL}/${l}${suffix}`,
      })),
      { rel: 'alternate', hrefLang: 'x-default', href: `${SITE_URL}/${DEFAULT_LOCALE}${suffix}` },
    ],
  }
}
