import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { brotliCompress, brotliDecompressSync, constants } from 'node:zlib'
import { promisify } from 'node:util'
import {
  buildGlyphflux,
  compileGlyphflux,
  discoverGlyphfluxText,
  loadGlyphfluxConfig,
} from '../repos/glyphflux/dist/build/index.mjs'
import { splitGlyphfluxManifests, splitManifest } from './split-glyphflux-manifests.js'
import { loadRegistrations, registrationKey, saveRegistrations } from './morph-registrations.js'

const compress = promisify(brotliCompress)
const loaded = await loadGlyphfluxConfig()
const { config } = loaded
const locales = [config.defaultLocale, ...config.locales]
const defaultCache = process.env.VERCEL === '1' ? '.vercel/cache' : 'node_modules/.cache'
const cacheDir = join(process.env.PUBLISH_BUILD_CACHE ?? defaultCache, 'site-morphs')
const digest = (data) => createHash('sha256').update(data).digest('hex')
const refresh = process.argv.includes('--refresh')

const known = await loadRegistrations()

async function build() {
  const used = new Map()
  let misses = 0
  const manifests = await compileGlyphflux({
    outlineCache: 'glyphflux.outlines',
    cacheRegistration(pair, compute) {
      const key = registrationKey(pair)
      let regions = used.get(key) ?? known.get(key)
      if (!regions) {
        regions = compute()
        misses++
      }
      used.set(key, regions)
      return regions
    },
  })
  if (refresh) await saveRegistrations(used)
  console.log(`Glyphflux registrations: ${used.size - misses} reused, ${misses} computed`)
  const pairs = new Map()
  for (const [locale, manifest] of manifests) {
    pairs.set(locale, splitManifest(manifest))
    manifests.delete(locale)
  }
  return pairs
}

// Cache the compiler's inputs, not the entire website. Rediscover the headings
// on each build so added and deleted documents participate in validation.
async function compilerKey() {
  const { sources } = await discoverGlyphfluxText(loaded)
  // Match the compiler's value lookup, including duplicate English matches.
  // An unrelated description edit must not evict every compiled heading.
  const catalogs = await Promise.all(
    locales.map(async (locale) =>
      JSON.parse(await readFile(config.catalogs.path.replaceAll('[locale]', locale), 'utf8')),
    ),
  )
  const headings = Object.keys(catalogs[0])
    .filter((key) => sources.includes(catalogs[0][key]))
    .sort()
    .map((key) => [key, ...catalogs.map((catalog) => catalog[key])])
  const dist = 'repos/glyphflux/dist'
  const files = [
    'scripts/build-morphs.js',
    'scripts/split-glyphflux-manifests.js',
    'scripts/morph-registrations.js',
    'glyphflux.config.json',
    'pnpm-lock.yaml',
    ...Object.values(config.fonts)
      .flat()
      .map((f) => (typeof f === 'string' ? f : f.file)),
    ...(await readdir(dist, { recursive: true }))
      .filter((f) => /\.[cm]?js$/.test(f))
      .sort()
      .map((f) => join(dist, f)),
  ]
  const hashes = await Promise.all(files.map(async (f) => [f, digest(await readFile(f))]))
  return digest(
    JSON.stringify([
      process.versions,
      process.platform,
      process.arch,
      sources,
      headings,
      hashes,
      [...known],
    ]),
  )
}

// Cache the finished chunks, grouped by locale for compression. Only the
// small table of byte lengths is JSON. Warm builds never parse glyph data.
async function restore(key) {
  const pairs = new Map()
  try {
    const index = JSON.parse(await readFile(join(cacheDir, 'index.json'), 'utf8'))
    if (index?.key !== key) return
    for (const [i, locale] of locales.entries()) {
      const packed = await readFile(join(cacheDir, locale + '.br'))
      const entry = index.hashes?.[i]
      if (digest(packed) !== entry?.packed) return
      const data = brotliDecompressSync(packed)
      if (digest(data) !== entry.raw) return
      const end = data.indexOf(10)
      const sizes = JSON.parse(data.toString('utf8', 0, end))
      let offset = end + 1
      const group = new Map()
      for (const [id, lengths] of sizes) {
        group.set(
          id,
          lengths.map((length) => {
            const part = data.subarray(offset, offset + length)
            offset += length
            return part
          }),
        )
      }
      if (offset !== data.length) return
      pairs.set(locale, group)
    }
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return
    throw error
  }
  console.log('Reused verified Glyphflux chunks')
  return pairs
}

async function save(key, pairs) {
  await mkdir(cacheDir, { recursive: true })
  const hashes = []
  for (const locale of locales) {
    const group = pairs.get(locale)
    const sizes = Array.from(group, ([id, parts]) => [id, parts.map((part) => part.length)])
    const data = Buffer.concat([
      Buffer.from(JSON.stringify(sizes) + '\n'),
      ...[...group.values()].flat(),
    ])
    const packed = await compress(data, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: 3,
        [constants.BROTLI_PARAM_LGWIN]: 24,
      },
    })
    hashes.push({ raw: digest(data), packed: digest(packed) })
    await writeFile(join(cacheDir, locale + '.br'), packed)
  }
  await writeFile(join(cacheDir, 'index.json'), JSON.stringify({ key, hashes }))
}

if (config.output.runtimeModule || !config.catalogs) {
  await buildGlyphflux()
  await splitGlyphfluxManifests()
} else {
  const key = refresh ? undefined : await compilerKey()
  const cached = key && (await restore(key))
  const pairs = cached ?? (await build())
  await Promise.all([
    splitGlyphfluxManifests(process.cwd(), pairs),
    key && !cached && save(key, pairs),
  ])
}
