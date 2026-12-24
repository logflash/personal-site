import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

// Keep paths short and portable. Check identity is verified separately by the input hash.
function segment(value) {
  const encoded = encodeURIComponent(value).replaceAll('%3A', '+').replaceAll('%40', '@')
  return /^(?:\.{1,2}|con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(encoded) ? '_' + encoded : encoded
}
export function slot(cache, check) {
  const project = segment(check.pkg.name || check.node.name)
  const command = segment(check.command)
  return join(cache, project, command)
}
export function save(file, data) {
  const tmp = file + '.' + process.pid + '.tmp'
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n')
  renameSync(tmp, file)
}
export function load(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}
export function directory(path) {
  mkdirSync(path, { recursive: true })
  if (!lstatSync(path).isDirectory()) throw Error('Expected a local cache directory: ' + path)
}

// Clear only the completed repository. Consumers also hash it as an input.
// Never traverse links or use a stored log path as a deletion target.
export function clear(cache, projects, preview) {
  removeMatching(cache, (data) => projects.has(data.project), preview)
}

// Only normal verification prunes stale results. Status checks leave the cache unchanged.
export function prune(cache, isStale) {
  removeMatching(cache, (data) => data.status !== 'running' && isStale(data), false, true)
}

function removeMatching(cache, matches, preview, pruning = false) {
  if (!existsSync(cache)) return
  if (!lstatSync(cache).isDirectory()) throw Error('Unexpected cache path')
  const files = []
  for (const entry of readdirSync(cache, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) continue
    const dir = join(cache, entry.name)
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      if (!file.isFile() || !file.name.endsWith('.json')) continue
      const receipt = join(dir, file.name)
      const data = load(receipt)
      if (!data?.inputs || !matches(data)) continue
      if (data.status === 'running') throw Error('Check still running or interrupted: ' + receipt)
      const log = receipt.slice(0, -5) + '.log'
      files.push(receipt)
      if (existsSync(log)) files.push(log)
    }
  }
  const summary = join(cache, 'verification.json')
  const report = load(summary)
  if (report?.checks?.some(matches) && !(pruning && report.status === 'running')) {
    if (report.status === 'running') throw Error('Verification still running or interrupted')
    files.push(summary)
  }
  for (const file of files) {
    console.log(preview ? 'Would clear:' : 'Clearing:', file)
    if (!preview) unlinkSync(file)
  }
  if (!preview)
    for (const dir of new Set(files.map(dirname))) {
      if (dir !== cache && readdirSync(dir).length === 0) rmdirSync(dir)
    }
}
