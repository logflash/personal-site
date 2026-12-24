import { randomUUID } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { load, save } from './cache.js'

// pnpm creates absolute junctions on Windows. Keep a stable path outside
// the enclosing workspace, with a private marker before any recursive removal.
function owned(record) {
  if (!/^publish-build-[a-zA-Z0-9]{6}$/.test(record?.name)) throw Error('Invalid build directory')
  const parent = resolve(tmpdir())
  const path = join(parent, record.name)
  if (!existsSync(path)) return
  if (
    dirname(path) !== parent ||
    !lstatSync(path).isDirectory() ||
    readFileSync(join(path, '.owner'), 'utf8') !== record.owner
  )
    throw Error('Unexpected build directory: ' + path)
  return path
}

async function removeWorkspace(file, preview) {
  if (!existsSync(file)) return
  const path = owned(load(file))
  console.log(preview ? 'Would clear:' : 'Clearing:', path ?? file)
  if (preview) return
  if (path) await rm(path, { recursive: true, force: true, maxRetries: 3 })
  unlinkSync(file)
}

export async function discard(file, preview = false) {
  await removeWorkspace(file + '.previous', preview)
  await removeWorkspace(file, preview)
}

// Keep only package installs. Never retain source files or previous build outputs.
function reset(dir, packages) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory() && !entry.isSymbolicLink()) {
      if (entry.name === 'node_modules' && packages.has(dir)) {
        for (const name of ['.vite', '.vite-temp', '.cache'])
          rmSync(join(path, name), { recursive: true, force: true, maxRetries: 3 })
        continue
      }
      if (packages.has(path)) {
        reset(path, packages)
        continue
      }
    }
    rmSync(path, { recursive: true, force: true, maxRetries: 3 })
  }
}

export async function workspace(file, key, folders, force) {
  const previous = file + '.previous'
  await removeWorkspace(previous, false)
  const prior = load(file)
  let path = prior && !force && key && prior.ready && prior.key === key && owned(prior)
  if (!path) {
    // Keep separate ownership records until the old directory is gone.
    // Reclaim it during compilation, after the disk-heavy frozen install.
    if (existsSync(file)) {
      owned(prior)
      renameSync(file, previous)
    }
    path = mkdtempSync(join(tmpdir(), 'publish-build-'))
    const owner = randomUUID()
    writeFileSync(join(path, '.owner'), owner)
    save(file, { name: basename(path), owner, key })
  }
  const record = load(file)
  save(file, { ...record, ready: false })
  const dir = join(path, 'tree')
  if (!existsSync(dir)) mkdirSync(dir)
  if (!lstatSync(dir).isDirectory()) throw Error('Unexpected build tree')
  const keep = new Set([dir])
  for (const folder of folders) {
    for (let p = join(dir, folder); p !== dir; p = dirname(p)) keep.add(p)
  }
  let retiring
  return {
    dir,
    assets: join(path, 'assets'),
    reused: Boolean(path && record.ready),
    installed() {
      retiring = removeWorkspace(previous, false).catch((error) => error)
    },
    async finish(success) {
      const error = await retiring
      if (error) throw error
      if (!success || !key) return discard(file)
      if (!lstatSync(dir).isDirectory()) throw Error('Unexpected build tree')
      reset(dir, keep)
      save(file, { ...record, ready: true })
    },
  }
}
