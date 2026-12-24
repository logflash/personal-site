import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readlinkSync } from 'node:fs'
import { join, relative, basename, dirname } from 'node:path'
import { git } from './production-build.js'

export const digest = (value) => createHash('sha256').update(value).digest('hex')
export const id = (root, path) => relative(root, path).replaceAll('\\', '/') || '.'

// Deliberately small syntax: literal basenames and directory names only.
function applicationPolicy(root) {
  const path = join(root, '.verifyignore')
  const text = existsSync(path) ? readFileSync(path, 'utf8') : null
  const rules = (text ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('#'))
  if (rules.some((rule) => !/^[-.a-zA-Z0-9_]+\/?$/.test(rule)))
    throw Error('Use literal basenames or directories in .verifyignore')
  const names = new Set(rules)
  return {
    key: digest(JSON.stringify(text)),
    ignores(file) {
      const parts = file.split('/')
      const leaf = parts.pop()
      if (
        [
          '.verifyignore',
          'package.json',
          'pnpm-lock.yaml',
          'pnpm-workspace.yaml',
          'vercel.json',
          '.npmrc',
        ].includes(leaf) ||
        leaf.startsWith('.env')
      )
        return false
      return names.has(leaf) || parts.some((dir) => names.has(dir + '/'))
    },
  }
}

// Git indexes alone miss edits in siblings and new, untracked inputs. Treat a
// whole repository (including all its workspace packages) as one invalidation unit.
export function graph(root) {
  const policy = applicationPolicy(root)
  const nodes = new Map()
  const owners = new Map()
  const packages = []
  const unknown = new Set()
  function visit(dir) {
    const name = id(root, dir)
    const node = { name, dir, dependencies: new Set(), files: [], tracked: new Map(), children: [] }
    nodes.set(name, node)
    const index = git(dir, 'ls-files', '--stage', '-z')
    const links = new Set()
    for (const entry of index.split('\0').filter(Boolean)) {
      const [mode, , stage] = entry.slice(0, entry.indexOf('\t')).split(' ')
      const file = entry.slice(entry.indexOf('\t') + 1)
      if (stage !== '0') throw Error('Unmerged input: ' + file)
      if (mode !== '160000') {
        node.tracked.set(file, null)
        continue
      }
      const child = join(dir, file)
      if (!existsSync(join(child, '.git'))) throw Error('Initialize submodule: ' + child)
      links.add(file)
      node.children.push(id(root, child))
      node.dependencies.add(id(root, child))
      visit(child)
    }
    const paths = git(dir, 'ls-files', '--cached', '--others', '--exclude-standard', '-z')
      .split('\0')
      .filter(Boolean)
    const shared = []
    const visible = new Set(paths)
    const excluded = []
    for (const file of [
      ...new Set([
        ...paths,
        '.env',
        '.env.local',
        '.env.production',
        '.env.production.local',
        '.npmrc',
        'node_modules/.modules.yaml',
        'node_modules/.pnpm/lock.yaml',
      ]),
    ].sort()) {
      if (links.has(file)) continue
      const path = join(dir, file)
      const info = lstatSync(path, { throwIfNoEntry: false })
      if (info?.isDirectory()) throw Error('Unexpected nested repository or directory: ' + path)
      const content = info ? readFileSync(path) : null
      const record = [
        file,
        info?.mode,
        info?.isSymbolicLink() ? readlinkSync(path) : null,
        content && digest(content),
      ]
      if (policy.ignores(file)) {
        excluded.push(record)
        node.tracked.delete(file)
        continue
      }
      if (info && visible.has(file) && !node.tracked.has(file)) node.untracked = true
      node.files.push(record)
      if (node.tracked.has(file)) node.tracked.set(file, record[3])
      if (
        [
          'pnpm-lock.yaml',
          'pnpm-workspace.yaml',
          '.npmrc',
          'node_modules/.modules.yaml',
          'node_modules/.pnpm/lock.yaml',
        ].includes(file)
      )
        shared.push(record)
      if (basename(file) !== 'package.json' || !content) continue
      const pkg = JSON.parse(content.toString().replace(/^\uFEFF/, ''))
      const folder = dirname(path)
      packages.push({ node, pkg, folder, dependencies: new Set() })
      if (pkg.name) {
        if (owners.has(pkg.name) && owners.get(pkg.name) !== name) unknown.add(pkg.name)
        owners.set(pkg.name, name)
      }
    }
    node.hash = digest(JSON.stringify([[...node.tracked.keys()], node.files]))
    node.excluded = digest(JSON.stringify(excluded))
    node.shared = digest(JSON.stringify(shared))
    delete node.files
  }
  visit(root)
  for (const { node, pkg, dependencies } of packages) {
    for (const field of [
      'dependencies',
      'devDependencies',
      'optionalDependencies',
      'peerDependencies',
    ]) {
      for (const [key, value] of Object.entries(pkg[field] ?? {})) {
        const alias = /^npm:((?:@[^/]+\/)?[^@]+)/.exec(value)?.[1]
        const owner = owners.get(alias ?? key)
        if (field !== 'devDependencies') dependencies.add(alias ?? key)
        if (owner && owner !== node.name) node.dependencies.add(owner)
        if (/^(file|link|portal):/.test(value) || (!owner && value.startsWith('workspace:')))
          unknown.add(key)
      }
    }
  }
  // Unknown local edges can affect any consumer. Never narrow by guessing.
  if (unknown.size)
    for (const node of nodes.values())
      for (const name of nodes.keys()) if (node.name !== name) node.dependencies.add(name)
  const edges = Object.fromEntries([...nodes].map(([key, n]) => [key, [...n.dependencies].sort()]))
  const graphHash = digest(JSON.stringify([edges, [...owners].sort(), [...unknown].sort()]))
  function inputs(name, includeExcluded = false) {
    const closure = new Set()
    function expand(key) {
      if (closure.has(key)) return
      closure.add(key)
      for (const dep of edges[key]) expand(dep)
    }
    expand(name)
    return Object.fromEntries(
      [...closure]
        .sort()
        .map((k) => [
          k,
          includeExcluded ? digest(nodes.get(k).hash + nodes.get(k).excluded) : nodes.get(k).hash,
        ]),
    )
  }
  return {
    nodes,
    packages,
    edges,
    graphHash,
    inputs,
    unknown: [...unknown],
    policy: policy.key,
    workspace: nodes.get('.').shared,
  }
}

// Kahn's algorithm with lexical ties, restricted to the requested subgraph.
export function topologicalOrder(names, dependencies) {
  const remaining = new Set(names)
  const order = []
  while (remaining.size) {
    const next = [...remaining]
      .sort()
      .find((name) => ![...dependencies(name)].some((dep) => remaining.has(dep)))
    if (next === undefined)
      throw Error('Dependency cycle blocks: ' + [...remaining].sort().join(', '))
    remaining.delete(next)
    order.push(next)
  }
  return order
}
