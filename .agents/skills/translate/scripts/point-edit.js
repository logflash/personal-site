// Run from the personal-site root. Stage the entire translation update away from Vite.
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

const input = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, ''))
const { file, from, to, revision, es, ja } = input
const apply = process.argv[2] === '--apply'
if (process.argv.length !== (apply ? 3 : 2)) throw Error('Only --apply is supported')
if (
  !/^src\/content\/(mdx\/[\w-]+\.mdx|ui\/labels\.ts)$/.test(file) ||
  ![from, to].every((s) => typeof s === 'string' && s.trim()) ||
  from === to
)
  throw Error('Expected file, from and to for one literal replacement')

const read = (path) => readFileSync(path, 'utf8')
const locales = ['en', 'es', 'ja']
const catalogs = locales.map((locale) => 'src/_gt/' + locale + '.json')
const generated = ['contentMessages.tsx', 'translationHashes.ts', 'fontMorphSources.css'].map(
  (name) => 'src/generated/' + name,
)
const outputs = [...catalogs, ...generated, file]
const optionalRead = (path) => {
  try {
    return read(path)
  } catch (error) {
    if (error.code !== 'ENOENT' || !generated.includes(path)) throw error
  }
}
const original = new Map(outputs.map((path) => [path, optionalRead(path)]))
const source = original.get(file)
if (source.split(from).length !== 2) throw Error('Use a unique, exact source fragment')

const cwd = mkdtempSync(join(tmpdir(), 'site-point-'))
const staged = (path) => join(cwd, path)
const node = (args, input) => execFileSync(process.execPath, args, { cwd, input, encoding: 'utf8' })
const sync = (...args) => node(['scripts/sync-mdx-messages.js', ...args])

function run() {
  for (const path of [
    'package.json',
    'gt.config.json',
    'mojilint.config.ts',
    'scripts/sync-mdx-messages.js',
    'scripts/translation-context.js',
    'resume/content.js',
    'resume/i18n.js',
    'src/content',
    'src/data/site.ts',
    'src/lib/messageKey.ts',
    ...catalogs,
  ])
    cpSync(path, staged(path), { recursive: true })
  mkdirSync(staged('repos'))
  for (const path of ['node_modules', 'repos/mojilint'])
    symlinkSync(resolve(path), staged(path), 'junction')

  const baseline = JSON.parse(original.get(catalogs[0]))
  if (!isDeepStrictEqual(JSON.parse(sync('--stdout')), baseline))
    throw Error('English already has pending changes. Review the structural diff first.')
  writeFileSync(
    staged(file),
    source.replace(from, () => to),
  )
  const snapshot = sync('--snapshot')
  const report = node(
    [
      '--import',
      'tsx',
      'repos/mojilint/src/cli.ts',
      'diff',
      'mojilint.config.ts',
      '--json',
      '--snapshot',
      '-',
      '--base',
      catalogs[0],
      '--patch',
      'edit.json',
    ],
    snapshot,
  )
  const patch = JSON.parse(read(staged('edit.json')))
  const keys = Object.keys(patch.translations)
  const [oldKey] = patch.remove
  const [key] = keys
  const { messages, contexts } = JSON.parse(snapshot)
  if (
    keys.length !== 1 ||
    patch.remove.length !== 1 ||
    typeof baseline[oldKey] !== 'string' ||
    typeof messages[key] !== 'string' ||
    baseline[oldKey].replace(from, () => to) !== messages[key] ||
    contexts[key]?.length !== 1 ||
    contexts[key][0].file !== file ||
    !isDeepStrictEqual(Object.keys(patch.translations[key]).sort(), ['es', 'ja'])
  )
    throw Error('Expected one unshared text replacement. Use the structural workflow.')
  if (!revision) {
    if (apply) throw Error('Preview first and supply its revision')
    const previous = Object.fromEntries(
      catalogs.map((path, i) => [locales[i], JSON.parse(original.get(path))[oldKey]]),
    )
    const { terms } = JSON.parse(report).find((change) => change.key === key)
    console.log(
      JSON.stringify({
        revision: patch.revision,
        previous,
        next: messages[key],
        terms,
        ...contexts[key][0],
      }),
    )
    return
  }
  if (revision !== patch.revision) throw Error('Stale edit. Preview again.')
  if (![es, ja].every((s) => typeof s === 'string' && s.trim())) throw Error('Supply es and ja')
  patch.translations[key] = { es, ja }
  writeFileSync(staged('edit.json'), JSON.stringify(patch))
  sync('--apply', 'edit.json', '--dry-run')
  sync('--apply', 'edit.json')
  sync('--check')
  for (const [index, path] of catalogs.entries()) {
    const expected = JSON.parse(original.get(path))
    delete expected[oldKey]
    expected[key] = path === catalogs[0] ? messages[key] : input[locales[index]]
    if (!isDeepStrictEqual(expected, JSON.parse(read(staged(path)))))
      throw Error('Unexpected catalog edits in ' + path)
  }
  if (!apply) return console.log('Validated in isolation. No site files changed.')
  const edits = outputs
    .map((path) => [path, read(staged(path))])
    .filter(([path, value]) => value !== original.get(path))
  for (const [path, value] of original)
    if (optionalRead(path) !== value) throw Error('Concurrent edit in ' + path)
  // Publish back-to-back, source last, within the site's catalog reload debounce.
  mkdirSync('src/generated', { recursive: true })
  const written = []
  try {
    for (const [path, value] of edits) {
      writeFileSync(path, value)
      written.push(path)
    }
  } catch (error) {
    for (const path of written.reverse()) {
      if (original.has(path) && original.get(path) !== undefined)
        writeFileSync(path, original.get(path))
      else rmSync(path, { force: true })
    }
    throw error
  }
  console.log('Updated', file, oldKey, '→', key)
}

try {
  run()
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
