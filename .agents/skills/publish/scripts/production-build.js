import { execFileSync, spawn } from 'node:child_process'
import { workspace } from './workspace.js'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync, lstatSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'

export const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
// Use the index for membership only. Copy current bytes, including partial edits
// and deletions, from this checkout and each initialized submodule.
function exportTracked(state, name, destination) {
  const node = state.nodes.get(name)
  for (const [file, expected] of node.tracked) {
    if (expected === null) continue
    const source = join(node.dir, file)
    const info = lstatSync(source)
    if (!info.isFile()) throw Error('Use a clean clone for non-regular input: ' + source)
    const bytes = readFileSync(source)
    if (createHash('sha256').update(bytes).digest('hex') !== expected)
      throw Error('Tracked input changed during export: ' + source)
    const output = join(destination, file)
    mkdirSync(dirname(output), { recursive: true })
    writeFileSync(output, bytes, { mode: info.mode })
  }
  for (const child of node.children) {
    exportTracked(state, child, join(destination, relative(node.dir, state.nodes.get(child).dir)))
  }
}

export function commandLine(command, cwd, fd, env = process.env) {
  return new Promise((accept, reject) => {
    const child = spawn(command, {
      cwd,
      shell: true,
      windowsHide: true,
      env,
      stdio: ['ignore', fd, fd],
    })
    child.once('error', reject)
    child.once('close', (code, signal) => {
      if (code === 0) accept()
      else reject(Error('Command failed (' + (signal ?? code) + '): ' + command))
    })
  })
}

// Only plain pinned frozen installs can reuse a dependency tree. Any
// configuration, lock, patch, toolchain or package change resets the tree.
function installInputs(state, name, environment) {
  const files = []
  const folders = []
  let eligible = true
  function visit(node) {
    const prefix = relative(state.nodes.get(name).dir, node.dir)
    for (const [file, hash] of node.tracked) {
      if (!hash) continue
      if (
        /(^|\/)(package.json|pnpm-lock.yaml|pnpm-workspace.yaml|vercel.json|\.npmrc|\.pnpmfile\.[^/]+)$|\.patch$/.test(
          file,
        )
      )
        files.push([prefix, file, hash])
      if (file === 'package.json' || file.endsWith('/package.json')) {
        folders.push(join(prefix, dirname(file)))
        const pkg = JSON.parse(readFileSync(join(node.dir, file), 'utf8'))
        if (
          ['preinstall', 'install', 'postinstall', 'prepare', 'pnpm:devPreinstall'].some(
            (s) => pkg.scripts?.[s],
          )
        )
          eligible = false
      }
    }
    for (const child of node.children) visit(state.nodes.get(child))
  }
  visit(state.nodes.get(name))
  return {
    folders,
    key:
      eligible &&
      createHash('sha256')
        .update(JSON.stringify([environment, files]))
        .digest('hex'),
  }
}

export async function production(state, name, fd, file, environment, force, result) {
  const node = state.nodes.get(name)
  const { folders, key } = installInputs(state, name, environment)
  const config = JSON.parse(readFileSync(join(node.dir, 'vercel.json'), 'utf8'))
  const { installCommand, buildCommand, outputDirectory } = config
  if (!installCommand || !buildCommand || !outputDirectory)
    throw Error('Expected explicit Vercel install and build settings')
  const install = installCommand.replace(/^git submodule update --init --recursive\s*&&\s*/, '')
  const pinned = /^pnpm@\d+\.\d+\.\d+/.test(
    JSON.parse(readFileSync(join(node.dir, 'package.json'), 'utf8')).packageManager,
  )
  const reuse = pinned && /^(corepack )?pnpm install --frozen-lockfile$/.test(install)
  const work = await workspace(file, reuse && key, folders, force)
  const { dir } = work
  let success = false
  try {
    exportTracked(state, name, dir)
    const command = (value) => (pinned ? value.replace(/^pnpm(?=\s)/, 'corepack pnpm') : value)
    const output = resolve(dir, outputDirectory)
    const path = relative(dir, output)
    if (!path || isAbsolute(path) || path.startsWith('..') || existsSync(output))
      throw Error('Expected a new output directory under the build root')
    result.reusedInstall = work.reused
    const start = performance.now()
    await commandLine(command(install), dir, fd)
    result.installMs = Math.round(performance.now() - start)
    work.installed()
    await commandLine(command(buildCommand), dir, fd, {
      ...process.env,
      PUBLISH_BUILD_CACHE: work.assets,
    })
    result.buildMs = Math.round(performance.now() - start) - result.installMs
    if (!readdirSync(output).length) throw Error('Empty build output')
    success = true
  } finally {
    await work.finish(success)
  }
}
