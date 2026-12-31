import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const inputs = [
  'src/content/mdx/Resume.mdx',
  'src/content/ui/labels.ts',
  'resume/main.typ',
  'resume/render.typ',
  'resume/template.typ',
  'resume/i18n.js',
  'resume/content.js',
  'gt.config.json',
]

export async function resumeInputHash(locale = 'en') {
  const hash = createHash('sha256')
  const icons = (await readdir(new URL('resume/assets/', root)))
    .filter((file) => file.endsWith('.svg'))
    .sort()
    .map((file) => 'resume/assets/' + file)
  for (const path of [...inputs, ...icons, 'src/_gt/en.json', `src/_gt/${locale}.json`]) {
    hash
      .update(path)
      .update('\0')
      .update(await readFile(new URL(path, root)))
      .update('\0')
  }
  return hash.digest('hex')
}
