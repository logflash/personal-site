// GT's React extractor scans TypeScript but does not parse Markdown nodes in
// imported MDX. Keep a generated msg() catalog so MDX remains the content
// source of truth while `gt translate` continues to emit the same GTJSON used
// by the live site and gt-rrweb.
import { createProcessor } from '@mdx-js/mdx'
import { hashContent } from 'gt-i18n/internal'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tsImport } from 'tsx/esm/api'
import { parseResume } from '../resume/content.js'
import { resumeMessages } from '../resume/i18n.js'

const { daily } = await tsImport('../src/content/ui/calendar.ts', import.meta.url)
const { navItems } = await tsImport('../src/data/site.ts', import.meta.url)
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const CONTENT_DIR = join(ROOT, 'src', 'content')
const MDX_DIR = join(CONTENT_DIR, 'mdx')
const GENERATED_DIR = join(ROOT, 'src', 'generated')
const OUTPUT = join(GENERATED_DIR, 'contentMessages.tsx')
const HASH_OUTPUT = join(GENERATED_DIR, 'translationHashes.ts')
const MORPH_CSS_OUTPUT = join(GENERATED_DIR, 'fontMorphSources.css')
const SOURCE_CATALOG = join(ROOT, 'src', '_gt', 'en.json')
const TRANSLATED_ATTRIBUTES = new Set(['description', 'translatedLabel', 'translatedName'])
const COMPONENT_TRANSLATED_ATTRIBUTES = {
  PublicationEntry: new Set(['venue']),
  TransitionHeading: new Set(['returnLabel']),
  ResumeEntry: new Set(['date', 'fact', 'gpa', 'title']),
  ResumeSkillCard: new Set(['title']),
  ResumeSkill: new Set(['label']),
}
const TRANSITION_ROLES = {
  TransitionLink: 'sources',
  TransitionHeading: 'destinations',
}

function staticAttribute(node, name, sourcePath) {
  const attribute = node.attributes?.find(
    (candidate) => candidate.type === 'mdxJsxAttribute' && candidate.name === name,
  )
  if (!attribute || typeof attribute.value !== 'string' || !attribute.value.trim()) {
    throw new Error(`${sourcePath}: ${node.name} requires a non-empty quoted ${name} attribute`)
  }
  return attribute.value.trim()
}

function collectTransition(node, transitions, sourcePath) {
  const role = TRANSITION_ROLES[node.name]
  if (!role) return
  const transition = staticAttribute(node, 'transition', sourcePath)
  const label = staticAttribute(node, 'translatedLabel', sourcePath)
  const record = transitions.get(transition) ?? { sources: [], destinations: [] }
  record[role].push({ label, sourcePath })
  transitions.set(transition, record)

  // MDX attributes don't pass through the TypeScript checker.
  if (node.name === 'TransitionLink') {
    const to = staticAttribute(node, 'to', sourcePath)
    if (!navItems.some((item) => item.to === to && item.transition === transition)) {
      throw new Error(`${sourcePath}: invalid destination ${to} for ${transition}`)
    }
  }
  if (node.name === 'TransitionHeading') {
    if (staticAttribute(node, 'returnTo', sourcePath) !== '/$locale') {
      throw new Error(`${sourcePath}: transition headings must return to /$locale`)
    }
    staticAttribute(node, 'returnLabel', sourcePath)
  }
}

function plainText(node, sourcePath) {
  if (node.type === 'text') return node.value
  if (!Array.isArray(node.children)) {
    throw new Error(`${sourcePath}: translated Markdown must contain plain text only`)
  }
  if (node.children.every((child) => child.type === 'text')) {
    return node.children.map((child) => child.value).join('')
  }
  // MDX can group adjacent JSX-only rows into a paragraph-shaped AST node,
  // even though it does not emit a <p>. Those components declare their own
  // translated attributes and are collected below.
  if (node.children.every((child) => child.type !== 'text' || !child.value.trim())) return null
  throw new Error(`${sourcePath}: translated Markdown must contain plain text only`)
}

function collectTextLeaves(node, messages) {
  if (node.type === 'text' || node.type === 'inlineCode') {
    const message = node.value?.trim()
    if (message) messages.add(message)
  }
  for (const child of node.children ?? []) collectTextLeaves(child, messages)
}

function collect(node, messages, transitions, sourcePath) {
  // PDF-only copy is collected through the same structured parser as the PDF
  // build below, including normalized Markdown soft line breaks.
  if (node.name === 'ResumePdfOnly') return
  // JSX expressions and raw HTML bypass the site's typed MDX renderers.
  if (
    ['mdxjsEsm', 'mdxFlowExpression', 'mdxTextExpression', 'html', 'image', 'code'].includes(
      node.type,
    )
  ) {
    throw new Error(sourcePath + ': use a translated MDX component for ' + node.type)
  }
  if (node.type === 'heading') {
    if (node.depth !== (sourcePath.endsWith('Resume.mdx') ? 3 : 2)) {
      throw new Error(sourcePath + ': this heading level has no translated renderer')
    }
    const message = plainText(node, sourcePath)
    if (message?.trim()) messages.add(message)
  }

  if (node.type === 'paragraph' || node.type === 'listItem') {
    collectTextLeaves(node, messages)
  }

  if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
    if (!node.name || !/^[A-Z]/.test(node.name))
      throw new Error(sourcePath + ': use a translated MDX component')
    collectTransition(node, transitions, sourcePath)
    const componentAttributes = COMPONENT_TRANSLATED_ATTRIBUTES[node.name]
    for (const attribute of node.attributes ?? []) {
      if (attribute.type !== 'mdxJsxAttribute')
        throw new Error(sourcePath + ': unsupported MDX spread')
      if (attribute.value?.type === 'mdxJsxAttributeValueExpression') {
        const expr = attribute.value.data?.estree?.body[0]?.expression
        if (
          node.name !== 'PublicationEntry' ||
          attribute.name !== 'authors' ||
          expr?.type !== 'ArrayExpression' ||
          !expr.elements.every((item) => item?.type === 'Literal' && typeof item.value === 'string')
        )
          throw new Error(sourcePath + ': only static author arrays are supported')
      }
      if (!TRANSLATED_ATTRIBUTES.has(attribute.name) && !componentAttributes?.has(attribute.name)) {
        continue
      }
      if (typeof attribute.value !== 'string') {
        throw new Error(
          `${sourcePath}: ${attribute.name} must be a quoted string so GT can extract it`,
        )
      }
      if (attribute.value.trim()) messages.add(attribute.value)
    }
  }

  for (const child of node.children ?? []) collect(child, messages, transitions, sourcePath)
}

const sourceFiles = (await readdir(MDX_DIR)).filter((name) => name.endsWith('.mdx')).sort()
const messages = new Set()
const transitions = new Map()
const processor = createProcessor({ format: 'mdx' })

for (const name of sourceFiles) {
  const sourcePath = join(MDX_DIR, name)
  const source = await readFile(sourcePath, 'utf8')
  collect(processor.parse(source), messages, transitions, relative(ROOT, sourcePath))
  if (name === 'Resume.mdx') {
    for (const message of resumeMessages(parseResume(source))) messages.add(message)
  }
}

for (const [transition, endpoints] of transitions) {
  if (!endpoints.sources.length || !endpoints.destinations.length) {
    throw new Error(
      `Content transition ${JSON.stringify(transition)} requires at least one TransitionLink and one TransitionHeading`,
    )
  }
  if (endpoints.destinations.length !== 1) {
    throw new Error(
      `Content transition ${JSON.stringify(transition)} requires exactly one TransitionHeading`,
    )
  }
  const labels = new Set(
    [...endpoints.sources, ...endpoints.destinations].map(({ label }) => label),
  )
  if (labels.size !== 1) {
    throw new Error(
      `Content transition ${JSON.stringify(transition)} must use the same translatedLabel at every endpoint`,
    )
  }
}

const { default: ui } = await tsImport('../src/content/ui/labels.ts', import.meta.url)
for (const group of Object.values(ui)) {
  for (const message of Object.values(group).flat()) {
    if (typeof message !== 'string' || !message.trim()) throw new Error('Invalid UI message')
    messages.add(message)
  }
}

const { default: summary } = await tsImport(
  '../src/content/ui/contributionSummary.ts',
  import.meta.url,
)
const summaryHash = hashContent(summary, { $format: 'JSX' })

// Expose the same structured message to the optional GT CLI extractor.
function jsx(node) {
  if (Array.isArray(node)) return node.map(jsx).join('')
  if (typeof node === 'string') return '{' + JSON.stringify(node) + '}'
  if (node.v === 'v') return '<Var>{0}</Var>'
  if (node.t === 'span') return '<span>' + jsx(node.c) + '</span>'
  throw new Error('Unsupported contribution summary node')
}

const output = `// Generated by scripts/sync-mdx-messages.js. Do not edit.\n// src/content is the source of truth; this file only makes its copy visible to the GT CLI.\nimport { msg, T, Var } from 'gt-react'\n\nexport const contentMessages = [\n${[
  ...messages,
]
  .map((message) => `  msg(${JSON.stringify(message)}),`)
  .join('\n')}\n]\nexport function Summary() { return <T>${jsx(summary)}</T> }\n`

// Keep non-participating links visible. The selectors travel with the page's
// CSS into rrweb, so replay needs no session storage or live React state.
const morphCss = `/* Generated from MDX transition identities. */\n:root[data-font-morph-active] [data-font-morph] { opacity: 1; pointer-events: auto; }\n${[
  ...transitions.keys(),
]
  .flatMap((key) => [key, `${key}::sidebar`, `${key}::topbar`])
  .map((key) => {
    const value = JSON.stringify(key)
    return `:root[data-font-morph-active=${value}] [data-font-morph=${value}] { opacity: 0; pointer-events: none; }`
  })
  .join('\n')}\n`

// The English GTJSON is also an exact source-message index. Generating the
// inverse map here lets the browser resolve hashes synchronously without
// shipping GT's SHA-256, ICU, formatting, and runtime-translation stacks.
const sourceCatalog = Object.fromEntries(
  Object.entries({
    [summaryHash]: summary,
    [daily.$_hash]: daily.tree,
    ...Object.fromEntries(
      [...messages].map((message) => [hashContent(message, { $format: 'MESSAGE_TREE' }), message]),
    ),
  }).sort(([a], [b]) => a.localeCompare(b)),
)
const sourceCatalogOutput = `${JSON.stringify(sourceCatalog, null, 2)}\n`
const hashesByMessage = Object.fromEntries(
  Object.entries(sourceCatalog)
    .filter((entry) => typeof entry[1] === 'string')
    .map(([hash, message]) => [message, hash])
    .sort(([a], [b]) => a.localeCompare(b)),
)
const hashOutput = `// Generated by scripts/sync-mdx-messages.js. Do not edit.\n// Maps extracted source strings to their stable GTJSON keys.\nexport const dailyHash = ${JSON.stringify(daily.$_hash)}\nexport const contributionSummaryHash = ${JSON.stringify(summaryHash)}\nexport const translationHashes: Readonly<Record<string, string>> = ${JSON.stringify(hashesByMessage, null, 2)}\n`

if (process.argv.includes('--check')) {
  if ((await readFile(MORPH_CSS_OUTPUT, 'utf8').catch(() => '')) !== morphCss) {
    console.error('Morph source selectors are stale. Run: pnpm sync:mdx')
    process.exitCode = 1
  }
  const current = await readFile(OUTPUT, 'utf8').catch(() => '')
  if (current !== output) {
    console.error('MDX translation catalog is stale. Run: pnpm sync:mdx')
    process.exitCode = 1
  }
  const currentHashes = await readFile(HASH_OUTPUT, 'utf8').catch(() => '')
  if (currentHashes !== hashOutput) {
    console.error('Translation hash index is stale. Run: pnpm sync:mdx')
    process.exitCode = 1
  }
}
if (process.argv.includes('--check') || process.argv.includes('--verify-source')) {
  const currentCatalog = await readFile(SOURCE_CATALOG, 'utf8').catch(() => '')
  if (currentCatalog.replaceAll('\r\n', '\n') !== sourceCatalogOutput) {
    throw new Error(
      'English catalog must match src/content/. Run pnpm sync:mdx and review the translation changes.',
    )
  }
}
if (!process.argv.includes('--check')) {
  await mkdir(GENERATED_DIR, { recursive: true })
  await Promise.all([
    writeFile(OUTPUT, output),
    writeFile(HASH_OUTPUT, hashOutput),
    !process.argv.includes('--verify-source') && writeFile(SOURCE_CATALOG, sourceCatalogOutput),
    writeFile(MORPH_CSS_OUTPUT, morphCss),
  ])
}
