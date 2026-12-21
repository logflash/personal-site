export const port = Number(process.env.SECURITY_TEST_PORT ?? 4327)
export const baseUrl = `http://localhost:${port}`

export async function analyticsContext(browser, options) {
  const context = await browser.newContext(options)
  context.setDefaultTimeout(30_000)
  // Vercel serves this asset at the edge; the local production server does not.
  await context.route('**/_vercel/insights/script.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: 'window.__analyticsLoaded = (window.__analyticsLoaded || 0) + 1;',
    }),
  )
  return context
}

export function observePage(page, problems, externalRequests) {
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`)
  })
  page.on('pageerror', (error) => problems.push(`page: ${error.message}`))
  page.on('requestfailed', (request) => {
    problems.push(
      `request: ${request.url()} (${request.failure()?.errorText ?? 'unknown failure'})`,
    )
  })
  page.on('request', (request) => {
    const url = new URL(request.url())
    if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== baseUrl) {
      externalRequests.add(url.origin)
    }
  })
}

export async function installViolationObserver(page) {
  await page.addInitScript(() => {
    globalThis.__securityViolations = []
    document.addEventListener('securitypolicyviolation', (event) => {
      globalThis.__securityViolations.push({
        directive: event.effectiveDirective,
        blocked: event.blockedURI,
        sample: event.sample,
      })
    })
  })
}

export async function pageViolations(page) {
  return page.evaluate(() => globalThis.__securityViolations)
}
