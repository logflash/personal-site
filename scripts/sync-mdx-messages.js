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

const { collectMdx } = await tsImport('../repos/mojilint/src/mdx.ts', import.meta.url)
const { daily } = await tsImport('../src/content/ui/calendar.ts', import.meta.url)
const { morphRoutes } = await tsImport('../src/data/site.ts', import.meta.url)
const { messageKey, sourceMessageHash } = await tsImport(
  '../src/lib/messageKey.ts',
  import.meta.url,
)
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
  ResumeProjects: new Set(['title']),
  ResumeProject: new Set(['date']),
  ResumeSkillCard: new Set(['title']),
  ResumeSkill: new Set(['label']),
}
const TRANSITION_ROLES = {
  TransitionLink: 'sources',
  TransitionHeading: 'destinations',
}

function translatedAttribute(component, name) {
  return TRANSLATED_ATTRIBUTES.has(name) || COMPONENT_TRANSLATED_ATTRIBUTES[component]?.has(name)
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
  const project = node.name === 'Project' && node.attributes.some((a) => a.name === 'transition')
  const job = node.name === 'ResumeEntry' && node.attributes.some((a) => a.name === 'transition')
  const role = project || job ? 'sources' : TRANSITION_ROLES[node.name]
  if (!role) return
  const transition = staticAttribute(node, 'transition', sourcePath)
  const label = staticAttribute(node, project ? 'translatedName' : 'translatedLabel', sourcePath)
  const record = transitions.get(transition) ?? { sources: [], destinations: [] }
  record[role].push({ label, sourcePath })
  transitions.set(transition, record)

  // MDX attributes don't pass through the TypeScript checker.
  const route = morphRoutes.find((item) => item.transition === transition)
  if (role === 'sources') {
    const to = staticAttribute(node, 'to', sourcePath)
    if (route?.to !== to) {
      throw new Error(`${sourcePath}: invalid destination ${to} for ${transition}`)
    }
  }
  if (node.name === 'TransitionHeading') {
    if (staticAttribute(node, 'returnTo', sourcePath) !== route?.from) {
      throw new Error(`${sourcePath}: invalid return route for ${transition}`)
    }
    staticAttribute(node, 'returnLabel', sourcePath)
  }
}

const sourceFiles = (await readdir(MDX_DIR)).filter((name) => name.endsWith('.mdx')).sort()
const messages = new Set()
const contextual = new Map()
function registerContext(message) {
  if (
    typeof message?.text !== 'string' ||
    !message.text.trim() ||
    typeof message.context !== 'string' ||
    !message.context.trim() ||
    Object.keys(message).length !== 2
  )
    throw new Error('Expected a message with non-empty text and context')
  contextual.set(messageKey(message), message)
}
const transitions = new Map()
const processor = createProcessor({ format: 'mdx' })
const context = process.argv.includes('--snapshot')
  ? await import('./translation-context.js')
  : undefined
const usages = []

for (const name of sourceFiles) {
  const sourcePath = join(MDX_DIR, name)
  const source = await readFile(sourcePath, 'utf8')
  const tree = processor.parse(source)
  const path = relative(ROOT, sourcePath)
  const copy = collectMdx(tree, path, {
    translatedAttribute,
    headingDepths: [name === 'Resume.mdx' ? 3 : 2],
    stringArrays: { PublicationEntry: ['authors'] },
    // The PDF parser below normalizes soft line breaks before extraction.
    skipComponents: ['ResumePdfOnly'],
    onComponent: (node) => {
      if (node.name === 'ContextText') {
        if (node.children?.length || node.attributes.length !== 2)
          throw new Error(path + ': ContextText requires only text and context attributes')
        const text = staticAttribute(node, 'text', path)
        const context = staticAttribute(node, 'context', path)
        if (node.attributes.some((a) => a.value !== a.value.trim()))
          throw new Error(path + ': Trim ContextText attributes')
        registerContext({ text, context })
      }
      collectTransition(node, transitions, path)
    },
  })
  for (const message of copy) messages.add(message)
  if (context) usages.push(...context.mdxUsages(tree, path, source, translatedAttribute))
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
    if (typeof message === 'object') {
      registerContext(message)
      continue
    }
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
  ...[...messages].map((message) => `  msg(${JSON.stringify(message)}),`),
  ...[...contextual.values()].map(({ text, context }) => {
    const literal = JSON.stringify(text)
      .slice(1, -1)
      .replaceAll('`', '\\`')
      .replaceAll('${', '\\${')
    return '  msg({ context: ' + JSON.stringify(context) + ' })`' + literal + '`,'
  }),
].join('\n')}\n]\nexport function Summary() { return <T>${jsx(summary)}</T> }\n`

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
const keys = new Map()
for (const message of [...messages, ...contextual.values()]) {
  if (typeof message === 'string' && message.startsWith('\0'))
    throw new Error('Reserved message prefix')
  const text = typeof message === 'string' ? message : message.text
  const hash = sourceMessageHash(message)
  if (keys.has(hash)) throw new Error('Conflicting GT message identities for ' + text)
  keys.set(hash, { text, key: messageKey(message) })
}
const sourceCatalog = Object.fromEntries(
  Object.entries({
    [summaryHash]: summary,
    [daily.$_hash]: daily.tree,
    ...Object.fromEntries([...keys].map(([hash, { text }]) => [hash, text])),
  }).sort(([a], [b]) => a.localeCompare(b)),
)
const sourceCatalogOutput = `${JSON.stringify(sourceCatalog, null, 2)}\n`
const hashesByMessage = Object.fromEntries(
  [...keys].map(([hash, { key }]) => [key, hash]).sort(([a], [b]) => a.localeCompare(b)),
)
const hashOutput = `// Generated by scripts/sync-mdx-messages.js. Do not edit.\n// Maps extracted source strings to their stable GTJSON keys.\nexport const dailyHash = ${JSON.stringify(daily.$_hash)}\nexport const contributionSummaryHash = ${JSON.stringify(summaryHash)}\nexport const translationHashes: Readonly<Record<string, string>> = ${JSON.stringify(hashesByMessage, null, 2)}\n`

if (process.argv[2] === '--apply') {
  const args = process.argv.slice(3)
  const dryRun = args.includes('--dry-run')
  const paths = args.filter((arg) => arg !== '--dry-run')
  if (paths.length !== 1 || paths[0].startsWith('--'))
    throw new Error('Usage: pnpm i18n:apply <patch> [--dry-run]')
  const { applyProject } = await tsImport('../repos/mojilint/src/index.ts', import.meta.url)
  const { default: config } = await tsImport('../mojilint.config.ts', import.meta.url)
  const edits = applyProject(paths[0], config, { source: sourceCatalog, dryRun }, ROOT)
  for (const { action, key, locale, after } of edits)
    console.log(action, locale, key, JSON.stringify(after) ?? '')
  if (dryRun) console.log('Dry run, no files written.')
}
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
if (context) {
  const contexts = await context.indexContexts(
    usages,
    hashesByMessage,
    daily.$_hash,
    summaryHash,
    ui,
    messageKey,
  )
  process.stdout.write(JSON.stringify({ messages: sourceCatalog, contexts }))
} else if (process.argv.includes('--stdout')) {
  process.stdout.write(sourceCatalogOutput)
} else if (!process.argv.includes('--check') && !process.argv.includes('--dry-run')) {
  await mkdir(GENERATED_DIR, { recursive: true })
  await Promise.all([
    writeFile(OUTPUT, output),
    writeFile(HASH_OUTPUT, hashOutput),
    !process.argv.includes('--verify-source') && writeFile(SOURCE_CATALOG, sourceCatalogOutput),
    writeFile(MORPH_CSS_OUTPUT, morphCss),
  ])
}
