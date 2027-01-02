import type { InvariantText } from '../lib/displayText'
import { invariant } from '../content/ui/invariants'

// Keep citations in the publication's language, independent of site locale.
// Authors are supplied by Publications.mdx in given-name / family-name order.
function citationAuthors(authors: readonly string[]): string {
  const names = authors.map((author) => {
    const parts = author.trim().split(/\s+/)
    const family = parts.pop()
    return `${family}, ${parts.map((part) => `${part[0]}.`).join(' ')}`
  })
  return names.length > 1 ? `${names.slice(0, -1).join(', ')}, & ${names.at(-1)}` : (names[0] ?? '')
}

function preprint(
  key: string,
  year: number,
  eprint: string,
  primaryClass: string,
  title: InvariantText,
  citeDoi = false,
) {
  const bibTitle = title.replace(/\b(SweetDeep|AI)\b/g, '{$1}')
  const url = `https://arxiv.org/abs/${eprint}`
  const doi = `10.48550/arXiv.${eprint.replace(/v\d+$/, '')}`
  const reference = citeDoi ? 'https://doi.org/' + doi : url
  return {
    title,
    year,
    eprint,
    url,
    doi,
    citation: (authors: readonly string[]) =>
      `${citationAuthors(authors)} (${year}). ${title}. arXiv. ${reference}`,
    bibtex: (authors: readonly string[]) => `@misc{${key},
  title = {${bibTitle}},
  author = {${authors.join(' and ')}},
  year = {${year}},
  eprint = {${eprint}},
  archivePrefix = {arXiv},
  primaryClass = {${primaryClass}},
  doi = {${doi}},
  url = {${url}}
}`,
  }
}

export const publications = {
  cgm: preprint('henriques2026cgm', 2026, '2612.43702v1', 'q-bio.QM', invariant.cgmPaper),
  sweetdeep: preprint(
    'henriques2025sweetdeep',
    2025,
    '2512.03471',
    'cs.LG',
    invariant.sweetdeepPaper,
    true,
  ),
} as const
