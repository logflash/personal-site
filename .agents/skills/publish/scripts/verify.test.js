import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  readdirSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { graph, topologicalOrder } from './graph.js'

test('release order is stable and rejects cycles', () => {
  const edges = { site: ['ui', 'core', 'tools'], ui: ['core'], tools: ['core'], core: [] }
  assert.deepEqual(
    topologicalOrder(Object.keys(edges), (k) => edges[k]),
    ['core', 'tools', 'ui', 'site'],
  )
  assert.deepEqual(
    topologicalOrder(['site', 'ui'], (k) => edges[k]),
    ['ui', 'site'],
  )
  edges.core = ['ui']
  assert.throws(() => topologicalOrder(Object.keys(edges), (k) => edges[k]), /cycle/)
})

test('verification checks dependencies first and reuses only unchanged passing checks', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'publish-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }))
  const scripts = join(root, '.agents', 'skills', 'publish', 'scripts')
  const events = join(root, '.git', 'events')
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  const write = (dir, file, value) => writeFileSync(join(dir, file), value)
  const init = (dir, name, deps = {}) => {
    mkdirSync(dir, { recursive: true })
    git(dir, 'init', '-q')
    write(
      dir,
      'package.json',
      JSON.stringify({
        name,
        type: 'module',
        private: name === 'site',
        packageManager: 'pnpm@10.34.5',
        scripts: {
          test: 'node check.cjs test',
          build: 'node check.cjs build',
          ...(name === 'site' ? { lint: 'node check.cjs lint' } : {}),
        },
        dependencies: deps,
      }),
    )
    write(
      dir,
      'check.cjs',
      `const fs=require('node:fs')
      const phase=process.argv[2]
      fs.appendFileSync(process.env.EVENT_LOG,phase+' ${name}\\n')
      if(phase==='build'){fs.mkdirSync('dist');fs.writeFileSync('dist/index.html','ok')}
      if(phase==='test'&&fs.existsSync('fail'))process.exit(1)`,
    )
  }
  function child(name, deps) {
    const dir = join(root, name)
    init(dir, name, deps)
    git(dir, 'add', '.')
    git(dir, '-c', 'user.name=Fixture', '-c', 'user.email=fixture', 'commit', '-qm', 'fixture')
    git(root, 'update-index', '--add', '--cacheinfo', '160000', git(dir, 'rev-parse', 'HEAD'), name)
    return dir
  }
  init(root, 'site')
  const rules = '.agents/\nAGENTS.md\nREADME.md\n'
  write(root, '.verifyignore', rules)
  cpSync(dirname(fileURLToPath(import.meta.url)), scripts, { recursive: true })
  write(dirname(scripts), '.gitignore', '/.cache/\n')
  const producer = child('producer')
  const consumer = child('consumer', { producer: '*' })
  for (const dir of [producer, consumer, root]) {
    write(dir, '.gitignore', '/scratch.log\n')
    write(dir, 'scratch.log', 'initial')
  }
  const deploy = JSON.stringify({
    installCommand: 'node check.cjs install',
    buildCommand: 'pnpm run build',
    outputDirectory: 'dist',
  })
  for (const repo of [producer, root]) {
    write(repo, 'vercel.json', deploy)
    git(repo, 'add', 'vercel.json')
  }
  write(producer, 'change', 'original')
  write(producer, 'removed', 'original')
  git(producer, 'add', 'change', 'removed')
  git(root, 'add', '.agents', 'package.json', 'check.cjs', '.verifyignore')
  const run = (...opts) =>
    execFileSync(process.execPath, [join(scripts, 'verify.js'), producer, '@verify', ...opts], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, EVENT_LOG: events },
      stdio: 'pipe',
    })
  const log = () => readFileSync(events, 'utf8').trim().split(/\r?\n/)
  run()
  for (const dir of [producer, consumer, root]) write(dir, 'scratch.log', 'changed')
  const expected = [
    'install producer',
    'install site',
    'test producer',
    'test consumer',
    'lint site',
    'test site',
    'build producer',
    'build site',
  ]
  assert.deepEqual(log().sort(), expected.sort())
  for (const name of ['producer', 'site'])
    assert.ok(log().indexOf('install ' + name) < log().indexOf('build ' + name))
  assert.doesNotMatch(run(), /Needs verification/)
  assert.equal(log().length, 8)
  // Both production exports must see the working copy, never the stale staged bytes.
  write(producer, 'change', 'unstaged')
  rmSync(join(producer, 'removed'))
  write(root, 'experiment', 'untracked')
  for (const dir of [producer, root]) {
    const prefix = dir === root ? 'producer/' : ''
    write(
      dir,
      'check.cjs',
      readFileSync(join(dir, 'check.cjs'), 'utf8') +
        `
      if(phase==='build'){
        if(fs.readFileSync('${prefix}change','utf8')!=='unstaged')process.exit(2)
        if(fs.existsSync('${prefix}removed')||fs.existsSync('experiment'))process.exit(3)
      }`,
    )
  }
  run()
  assert.deepEqual(log().slice(8).sort(), expected)
  assert.equal(git(producer, 'show', ':change'), 'original')
  assert.equal(git(producer, 'show', ':removed'), 'original')
  git(producer, 'add', 'change')
  assert.doesNotMatch(run('--status'), /Needs verification/)
  const planner = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, [join(scripts, 'release-order.js'), ...args], {
        cwd: root,
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    )
  assert.deepEqual(planner('producer'), { npm: ['producer'], git: ['producer', 'consumer', '.'] })
  assert.deepEqual(planner('consumer', 'producer').npm, ['producer', 'consumer'])
  assert.throws(() => planner('site'))
  write(dirname(scripts), 'SKILL.md', 'experimental')
  assert.deepEqual(
    run('--status')
      .split('\n')
      .filter((s) => s.startsWith('Needs verification:')),
    ['Needs verification: . lint'],
  )
  rmSync(join(dirname(scripts), 'SKILL.md'))
  for (const file of ['verify.js', 'production-build.js', 'graph.js', 'cache.js', 'workspace.js']) {
    const saved = readFileSync(join(scripts, file), 'utf8')
    write(scripts, file, saved + '\n// verifier edit')
    assert.doesNotMatch(run('--status'), /Cached pass/)
    write(scripts, file, saved)
  }
  assert.doesNotMatch(run('--status'), /Needs verification/)
  write(producer, 'README.md', 'docs only')
  const docs = run('--status')
  assert.match(docs, /Needs verification: . lint/)
  assert.equal(docs.match(/Needs verification:/g).length, 1)
  rmSync(join(producer, 'README.md'))
  write(root, '.verifyignore', rules + '.verifyignore\n')
  assert.doesNotMatch(run('--status'), /Cached pass/)
  write(root, '.verifyignore', rules)
  assert.doesNotMatch(run('--status'), /Needs verification/)
  const cache = join(dirname(scripts), '.cache')
  const clean = (repo, ...options) =>
    execFileSync(process.execPath, [join(scripts, 'verify.js'), repo, '@clean', ...options], {
      cwd: root,
      encoding: 'utf8',
    })
  assert.deepEqual(readdirSync(join(cache, 'producer')).sort(), [
    '@production.json',
    '@production.log',
    'test.json',
    'test.log',
  ])
  assert.equal(JSON.parse(readFileSync(join(cache, 'verification.json'))).status, 'passed')
  const added = child('new-consumer', { consumer: '*' })
  const current = graph(root)
  assert.ok(current.inputs('new-consumer').producer)
  assert.match(run('--status'), /Needs verification: new-consumer test/)
  const expanded = run()
  assert.match(expanded, /Cached pass: producer test/)
  assert.match(expanded, /Cached pass: consumer test/)
  assert.match(expanded, /Running new-consumer test/)
  assert.doesNotMatch(expanded, /Running (producer|consumer) test/)
  const stale = join(cache, 'obsolete')
  mkdirSync(stale)
  write(
    stale,
    'test.json',
    JSON.stringify({
      project: 'removed',
      command: 'test',
      inputs: { producer: 'old' },
      status: 'passed',
    }),
  )
  write(stale, 'test.log', 'obsolete')
  assert.doesNotMatch(run(), /Needs verification/)
  assert.ok(!existsSync(stale))
  write(producer, 'another', 'changed')
  const changed = run('--status')
  for (const name of ['producer', 'consumer', 'new-consumer', '.'])
    assert.ok(changed.includes('Needs verification: ' + name + ' test'))
  rmSync(join(producer, 'another'))
  assert.doesNotMatch(run('--status'), /Needs verification/)
  const unrelated = join(cache, 'other')
  mkdirSync(unrelated)
  write(unrelated, 'test.json', JSON.stringify({ inputs: { other: 'abc' }, status: 'passed' }))
  write(unrelated, 'test.log', 'keep')
  assert.match(clean(producer, '--status'), /Would clear:/)
  assert.ok(existsSync(join(cache, 'producer', 'test.log')))
  const beforeCleanup = log()
  clean(producer)
  assert.equal(clean(producer, '--status'), '')
  assert.ok(!existsSync(join(cache, 'producer')))
  const afterProducer = run('--status')
  assert.match(afterProducer, /Needs verification: producer test/)
  for (const name of ['consumer', 'new-consumer', '.'])
    assert.ok(afterProducer.includes('Cached pass: ' + name + ' test'))
  clean(consumer)
  const afterConsumer = run('--status')
  assert.match(afterConsumer, /Needs verification: consumer test/)
  assert.match(afterConsumer, /Cached pass: new-consumer test/)
  assert.ok(afterConsumer.includes('Cached pass: . @production'))
  clean(added)
  clean(root)
  assert.deepEqual(log(), beforeCleanup)
  assert.deepEqual(readdirSync(cache), ['other'])
  assert.equal(readFileSync(join(unrelated, 'test.log'), 'utf8'), 'keep')
  assert.doesNotMatch(run('--status'), /Cached pass/)
  // Run the original verifier against the temporary clone, outside its own repository.
  const helper = join(dirname(fileURLToPath(import.meta.url)), 'verify.js')
  execFileSync(process.execPath, [helper, root, 'test'], {
    cwd: root,
    env: { ...process.env, EVENT_LOG: events },
    stdio: 'pipe',
  })
  assert.ok(existsSync(join(root, '.git', 'publish-cache', 'site', 'test.json')))
  assert.deepEqual(readdirSync(cache), ['other'])
  write(consumer, 'fail', 'yes')
  git(consumer, 'add', 'fail')
  assert.throws(() => run())
  assert.match(run('--status'), /Needs verification: consumer test/)
  assert.ok(log().slice(beforeCleanup.length).includes('test consumer'))
  rmSync(join(dirname(scripts), '.cache'), { recursive: true })
  assert.doesNotMatch(run('--status'), /Cached pass/)
  write(
    added,
    'package.json',
    JSON.stringify({ name: 'new-consumer', dependencies: { unknown: 'workspace:*' } }),
  )
  assert.deepEqual(graph(root).unknown, ['unknown'])
})
