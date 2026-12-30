// Run from personal-site. This checks shared behavior. Project-specific assertions live in scripts/.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const [slug, base = 'http://localhost:5174', channel = 'chrome'] = process.argv.slice(2)
assert.match(slug ?? '', /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected a project slug')
const { origin, hostname, protocol } = new URL(base)
assert(
  ['localhost', '127.0.0.1', '[::1]'].includes(hostname) && /^https?:$/.test(protocol),
  'Use a local preview origin',
)
const key = slug + '-title'
const src = await readFile('src/content/mdx/Projects.mdx', 'utf8')
const cards = [...src.matchAll(/<Project\s[^>]*\/>/g)]
  .map((m) => m[0])
  .filter((card) => card.includes('to="/$locale/projects/' + slug + '"'))
assert.equal(cards.length, 1, 'Expected one internal project card')
assert(cards[0].includes('transition="' + key + '"'), 'Check the card transition')
const topic = cards[0].match(/topic="([\w-]+)"/)?.[1]
assert(topic, 'Missing card topic')
const config = JSON.parse(await readFile('glyphflux.config.json', 'utf8'))
assert(
  config.documents.some((doc) =>
    doc.sources.some(
      (s) =>
        s.name === 'Project' &&
        s.attributes?.transition === key &&
        s.textAttribute === 'translatedName',
    ),
  ),
  'Missing Glyphflux Project discovery rule',
)
const site = await readFile('src/data/site.ts', 'utf8')
assert(
  [...site.matchAll(/\{[^{}]*\}/g)].some(
    ([obj]) =>
      obj.includes("from: '/$locale/projects'") &&
      obj.includes("to: '/$locale/projects/" + slug + "'") &&
      obj.includes("transition: '" + key + "'"),
  ),
  'Missing morphRoutes registration',
)

function inspectLayout(checkWords) {
  const warnings = []
  for (const p of document.querySelectorAll(
    'main .walkthrough > p + p, main .walkthrough .section > p + p',
  )) {
    const before = p.previousElementSibling.getBoundingClientRect()
    const after = p.getBoundingClientRect()
    if (!before.height || !after.height || after.top < before.top) continue
    if (after.top - before.bottom < 1)
      warnings.push('Check paragraph spacing before "' + p.innerText.slice(0, 50) + '"')
  }
  if (checkWords) {
    for (const p of document.querySelectorAll('main p')) {
      const nodes = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
      const lines = []
      const range = document.createRange()
      while (nodes.nextNode()) {
        const node = nodes.currentNode
        for (const word of node.data.matchAll(/\S+/gu)) {
          range.setStart(node, word.index)
          range.setEnd(node, word.index + word[0].length)
          const rect = Array.from(range.getClientRects()).at(-1)
          if (!rect?.width || !/[\p{L}\p{N}]/u.test(word[0])) continue
          const middle = rect.top + rect.height / 2
          if (!lines.length || Math.abs(lines.at(-1).y - middle) > rect.height * 0.65)
            lines.push({ y: middle, words: [] })
          lines.at(-1).words.push(word[0])
        }
      }
      if (lines.length > 1 && lines.at(-1).words.length <= 2)
        warnings.push(
          'Check last line "' + lines.at(-1).words.join(' ') + '" in ' + p.innerText.slice(0, 50),
        )
    }
  }
  for (const text of document.querySelectorAll('main svg text')) {
    const r = text.getBoundingClientRect()
    const svg = text.ownerSVGElement
    const b = svg.getBoundingClientRect()
    if (
      r.width &&
      getComputedStyle(svg).overflow !== 'visible' &&
      (r.left < b.left - 1 || r.top < b.top - 1 || r.right > b.right + 1 || r.bottom > b.bottom + 1)
    )
      warnings.push('Check SVG bounds for ' + text.textContent.trim().slice(0, 60))
  }
  return { overflow: document.documentElement.scrollWidth - innerWidth, warnings }
}

const resources = new Set()
const browser = await chromium.launch({ channel })
async function check(locale, mobile) {
  const colorScheme = mobile ? 'dark' : 'light'
  const label = [locale, mobile ? 360 : 1440, colorScheme].join(' ')
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 360, height: 800 } : { width: 1440, height: 960 },
    colorScheme,
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: mobile ? 'reduce' : 'no-preference',
  })
  try {
    const page = await ctx.newPage()
    page.setDefaultTimeout(15000)
    const errors = new Set()
    page.on('pageerror', (e) => errors.add(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400 && new URL(r.url()).origin === origin)
        errors.add(r.status() + ' ' + new URL(r.url()).pathname)
    })
    page.on('requestfailed', (r) => {
      const reason = r.failure()?.errorText
      if (new URL(r.url()).origin === origin && reason !== 'net::ERR_ABORTED')
        errors.add(reason + ' ' + new URL(r.url()).pathname)
    })
    const list = origin + '/' + locale + '/projects?topic=' + topic
    const detail = (lang) => origin + '/' + lang + '/projects/' + slug
    const card = page.locator('.project [data-font-morph="' + key + '"]')
    const heading = page.locator('[data-transition-heading="' + key + '"] h1')
    async function settled(locator) {
      await locator.waitFor({ state: 'visible' })
      await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      })
      await page.waitForFunction(
        () => !document.documentElement.hasAttribute('data-font-morph-active'),
      )
    }
    assert.equal(
      (await page.goto(list, { waitUntil: 'networkidle', timeout: 45000 })).status(),
      200,
    )
    await settled(card)
    const title = (await card.innerText()).trim()
    assert(title)
    await page.evaluate(() => {
      window.__showcaseMorphs = []
      addEventListener('font-morph:record', (e) => window.__showcaseMorphs.push(e.detail.key))
    })
    await card.click()
    await page.waitForURL(detail(locale))
    await settled(heading)
    assert.equal((await heading.innerText()).trim(), title, 'Title mismatch')
    if (!mobile)
      assert(
        (await page.evaluate(() => window.__showcaseMorphs)).includes(key),
        'Missing desktop title morph',
      )
    const sections = await page
      .locator('main section.section[id]')
      .evaluateAll((nodes) =>
        nodes.map((s) => [s.id, s.querySelector('a.hash')?.hash, s.dataset.readingAnchor]),
      )
    assert(
      sections.length && new Set(sections.map((s) => s[0])).size === sections.length,
      'Missing or duplicated sections',
    )
    for (const [id, hash, anchor] of sections) {
      assert.equal(hash, '#' + id)
      assert.equal(anchor, 'section:' + id)
      assert(
        await page.locator('a[data-section="' + id + '"][href$="#' + id + '"]').count(),
        'Missing navigation link for ' + id,
      )
    }
    const isDark = () => page.evaluate(() => document.documentElement.dataset.theme === 'dark')
    assert.equal(await isDark(), mobile, 'Initial theme')
    const { overflow, warnings } = await page.evaluate(inspectLayout, !mobile && locale === 'en')
    assert(overflow <= 1, 'Horizontal overflow by ' + overflow + 'px')
    for (const warning of new Set(warnings)) console.warn(label, warning)
    await page.locator('.theme-toggle:visible').click()
    await page.waitForFunction(
      (old) => (document.documentElement.dataset.theme === 'dark') !== old,
      mobile,
    )
    await settled(heading)
    const alternate = await page.evaluate(inspectLayout, false)
    assert(alternate.overflow <= 1, 'Horizontal overflow after switching theme')
    for (const warning of new Set(alternate.warnings))
      if (!warnings.includes(warning)) console.warn(label, 'alternate theme', warning)
    for (const url of await page
      .locator('main a.row-link')
      .evaluateAll((links) => links.map((a) => a.href))) {
      if (new URL(url).origin !== origin || resources.has(url)) continue
      const result = await ctx.request.head(url)
      assert(result.ok(), 'Missing resource ' + url)
      if (/\.pdf$/i.test(url))
        assert.match(result.headers()['content-type'] ?? '', /application\/pdf/)
      resources.add(url)
    }
    const back = page.locator('.transition-page-heading-action-control:visible')
    assert.equal(await back.getAttribute('href'), new URL(list).pathname + '?topic=' + topic)
    await back.click()
    await page.waitForURL(list)
    await settled(card)
    await page.goBack()
    await page.waitForURL(detail(locale))
    await settled(heading)
    await page.goForward()
    await page.waitForURL(list)
    await settled(card)
    await page.goBack()
    await settled(heading)
    const next = { en: 'es', es: 'ja', ja: 'en' }[locale]
    const picker = page.locator('.locale-switcher-native:visible')
    if (await picker.count()) await picker.selectOption(next)
    else {
      await page.locator('.locale-switcher-trigger:visible').click()
      await page.locator('.locale-switcher-option:visible[data-locale="' + next + '"]').click()
    }
    await page.waitForURL(detail(next))
    await settled(heading)
    assert.deepEqual([...errors], [])
    console.log('PASS', label, title, sections.map((s) => s[0]).join(', '))
  } catch (err) {
    throw new Error(label + ' ' + slug, { cause: err })
  } finally {
    await ctx.close()
  }
}
try {
  for (const locale of ['en', 'es', 'ja'])
    for (const mobile of [false, true]) await check(locale, mobile)
} finally {
  await browser.close()
}
