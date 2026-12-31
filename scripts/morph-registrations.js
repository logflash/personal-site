import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { stableStringify } from '../repos/glyphflux/dist/compiler/index.mjs'

const path = 'glyphflux.registrations.json'
// Track the search and all pixel math used by its reference renderer.
// Ignore checkout line endings so the table is portable to Vercel.
const engine = createHash('sha256')
for (const file of [
  'compiler/sdfCorrespondence.ts',
  'sdf-runtime/index.ts',
  'sdf-runtime/math.ts',
]) {
  const code = await readFile('repos/glyphflux/src/' + file, 'utf8')
  engine.update(code.replaceAll('\r\n', '\n')).update('\0')
}
const revision = engine.digest('hex')

// Registration consumes the two ordered distance fields, not a character,
// font filename or glyph index. Layout and shaping are always recomputed.
export function registrationKey({ size, maximumDistance, source, target }) {
  return createHash('sha256')
    .update(JSON.stringify([size, maximumDistance]))
    .update(source.distance)
    .update(target.distance)
    .digest('hex')
}

function checksum(entries) {
  return createHash('sha256').update(stableStringify({ revision, entries })).digest('hex')
}

export async function saveRegistrations(registrations) {
  const entries = Object.fromEntries(registrations)
  const table = { revision, checksum: checksum(entries), entries }
  const { format } = await import('oxfmt')
  const { code, errors } = await format(path, stableStringify(table), { printWidth: 100 })
  if (errors.length) throw new Error('Could not format Glyphflux registrations')
  await writeFile(path, code)
}

export async function loadRegistrations() {
  try {
    const table = JSON.parse(await readFile(path, 'utf8'))
    if (table?.revision === revision && table.entries && checksum(table.entries) === table.checksum)
      return new Map(Object.entries(table.entries))
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
  }
  console.warn('Recomputing Glyphflux registrations. Run npm run morphs:refresh to save them.')
  return new Map()
}
