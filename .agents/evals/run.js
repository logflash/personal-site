// Only the prompt goes to the agent. Keep the checkout until scoring.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, realpathSync } from 'node:fs'
import { relative, isAbsolute, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { start, grade } from './grade.js'

const read = (path) => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
const argv = process.argv.slice(2)
const holdout = argv[0] === '--holdout'
const publicCases = read(new URL('./cases.json', import.meta.url))
const cases = holdout ? Object.create(null) : publicCases
if (holdout) {
  const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url)))
  const prompts = new Set(Object.values(publicCases).map((test) => test.prompt))
  while (argv[0] === '--holdout') {
    assert.ok(argv[1] && argv[1] !== '--holdout', 'Expected a file after --holdout')
    const file = realpathSync(argv[1])
    const rel = relative(root, file)
    assert.ok(
      isAbsolute(rel) || rel.startsWith('..' + sep),
      'Keep holdouts outside this repository',
    )
    for (const [id, test] of Object.entries(read(file))) {
      assert.ok(
        !Object.hasOwn(publicCases, id) && !Object.hasOwn(cases, id),
        'Duplicate case ID: ' + id,
      )
      assert.ok(!prompts.has(test.prompt), 'Duplicate prompt for case: ' + id)
      prompts.add(test.prompt)
      cases[id] = test
    }
    argv.splice(0, 2)
  }
}
const [command = 'list', ...args] = argv
function getCase(id) {
  assert.ok(Object.hasOwn(cases, id), 'Unknown case')
  const test = cases[id]
  assert.ok(test.prompt.trim() && Array.isArray(test.skills) && Object.keys(test.checks).length)
  return test
}
const revision = (test) =>
  createHash('sha256').update(JSON.stringify({ holdout, test })).digest('hex')

function score(path) {
  const run = read(path)
  const test = getCase(run.id)
  assert.equal(run.revision, revision(test), 'Case changed since trial')
  assert.ok(['baseline', 'candidate'].includes(run.mode))
  assert.ok(Array.isArray(run.skills), 'List the repository skills used, or []')
  const expected = run.mode === 'baseline' ? [] : test.skills
  const missed = []
  if (JSON.stringify([...new Set(run.skills)].sort()) !== JSON.stringify([...expected].sort()))
    missed.push('routing mismatch')
  const error = grade(run.trial, test)
  if (error) missed.push(error)
  assert.deepEqual(Object.keys(run.checks).sort(), Object.keys(test.checks).sort())
  for (const [id, result] of Object.entries(run.checks)) {
    assert.equal(result.criterion, test.checks[id])
    assert.ok(['pass', 'fail', 'blocked'].includes(result.verdict), 'Missing verdict for ' + id)
    assert.ok(
      typeof result.evidence === 'string' && result.evidence.trim(),
      'Missing evidence for ' + id,
    )
    if (result.verdict !== 'pass') missed.push(id + ' ' + result.verdict)
  }
  const { inputTokens, outputTokens, seconds } = run
  for (const n of [inputTokens, outputTokens])
    assert.ok(n == null || (Number.isSafeInteger(n) && n >= 0), 'Invalid token count')
  assert.ok(seconds == null || (Number.isFinite(seconds) && seconds > 0), 'Invalid elapsed seconds')
  const passed = !missed.length
  if (!passed) process.exitCode = 1
  console.log(
    run.id,
    run.mode,
    passed ? 'PASS' : 'FAIL',
    ...missed,
    'input',
    inputTokens ?? '?',
    'output',
    outputTokens ?? '?',
    'seconds',
    seconds ?? '?',
  )
  return { ...run, passed }
}

if (command === 'list') {
  for (const id of Object.keys(cases)) {
    const test = getCase(id)
    for (const skill of test.skills) {
      assert.match(skill, /^[a-z0-9-]+$/)
      const body = readFileSync(
        new URL('../skills/' + skill + '/SKILL.md', import.meta.url),
        'utf8',
      )
      assert.ok(body.split(/\r?\n/).includes('name: ' + skill))
    }
    console.log(id, test.skills.join(', ') || '(none)')
  }
} else if (command === 'prompt') {
  const prompt = getCase(args[0]).prompt
  console.log(args[1] === 'baseline' ? prompt.replace(/^\$[\w-]+\s*(?:—\s*)?/, '') : prompt)
} else if (command === 'card') {
  const [id, directory, mode = 'candidate'] = args
  const test = getCase(id)
  const trial = start(directory)
  const checks = Object.fromEntries(
    Object.entries(test.checks).map(([key, criterion]) => [
      key,
      { criterion, verdict: '', evidence: '' },
    ]),
  )
  console.log(
    JSON.stringify(
      {
        id,
        mode,
        revision: revision(test),
        trial,
        skills: null,
        inputTokens: null,
        outputTokens: null,
        seconds: null,
        checks,
      },
      null,
      2,
    ),
  )
} else if (command === 'score' && args.length) {
  const runs = args.map(score)
  for (const mode of ['candidate', 'baseline']) {
    const group = runs.filter((r) => r.mode === mode)
    if (!group.length) continue
    const successes = group.filter((r) => r.passed).length
    const cost = (key) =>
      successes && group.every((r) => r[key] != null)
        ? group.reduce((sum, r) => sum + r[key], 0) / successes
        : null
    const tokens =
      cost('inputTokens') == null || cost('outputTokens') == null
        ? null
        : cost('inputTokens') + cost('outputTokens')
    console.log(
      mode,
      successes + '/' + group.length,
      'tokens/success',
      tokens?.toFixed(1) ?? 'n/a',
      'seconds/success',
      cost('seconds')?.toFixed(1) ?? 'n/a',
    )
  }
} else
  throw Error(
    'Use [--holdout file]... list | prompt <id> [baseline] | card <id> <checkout> [baseline] | score <card> ...',
  )
