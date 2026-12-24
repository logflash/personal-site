import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir, rm, mkdtemp, readdir } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { basename, join } from 'node:path'
import { Worker, workerData, isMainThread } from 'node:worker_threads'
import {
  buildGlyphflux,
  discoverGlyphfluxText,
  loadGlyphfluxConfig,
} from '../repos/glyphflux/dist/build/index.mjs'
import { stableStringify } from '../repos/glyphflux/dist/compiler/index.mjs'
import { splitGlyphfluxManifests } from './split-glyphflux-manifests.js'

const loaded = await loadGlyphfluxConfig()
const { config } = loaded
const locales = [config.defaultLocale, ...config.locales]
const manifest = (pattern, locale) => pattern.replaceAll('[locale]', locale)
const cacheDir = join(process.env.PUBLISH_BUILD_CACHE ?? 'node_modules/.cache', 'site-morphs')
const digest = (data) => createHash('sha256').update(data).digest('hex')

// Cache the compiler's inputs, not the entire website. Rediscover the headings
// on each build so added and deleted documents participate in validation.
async function compilerKey() {
  const { sources } = await discoverGlyphfluxText(loaded)
  const dist = 'repos/glyphflux/dist'
  const files = [
    'scripts/build-morphs.js',
    'glyphflux.config.json',
    'pnpm-lock.yaml',
    ...Object.values(config.fonts)
      .flat()
      .map((f) => (typeof f === 'string' ? f : f.file)),
    ...locales.map((locale) => config.catalogs.path.replaceAll('[locale]', locale)),
    ...(await readdir(dist, { recursive: true }))
      .filter((f) => /\.[cm]?js$/.test(f))
      .sort()
      .map((f) => join(dist, f)),
  ]
  const hashes = await Promise.all(files.map(async (f) => [f, digest(await readFile(f))]))
  return digest(JSON.stringify([process.versions, process.platform, process.arch, sources, hashes]))
}

async function restore(key) {
  let bytes
  try {
    const index = JSON.parse(await readFile(join(cacheDir, 'index.json'), 'utf8'))
    if (index?.key !== key) return false
    bytes = await Promise.all(locales.map((locale) => readFile(join(cacheDir, locale + '.json'))))
    if (!bytes.every((data, i) => digest(data) === index.hashes?.[i])) return false
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return false
    throw error
  }
  await mkdir('tmp/glyphflux', { recursive: true })
  for (const [i, locale] of locales.entries())
    await writeFile(manifest(config.output.manifests, locale), bytes[i])
  console.log('Reused verified Glyphflux manifests')
  return true
}

async function save(key) {
  await mkdir(cacheDir, { recursive: true })
  const hashes = []
  for (const locale of locales) {
    const data = await readFile(manifest(config.output.manifests, locale))
    hashes.push(digest(data))
    await writeFile(join(cacheDir, locale + '.json'), data)
  }
  await writeFile(join(cacheDir, 'index.json'), JSON.stringify({ key, hashes }))
}

function compile(data) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: data })
    worker.once('error', reject)
    worker.once('exit', (code) =>
      code ? reject(new Error(`Glyphflux worker exited ${code}`)) : resolve(),
    )
  })
}

async function parallel(groups) {
  await mkdir('tmp/glyphflux', { recursive: true })
  const dir = await mkdtemp('tmp/glyphflux/build-')
  const outputs = groups.map((_, i) => `${dir}/${i}-[locale].json`)
  try {
    const results = await Promise.allSettled(
      groups.map((morphs, i) => compile({ morphs, manifests: outputs[i], index: i, dir })),
    )
    for (const result of results) if (result.status === 'rejected') throw result.reason
    for (const locale of locales) {
      const merged = { version: 2, outlines: {}, sdfMorphs: {} }
      for (const path of outputs) {
        const part = JSON.parse(await readFile(manifest(path, locale), 'utf8'))
        if (part.version !== 2) throw new Error('Unexpected Glyphflux manifest version')
        Object.assign(merged.outlines, part.outlines)
        Object.assign(merged.sdfMorphs, part.sdfMorphs)
      }
      await writeFile(manifest(config.output.manifests, locale), stableStringify(merged) + '\n')
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

if (!isMainThread) {
  // Glyphflux resolves all paths relative to the configuration file.
  const { morphs, manifests, index, dir } = workerData
  const file = `.glyphflux-${basename(dir)}-${index}.local`
  await writeFile(file, JSON.stringify({ ...config, morphs, output: { manifests } }), {
    flag: 'wx',
  })
  try {
    await buildGlyphflux({ config: file })
  } finally {
    await rm(file)
  }
} else if (config.output.runtimeModule || !config.catalogs) {
  await buildGlyphflux()
  await splitGlyphfluxManifests()
} else {
  // Each instance pair owns disjoint manifest keys. Keep all locales together
  // so shared strings use exactly the same language and shaping as the CLI.
  const variants = (instance) =>
    instance.weights.flatMap((weight) =>
      instance.opticalSizes.map((size) => ({
        ...instance,
        weights: [weight],
        opticalSizes: [size],
      })),
    )
  const pairs = config.morphs.flatMap((m) =>
    variants(m.source).flatMap((source) =>
      variants(m.target).map((target) => ({ ...m, source, target })),
    ),
  )
  // Leave capacity for the other build stages. On two cores the single
  // compiler avoids duplicate font parsing and serialization across workers.
  const jobs = Math.min(availableParallelism(), Number(process.env.SITE_BUILD_JOBS ?? 6))
  const count = Math.min(4, Math.max(1, jobs - 1), pairs.length)
  const key = await compilerKey()
  if (!(await restore(key))) {
    if (count < 2) await buildGlyphflux()
    else
      await parallel(
        Array.from({ length: count }, (_, i) => pairs.filter((_, j) => j % count === i)),
      )
    await save(key)
  }
  await splitGlyphfluxManifests()
}
