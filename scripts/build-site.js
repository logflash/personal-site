import { spawn } from 'node:child_process'
import { cp, mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { availableParallelism } from 'node:os'

// Run inside the package script's PATH on both Windows and Vercel.
const requested = Number(process.env.SITE_BUILD_JOBS ?? 6)
if (!Number.isInteger(requested) || requested < 1)
  throw new Error('SITE_BUILD_JOBS must be a positive integer')
const limit = Math.min(6, availableParallelism(), requested)
// Vite sets NODE_ENV during config resolution. Queued builds must inherit
// the same environment as the ones started before Vite loaded.
const env = { ...process.env }
const queue = []
let active = 0
async function run(command, priority = false) {
  if (active >= limit || queue.length)
    await new Promise((resolve) => (priority ? queue.unshift(resolve) : queue.push(resolve)))
  active++
  const start = performance.now()
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(command, { shell: true, stdio: 'inherit', windowsHide: true, env })
      child.once('error', reject)
      child.once('close', (code, signal) => {
        if (code === 0) resolve()
        else reject(new Error(`${command} failed (${signal ?? code})`))
      })
    })
    console.log(`[build] ${command} ${((performance.now() - start) / 1000).toFixed(2)}s`)
  } finally {
    active--
    // Let the dependent compiler enter the queue before starting a deck.
    if (queue.length) setImmediate(() => queue.shift()?.())
  }
}

function decks(output) {
  return ['mmsleep', 'llm-arch', 'template'].map((deck) =>
    run(
      `corepack pnpm --filter ${deck}-slides run build --base /slides/${deck}/ --out ${deck === 'template' ? '../../..' : '../../../..'}/${output}/${deck}`,
    ),
  )
}

async function complete(tasks) {
  const results = await Promise.allSettled(tasks)
  for (const result of results) if (result.status === 'rejected') throw result.reason
}

async function site() {
  // Vite empties dist/client. Stage the decks elsewhere until that build finishes.
  await mkdir('tmp', { recursive: true })
  const staging = await mkdtemp('tmp/slides-')
  try {
    const library = run('corepack pnpm --filter glyphflux build')
    // Resolve Vite's config and generate the route tree while the glyph
    // compiler is still running. Bundling waits for all generated files.
    const builder = run('npm run build:check').then(async () => {
      const { createBuilder } = await import('vite')
      return createBuilder({}, null)
    })
    await complete([
      // Start the longest CPU task as soon as the compiler is available.
      library.then(() => run('node scripts/build-morphs.js', true)),
      library.then(() => run('corepack pnpm --filter gt-rrweb build')),
      builder,
      run('node resume/build.js && node resume/check.js && node scripts/sitemap.mjs'),
      ...decks(staging),
    ])
    const app = await builder
    if (limit === 1) {
      await app.buildApp()
      await run('tsc --noEmit')
    } else {
      await complete([app.buildApp(), run('tsc --noEmit')])
    }
    const destination = 'dist/client/slides'
    try {
      await rename(staging, destination)
    } catch (error) {
      // Windows can block directory renames while files are open for reading.
      if (process.platform !== 'win32' || error.code !== 'EPERM') throw error
      await cp(staging, destination, { recursive: true, force: false, errorOnExist: true })
    }
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}
if (process.argv.includes('--slides')) await complete(decks('dist/client/slides'))
else await site()
