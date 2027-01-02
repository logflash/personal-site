import type { SourceText, LocalizedText } from './displayText'
import ui from '../content/ui/labels'
import { pageTranslation, type PageCatalog as Catalog } from '../loadTranslations'
import { translationHash } from './translationHash'
import { profile, SITE_URL } from '../data/site'
import discovery from '../generated/discovery.json'
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from './localePath'

export { SITE_URL }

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

type Page = keyof typeof ui.seoTitles

type HeadContext = {
  params: { locale: string }
  matches: Parameters<typeof rootCatalog>[0]
}

export function pageHead(page: Page) {
  return ({ params, matches }: HeadContext) => localeHead(params.locale, rootCatalog(matches), page)
}

const collections = new Set<Page>(['projects', 'publications', 'projects/slideshows'])

function metadata(locale: string, catalog: Catalog, page?: Page) {
  const suffix = page ? `/${page}` : ''
  return {
    kind: !page || page === 'resume' ? 'profile' : collections.has(page) ? 'website' : 'article',
    title: page ? localized(catalog, ui.seoTitles[page]) : profile.name,
    description: localized(catalog, page ? ui.seoDescriptions[page] : ui.metadata.description),
    url: `${SITE_URL}/${locale}${suffix}`,
    suffix,
  } as const
}

const OG_LOCALES: Record<string, string> = {
  en: 'en_US',
  es: 'es_ES',
  ja: 'ja_JP',
}

function personStructuredData(locale: string, catalog: Catalog) {
  const url = `${SITE_URL}/${locale}`
  const image = `${SITE_URL}${profile.avatar}`

  return {
    '@type': 'Person',
    '@id': `${SITE_URL}/#ian`,
    name: profile.name,
    url,
    image,
    jobTitle: localized(catalog, ui.metadata.jobTitle),
    affiliation: { '@type': 'Organization', name: 'MIT' },
    sameAs: discovery.profiles,
  }
}

export function pageStructuredData(locale: string, catalog: Catalog, pathname: string) {
  const key = pathname.split('/').slice(2).join('/').replace(/\/$/, '')
  if (key && !Object.hasOwn(ui.seoTitles, key)) return
  const page = key ? (key as Page) : undefined
  const { title, description, url, kind } = metadata(locale, catalog, page)
  const author = personStructuredData(locale, catalog)
  const software = discovery.software.find((item) => item.page === page)
  const about = software && {
    '@type': 'SoftwareSourceCode',
    '@id': software.codeRepository,
    name: software.name,
    codeRepository: software.codeRepository,
    programmingLanguage: software.programmingLanguage,
    contributor: { '@id': author['@id'] },
  }
  const types = { profile: 'ProfilePage', website: 'CollectionPage', article: 'WebPage' }
  const trail: { name: string; item: string }[] = [{ name: profile.name, item: author.url }]
  const parent = page?.startsWith('projects/')
    ? 'projects'
    : page === 'resume/general-translation'
      ? 'resume'
      : undefined
  if (parent) {
    trail.push({ name: localized(catalog, ui.navigation[parent]), item: author.url + '/' + parent })
  }
  trail.push({ name: title, item: url })
  return {
    '@context': 'https://schema.org',
    '@type': types[kind],
    name: title,
    description,
    url,
    inLanguage: locale,
    breadcrumb: page && {
      '@type': 'BreadcrumbList',
      itemListElement: trail.map((entry, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        ...entry,
      })),
    },
    ...(kind === 'profile' && { mainEntity: author }),
    ...(kind === 'website' && { author }),
    ...(page === 'publications' && {
      hasPart: discovery.papers.map((paper) => ({
        '@type': 'ScholarlyArticle',
        '@id': 'https://doi.org/' + paper.doi,
        headline: paper.title,
        datePublished: String(paper.year),
        identifier: paper.doi,
        url: paper.url,
        inLanguage: 'en',
        author: paper.authors.map((name) =>
          name === profile.name
            ? { '@id': author['@id'], name, '@type': 'Person' }
            : { '@type': 'Person', name },
        ),
      })),
    }),
    ...(kind === 'website' && about && { about }),
    ...(kind === 'article' && {
      mainEntity: {
        '@type': 'Article',
        headline: title,
        about,
        description,
        author,
        inLanguage: locale,
        mainEntityOfPage: url,
      },
    }),
  }
}

/** Route head() payload for a locale page: meta, canonical, and hreflang. */
export function localeHead(locale: string, catalog: Catalog = [], page?: Page) {
  const { title, description, url, suffix, kind } = metadata(locale, catalog, page)
  const image = `${SITE_URL}${profile.avatar}`

  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:type', content: kind },
      { property: 'og:site_name', content: profile.name },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: url },
      { property: 'og:image', content: image },
      { property: 'og:image:alt', content: profile.name },
      { property: 'og:locale', content: OG_LOCALES[locale] ?? OG_LOCALES[DEFAULT_LOCALE] },
      { name: 'twitter:card', content: 'summary' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
      { name: 'twitter:image', content: image },
      { name: 'twitter:image:alt', content: profile.name },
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
