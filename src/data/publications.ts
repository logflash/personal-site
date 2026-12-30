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

const cgmUrl = 'https://arxiv.org/abs/2612.43702v1'

export const publications = {
  cgm: {
    citation: (authors: readonly string[]) =>
      `${citationAuthors(authors)} (2026). Machine Learning for Type 2 Diabetes Classification using Free-Living Continuous Glucose Monitoring. arXiv. ${cgmUrl}`,
    bibtex: (authors: readonly string[]) => `@misc{henriques2026cgm,
  title = {Machine Learning for Type 2 Diabetes Classification using Free-Living Continuous Glucose Monitoring},
  author = {${authors.join(' and ')}},
  year = {2026},
  eprint = {2612.43702v1},
  archivePrefix = {arXiv},
  primaryClass = {q-bio.QM},
  doi = {10.48550/arXiv.2612.43702},
  url = {${cgmUrl}}
}`,
  },
  // Bibliographic metadata verified against https://arxiv.org/abs/2512.03471.
  sweetdeep: {
    citation: (authors: readonly string[]) =>
      `${citationAuthors(authors)} (2025). SweetDeep: A Wearable AI Solution for Real-Time Non-Invasive Diabetes Screening. arXiv. https://doi.org/10.48550/arXiv.2512.03471`,
    bibtex: (authors: readonly string[]) => `@misc{henriques2025sweetdeep,
  title = {{SweetDeep}: A Wearable {AI} Solution for Real-Time Non-Invasive Diabetes Screening},
  author = {${authors.join(' and ')}},
  year = {2025},
  eprint = {2512.03471},
  archivePrefix = {arXiv},
  primaryClass = {cs.LG},
  doi = {10.48550/arXiv.2512.03471},
  url = {https://arxiv.org/abs/2512.03471}
}`,
  },
} as const
