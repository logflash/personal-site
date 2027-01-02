import assert from 'node:assert/strict'
import {
  analyticsContext,
  baseUrl,
  observePage,
  installViolationObserver,
  pageViolations,
} from './browser.mjs'

async function assertAvatarReady(page, locale, route) {
  const avatars = await page.locator('.avatar').evaluateAll((elements) =>
    elements.map((element) => ({
      tag: element.tagName,
      role: element.getAttribute('role'),
      label: element.getAttribute('aria-label'),
      background: getComputedStyle(element).backgroundImage,
    })),
  )

  assert.equal(avatars.length, 2, `${locale} ${route} must render both responsive identities`)
  for (const avatar of avatars) {
    assert.deepEqual(
      { tag: avatar.tag, role: avatar.role, label: avatar.label },
      { tag: 'SPAN', role: 'img', label: 'Ian Henriques' },
      `${locale} ${route} avatar must preserve image semantics`,
    )
    assert.match(
      avatar.background,
      /^url\(["']?data:image\/webp;base64,/,
      `${locale} ${route} avatar must be available in critical CSS`,
    )
  }

  assert.deepEqual(
    await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((entry) => entry.name.includes('avatar-160.webp'))
        .map((entry) => entry.name),
    ),
    [],
    `${locale} ${route} must not wait for a separate UI-avatar request`,
  )
}

export async function assertBrowserPolicy(browser) {
  const context = await analyticsContext(browser)
  const page = await context.newPage()
  const problems = []
  const externalRequests = new Set()
  observePage(page, problems, externalRequests)
  await installViolationObserver(page)

  for (const locale of ['en', 'es', 'ja']) {
    await page.goto(`${baseUrl}/${locale}`, { waitUntil: 'networkidle' })
    assert.equal(await page.evaluate(() => crossOriginIsolated), true)
    assert.equal(await page.locator('html').getAttribute('lang'), locale)
    assert.equal((await page.title()).length > 0, true)
    await assertAvatarReady(page, locale, 'home')
    assert.equal(
      await page.evaluate(() => {
        const nonce = document.querySelector('meta[property="csp-nonce"]')?.content
        return Boolean(
          nonce &&
          [...document.querySelectorAll('style')].some(
            (style) => style.nonce === nonce && style.textContent.includes('.avatar'),
          ),
        )
      }),
      true,
      'the inline site stylesheet must use the response nonce',
    )
    assert.equal(await page.locator('link[rel="stylesheet"]').count(), 0)

    const transition = page.locator('a.transition-link').first()
    await transition.waitFor({ state: 'visible' })
    assert.equal(
      await transition.locator('span[data-font-morph][data-_gt-hash]').count(),
      1,
      `${locale} quick-link card must keep the morph and translation identity on its text`,
    )
    await transition.click()
    await page.waitForURL(`${baseUrl}/${locale}/resume`)
    await page.waitForTimeout(900)
    assert.equal((await page.title()).length > 0, true)
    await assertAvatarReady(page, locale, 'resume')

    const entry = page.locator('.resume-entry').first()
    await entry.locator('summary').click()
    assert.equal(await entry.evaluate((element) => element.open), true)
    await entry.locator('.disclosure-close').click()
    assert.equal(await entry.evaluate((element) => element.open), false)
    assert.equal(
      await entry.locator('summary').evaluate((element) => element === document.activeElement),
      true,
      `${locale} entry collapse must return keyboard focus to its summary`,
    )

    await page.evaluate(() => {
      globalThis.__skillAnimations = []
      window.addEventListener('resume-skill-card:record', (event) => {
        globalThis.__skillAnimations.push(event.detail)
      })
    })
    const skill = page.locator('.resume-skill-card').first()
    await skill.locator('.resume-skill-card-toggle').click()
    await page.waitForFunction(() => !document.querySelector('.resume-skill-migration-layer'))
    await skill.locator('.disclosure-close').click()
    await page.waitForFunction(() => !document.querySelector('.resume-skill-migration-layer'))
    assert.equal(
      await skill.locator('.resume-skill-card-toggle').getAttribute('aria-expanded'),
      'false',
    )
    assert.equal(
      await skill
        .locator('.resume-skill-card-toggle')
        .evaluate((element) => element === document.activeElement),
      true,
      `${locale} skill collapse must move focus outside the inert content`,
    )
    const skillAnimations = await page.evaluate(() => globalThis.__skillAnimations)
    assert.deepEqual(
      skillAnimations.map(({ key, open }) => ({ key, open })),
      [
        { key: await skill.getAttribute('data-gt-skill-card'), open: true },
        { key: await skill.getAttribute('data-gt-skill-card'), open: false },
      ],
      `${locale} both skill controls must retain compact semantic replay events`,
    )

    await page.locator('.resume-home-nav-link').first().click()
    await page.waitForURL(`${baseUrl}/${locale}`)
    await page.waitForTimeout(900)
    assert.deepEqual(await pageViolations(page), [], `${locale} must not violate its CSP`)
  }

  assert.deepEqual([...externalRequests], [], 'the browser must not contact third-party origins')
  assert.deepEqual(problems, [], 'the browser must not report runtime or resource errors')

  const notFoundPage = await context.newPage()
  const notFoundProblems = []
  const notFoundExternalRequests = new Set()
  notFoundPage.on('pageerror', (error) => notFoundProblems.push(`page: ${error.message}`))
  notFoundPage.on('requestfailed', (request) => {
    notFoundProblems.push(
      `request: ${request.url()} (${request.failure()?.errorText ?? 'unknown failure'})`,
    )
  })
  notFoundPage.on('request', (request) => {
    const url = new URL(request.url())
    if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== baseUrl) {
      notFoundExternalRequests.add(url.origin)
    }
  })
  await installViolationObserver(notFoundPage)

  const notFoundHeadings = {
    en: 'Sorry, page not found.',
    es: 'Lo siento, página no encontrada.',
    ja: 'すみません。リンク先は利用できません。',
  }
  for (const [locale, heading] of Object.entries(notFoundHeadings)) {
    const response = await notFoundPage.goto(`${baseUrl}/${locale}/missing-page`, {
      waitUntil: 'networkidle',
    })
    assert.equal(response?.status(), 404, `${locale} missing routes must return HTTP 404`)
    assert.equal(await notFoundPage.locator('html').getAttribute('lang'), locale)
    await notFoundPage.locator('.not-found-specimen[data-ready]').waitFor()
    assert.equal(await notFoundPage.locator('.not-found h2').textContent(), heading)
    assert.equal(
      await notFoundPage.locator('head meta[name="robots"]').getAttribute('content'),
      'noindex, nofollow',
    )
    assert.equal(
      await notFoundPage.locator('.side-nav a[data-section="home"]').getAttribute('href'),
      `/${locale}`,
      `${locale} 404 navigation must return home`,
    )
    assert.equal(await notFoundPage.locator('.side-nav [data-section="contact"]').count(), 0)
    assert.equal(
      await notFoundPage.locator('.side-nav [aria-current="page"]').getAttribute('data-section'),
      'not-found',
    )
    assert.deepEqual(
      await pageViolations(notFoundPage),
      [],
      `${locale} 404 must not violate its CSP`,
    )
    await notFoundPage.locator('.not-found-home-link').click()
    await notFoundPage.waitForURL(`${baseUrl}/${locale}`)
  }

  const xssPayload = '<img src=x onerror="globalThis.__routeXss=true">'
  const xssResponse = await notFoundPage.goto(`${baseUrl}/en/${encodeURIComponent(xssPayload)}`, {
    waitUntil: 'networkidle',
  })
  assert.equal(xssResponse?.status(), 404)
  assert.equal(await notFoundPage.locator('.not-found-path img').count(), 0)
  assert.equal(await notFoundPage.evaluate(() => globalThis.__routeXss), undefined)
  assert.match(
    await notFoundPage.locator('.not-found-path').textContent(),
    /img(?:%20| )src(?:%3D|=)x/,
  )
  assert.deepEqual(await pageViolations(notFoundPage), [], 'route text must not violate the CSP')
  assert.deepEqual(
    [...notFoundExternalRequests],
    [],
    '404 navigation must not contact third-party origins',
  )
  assert.deepEqual(notFoundProblems, [], '404 pages must not report runtime or resource errors')
  await notFoundPage.close()

  const trustedTypesProbe = await page.evaluate(() => {
    const result = { html: false, script: false, scriptUrl: false }
    try {
      const target = document.createElement('div')
      target.innerHTML = '<img src=x onerror=alert(1)>'
    } catch (error) {
      result.html = error.name === 'TypeError'
    }
    try {
      const target = document.createElement('script')
      target.textContent = 'alert(1)'
    } catch (error) {
      result.script = error.name === 'TypeError'
    }
    try {
      const target = document.createElement('script')
      target.src = '/untrusted.js'
    } catch (error) {
      result.scriptUrl = error.name === 'TypeError'
    }
    return result
  })
  assert.deepEqual(trustedTypesProbe, { html: true, script: true, scriptUrl: true })
  assert.equal(await page.evaluate(() => window.__analyticsLoaded), 1)
  assert.equal(
    await page.locator('script[src="/_vercel/insights/script.js"]').count(),
    1,
    'analytics loads once under the production CSP',
  )
  await context.close()
}

export async function assertInlineStylesheetBlocked(browser) {
  const context = await analyticsContext(browser)
  const page = await context.newPage()
  await installViolationObserver(page)
  await page.goto(`${baseUrl}/en`, { waitUntil: 'networkidle' })

  const applied = await page.evaluate(() => {
    const target = document.createElement('div')
    target.id = 'csp-style-probe'
    document.body.appendChild(target)
    const style = document.createElement('style')
    style.textContent = '#csp-style-probe{--csp-probe:applied}'
    document.head.appendChild(style)
    return getComputedStyle(target).getPropertyValue('--csp-probe').trim()
  })
  assert.equal(applied, '', 'an unnonced inline stylesheet must not apply')
  assert.equal(
    (await pageViolations(page)).some(
      (violation) => violation.directive === 'style-src-elem' && violation.blocked === 'inline',
    ),
    true,
    'the browser must report the blocked inline stylesheet',
  )
  await context.close()
}
