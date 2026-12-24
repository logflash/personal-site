import { execFileSync, execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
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

export function prepareBuild(state, name, fd) {
  const dir = mkdtempSync(join(tmpdir(), 'publish-build-'))
  try {
    exportTracked(state, name, dir)
    const config = JSON.parse(readFileSync(join(dir, 'vercel.json'), 'utf8'))
    const { installCommand, buildCommand, outputDirectory } = config
    if (!installCommand || !buildCommand || !outputDirectory) {
      throw Error('Expected explicit Vercel install, build and output settings')
    }
    // The tracked submodule trees are already present. No remote clones or Git metadata here.
    const install = installCommand.replace(/^git submodule update --init --recursive\s*&&\s*/, '')
    // Vercel provides a pnpm shim. Match the package's pinned version even
    // when the local machine exposes only Corepack.
    const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    const command = (value) =>
      manifest.packageManager?.startsWith('pnpm@')
        ? value.replace(/^pnpm(?=\s)/, 'corepack pnpm')
        : value
    const output = resolve(dir, outputDirectory)
    const path = relative(dir, output)
    if (!path || isAbsolute(path) || path.startsWith('..') || existsSync(output)) {
      throw Error('Expected a new output directory under the build root')
    }
    execSync(command(install), { cwd: dir, stdio: ['ignore', fd, fd] })
    return {
      run(log) {
        execSync(command(buildCommand), { cwd: dir, stdio: ['ignore', log, log] })
        if (!readdirSync(output).length) throw Error('Empty build output')
      },
      cleanup() {
        rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
      },
    }
  } catch (error) {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
    throw error
  }
}
