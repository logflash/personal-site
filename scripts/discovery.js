import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createProcessor } from '@mdx-js/mdx'
import { tsImport } from 'tsx/esm/api'
import { resumeLocales, resumePaths } from '../resume/i18n.js'

const { publications } = await tsImport('../src/data/publications.ts', import.meta.url)
const { profile, SITE_URL } = await tsImport('../src/data/site.ts', import.meta.url)
const { languageNames } = await tsImport('../src/content/ui/invariants.ts', import.meta.url)
const { default: ui } = await tsImport('../src/content/ui/labels.ts', import.meta.url)
const mdx = createProcessor({ format: 'mdx' })

// Read literal props from the same cards that are rendered on the site.
// Do not evaluate JSX expressions or include demo internals in public text.
async function cards(file, name) {
  const tree = mdx.parse(await readFile('src/content/mdx/' + file + '.mdx', 'utf8'))
  const rows = []
  function visit(node, year) {
    const props = Object.fromEntries((node.attributes ?? []).map((a) => [a.name, a.value]))
    if (node.name === name) rows.push({ ...props, year })
    for (const child of node.children ?? []) visit(child, props.year ?? year)
  }
  visit(tree)
  assert.ok(rows.length, 'Missing ' + name)
  return rows
}

const projects = await cards('Projects', 'Project')
const [intro] = await cards('Home', 'NameIntroduction')
const entries = await cards('Publications', 'PublicationEntry')
const papers = entries.map(({ publicationId, year, authors, venue, url, description }) => {
  const paper = publications[publicationId]
  assert.equal(paper.year, Number(year), publicationId)
  assert.equal(venue, 'arXiv:' + paper.eprint)
  assert.equal(url.replace('/pdf/', '/abs/'), paper.url)
  const names = authors.data.estree.body[0].expression.elements.map((author) => author.value)
  assert.ok(names.length && names.every((name) => typeof name === 'string' && name.trim()))
  return { ...paper, authors: names, description }
})
assert.deepEqual(entries.map((e) => e.publicationId).sort(), Object.keys(publications).sort())

const contacts = await cards('Contact', 'ContactRow')
const scholar = (await cards('Publications', 'QuickLink')).find(
  (link) => link.label === 'Google Scholar',
)
const profiles = Object.fromEntries(
  contacts.filter((c) => c.external !== undefined).map((c) => [c.label, c.href]),
)
profiles.scholar = scholar.href
const software = []
const english = SITE_URL + '/en'
const locales = (path) =>
  resumeLocales.map((lang) => `[${languageNames[lang]}](${SITE_URL}/${path(lang)})`).join(', ')
const summary = ui.seoDescriptions
const lines = [
  '# ' + profile.name,
  '',
  `> ${intro.translatedName} ${profile.name} (${profile.handle})${intro.translatedLabel}`,
  '',
  '## Profile and experience',
  '',
  '- ' + locales((lang) => lang) + ' – Biography and contact information.',
  `- [Résumé](${english}/resume) – ${summary.resume}`,
  `- [General Translation](${english}/resume/general-translation) – ${summary['resume/general-translation']}`,
  '',
  '## Research',
  '',
  `- [Publications](${english}/publications) – ${summary.publications}`,
  ...papers.map((p) => `- [${p.title}](${p.url}) (${p.year}) – ${p.description}`),
  '',
  '## Projects',
  '',
  `- [All projects](${english}/projects) – ${summary.projects}`,
]

const topics = {
  tooling: 'Software and interactive demos',
  'ml-robotics': 'Machine learning and robotics',
  systems: 'Systems and hardware',
}
for (const [topic, heading] of Object.entries(topics)) {
  lines.push('', '### ' + heading, '')
  for (const project of projects.filter((p) => p.topic === topic)) {
    const page = project.to.replace(/^\/\$locale\//, '')
    const name = project.translatedName
    assert.ok(summary[page] && project.url && name, page)
    if (topic === 'tooling') {
      software.push({
        page,
        name,
        codeRepository: project.url,
        programmingLanguage: project.languages.split(' · '),
      })
    }
    const route = 'src/routes/$locale_.' + page.replaceAll('/', '.') + '.tsx'
    const source = await readFile(route, 'utf8')
    const reports = Array.from(
      source.matchAll(/url="(\/[^"]+\.pdf)"/g),
      ([, path]) => ` [${path.includes('poster') ? 'Poster' : 'Report'}](${SITE_URL}${path}).`,
    )
    lines.push(
      `- [${name}](${english}/${page}) – ${summary[page]} [Source](${project.url}).${reports.join('')}`,
    )
  }
}
assert.ok(
  projects.every((p) => Object.hasOwn(topics, p.topic)),
  'Unmapped project topic',
)
lines.push(
  '',
  '## Optional',
  '',
  '- Résumé PDFs – ' + locales((lang) => resumePaths(lang).pdf) + '.',
  `- [GitHub](${profiles.github}) – Open-source repositories.`,
  `- [Google Scholar](${profiles.scholar}) – Publications and citations.`,
  `- [LinkedIn](${profiles.linkedin}) – Professional profile.`,
  '',
)

const guide = lines.join('\n')
const data =
  JSON.stringify(
    {
      profiles: Object.values(profiles),
      software,
      papers: papers.map(({ title, year, doi, url, authors }) => ({
        title,
        year,
        doi,
        url,
        authors,
      })),
    },
    null,
    2,
  ) + '\n'
if (process.argv.includes('--check')) {
  const current = await readFile('public/llms.txt', 'utf8')
  assert.equal(
    current.replaceAll('\r\n', '\n'),
    guide,
    'Run pnpm sync:discovery to refresh llms.txt',
  )
} else {
  await writeFile('public/llms.txt', guide)
}
await mkdir('src/generated', { recursive: true })
await writeFile('src/generated/discovery.json', data)
