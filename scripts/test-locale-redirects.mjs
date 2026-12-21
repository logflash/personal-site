import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright-core'

const base = process.env.EXPERIMENT_BASE_URL ?? 'http://localhost:4179'
const locales = ['en', 'es', 'ja']
const paths = ['/', '/resume', '/projects', '/publications', '/nonsense', '/a/b', '/fr/resume']

// Exercise real HTTP responses: no hydration is needed to select a language,
// and an invalid path must retain its full path and ultimately return 404.
for (const saved of [undefined, 'invalid', ...locales]) {
  const locale = locales.includes(saved) ? saved : 'en'
  const headers = { 'Accept-Language': 'ja,es;q=0.9' }
  if (saved) headers.Cookie = `unrelated=1; generaltranslation.locale=${saved}`
  for (const path of paths) {
    const response = await fetch(`${base}${path}?source=test`, { headers, redirect: 'manual' })
    assert.equal(response.status, 307, `${saved}: ${path}`)
    assert.equal(
      response.headers.get('location'),
      `/${locale}${path === '/' ? '' : path}?source=test`,
    )
    assert.match(response.headers.get('cache-control'), /no-store/)
    assert.match(response.headers.get('vary'), /Cookie/i)
    await response.body?.cancel()
  }
}

for (const locale of locales) {
  for (const path of ['/resume', '/nonsense', '/a/b', '/fr/resume']) {
    const response = await fetch(`${base}/${locale}${path}`, {
      redirect: 'manual',
      headers: { Cookie: `generaltranslation.locale=${locale === 'ja' ? 'es' : 'ja'}` },
    })
    assert.equal(response.status, path === '/resume' ? 200 : 404)
    const html = await response.text()
    assert.match(html, new RegExp(`<html[^>]*lang="${locale}"`))
    if (path !== '/resume') assert.ok(html.includes('not-found-page'))
  }
}

// Static files and the unlisted shortcuts bypass page locale routing.
for (const path of ['/favicon.png', '/headshot.png']) {
  const response = await fetch(`${base}${path}`, { redirect: 'manual' })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /image/)
  await response.body?.cancel()
}
for (const [path, destination] of [
  ['/photo', '/headshot.png'],
  ['/zoom', 'https://mit.zoom.us/j/9746406124'],
  ['/repo', 'https://github.com/logflash/personal-site'],
  ['/repo/', 'https://github.com/logflash/personal-site'],
]) {
  const response = await fetch(`${base}${path}`, { redirect: 'manual' })
  assert.equal(response.status, 307)
  assert.equal(response.headers.get('location'), destination)
}

// Keep Vercel's root-only edge shortcut consistent with application routing.
const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'))
for (const saved of [undefined, 'invalid', ...locales]) {
  const rule = config.redirects.find(
    (entry) =>
      entry.source === '/' &&
      (!entry.has ||
        entry.has.every(
          (condition) =>
            condition.type === 'cookie' &&
            condition.key === 'generaltranslation.locale' &&
            condition.value === saved,
        )),
  )
  assert.equal(rule.destination, `/${locales.includes(saved) ? saved : 'en'}`)
  assert.equal(rule.permanent, false)
}
assert.ok(
  config.redirects.every((entry) => !entry.has?.some((condition) => condition.type === 'header')),
)
console.log('HTTP redirects, localized 404s, shortcuts, assets, and Vercel rules passed')

const engines = { chrome: chromium, msedge: chromium, firefox, webkit }
async function waitForPage(page) {
  await page.waitForFunction(() => {
    const picker = document.querySelector('.locale-switcher-native')
    return (
      picker &&
      Object.keys(picker).some((key) => key.startsWith('__reactProps$')) &&
      !document.documentElement.hasAttribute('data-initial-hash')
    )
  })
}
for (const name of process.env.TEST_BROWSER ? [process.env.TEST_BROWSER] : Object.keys(engines)) {
  const browser = await engines[name].launch({
    ...(['chrome', 'msedge'].includes(name) ? { channel: name } : {}),
  })
  try {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({
        viewport: { width, height: 850 },
        locale: 'ja-JP',
      })
      const page = await context.newPage()
      // Change the language through the actual picker, then follow an unprefixed URL.
      await page.goto(`${base}/en/resume`)
      await waitForPage(page)
      await page.locator('.locale-switcher-native').first().selectOption('es', { force: true })
      await page.waitForURL('**/es/resume')
      await page.waitForFunction(() => document.documentElement.lang === 'es')
      await waitForPage(page)
      assert.equal(
        (await context.cookies()).find((cookie) => cookie.name === 'generaltranslation.locale')
          ?.value,
        'es',
      )
      for (const locale of locales) {
        await context.addCookies([{ name: 'generaltranslation.locale', value: locale, url: base }])
        const response = await page.goto(`${base}/resume?source=test#experience`)
        assert.equal(response.status(), 200)
        assert.equal(page.url(), `${base}/${locale}/resume?source=test#experience`)
        assert.equal(await page.locator('html').getAttribute('lang'), locale)
        await waitForPage(page)
        const missing = await page.goto(`${base}/a/b?source=test#missing`)
        assert.equal(missing.status(), 404)
        assert.equal(page.url(), `${base}/${locale}/a/b?source=test#missing`)
        await page.locator('.not-found-page').waitFor({ state: 'visible' })
        assert.equal(await page.locator('html').getAttribute('lang'), locale)
        await waitForPage(page)
      }
      await context.clearCookies()
      await page.goto(`${base}/resume`)
      assert.equal(page.url(), `${base}/en/resume`)
      await context.close()
    }
    console.log(`${name}: desktop/mobile redirects, picker persistence, fragments, and 404s passed`)
  } finally {
    await browser.close()
  }
}
