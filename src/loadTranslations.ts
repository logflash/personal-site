import type { Content as Translation } from '@generaltranslation/format'

import { contributionSummaryHash, translationHashes } from './generated/translationHashes'
import { DEFAULT_LOCALE } from './lib/localePath'

const translationLoaders = import.meta.glob('./_gt/*.json', { import: 'default' })

/** Load just the requested locale from the checked-in GT catalogs. */
export default async function loadTranslations(locale: string) {
  const loader = translationLoaders[`./_gt/${locale}.json`]
  if (!loader) {
    console.warn(`No translations found for ${locale}`)
    return {}
  }

  try {
    return (await loader()) as Record<string, Translation>
  } catch (error) {
    console.warn(`No translations found for ${locale}`, error)
    // Propagate import failures instead of caching an empty locale.
    throw error
  }
}

// The server and client share the generated index. Hydrate just the values,
// without repeating every hash. The English sources are already in the app.
// Full dictionaries (including ICU trees) are still used by SSR formatting
// and recording/replay, which look up messages by their original GT hashes.
const pageHashes = [...Object.values(translationHashes), contributionSummaryHash]
const position = new Map(pageHashes.map((hash, index) => [hash, index]))
export type PageCatalog = Translation[] | Record<string, Translation>

export async function loadPageTranslations(locale: string): Promise<PageCatalog> {
  if (locale === DEFAULT_LOCALE) return []
  const catalog = await loadTranslations(locale)
  // A hot update can replace the index while a route still holds its old data.
  // Keep keys in development so inserting a message never shifts other translations.
  if (import.meta.env.DEV) return catalog
  return pageHashes.map((hash) => catalog[hash])
}

export function pageTranslation(catalog: PageCatalog, hash: string) {
  if (!Array.isArray(catalog)) return catalog[hash]
  if (!catalog.length) return undefined
  const index = position.get(hash)
  return index === undefined ? undefined : catalog[index]
}
