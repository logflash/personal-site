import { readdir, readFile, writeFile } from 'node:fs/promises'
import { resumeLocales, resumePaths } from '../resume/i18n.js'

const origin = 'https://ianhenriques.com'
const entries = []

function add(url, alternatives = {}, avatar = false) {
  const lines = ['  <url>', `    <loc>${url}</loc>`]
  for (const [lang, href] of Object.entries(alternatives)) {
    lines.push(`    <xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>`)
  }
  if (avatar)
    lines.push(`    <image:image><image:loc>${origin}/avatar.png</image:loc></image:image>`)
  entries.push([...lines, '  </url>'].join('\n'))
}

function localized(path, avatar = false) {
  const urls = Object.fromEntries(resumeLocales.map((lang) => [lang, origin + path(lang)]))
  const alternatives = { ...urls, 'x-default': urls[resumeLocales[0]] }
  for (const url of Object.values(urls)) add(url, alternatives, avatar)
}

// TanStack file routes use a trailing underscore to escape a layout.
// Layout and index files describe the same public URL.
const pages = new Set()
for (const file of await readdir('src/routes')) {
  if (!/^\$locale_?(?:\.[\w-]+)*\.tsx$/.test(file)) continue
  const path = file
    .replace(/\.tsx$/, '')
    .replace(/\.index$/, '')
    .split('.')
    .slice(1)
  pages.add(path.map((part) => '/' + part.replace(/_$/, '')).join(''))
}
for (const suffix of [...pages].sort()) localized((lang) => '/' + lang + suffix, !suffix)

const resumes = resumeLocales.map((lang) => resumePaths(lang).pdf)
localized((lang) => '/' + resumePaths(lang).pdf)
// Standalone reports live at the public root. Embedded slide decks are separate.
for (const file of (await readdir('public')).sort()) {
  if (file.endsWith('.pdf') && !resumes.includes(file)) add(origin + '/' + encodeURIComponent(file))
}

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries.join('\n')}
</urlset>
`
const output = 'public/sitemap.xml'
if (
  (
    await readFile(output, 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error
      return ''
    })
  ).replaceAll('\r\n', '\n') !== xml
)
  await writeFile(output, xml)
