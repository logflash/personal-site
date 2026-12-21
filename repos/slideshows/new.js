import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const slug = process.argv[2]
if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  console.error('Choose a lowercase name such as "my-talk".')
  process.exit(1)
}

const root = fileURLToPath(new URL('.', import.meta.url))
const template = join(root, 'template')
const deck = join(root, 'decks', slug)
// Reserve a new directory before copying so an existing talk can never be overwritten.
try {
  mkdirSync(deck)
} catch (error) {
  if (error.code !== 'EEXIST') throw error
  console.error(`The directory ${slug} already exists. Choose another name.`)
  process.exit(1)
}

const manifest = JSON.parse(readFileSync(join(template, 'package.json'), 'utf8'))
manifest.name = `${slug}-slides`
writeFileSync(join(deck, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
// The starter lives one level closer to shared/ than the generated talk.
for (const file of ['slides.md', 'style.css']) {
  const source = readFileSync(join(template, file), 'utf8')
  writeFileSync(join(deck, file), source.replaceAll('../shared/', '../../shared/'))
}
for (const file of ['index.html', 'components']) {
  cpSync(join(template, file), join(deck, file), { recursive: true })
}
console.log(`Edit repos/slideshows/decks/${slug}/slides.md and run`)
console.log('corepack pnpm install')
console.log(`corepack pnpm --filter ${manifest.name} dev`)
