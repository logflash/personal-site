import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { oklab } from 'culori'
import { checkComponents, controlStructure } from './regression/component-layout.mjs'
import { resolve } from 'node:path'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright-core'
import { checkSectionSpacing } from './regression/section-spacing.mjs'
import { checkPresentation } from './regression/presentation.mjs'
import { checkSources, checkSvg, checkWrappers } from './regression/design-sources.mjs'

// Check new local assets, including untracked files. Customer examples may
// contain raster artwork and the slide preview is deliberately pre-rendered.
const artwork = []
const photos = new Set([
  'public/avatar.png',
  'public/favicon.png',
  'public/headshot.png',
  'src/assets/avatar-160.webp',
])
for (const root of ['src', 'public', 'resume/assets']) {
  for (const file of readdirSync(root, { recursive: true })) {
    const path = root + '/' + file.replaceAll('\\', '/')
    if (photos.has(path) || path.startsWith('public/gt-contributions/')) continue
    const svg = /\.svg$/i.test(path) ? readFileSync(path, 'utf8') : null
    if (svg !== null) {
      checkSvg(path, svg)
      artwork.push([path, svg])
    }
    if (
      /\.(png|jpe?g|gif|webp|avif|bmp|ico|tiff?)$/i.test(path) ||
      (svg &&
        /(?:href\s*=\s*["']|url\(\s*["']?)(?:data:image\/(?:png|jpeg|gif|webp|avif)|[^"')]+\.(?:png|jpe?g|gif|webp|avif))/i.test(
          svg,
        ))
    )
      throw new Error('Use vector artwork instead of a raster image: ' + path)
  }
}

// Keep these structural samples small. Route tests exercise the real app.
const styles = [
  'global',
  'walkthrough',
  'astar',
  'safety',
  'timeskip',
  'slides',
  'pqueue',
  'translation-examples',
]
const locales = ['en', 'es', 'ja']
const catalogs = locales.map((lang) =>
  JSON.parse(readFileSync('src/_gt/' + lang + '.json', 'utf8')),
)
const keys = new Map(Object.entries(catalogs[0]).map(([id, value]) => [value, id]))
checkSources(catalogs, keys)
checkWrappers()

async function fixtures() {
  // Full lint generates this index first. Standalone lint:design also works on a fresh checkout.
  if (!existsSync('src/generated/translationHashes.ts'))
    execFileSync(process.execPath, ['scripts/sync-mdx-messages.js', '--verify-source'], {
      stdio: 'inherit',
      windowsHide: true,
    })
  // Use Vite's SSR transforms only. No HTTP listener, file watcher, app
  // config or env files. Navigation runs against a fresh memory router.
  const vite = await createServer({
    configFile: false,
    envDir: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: { glyphflux: resolve('repos/glyphflux/src/index.ts') },
    },
    plugins: [
      {
        name: 'design-no-morph-downloads',
        resolveId(id) {
          if (id.endsWith('/generated/glyphfluxManifests')) return 'virtual:design-manifests'
        },
        load(id) {
          if (id === 'virtual:design-manifests')
            return 'export const glyphfluxManifestByKey={},glyphfluxManifestUrlsByText={}'
        },
      },
    ],
  })
  try {
    const { render } = await vite.ssrLoadModule('/scripts/regression/design-fixture.jsx')
    const result = []
    for (const [i, lang] of locales.entries()) result.push(await render(lang, catalogs[i]))
    return result
  } finally {
    await vite.close()
  }
}

function checkScreen() {
  const compact = innerWidth <= 880
  const rect = (selector) => document.querySelector(selector).getBoundingClientRect()
  const style = (selector) => getComputedStyle(document.querySelector(selector))
  function check(name, actual, expected) {
    if (!Number.isFinite(actual) || Math.abs(actual - expected) >= 0.5)
      throw new Error(name + ': expected ' + expected + 'px, got ' + actual + 'px')
  }
  check('Horizontal overflow', document.documentElement.scrollWidth, innerWidth)
  const link = document.querySelector('.quick-links a')
  const icon = link.querySelector('svg.link-arrow[aria-hidden="true"]')
  const path = icon.querySelector('path')
  const size = parseFloat(getComputedStyle(link).fontSize)
  for (const [target, arrow] of [
    ['_blank', '-45deg'],
    ['_self', 'none'],
  ]) {
    link.target = target
    const matrix = path.getScreenCTM()
    const stroke = parseFloat(getComputedStyle(path).strokeWidth) * Math.hypot(matrix.a, matrix.b)
    if (
      getComputedStyle(path).rotate !== arrow ||
      Math.abs(icon.getBoundingClientRect().width - size) > 0.02 ||
      Math.abs(icon.getBoundingClientRect().height - size) > 0.02 ||
      Math.abs(stroke - size / 10) > 0.01 ||
      getComputedStyle(link).textDecorationLine !== 'none'
    )
      throw new Error('Check quick link arrow size, stroke, direction and underline for ' + target)
  }
  link.removeAttribute('target')
  const intro = style('.intro')
  check(
    'Introduction line height',
    parseFloat(intro.lineHeight),
    parseFloat(intro.fontSize) * (compact ? 1.7 : 1.75),
  )
  const heading = style('.h-row h2')
  if (
    heading.fontWeight !== '600' ||
    Math.abs(parseFloat(heading.letterSpacing) + 0.01 * parseFloat(heading.fontSize)) > 0.01 ||
    heading.letterSpacing === 'normal'
  )
    throw new Error('Expected 600 weight and -0.01em tracking on section headings')
  const preview = rect('.gt-slide')
  check('Reserved slide height', preview.height, (preview.width * 9) / 16)
  if (style('html').scrollBehavior !== 'auto')
    throw new Error('Reduced motion requires instant scrolling')
  for (const el of document.querySelectorAll('body,.sidebar,.mobile-header,.hash,.theme-toggle')) {
    const css = getComputedStyle(el)
    if (
      css.transitionDuration.split(',').some((d) => parseFloat(d) > 0) ||
      css.animationName !== 'none'
    )
      throw new Error('Motion in reduced-motion mode: ' + el.className)
  }
  for (const selector of ['.resume-copy .resume-entry', '.project', '.publication-entry']) {
    const [first, second] = document.querySelectorAll(selector)
    check(
      selector + ' card gap',
      second.getBoundingClientRect().top - first.getBoundingClientRect().bottom,
      12,
    )
  }
  for (const selector of ['.project.row-link', '.resume-entry-toggle', '.slide-entry h2']) {
    for (const side of ['paddingLeft', 'paddingRight'])
      check(selector + ' ' + side, parseFloat(style(selector)[side]), compact ? 12 : 14)
  }
  const logo = rect('.resume-entry-logo')
  check('Logo size', logo.width, compact ? 42 : 48)
  check('Square logo', logo.height, logo.width)
  check('Logo to text', rect('.resume-entry-overview').left - logo.right, compact ? 12 : 14)
  for (const section of document.querySelectorAll('.walkthrough .section')) {
    for (const el of [...section.children].slice(1)) {
      check(
        section.parentElement.className + ' gap before ' + el.tagName,
        el.getBoundingClientRect().top - el.previousElementSibling.getBoundingClientRect().bottom,
        14,
      )
    }
  }
  const left = rect('.slide-entry'),
    right = rect('.slide-entry + .slide-entry')
  if (rect('.slide-shelf').width >= 552) {
    check('Slide column gap', right.left - left.right, 12)
    check('Slide row height', right.height, left.height)
    check(
      'Slide count baseline',
      rect('.slide-entry small').top,
      rect('.slide-entry + .slide-entry small').top,
    )
  } else check('Slide row gap', right.top - left.bottom, 12)

  const filter = document.querySelector('.project-filters button[data-project-topic]')
  const before = rect('.project')
  const button = filter.getBoundingClientRect()
  filter.setAttribute('aria-pressed', 'true')
  check('Selected filter width', filter.getBoundingClientRect().width, button.width)
  check('Project position after filter selection', rect('.project').top, before.top)
  filter.setAttribute('aria-pressed', 'false')
  if (compact) {
    const row = rect('.contact-rows')
    if (style('.back-to-top').visibility !== 'hidden')
      throw new Error('Scroll arrow visible at top')
    document.body.toggleAttribute('data-page-scrolled', true)
    if (style('.back-to-top').visibility !== 'visible')
      throw new Error('Scroll arrow hidden after scrolling')
    check('Scroll arrow width', rect('.back-to-top').width, 26)
    check('Contact position after scrolling', rect('.contact-rows').top, row.top)
    document.body.removeAttribute('data-page-scrolled')
  }
}

function checkReferences(files) {
  // A standalone file has its own ID namespace. Inline SVGs share the page's.
  function inspect(root, path) {
    const ids = new Set()
    const refs = new Set()
    for (const el of root.querySelectorAll('svg,svg *')) {
      if (el.id) {
        if (ids.has(el.id)) throw new Error(path + ' duplicate SVG ID #' + el.id)
        ids.add(el.id)
      }
      for (const attr of el.attributes) {
        if (attr.localName === 'href' && attr.value.startsWith('#') && el.localName !== 'a')
          refs.add(attr.value.slice(1))
        if (attr.value.includes('url(')) collect(attr.value)
      }
      if (el.localName === 'style') collect(el.textContent)
    }
    function collect(value) {
      for (const match of value.matchAll(/url\(\s*['"]?#([^'")\s]+)['"]?\s*\)/g)) refs.add(match[1])
    }
    for (const id of refs) if (!ids.has(id)) throw new Error(path + ' missing SVG target #' + id)
  }
  const parser = new DOMParser()
  for (const [path, source] of files) {
    const doc = parser.parseFromString(source, 'image/svg+xml')
    if (doc.querySelector('parsererror')) throw new Error(path + ' invalid SVG')
    inspect(doc, path)
  }
  inspect(document, 'Inline artwork')
}

function checkHits() {
  const start = scrollY
  for (const el of document.querySelectorAll(
    '.quick-links a,.project-filters button,.resume-entry-toggle,.heap-controls button,.gt-transport button,.glyph-range input,.ts-controls button,.theme-toggle,.locale-switcher-trigger',
  )) {
    if (!el.getClientRects().length || el.disabled) continue
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
    const rect = el.getBoundingClientRect()
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
    if (!el.contains(hit))
      throw new Error('Blocked ' + el.outerHTML.slice(0, 85) + ' by ' + hit?.outerHTML.slice(0, 85))
  }
  scrollTo(0, start)
}

function checkPrint() {
  const range = document.createRange()
  for (const selector of [
    '.name',
    '.intro',
    '.contact-row a',
    '.copyright-mobile',
    '.resume-entry-overview',
    '.resume-page .resume-entry p',
    '.project .item-name',
    '.publication-entry summary',
    '.slide-entry h2',
    '.walkthrough .section > p',
  ]) {
    const items = document.querySelectorAll(selector)
    if (!items.length) throw new Error('Missing print sample ' + selector)
    for (const el of items) {
      if (
        !el.checkVisibility({
          opacityProperty: true,
          visibilityProperty: true,
          contentVisibilityAuto: true,
        }) ||
        !el.offsetHeight
      )
        throw new Error('Hidden print content ' + selector)
      range.selectNodeContents(el)
      const lines = [...range.getClientRects()].filter((r) => r.width && r.height)
      if (!lines.length || lines.some((r) => r.left < -1 || r.right > innerWidth + 1))
        throw new Error('Outside print area ' + selector)
      for (let parent = el; parent && parent !== document.body; parent = parent.parentElement) {
        const css = getComputedStyle(parent)
        const rect = parent.getBoundingClientRect()
        if (
          lines.some(
            (r) =>
              (css.overflowX !== 'visible' &&
                (r.left < rect.left - 1 || r.right > rect.right + 1)) ||
              (css.overflowY !== 'visible' && (r.top < rect.top - 1 || r.bottom > rect.bottom + 1)),
          )
        )
          throw new Error('Clipped print content ' + selector + ' in ' + parent.className)
      }
    }
  }
  for (const el of document.querySelectorAll(
    '.sidebar,.mobile-header .locale-switcher,.mobile-header .theme-toggle,.resume-page .heading-control,.resume-page .pub,.hash',
  )) {
    if (el.getClientRects().length) throw new Error('Visible in print: ' + el.className)
  }
  const main = getComputedStyle(document.querySelector('main'))
  for (const side of ['paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom']) {
    if (Math.abs(parseFloat(main[side]) - (12 * 96) / 25.4) > 0.1)
      throw new Error('Print ' + side + ' must be 12mm')
  }
  if (main.boxDecorationBreak !== 'clone')
    throw new Error('Print padding must repeat at page breaks')
}

const samples = await fixtures()
const channel = process.env.TEST_BROWSER ?? 'chrome'
const browser = await chromium.launch({
  headless: true,
  channel: channel === 'chromium' ? undefined : channel,
})
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  // No server, remote assets, or generated morph data required.
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (/^\/src\/styles\/[\w-]+\.css$/.test(path)) return route.fulfill({ path: path.slice(1) })
    if (/^\/fonts\/[\w-]+\.woff2$/.test(path)) return route.fulfill({ path: 'public' + path })
    return route.fulfill({ status: 204 })
  })
  let reference
  for (const [index, lang] of locales.entries()) {
    const url = 'https://design.invalid/' + lang
    const { html, pause } = samples[index]
    const body =
      '<!doctype html><html lang="' +
      lang +
      '"><head>' +
      styles.map((s) => '<link rel="stylesheet" href="/src/styles/' + s + '.css">').join('') +
      '</head><body>' +
      html +
      '</body></html>'
    await page.route(
      url,
      (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body }),
      {
        times: 1,
      },
    )
    await page.goto(url)
    await page.evaluate(checkReferences, index === 0 ? artwork : [])
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate(checkHits)
    }
    const structure = await page.evaluate(controlStructure)
    reference ??= structure
    assert.deepEqual(structure, reference, lang + ' headings and controls differ from English')
    await page.locator('.locale-switcher-options').evaluateAll((menus) =>
      menus.forEach((menu) => {
        menu.hidden = false
      }),
    )
    for (const [media, widths] of [
      ['screen', [320, 390, 400, 401, 560, 561, 844, 880, 881, 1440]],
      ['print', [780, 1440]],
    ]) {
      await page.emulateMedia({ media })
      for (const width of widths) {
        await page.setViewportSize({ width, height: width === 844 ? 390 : 900 })
        try {
          await page.evaluate(async () => {
            await document.fonts.ready
            const fonts = [...document.fonts]
            if (
              !fonts.some((font) => font.status === 'loaded') ||
              fonts.some((font) => font.status === 'error')
            )
              throw new Error('Failed to load local fonts')
          })
          if (media === 'print' || width <= 880) await page.evaluate(checkSectionSpacing)
          await page.evaluate(media === 'print' ? checkPrint : checkScreen)
          if (media === 'screen') {
            await page.evaluate(checkComponents, pause)
            const filterFills = await page.evaluate(checkPresentation)
            for (const [theme, fills] of Object.entries(filterFills)) {
              const lightness = Object.entries(fills).map(([topic, fill]) => {
                const color = oklab(fill)
                assert.ok(
                  color && (color.alpha ?? 1) === 1,
                  `${theme} filter ${topic} needs an opaque fill, got ${fill}`,
                )
                return color.l
              })
              assert.ok(
                Math.max(...lightness) - Math.min(...lightness) < 0.001,
                `${theme} selected filters differ in OKLab lightness: ${JSON.stringify(fills)}`,
              )
            }
            if (width === 390 || width === 1440) {
              await page.keyboard.press('Tab')
              await page.evaluate(() => {
                for (const el of document.querySelectorAll(
                  '.quick-links a,.project-filters button,.theme-toggle,.locale-switcher-trigger,.contact-row a,.resume-entry-toggle,.publication-actions button,.cg-scale,.cg-grid [tabindex="0"]',
                )) {
                  if (!el.getClientRects().length || el.matches(':disabled')) continue
                  const before = el.getBoundingClientRect()
                  el.focus({ preventScroll: true })
                  const css = getComputedStyle(el)
                  const after = el.getBoundingClientRect()
                  if (
                    !el.matches(':focus-visible') ||
                    css.outlineStyle !== 'solid' ||
                    css.outlineWidth !== '2px' ||
                    before.width !== after.width ||
                    before.height !== after.height ||
                    before.left !== after.left ||
                    before.top !== after.top
                  )
                    throw new Error('Missing keyboard outline or layout shift on ' + el.textContent)
                  el.blur()
                }
              })
              await page.evaluate(() => scrollTo(0, 0))
              const link = page.locator('.quick-links a')
              const before = await link.boundingBox()
              await page.mouse.move(before.x + 10, before.y + 10)
              const after = await link.boundingBox()
              if (
                !(await link.evaluate((el) => el.matches(':hover'))) ||
                Object.keys(before).some((key) => before[key] !== after[key])
              )
                throw new Error('Quick link moved on hover or was obscured')
              await page.mouse.move(0, 0)
            }
          }
        } catch (error) {
          throw new Error(`Design lint (${lang}, ${media}, ${width}px): ${error.message}`)
        }
      }
    }
  }
  console.log('Design lint passed for English, Spanish, and Japanese (screen and print).')
} finally {
  await browser.close()
}
