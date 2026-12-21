import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { expectedContent } from './content.js'
import { resumeInputHash } from './inputs.js'
import { resumeLocales, resumePaths } from './i18n.js'

const root = new URL('../', import.meta.url)
const orphanThreshold = 0.2

// Geometry comes from Typst's actual paragraph boxes, not guessed page margins.
// PDF.js supplies the final rendered glyph positions within those boxes.
export function paragraphLines(items, area, pageHeight) {
  const rows = []
  for (const item of items) {
    if (!item.str?.trim()) continue
    const x = item.transform[4]
    const y = pageHeight - item.transform[5]
    if (
      x < area.x - 0.25 ||
      x + item.width > area.x + area.width + 0.25 ||
      y < area.y - 0.25 ||
      y > area.y + area.height + 0.25
    )
      continue
    let row = rows.find((candidate) => Math.abs(candidate.y - y) < 0.25)
    if (!row) rows.push((row = { y, items: [] }))
    row.items.push({ x, width: item.width, text: item.str })
  }
  return rows
    .sort((a, b) => a.y - b.y)
    .map((row) => {
      row.items.sort((a, b) => a.x - b.x)
      return {
        text: row.items
          .map((item) => item.text)
          .join('')
          .trim(),
        width: Math.max(...row.items.map((item) => item.x + item.width)) - row.items[0].x,
      }
    })
}

export function findOrphan(lines, availableWidth) {
  if (lines.length < 2) return null
  const last = lines.at(-1)
  const ratio = last.width / availableWidth
  return ratio <= orphanThreshold + 1e-9 ? { text: last.text, ratio } : null
}

async function checkEnglishPages(pages, paths) {
  const data = JSON.parse(await readFile(new URL('resume/generated/' + paths.data, root), 'utf8'))
  const source = await readFile(new URL(data.source, root))
  assert.equal(data.sha256, createHash('sha256').update(source).digest('hex'), 'Stale MDX data')
  const expected = expectedContent(data)
  const dates = expected.dates.map((date) => date.replace(/ *[—–] */g, ' – '))
  const renderedDates = []
  const links = new Set()
  const fonts = new Set(['AvenirNextLTPro-Light', 'AvenirNextLTPro-LightItalic', 'CourierNewPSMT'])
  let text = ''
  assert.equal(pages.length, 2, 'Expected a two-page English résumé')
  for (const { page, items, styles } of pages) {
    assert.deepEqual(page.view, [0, 0, 612, 792], 'Expected US Letter')
    // Resolve PDF.js font IDs to the embedded PostScript names.
    await page.getOperatorList()
    for (const id of new Set(items.map((item) => item.fontName).filter(Boolean))) {
      const name = page.commonObjs.get(id).name.split('+').at(-1)
      assert.ok(fonts.has(name), 'Unexpected font: ' + name)
    }
    for (const { url, unsafeUrl, rect } of await page.getAnnotations()) {
      if (url && rect[2] > rect[0] && rect[3] > rect[1]) links.add(unsafeUrl ?? url)
    }
    for (const item of items) {
      text += (item.str ?? '') + (item.hasEOL ? '\n' : '')
      if (!item.str?.trim()) continue
      const x = item.transform[4]
      const right = x + item.width
      const baseline = page.view[3] - item.transform[5]
      const { ascent, descent } = styles[item.fontName]
      const top = baseline - ascent * item.height
      const bottom = baseline - descent * item.height
      assert.ok(
        x >= 30 && right <= 582 && top >= 25 && bottom <= 756,
        'Outside résumé margins: ' + item.str,
      )
      if (dates.includes(item.str.trim())) {
        assert.ok(Math.abs(right - 579.6) < 0.05, 'Misaligned date: ' + item.str)
        renderedDates.push(item.str.trim())
      }
    }
    text += '\n'
  }
  assert.deepEqual(renderedDates.sort(), dates.sort(), 'Missing or duplicated dates')
  for (const url of expected.urls) assert.ok(links.has(url), 'Missing résumé link: ' + url)
  const words = (value) => value.toLowerCase().match(/[a-z0-9]+/g) ?? []
  const counts = new Map()
  for (const word of words(text)) counts.set(word, (counts.get(word) ?? 0) + 1)
  for (const word of words(expected.text.join(' '))) {
    assert.ok(counts.get(word), 'Missing source word: ' + word)
    counts.set(word, counts.get(word) - 1)
  }
  assert.doesNotMatch(text, /—|(?<! )–|–(?! )/, 'Use spaced en dashes')
  assert.match(text, /translation – including Lottie and SVG – using/)
  assert.match(text, /Programming Languages:/)
  assert.equal(text.match(/GPA:/g)?.length, 5, 'Keep all education GPAs')
  assert.match(
    text,
    /Class of 1939 Award.*Class of ’25 *$/m,
    'Keep the award and graduation year together',
  )
}

async function checkResume(locale = 'en') {
  const enforceOrphans = locale === 'en'
  const paths = resumePaths(locale)
  const bytes = await readFile(new URL(`output/pdf/${paths.pdf}`, root))
  const layout = JSON.parse(await readFile(new URL(`output/pdf/${paths.layout}`, root), 'utf8'))
  if (layout.pdfSha256 !== createHash('sha256').update(bytes).digest('hex')) {
    throw new Error('PDF and layout measurements differ. Run pnpm resume:build first.')
  }
  if (layout.inputSha256 !== (await resumeInputHash(locale))) {
    throw new Error('Résumé content or template changed. Run pnpm resume:build first.')
  }
  if (!bytes.equals(await readFile(new URL(`public/${paths.pdf}`, root)))) {
    throw new Error('Website PDF differs from the checked output. Run pnpm resume:build first.')
  }
  if (!layout.paragraphs?.length) throw new Error('PDF has no paragraph measurements')
  const task = getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    fontExtraProperties: locale === 'en',
  })
  const englishPages = []
  const failures = []
  let wrapped = 0
  try {
    const pdf = await task.promise
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number)
      const { items, styles } = await page.getTextContent()
      if (locale === 'en') englishPages.push({ page, items, styles })
      for (const area of layout.paragraphs.filter((entry) => entry.page === number)) {
        if (!(area.width > 0 && area.height > 0) || area.y + area.height > page.view[3]) {
          throw new Error(
            `Invalid or cross-page paragraph bounds on page ${number}; inspect the PDF layout.`,
          )
        }
        const lines = paragraphLines(items, area, page.view[3])
        if (!lines.length)
          throw new Error(`Unmeasurable paragraph on page ${number} at ${area.y.toFixed(1)}pt`)
        if (lines.length > 1) wrapped++
        const orphan = enforceOrphans ? findOrphan(lines, area.width) : null
        if (orphan)
          failures.push({
            page: number,
            paragraph: lines.map((line) => line.text).join(' '),
            ...orphan,
          })
      }
    }
    if (locale === 'en') await checkEnglishPages(englishPages, paths)
  } finally {
    await task.destroy()
  }
  await writeFile(
    new URL(`output/pdf/${paths.report}`, root),
    JSON.stringify(
      {
        orphanCheck: enforceOrphans,
        threshold: enforceOrphans ? orphanThreshold : null,
        wrapped,
        failures,
      },
      null,
      2,
    ) + '\n',
  )
  if (failures.length) {
    for (const failure of failures) {
      console.error(
        `${locale}, page ${failure.page}: orphan "${failure.text}" uses ${(failure.ratio * 100).toFixed(1)}% of its line (limit: 20%).\n  ${failure.paragraph}`,
      )
    }
    throw new Error(
      `${failures.length} orphaned line(s). Fix the layout and run pnpm resume:build again.`,
    )
  }
  console.log(
    enforceOrphans
      ? `${locale}: résumé check passed: ${layout.paragraphs.length} paragraphs, ${wrapped} wrapped; no spillover lines at or below 20%.`
      : `${locale}: PDF integrity checks passed; translated text uses normal wrapping (orphan rule disabled).`,
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const locale of resumeLocales)
    await checkResume(locale).catch((error) => {
      console.error(
        error.code === 'ENOENT'
          ? 'Résumé output is missing. Run pnpm resume:build first.'
          : `${locale}: ${error.message}`,
      )
      process.exitCode = 1
    })
}
