import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('./run.js', import.meta.url))
function run(...args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })
}
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'eval-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, 'trial')
  mkdirSync(root)
  const git = (...args) => execFileSync('git', ['-C', root, ...args])
  git('init', '-q')
  function write(file, data) {
    const path = join(root, file)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, data)
  }
  function populate(key, text) {
    write('src/content/ui/labels.ts', text)
    for (const locale of ['en', 'es', 'ja'])
      write(
        'src/_gt/' + locale + '.json',
        JSON.stringify({ [key]: locale === 'en' ? text : locale, other: 'keep' }),
      )
  }
  populate('old', 'Invalid recording file')
  git('add', 'src')
  git(
    '-c',
    'user.email=test@example.invalid',
    '-c',
    'user.name=Fixture',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'fixture',
  )
  function card(id, ...flags) {
    const result = run(...flags, 'card', id, root)
    assert.equal(result.status, 0, result.stderr)
    const data = JSON.parse(result.stdout)
    for (const check of Object.values(data.checks))
      Object.assign(check, { verdict: 'pass', evidence: 'synthetic' })
    return data
  }
  function save(data) {
    const file = join(dir, data.id + '.json')
    writeFileSync(file, JSON.stringify(data))
    return file
  }
  return { populate, card, write, save, git }
}

test('checks point edits across catalogs, the index and unrelated keys', (t) => {
  const f = fixture(t)
  const path = f.save({ ...f.card('point'), skills: ['translate'] })
  const score = () => run('score', path)
  assert.match(score().stdout, /unexpected source/)
  f.populate('new', 'This recording file is invalid.')
  assert.equal(score().status, 0)
  f.write('src/_gt/ja.json', JSON.stringify({ new: 'ja', other: 'changed' }))
  assert.match(score().stdout, /unexpected source/)
  f.git('add', 'src')
  assert.match(score().stdout, /index changed/)
})

test('includes failed attempts and never imputes missing metrics', (t) => {
  const f = fixture(t)
  const a = f.save({
    ...f.card('negative'),
    skills: [],
    inputTokens: 70,
    outputTokens: 30,
    seconds: 2,
  })
  const b = { ...f.card('partial'), skills: [], inputTokens: 80, outputTokens: 20, seconds: 3 }
  const result = run('score', a, f.save(b))
  assert.equal(result.status, 1)
  assert.match(result.stdout, /1\/2 tokens\/success 200.0 seconds\/success 5.0/)
  assert.match(run('score', a, f.save({ ...b, inputTokens: null })).stdout, /tokens\/success n\/a/)
  f.write('unrelated', 'x')
  assert.match(run('score', a).stdout, /read-only trial changed/)
})

test('private cases require explicit selection and cannot silently change', (t) => {
  const f = fixture(t)
  const suite = {
    novel: { prompt: 'Assess this fixture.', checks: { result: 'Review evidence' }, skills: [] },
  }
  const file = f.save({ id: 'private' })
  const flags = ['--holdout', file]
  writeFileSync(file, JSON.stringify(suite))
  assert.notEqual(run('prompt', 'novel').status, 0)
  assert.equal(run(...flags, 'prompt', 'novel').stdout.trim(), suite.novel.prompt)
  const card = f.save({ ...f.card('novel', ...flags), skills: [] })
  assert.equal(run(...flags, 'score', card).status, 0)
  suite.novel.prompt = 'Different task'
  writeFileSync(file, JSON.stringify(suite))
  assert.match(run(...flags, 'score', card).stderr, /Case changed/)
})

test('multiple holdouts merge privately and reject ID and prompt collisions', (t) => {
  const f = fixture(t)
  const a = f.save({ id: 'suite-a' })
  const b = f.save({ id: 'suite-b' })
  const flags = ['--holdout', a, '--holdout', b]
  const suite = (path, id, prompt) =>
    writeFileSync(
      path,
      JSON.stringify({ [id]: { prompt, skills: [], checks: { result: 'Review evidence' } } }),
    )
  suite(a, 'first', 'First task')
  suite(b, 'second', 'Second task')
  const list = run(...flags, 'list')
  assert.equal(list.status, 0, list.stderr)
  assert.deepEqual(list.stdout.trim().split(/\r?\n/), ['first (none)', 'second (none)'])
  assert.equal(run(...flags, 'prompt', 'second').stdout.trim(), 'Second task')
  const cards = ['first', 'second'].map((id) => f.save({ ...f.card(id, ...flags), skills: [] }))
  assert.equal(run('--holdout', b, '--holdout', a, 'score', ...cards).status, 0)
  suite(b, 'first', 'Different task')
  assert.match(run(...flags, 'list').stderr, /Duplicate case ID/)
  suite(b, 'second', 'First task')
  assert.match(run(...flags, 'list').stderr, /Duplicate prompt/)
  suite(b, 'point', 'Different task')
  assert.match(run(...flags, 'list').stderr, /Duplicate case ID/)
  suite(b, 'second', run('prompt', 'point').stdout.trim())
  assert.match(run(...flags, 'list').stderr, /Duplicate prompt/)
})
