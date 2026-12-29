import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import { tsImport } from 'tsx/esm/api'
const { catalogCharacters } = await tsImport('../repos/mojilint/src/characters.ts', import.meta.url)

export async function japaneseFontText(projectRoot) {
  const catalog = JSON.parse(await readFile(resolve(projectRoot, 'src/_gt/ja.json'), 'utf8'))
  // Glyphflux needs one face for the entire mixed-script Japanese heading.
  return 'fMRIMac' + catalogCharacters(catalog, { extra: '日本語', nonAscii: true }).join('')
}
