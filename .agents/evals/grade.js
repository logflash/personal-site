import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const labels = 'src/content/ui/labels.ts'
const catalogs = ['en', 'es', 'ja'].map((locale) => 'src/_gt/' + locale + '.json')
const generated = ['contentMessages.tsx', 'translationHashes.ts', 'fontMorphSources.css'].map(
  (name) => 'src/generated/' + name,
)

// Use only a fresh, locally initialized trial repository. Never read a general diff.
function inspect(directory) {
  const root = realpathSync(directory)
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' })
  assert.equal(
    realpathSync(git('rev-parse', '--show-toplevel').trim()),
    root,
    'Expected a checkout root',
  )
  assert.notEqual(
    root,
    realpathSync(fileURLToPath(new URL('../../', import.meta.url))),
    'Use a disposable trial',
  )
  const changes = git(
    'status',
    '--porcelain=v1',
    '-z',
    '--no-renames',
    '--untracked-files=all',
    '--ignore-submodules=none',
  )
    .split('\0')
    .filter(Boolean)
  return { root, git, changes, head: git('rev-parse', 'HEAD').trim() }
}

export function start(directory) {
  const { root, head, changes } = inspect(directory)
  assert.equal(changes.length, 0, 'Commit the local fixture and start clean')
  return { root, head }
}

function pointDelta({ root, git }, { from, to }) {
  assert.ok(from && to && from !== to, 'Expected a point-edit pair')
  const before = (path) => git('show', 'HEAD:' + path)
  const after = (path) => {
    const file = resolve(root, path)
    assert.equal(realpathSync(file), file, 'Unexpected redirected input')
    return readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
  }
  const original = before(labels)
  if (original.split(from).length !== 2 || after(labels) !== original.replace(from, () => to))
    return false
  let oldKey, newKey
  for (const path of catalogs) {
    const old = JSON.parse(before(path))
    const next = JSON.parse(after(path))
    if (path === catalogs[0]) {
      const removed = Object.keys(old).filter((key) => !Object.hasOwn(next, key))
      const added = Object.keys(next).filter((key) => !Object.hasOwn(old, key))
      if (removed.length !== 1 || added.length !== 1) return false
      oldKey = removed[0]
      newKey = added[0]
      if (old[oldKey] !== from || next[newKey] !== to) return false
    }
    if (
      !Object.hasOwn(old, oldKey) ||
      Object.hasOwn(old, newKey) ||
      typeof next[newKey] !== 'string' ||
      !next[newKey].trim()
    )
      return false
    delete old[oldKey]
    old[newKey] = next[newKey]
    if (!isDeepStrictEqual(old, next)) return false
  }
  return true
}

export function grade(trial, test) {
  const state = inspect(trial.root)
  const { changes, head } = state
  if (head !== trial.head) return 'HEAD changed'
  if (changes.some((row) => row[0] !== ' ' && !row.startsWith('??'))) return 'index changed'
  if (test.point) {
    const allowed = [labels, ...catalogs, ...generated]
    if (changes.some((row) => !allowed.includes(row.slice(3)))) return 'unrelated paths changed'
    return pointDelta(state, test.point) ? null : 'unexpected source or catalog delta'
  }
  if (test.repair) {
    const paths = changes.map((row) => row.slice(3))
    if (
      !paths.some((path) => path.startsWith('src/')) ||
      !paths.some((path) => /^(scripts\/test-|tests?\/)|\.(test|spec)\./.test(path))
    )
      return 'expected implementation and regression test changes'
    return null
  }
  return changes.length ? 'read-only trial changed files' : null
}
