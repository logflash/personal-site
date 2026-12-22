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
export type PageCatalog = Translation[]

export async function loadPageTranslations(locale: string): Promise<PageCatalog> {
  if (locale === DEFAULT_LOCALE) return []
  const catalog = await loadTranslations(locale)
  return pageHashes.map((hash) => catalog[hash])
}

export function pageTranslation(catalog: PageCatalog, hash: string) {
  if (!catalog.length) return undefined
  const index = position.get(hash)
  return index === undefined ? undefined : catalog[index]
}
