import { availableParallelism } from 'node:os'
import { existsSync, readFileSync, openSync, closeSync } from 'node:fs'
import { load, save, directory, slot, clear, prune } from './cache.js'
import { delimiter, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { git, production, commandLine } from './production-build.js'
import { discard } from './workspace.js'
import { digest, graph, id, topologicalOrder } from './graph.js'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    force: { type: 'boolean' },
    jobs: { type: 'string' },
    status: { type: 'boolean' },
    env: { type: 'string', multiple: true, default: [] },
  },
})
const [project, task] = positionals
const jobs = Number(values.jobs ?? Math.min(8, availableParallelism()))
if (!Number.isSafeInteger(jobs) || jobs < 1) throw Error('Expected a positive --jobs count')
if (
  positionals.length !== 2 ||
  !/^(?:@verify|@clean|@production|[a-zA-Z0-9][a-zA-Z0-9:_.-]*)$/.test(task) ||
  (values.status && values.force)
)
  throw Error(
    'Usage: verify.js <project> <pnpm-script|@production|@verify|@clean> [--jobs count] [--env name] [--force|--status]',
  )

const scripts = dirname(fileURLToPath(import.meta.url))
const folder = resolve(project)
let root = git(folder, 'rev-parse', '--show-toplevel').trim()
for (;;) {
  const parent = git(root, 'rev-parse', '--show-superproject-working-tree').trim()
  if (!parent) break
  root = parent
}
root = resolve(root)
const target = id(root, folder)
const configuredRoot = resolve(scripts, '../../../..')
const cache =
  root === configuredRoot
    ? join(scripts, '..', '.cache')
    : git(root, 'rev-parse', '--path-format=absolute', '--git-path', 'publish-cache').trim()
if (root !== configuredRoot)
  console.warn('Only verifying the checkout at', root, 'External consumers need separate checks.')
const hash = (value) => digest(JSON.stringify(value))
const envNames = [
  ...new Set([
    'CI',
    'NODE_ENV',
    'NODE_OPTIONS',
    'TZ',
    'LANG',
    'PATH',
    'PLAYWRIGHT_BROWSERS_PATH',
    'SITE_BUILD_JOBS',
    ...values.env,
  ]),
].sort()
const environment = hash([
  root,
  process.version,
  process.platform,
  process.arch,
  envNames.map((k) => [k, process.env[k]]),
  ...['verify.js', 'graph.js', 'production-build.js', 'cache.js', 'workspace.js'].map((file) =>
    digest(readFileSync(join(scripts, file))),
  ),
])
const initial = graph(root)
const selected = initial.packages.find((p) => p.folder === folder)
if (!selected) throw Error('Expected a package in the release workspace: ' + folder)
if (task === '@clean') {
  if (values.force || values.env.length) throw Error('Only --status is supported with @clean')
  const projects = initial.packages
    .filter((pkg) => pkg.node === selected.node)
    .map((pkg) => id(root, pkg.folder))
  clear(cache, new Set(projects), values.status)
  await discard(slot(cache, { ...selected, command: '@production' }) + '.work', values.status)
  process.exit(0)
}
if (initial.unknown.length)
  console.warn('Unresolved local relationships, checking all repositories:', initial.unknown)

function plan() {
  if (task !== '@verify') return [{ ...selected, command: task }]
  const checks = []
  const affected = [...initial.nodes.keys()].filter((name) =>
    Object.hasOwn(initial.inputs(name), selected.node.name),
  )
  const ordered = initial.unknown.length
    ? affected.sort()
    : topologicalOrder(affected, (name) => initial.edges[name])
  for (const name of ordered) {
    const before = checks.length
    for (const pkg of initial.packages.filter((p) => p.node.name === name)) {
      for (const command of ['lint', 'typecheck', 'test', 'e2e']) {
        if (Object.hasOwn(pkg.pkg.scripts ?? {}, command)) checks.push({ ...pkg, command })
      }
      if (pkg.folder === pkg.node.dir && existsSync(join(pkg.folder, 'vercel.json')))
        checks.push({ ...pkg, command: '@production' })
    }
    if (before === checks.length) throw Error('No known checks for ' + name + '; review manually')
  }
  return checks
}

function fingerprint(state, check) {
  const { node, folder, command } = check
  if (command === '@production' && node.dir !== folder)
    throw Error('Expected a deployment Git root')
  // Site lint and custom scripts may read agent instructions. All checks
  // independently include the verifier's executable modules in environment.
  const application = ['typecheck', 'test', 'e2e', '@production'].includes(command)
  const inputs = state.inputs(node.name, !application)
  return {
    inputs,
    key: hash([
      id(root, folder),
      command,
      environment,
      state.workspace,
      state.policy,
      inputs,
      Object.keys(inputs).map((name) => [name, state.edges[name]]),
      state.unknown,
    ]),
  }
}
const checks = plan().sort(
  (a, b) => Number(a.command === '@production') - Number(b.command === '@production'),
)
const summary = join(cache, 'verification.json')
const report = {
  target,
  startedAt: new Date().toISOString(),
  graph: initial.edges,
  unknown: initial.unknown,
  graphHash: initial.graphHash,
  policy: initial.policy,
  environment,
  checks: [],
}
const pending = []
for (const check of checks) {
  const { command, folder } = check
  const project = id(root, folder)
  const label = project + ' ' + command
  const { inputs, key } = fingerprint(initial, check)
  const path = slot(cache, check)
  const receipt = path + '.json'
  const log = path + '.log'
  const prior = load(receipt)
  const result = {
    project,
    command,
    key,
    inputs,
    log: log.slice(cache.length + 1),
    status: 'pending',
  }
  report.checks.push(result)
  if (
    !values.force &&
    prior?.key === key &&
    prior.status === 'passed' &&
    existsSync(log) &&
    prior.output === digest(readFileSync(log))
  ) {
    console.log('Cached pass:', label, prior.finishedAt)
    Object.assign(result, { status: 'cached', finishedAt: prior.finishedAt, output: prior.output })
  } else {
    console.log('Needs verification:', label)
    pending.push({ check, result, label, receipt, log })
  }
}
if (values.status && task === '@verify') {
  const last = load(summary)
  const matching = last?.target === target ? last : null
  console.log(
    'Last verification:',
    matching?.finishedAt ?? matching?.startedAt ?? 'none',
    matching?.status ?? '',
    initial.edges,
  )
}
const saveReport = () => {
  if (task === '@verify') save(summary, report)
}
async function run() {
  directory(cache)
  // A different branch of the graph must not invalidate an unchanged producer.
  const packages = new Map(initial.packages.map((pkg) => [id(root, pkg.folder), pkg]))
  prune(cache, (record) => {
    const pkg = packages.get(record.project)
    if (!pkg) return true
    const command = record.command
    if (command === '@production') {
      if (pkg.node.dir !== pkg.folder || !existsSync(join(pkg.folder, 'vercel.json'))) return true
    } else if (!Object.hasOwn(pkg.pkg.scripts ?? {}, command)) return true
    if (
      !Object.hasOwn(record.inputs, selected.node.name) &&
      !Object.hasOwn(initial.inputs(pkg.node.name), selected.node.name)
    )
      return false
    return record.key !== fingerprint(initial, { ...pkg, command }).key
  })
  report.status = 'running'
  saveReport()
  // A clean site build already runs the shared source checks and tsc.
  // Only split known scripts, never arbitrary package shell expressions.
  const siteBuild = checks.find((c) => c.command === '@production' && c.folder === configuredRoot)
  const covered = new Set()
  if (
    siteBuild &&
    ![...initial.nodes.values()].some((n) => n.untracked) &&
    JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).buildCommand === 'npm run build'
  ) {
    const scripts = siteBuild.pkg.scripts
    const prefix = scripts['build:check'] + ' && '
    for (const item of pending.filter((x) => x.check.folder === root)) {
      if (
        item.check.command === 'typecheck' &&
        scripts.typecheck === 'tsc --noEmit' &&
        scripts.build === 'node scripts/build-site.js'
      ) {
        covered.add(item)
      }
      if (
        item.check.command === 'lint' &&
        scripts.build === 'node scripts/build-site.js' &&
        scripts['build:check'] &&
        scripts.lint.startsWith(prefix)
      ) {
        item.remaining = scripts.lint.slice(prefix.length)
        covered.add(item)
      }
    }
  }

  async function execute(item) {
    const { check, result, label, receipt, log } = item
    directory(dirname(receipt))
    result.startedAt = new Date().toISOString()
    result.status = 'running'
    save(receipt, result)
    const fd = openSync(log, 'w')
    console.log('Running', label)
    try {
      const { command, folder } = check
      if (command === '@production') {
        await production(
          initial,
          check.node.name,
          fd,
          slot(cache, check) + '.work',
          environment,
          values.force,
          result,
        )
      } else if (covered.has(item)) {
        result.coverage = '@production'
        if (item.remaining)
          await commandLine(item.remaining, folder, fd, {
            ...process.env,
            PATH: join(folder, 'node_modules', '.bin') + delimiter + process.env.PATH,
          })
      } else {
        if (!Object.hasOwn(check.pkg.scripts ?? {}, command))
          throw Error('Unknown script: ' + command)
        await commandLine('corepack pnpm run ' + command, folder, fd)
      }
      result.status = 'completed'
    } catch (error) {
      result.status = 'failed'
      console.error('Verification failed:', label, log)
      throw error
    } finally {
      closeSync(fd)
      result.finishedAt = new Date().toISOString()
      result.output = digest(readFileSync(log))
      save(receipt, result)
      saveReport()
    }
  }

  // Dedicated production directories can overlap all local work. Let
  // readers finish before E2E scripts rebuild shared workspace packages.
  const builds = pending.filter((x) => x.check.command === '@production')
  const tests = pending.filter((x) => x.check.command === 'test')
  const readers = pending.filter((x) => !['@production', 'e2e', 'test'].includes(x.check.command))
  const browsers = pending.filter((x) => x.check.command === 'e2e')
  const failures = []
  const worker = async (queue) => {
    while (queue.length) {
      const item = queue.shift()
      try {
        await execute(item)
      } catch (error) {
        failures.push(error)
      }
    }
  }
  try {
    const pool = (queue, n) =>
      Promise.all(Array.from({ length: Math.min(queue.length, n) }, () => worker(queue)))
    const buildSlots = Math.min(builds.length, Math.max(0, jobs - 1))
    const local = async () => {
      // Vitest launches its own worker pool. Keep TypeScript and lint off
      // those cores until the time-sensitive unit tests finish.
      await pool(tests, Math.min(2, jobs - buildSlots))
      await pool(readers, jobs - buildSlots)
      await worker(browsers)
    }
    if (buildSlots) await Promise.all([pool(builds, buildSlots), local()])
    else {
      await local()
      await worker(builds)
    }
    const final = graph(root)
    const changed =
      initial.graphHash !== final.graphHash ||
      checks.some((check, i) => fingerprint(final, check).key !== report.checks[i].key)
    const sitePassed =
      !siteBuild ||
      ['cached', 'completed'].includes(report.checks[checks.indexOf(siteBuild)].status)
    for (const item of pending) {
      const { result, receipt, label } = item
      if (result.status !== 'completed') continue
      result.status = changed || (covered.has(item) && !sitePassed) ? 'aborted' : 'passed'
      save(receipt, result)
      if (result.status === 'passed') console.log('Passed:', label)
    }
    if (changed) throw Error('Inputs changed during verification; rerun')
    if (failures.length) throw new AggregateError(failures, 'Verification failed')
    report.status = 'passed'
  } catch (error) {
    for (const { result, receipt } of pending) {
      if (!['running', 'completed'].includes(result.status)) continue
      result.status = 'aborted'
      save(receipt, result)
    }
    report.status = 'failed'
    report.error = error.message
    throw error
  } finally {
    report.finishedAt = new Date().toISOString()
    saveReport()
  }
  if (task === '@verify') console.log('Automated checks complete:', summary)
}
if (!values.status) await run()
