import contributionSummary from '../content/ui/contributionSummary'
import type { SourceText, LocalizedText } from './displayText'
import { dailyHash, contributionSummaryHash } from '../generated/translationHashes'
import { pageTranslation, type PageCatalog } from '../loadTranslations'
import { Fragment, createContext, useCallback, useContext, useMemo, type ReactElement } from 'react'
import { translationHash } from './translationHash'

interface TranslationContextValue {
  locale: string
  translations: PageCatalog
}

const TranslationContext = createContext<TranslationContextValue | null>(null)

export function TranslationProvider({
  locale,
  translations,
  children,
}: TranslationContextValue & { children: ReactElement | ReactElement[] }) {
  const value = useMemo(() => ({ locale, translations }), [locale, translations])
  return <TranslationContext.Provider value={value}>{children}</TranslationContext.Provider>
}

export function useTranslationContext() {
  const value = useContext(TranslationContext)
  if (!value) throw new Error('Translation hooks must be used inside TranslationProvider')
  return value
}

export function formatNumber(
  locale: string,
  value: number,
  digits: number,
  style: 'decimal' | 'percent' = 'decimal',
) {
  return value.toLocaleString(locale, {
    style,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }) as LocalizedText
}

export function useLocale() {
  return useTranslationContext().locale
}

/** Resolve the site's extracted string messages from the server-loaded catalog. */
export function useTranslate() {
  const { translations } = useTranslationContext()
  return useCallback(
    (source: SourceText) => {
      const translated = pageTranslation(translations, translationHash(source))
      return (
        typeof translated === 'string'
          ? translated
          : typeof source === 'string'
            ? source
            : source.text
      ) as LocalizedText
    },
    [translations],
  )
}

interface TranslationNode {
  t?: string
  c?: TranslationTree
  k?: string
  v?: string
}

type TranslationTree = string | TranslationNode | TranslationTree[]

function renderTree(
  tree: TranslationTree,
  variables: Record<string, LocalizedText>,
  key = 'root',
): ReactElement | ReactElement[] | LocalizedText | number | null {
  if (typeof tree === 'string') return tree as LocalizedText
  if (Array.isArray(tree)) {
    return tree.map((child, index) => (
      <Fragment key={`${key}-${index}`}>{renderTree(child, variables, `${key}-${index}`)}</Fragment>
    ))
  }
  if (tree.k) return variables[tree.k] ?? null

  // GTJSON is authored by the project's translation pipeline. Keep the
  // renderer deliberately narrow: the only structured message currently
  // contains spans, and an unexpected tag falls back to display:contents.
  const children = tree.c ? renderTree(tree.c, variables, `${key}-c`) : null
  if (tree.t === 'span') return <span>{children}</span>
  return <span style={{ display: 'contents' }}>{children}</span>
}

/** Render a pre-extracted GT JSX message without shipping GT's full client runtime. */
export function ContributionSummary({ total }: { total: number }) {
  const hash = contributionSummaryHash
  const { translations, locale } = useTranslationContext()
  const translated = pageTranslation(translations, hash)
  const content = renderTree(
    typeof translated === 'object' ? (translated as TranslationTree) : contributionSummary,
    { _gt_value_2: formatNumber(locale, total, 0) },
  )

  return (
    <span data-_gt-hash={hash} style={{ display: 'contents' }}>
      {content}
    </span>
  )
}

/** The key gives each day a distinct rrweb text node and variable map. */
export function DailyContribution({
  variables,
  content,
}: {
  variables: { count: number; date: number }
  content: LocalizedText
}) {
  return (
    <span
      key={variables.date}
      data-_gt-hash={dailyHash}
      data-_gt-icu={JSON.stringify(variables)}
      style={{ display: 'contents' }}
    >
      {content}
    </span>
  )
}
