import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { resumeLocales, resumePaths } from '../resume/i18n.js'
import { tsImport } from 'tsx/esm/api'
import { switchLocaleInPlace } from './regression/locale.mjs'

const base = process.env.EXPERIMENT_BASE_URL ?? 'http://localhost:3000'
const origin = 'https://ianhenriques.com'
const { default: ui } = await tsImport('../src/content/ui/labels.ts', import.meta.url)
const { publications } = await tsImport('../src/data/publications.ts', import.meta.url)
const paths = ['', ...Object.keys(ui.seoTitles).map((page) => '/' + page)]
const expected = resumeLocales.flatMap((lang) => paths.map((path) => '/' + lang + path))
const browser = await chromium.launch({ channel: process.env.TEST_BROWSER ?? 'chrome' })

async function get(path, status = 200, excluded = false) {
  const response = await fetch(base + path, { redirect: 'manual' })
  assert.equal(response.status, status, path)
  const rules = response.headers.get('x-robots-tag') ?? ''
  if (excluded) assert.match(rules, /noindex,\s*nofollow/i, path)
  else assert.doesNotMatch(rules, /noindex|nofollow/i, path)
  return response
}

try {
  // Parse the server output without running hydration or loading remote resources.
  const page = await browser.newPage()
  await page.route('**/*', (route) => route.abort())
  const xml = await (await get('/sitemap.xml')).text()
  const entries = await page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    if (doc.querySelector('parsererror')) throw Error('Invalid sitemap XML')
    return Array.from(doc.getElementsByTagName('url'), (node) => ({
      url: node.firstElementChild.textContent,
      alternates: Object.fromEntries(
        Array.from(node.getElementsByTagName('xhtml:link'), (link) => [
          link.getAttribute('hreflang'),
          link.getAttribute('href'),
        ]),
      ),
      image: node.getElementsByTagName('image:loc')[0]?.textContent,
    }))
  }, xml)
  const urls = new Set(entries.map(({ url }) => url))
  assert.equal(urls.size, entries.length)
  assert.deepEqual(
    entries
      .filter(({ url }) => !url.endsWith('.pdf'))
      .map(({ url }) => url)
      .sort(),
    expected.map((path) => origin + path).sort(),
  )
  const guide = await (await get('/llms.txt')).text()
  assert.ok(guide.includes(origin + '/safe_pacman.pdf'))
  assert.ok(!guide.includes('/slides/') && !guide.includes('/gt-contributions/slides/'))
  for (const [, link] of guide.matchAll(/\]\((https:\/\/ianhenriques\.com[^)]+)\)/g))
    assert.ok(urls.has(link), link)
  for (const path of expected.filter((path) => path.startsWith('/en/')))
    assert.ok(guide.includes('(' + origin + path + ')'), path)
  const descriptions = new Set()
  const titles = new Set()
  const bodies = new Set()
  const rendered = new Map()
  for (const { url, alternates, image } of entries) {
    assert.equal(new URL(url).origin, origin)
    const path = new URL(url).pathname
    const response = await get(path)
    if (path.endsWith('.pdf')) {
      if (path.startsWith('/IanResume')) {
        for (const lang of resumeLocales)
          assert.equal(alternates[lang], origin + '/' + resumePaths(lang).pdf)
        assert.equal(alternates['x-default'], alternates[resumeLocales[0]])
      }
      assert.match(response.headers.get('content-type'), /application\/pdf/)
      await response.body.cancel()
      continue
    }
    const [, lang, ...parts] = path.split('/')
    const suffix = parts.length ? '/' + parts.join('/') : ''
    const links = Object.fromEntries(resumeLocales.map((l) => [l, origin + '/' + l + suffix]))
    links['x-default'] = links[resumeLocales[0]]
    assert.deepEqual(alternates, links, path)
    assert.equal(image, suffix ? undefined : origin + '/avatar.png')
    const head = await page.evaluate(
      (html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html')
        const one = (selector) => {
          const nodes = doc.head.querySelectorAll(selector)
          if (nodes.length !== 1)
            throw Error(selector + ' count ' + nodes.length + ' on ' + doc.title)
          return nodes[0]
        }
        const main = doc.querySelector('main')
        main.querySelectorAll('script, style, svg, template').forEach((node) => node.remove())
        return {
          lang: doc.documentElement.lang,
          body: main.textContent.replace(/\s+/g, ' '),
          title: one('title').textContent,
          canonical: one('link[rel=canonical]').href,
          links: Object.fromEntries(
            Array.from(doc.head.querySelectorAll('link[hreflang]'), (a) => [a.hreflang, a.href]),
          ),
          meta: Object.fromEntries(
            Array.from(doc.head.querySelectorAll('meta'), (m) => [
              m.name || m.getAttribute('property'),
              m.content,
            ]),
          ),
          data: JSON.parse(one('script[type="application/ld+json"]').textContent),
          decks: Array.from(doc.querySelectorAll('a[href^="/slides/"]'), (a) => a.rel),
        }
      },
      await response.text(),
    )
    const { title, meta, data } = head
    rendered.set(path, { title, description: meta.description, url, lang })
    assert.equal(head.lang, lang)
    assert.ok(head.body && !bodies.has(head.body), path)
    bodies.add(head.body)
    if (lang === 'ja') assert.match(head.body, /[ぁ-ん]/, path)
    if (lang === 'es') assert.match(head.body, /\b(de|en|para|con|la)\b/i, path)
    assert.equal(head.canonical, url, path)
    assert.deepEqual(head.links, links, path)
    assert.doesNotMatch(meta.robots ?? '', /noindex|nofollow/)
    assert.ok(title && meta.description && !descriptions.has(meta.description), path)
    assert.ok(!titles.has(lang + title), path)
    descriptions.add(meta.description)
    titles.add(lang + title)
    assert.equal(meta['og:url'], url)
    for (const prefix of ['og:', 'twitter:']) {
      assert.equal(meta[prefix + 'title'], title)
      assert.equal(meta[prefix + 'description'], meta.description)
      assert.equal(meta[prefix + 'image'], origin + '/avatar.png')
    }
    assert.equal(data.url, url, path)
    assert.equal(data.name, title)
    assert.equal(data.description, meta.description)
    assert.equal(data.inLanguage, lang)
    if (suffix === '/publications') {
      assert.equal(data.hasPart.length, Object.keys(publications).length)
      for (const paper of Object.values(publications)) {
        const record = data.hasPart.find((entry) => entry.url === paper.url)
        assert.equal(record['@type'], 'ScholarlyArticle')
        assert.equal(record.identifier, paper.doi)
        assert.equal(record.datePublished, String(paper.year))
        assert.equal(record.headline, paper.title)
        assert.ok(guide.includes('[' + paper.title + '](' + paper.url + ')'))
        assert.ok(record.author.length > 1 && record.author.every((person) => person.name))
        assert.ok(record.author.some((person) => person['@id'] === data.author['@id']))
      }
    }
    if (['navmemo', 'mojilint', 'gt-rrweb', 'glyphflux', 'slideshows'].includes(parts[1])) {
      const software = (data.mainEntity ?? data).about
      assert.equal(software['@type'], 'SoftwareSourceCode')
      assert.equal(software.codeRepository, 'https://github.com/logflash/' + parts[1])
      assert.ok(guide.includes('(' + software.codeRepository + ')'))
      assert.ok(software.programmingLanguage.length)
    }
    if (suffix) assert.equal(data.breadcrumb.itemListElement.at(-1).item, url)
    if (meta['og:type'] === 'article') {
      assert.equal(data.mainEntity['@type'], 'Article')
      assert.equal(data.mainEntity.headline, title)
    }
    if (suffix === '/projects/slideshows') assert.deepEqual(head.decks, Array(3).fill('nofollow'))
  }
  for (const lang of resumeLocales) assert.ok(urls.has(origin + '/' + resumePaths(lang).pdf))
  for (const deck of ['template', 'llm-arch', 'mmsleep']) {
    const html = await (await get('/slides/' + deck, 200, true)).text()
    assert.match(html, /name="robots" content="noindex,\s*nofollow"/)
    const icon = html.match(/rel="icon" href="([^"]+)"/)?.[1]
    assert.equal(icon, '/slides/' + deck + '/favicon.png')
    const portrait = await (await get(icon, 200, true)).arrayBuffer()
    assert.deepEqual(portrait, await (await get('/favicon.png')).arrayBuffer())
  }
  for (const lang of ['en', 'es', 'de', 'ja', 'zh'])
    await (await get('/gt-contributions/slides/' + lang + '/slidesgo.pdf', 200, true)).body.cancel()
  for (const path of ['/repo', '/photo', '/zoom', '/emerald', '/headshot.png']) {
    const status = ['/repo', '/photo', '/zoom'].includes(path) ? 307 : 200
    await (await get(path, status, true)).body?.cancel()
  }
  for (const path of ['/avatar.png', '/favicon.png']) await (await get(path)).body.cancel()
  assert.match(
    await (await get('/en/seo-missing', 404)).text(),
    /name="robots" content="noindex, nofollow"/,
  )
  // Check what a browser actually displays with scripts disabled, including
  // stylesheet visibility and the native disclosures for papers and employment.
  const plain = await browser.newPage({ javaScriptEnabled: false })
  await plain.route('**/*', (route) =>
    ['document', 'stylesheet'].includes(route.request().resourceType()) &&
    route
      .request()
      .url()
      .startsWith(base + '/')
      ? route.continue()
      : route.abort(),
  )
  for (const path of expected) {
    await plain.goto(base + path, { waitUntil: 'load' })
    const main = plain.locator('main')
    const text = (await main.innerText()).trim()
    assert.ok(text.length > 80, path + ' missing readable text')
    const [, lang, section, slug] = path.split('/')
    const links = await main
      .locator('a[href]')
      .evaluateAll((nodes) => nodes.map((a) => a.getAttribute('href')))
    if (!section) {
      for (const name of ['resume', 'publications', 'projects'])
        assert.ok(links.includes('/' + lang + '/' + name), path + ' missing ' + name)
    } else if (section === 'projects' && !slug) {
      for (const target of paths.filter((p) => p.startsWith('/projects/')))
        assert.ok(links.includes('/' + lang + target), path + ' missing ' + target)
    } else if (section === 'publications') {
      for (const [id, paper] of Object.entries(publications)) {
        const entry = main.locator('details#' + id)
        await entry.locator('summary').click()
        assert.ok(
          await entry.locator('a[href*="' + paper.eprint + '"]').isVisible(),
          path + ' ' + id,
        )
      }
    } else if (section === 'resume' && !slug) {
      assert.ok(links.includes('/' + resumePaths(lang).pdf), path)
      assert.ok(links.includes(path + '/general-translation'), path)
      const job = main.locator('details.resume-entry').first()
      await job.locator('summary').click()
      assert.ok(await job.locator('.resume-entry-details').isVisible(), path)
    } else if (slug === 'safety') {
      assert.ok(links.includes('/safe_pacman.pdf'), path)
    }
  }
  await plain.close()
  // A client-side transition must replace the previous page's metadata.
  const live = await browser.newPage()
  await live.goto(base + '/en/projects', { waitUntil: 'networkidle' })
  await live.locator('a.project[href="/en/projects/glyphflux"]').first().click()
  await live.waitForURL('**/en/projects/glyphflux')
  for (const lang of ['en', 'es', 'ja', 'en']) {
    if ((await live.locator('html').getAttribute('lang')) !== lang)
      await switchLocaleInPlace(live, lang)
    const path = '/' + lang + '/projects/glyphflux'
    await live.waitForSelector('link[rel="canonical"][href="' + origin + path + '"]', {
      state: 'attached',
    })
    const result = await live.evaluate(() => {
      const data = JSON.parse(
        document.querySelector('script[type="application/ld+json"]').textContent,
      )
      return {
        title: document.title,
        description: document.querySelector('meta[name=description]').content,
        url: data.url,
        lang: data.inLanguage,
      }
    })
    assert.deepEqual(result, rendered.get(path), path)
    assert.equal(await live.locator('head title').count(), 1)
    assert.equal(await live.locator('link[rel=canonical]').count(), 1)
  }
  console.log(
    `Verified ${expected.length} localized pages, ${urls.size} sitemap entries and indexing exclusions.`,
  )
} finally {
  await browser.close()
}
