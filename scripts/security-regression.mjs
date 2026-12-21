import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import AxeBuilder from '@axe-core/playwright'
import { assertBrowserPreferences } from './browser-preferences-regression.mjs'
import {
  analyzePointerInput,
  compressTimeline,
  detectDoubleClicks,
} from '../repos/gt-rrweb/src/replay/director.ts'

const port = Number(process.env.SECURITY_TEST_PORT ?? 4327)
const baseUrl = `http://localhost:${port}`
const accessibilityScans = process.argv.includes('--accessibility')
const replayOnly = process.argv.includes('--replay-only')
const preferencesOnly = process.argv.includes('--preferences-only')

async function assertAccessible(page, label, { sandboxedReplay = false } = {}) {
  // Scan a settled UI, not colors sampled halfway through a theme transition.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
  await page.waitForFunction(
    () =>
      !document.documentElement.hasAttribute('data-font-morph-active') &&
      document
        .getAnimations()
        .every(
          (animation) =>
            animation.playState !== 'running' ||
            animation.effect?.getTiming().iterations === Infinity,
        ),
  )
  const builder = new AxeBuilder({ page }).withTags([
    'wcag2a',
    'wcag2aa',
    'wcag21a',
    'wcag21aa',
    'wcag22aa',
  ])
  if (sandboxedReplay) {
    // The captured document deliberately disables scripts. Scan the dialog,
    // controls and iframe element, but don't execute axe inside the recording.
    // Live versions of the captured routes are scanned separately above.
    builder.setLegacyMode(true).options({ iframes: false })
  }
  let timeout
  const results = await Promise.race([
    builder.analyze(),
    new Promise((_, reject) => {
      timeout = setTimeout(
        () => reject(new Error(`${label}: accessibility scan timed out`)),
        30_000,
      )
    }),
  ]).finally(() => clearTimeout(timeout))
  assert.deepEqual(
    results.violations.map(({ id, impact, nodes }) => ({
      id,
      impact,
      nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    })),
    [],
    `${label}: accessibility violations`,
  )
}

async function assertAccessibleRoutes(browser) {
  for (const mobile of [false, true]) {
    const context = await analyticsContext(browser, {
      viewport: mobile ? { width: 412, height: 915 } : { width: 1440, height: 1000 },
      isMobile: mobile,
      hasTouch: mobile,
    })
    const page = await context.newPage()
    for (const locale of ['en', 'es', 'ja']) {
      for (const route of ['', '/resume', '/publications', '/projects', '/missing-page']) {
        await page.goto(`${baseUrl}/${locale}${route}`, { waitUntil: 'networkidle' })
        await page.evaluate(() => document.fonts.ready)
        for (const theme of ['light', 'dark']) {
          if ((await page.locator('html').getAttribute('data-theme')) !== theme) {
            await page.locator('.theme-toggle:visible').click()
            await page.waitForFunction(
              (value) => document.documentElement.dataset.theme === value,
              theme,
            )
          }
          await assertAccessible(
            page,
            `${mobile ? 'mobile' : 'desktop'} ${locale}${route} ${theme}`,
          )
        }
        const toggles = page.locator(
          'details:not([open]) > summary, .resume-skill-card-toggle[aria-expanded="false"]',
        )
        while (await toggles.count()) await toggles.first().click()
        if (
          await page
            .locator('details[open], .resume-skill-card-toggle[aria-expanded="true"]')
            .count()
        ) {
          await page.waitForFunction(() =>
            document
              .getAnimations()
              .every(
                (animation) =>
                  animation.playState !== 'running' ||
                  animation.effect?.getTiming().iterations === Infinity,
              ),
          )
          for (const theme of ['dark', 'light']) {
            if ((await page.locator('html').getAttribute('data-theme')) !== theme) {
              await page.locator('.theme-toggle:visible').click()
              await page.waitForFunction(
                (value) => document.documentElement.dataset.theme === value,
                theme,
              )
            }
            await assertAccessible(
              page,
              `${mobile ? 'mobile' : 'desktop'} ${locale}${route} ${theme} expanded`,
            )
          }
        }
        console.log(
          `Accessibility scan passed: ${mobile ? 'mobile' : 'desktop'} /${locale}${route}.`,
        )
      }
    }
    await context.close()
  }
}
const expectedHeaders = {
  'cache-control': /(?:^|,\s*)private(?:\s*,|$).*no-store|(?:^|,\s*)no-store(?:\s*,|$).*private/i,
  'cross-origin-embedder-policy': /^require-corp$/i,
  'cross-origin-opener-policy': /^same-origin$/i,
  'cross-origin-resource-policy': /^same-origin$/i,
  'origin-agent-cluster': /^\?1$/,
  'referrer-policy': /^strict-origin-when-cross-origin$/i,
  'x-content-type-options': /^nosniff$/i,
  'x-frame-options': /^DENY$/i,
  'x-permitted-cross-domain-policies': /^none$/i,
}

function stopProcess(child) {
  if (child.exitCode === null && child.signalCode === null) child.kill()
}

async function analyticsContext(browser, options) {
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

async function waitForServer(child, output) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error(`Production server exited early.\n${output.join('')}`)
    }
    try {
      const response = await fetch(`${baseUrl}/en`)
      if (response.ok) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Timed out waiting for ${baseUrl}.\n${output.join('')}`)
}

async function assertHttpPolicy() {
  const preprint = await fetch(`${baseUrl}/preprints/cgm_clf.pdf`, { method: 'HEAD' })
  assert.equal(preprint.status, 200)
  assert.equal(preprint.headers.get('content-type'), 'application/pdf')
  assert.equal(preprint.headers.get('x-robots-tag'), 'noindex, nofollow')

  const first = await fetch(`${baseUrl}/en`)
  assert.equal(first.status, 200)
  const html = await first.text()

  for (const [name, expected] of Object.entries(expectedHeaders)) {
    assert.match(first.headers.get(name) ?? '', expected, `${name} must be hardened`)
  }

  const permissionsPolicy = first.headers.get('permissions-policy') ?? ''
  assert.ok(
    permissionsPolicy.includes('clipboard-write=(self)'),
    'Copy buttons need same-origin clipboard writes',
  )
  for (const feature of ['camera=()', 'clipboard-read=()', 'microphone=()', 'usb=()']) {
    assert.ok(permissionsPolicy.includes(feature), `Permissions-Policy must disable ${feature}`)
  }

  const csp = first.headers.get('content-security-policy') ?? ''
  for (const directive of [
    "default-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "script-src-attr 'none'",
    "style-src 'self'",
    "style-src-attr 'unsafe-inline'",
    "require-trusted-types-for 'script'",
    'trusted-types default',
  ]) {
    assert.ok(csp.includes(directive), `CSP must contain ${directive}`)
  }

  const nonce = csp.match(/'nonce-([^']+)'/)?.[1]
  assert.ok(nonce, 'CSP must contain a per-response nonce')
  assert.ok(
    csp.includes(
      `style-src-elem 'self' 'nonce-${nonce}' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='`,
    ),
    'stylesheet elements must be same-origin, nonced, or the rrweb empty element',
  )
  assert.ok(
    !csp.includes("style-src 'self' 'unsafe-inline'"),
    'unsafe-inline must not apply to stylesheet elements',
  )
  assert.match(
    html,
    new RegExp(`<meta[^>]+property="csp-nonce"[^>]+content="${nonce}"`),
    'the nonce meta tag must match the response policy',
  )
  for (const match of html.matchAll(/<script\b([^>]*)>/gi)) {
    assert.match(match[1], new RegExp(`\\bnonce="${nonce}"`), 'every script must carry the nonce')
  }

  const second = await fetch(`${baseUrl}/en`)
  const secondCsp = second.headers.get('content-security-policy') ?? ''
  const secondNonce = secondCsp.match(/'nonce-([^']+)'/)?.[1]
  assert.ok(secondNonce)
  assert.notEqual(secondNonce, nonce, 'CSP nonces must not be reused')
  await second.body?.cancel()

  const crossSite = await fetch(`${baseUrl}/en`, {
    method: 'POST',
    headers: { origin: 'https://attacker.invalid' },
  })
  assert.equal(crossSite.status, 403, 'cross-site mutations must be rejected')

  const oversized = await fetch(`${baseUrl}/en`, {
    method: 'POST',
    headers: { origin: baseUrl, 'content-type': 'application/octet-stream' },
    body: new Uint8Array(1024 * 1024 + 1),
  })
  assert.equal(oversized.status, 413, 'oversized request bodies must be rejected')

  const encoded = await fetch(`${baseUrl}/en`, {
    method: 'POST',
    headers: {
      origin: baseUrl,
      'content-encoding': 'gzip',
      'content-type': 'application/octet-stream',
    },
    body: new Uint8Array([0]),
  })
  assert.equal(encoded.status, 415, 'encoded request bodies must be rejected')

  const unsupported = await fetch(`${baseUrl}/en`, { method: 'PROPFIND' })
  assert.equal(unsupported.status, 405, 'unsupported HTTP methods must be rejected')
  assert.match(unsupported.headers.get('allow') ?? '', /GET/)
}

function observePage(page, problems, externalRequests) {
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

async function installViolationObserver(page) {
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

async function pageViolations(page) {
  return page.evaluate(() => globalThis.__securityViolations)
}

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

async function assertBrowserPolicy(browser) {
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
    assert.equal(await notFoundPage.locator('.not-found h2').textContent(), heading)
    assert.equal(
      await notFoundPage.locator('head meta[name="robots"]').getAttribute('content'),
      'noindex',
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

async function sidebarGeometry(page) {
  return page.evaluate(() => {
    const sidebar = document.querySelector('.sidebar')?.getBoundingClientRect()
    const handle = document.querySelector('.sidebar .handle')?.getBoundingClientRect()
    const content = document.querySelector('.content')?.getBoundingClientRect()

    return {
      sidebarLeft: sidebar?.left,
      sidebarTop: sidebar?.top,
      sidebarWidth: sidebar?.width,
      handleTop: handle?.top,
      contentLeft: content?.left,
    }
  })
}

async function assertStableSidebarGeometry(browser) {
  const context = await analyticsContext(browser, { viewport: { width: 1365, height: 768 } })
  const page = await context.newPage()
  const pageAnchors = [
    { path: '', sections: ['contact', 'home'] },
    { path: '/publications', sections: [] },
    { path: '/resume', sections: ['education', 'experience', 'skills'] },
  ]

  for (const locale of ['en', 'es', 'ja']) {
    let resumeBaseline

    for (const { path, sections } of pageAnchors) {
      await page.goto(`${baseUrl}/${locale}${path}`, { waitUntil: 'networkidle' })
      await page.evaluate(async () => {
        await document.fonts.ready
        document.documentElement.style.scrollBehavior = 'auto'
      })
      const baseline = await sidebarGeometry(page)
      if (path === '/resume') resumeBaseline = baseline

      for (const section of sections) {
        await page.locator(`.side-nav [data-section="${section}"]`).click()
        await page.waitForTimeout(50)
        assert.deepEqual(
          await sidebarGeometry(page),
          baseline,
          `${locale}${path || '/'} #${section} must not move the desktop sidebar`,
        )
      }
    }

    await page.evaluate(() => {
      globalThis.__sidebarHandleTops = []
      const deadline = performance.now() + 1_000
      const sample = () => {
        const top = document.querySelector('.sidebar .handle')?.getBoundingClientRect().top
        if (top !== undefined) globalThis.__sidebarHandleTops.push(top)
        if (performance.now() < deadline) requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    await page.locator('.resume-home-nav-link').click()
    await page.waitForURL(`${baseUrl}/${locale}`)
    await page.waitForTimeout(1_000)
    const handleTops = await page.evaluate(() => globalThis.__sidebarHandleTops)
    assert.ok(handleTops.length > 0, `${locale} must sample the sidebar during navigation`)
    assert.deepEqual(
      [...new Set(handleTops)],
      [resumeBaseline.handleTop],
      `${locale} resume-to-home navigation must not move the handle between frames`,
    )
    assert.deepEqual(
      await sidebarGeometry(page),
      resumeBaseline,
      `${locale} resume-to-home navigation must not move the desktop sidebar`,
    )
  }

  await context.close()
}

async function assertStableContributionSummaryGeometry(browser) {
  const context = await analyticsContext(browser, {
    viewport: { width: 412, height: 915 },
    hasTouch: true,
    isMobile: true,
  })
  const page = await context.newPage()

  const geometry = () =>
    page.evaluate(() => {
      const meta = document.querySelector('.cg-meta')?.getBoundingClientRect()
      const summary = document.querySelector('.cg-summary')?.getBoundingClientRect()
      const legend = document.querySelector('.cg-legend')?.getBoundingClientRect()
      return {
        metaHeight: meta?.height,
        summaryHeight: summary?.height,
        summaryWidth: summary?.width,
        legendTop: meta && legend ? legend.top - meta.top : undefined,
      }
    })

  for (const locale of ['en', 'es', 'ja']) {
    await page.goto(`${baseUrl}/${locale}`, { waitUntil: 'networkidle' })
    const cells = page.locator('.cg-cell:not(.cg-pad)')
    const cellCount = await cells.count()
    assert.ok(cellCount > 0, `${locale} contribution graph must render`)
    const baseline = await geometry()

    for (const index of [0, Math.floor(cellCount / 2), cellCount - 1]) {
      await cells.nth(index).tap()
      assert.deepEqual(
        await geometry(),
        baseline,
        `${locale} daily contribution summaries must not move the mobile layout`,
      )
    }
  }

  await context.close()
}

async function assertInlineStylesheetBlocked(browser) {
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

async function assertCollectionNavigation(browser) {
  const labels = {
    en: ['Publications', 'Projects'],
    es: ['Publicaciones', 'Proyectos'],
    ja: ['発表論文', 'プロジェクト'],
  }
  for (const width of [412, 1365]) {
    const context = await analyticsContext(browser, {
      viewport: { width, height: 915 },
      isMobile: width === 412,
      hasTouch: width === 412,
    })
    const page = await context.newPage()
    for (const [locale, [publications, projects]] of Object.entries(labels)) {
      await page.goto(`${baseUrl}/${locale}`, { waitUntil: 'networkidle' })
      const cards = page.locator('.quick-links > a')
      assert.equal(await cards.count(), 3)
      assert.equal(await cards.locator('.quick-link-description').count(), 3)
      const chart = await page.locator('.cg').boundingBox()
      const boxes = await cards.evaluateAll((elements) =>
        elements.map((element) => {
          const { x, y, width, height } = element.getBoundingClientRect()
          return { x, y, width, height }
        }),
      )
      assert.ok(boxes[0].y >= chart.y + chart.height, 'cards belong below the chart')
      for (const [index, box] of boxes.entries()) {
        assert.ok(Math.abs(box.width - chart.width) < 1, 'cards must match the content width')
        if (index) assert.ok(box.y >= boxes[index - 1].y + boxes[index - 1].height)
      }
      for (const [route, title] of [
        ['publications', publications],
        ['projects', projects],
      ]) {
        await page.evaluate(() => {
          globalThis.__pageMorphs = []
          window.addEventListener('font-morph:record', (event) => {
            globalThis.__pageMorphs.push(event.detail.key)
          })
        })
        await page.locator(`.quick-links [data-font-morph="${route}-title"]`).click()
        await page.waitForURL(`${baseUrl}/${locale}/${route}`)
        await page.waitForFunction((key) => globalThis.__pageMorphs.includes(key), `${route}-title`)
        await page.waitForFunction(
          () => !document.documentElement.hasAttribute('data-font-morph-active'),
        )
        assert.equal(await page.locator('.transition-page-title').innerText(), title)
        assert.equal(
          await page.locator('link[rel="canonical"]').getAttribute('href'),
          `https://ianhenriques.com/${locale}/${route}`,
        )
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
        )
        if (route === 'publications') {
          assert.equal(await page.locator('a[href^="https://scholar.google.com/"]').count(), 1)
          for (const id of ['cgm', 'sweetdeep']) {
            const entry = page.locator('#' + id)
            await entry.locator('summary').click()
            assert.equal(await entry.evaluate((element) => element.open), true)
            await entry.locator('summary').click()
            assert.equal(await entry.evaluate((element) => element.open), false)
          }
        } else {
          assert.equal(await page.locator('.project').count(), 8)
          assert.equal(await page.locator('#course-projects').count(), 0)
        }
        const home = width === 412 ? '.identity-text-link' : '.side-nav .resume-home-nav-link'
        await page.locator(home).click()
        await page.waitForURL(`${baseUrl}/${locale}`)
        await page.waitForFunction(
          () => !document.documentElement.hasAttribute('data-font-morph-active'),
        )
        assert.equal(await page.locator('.quick-links').count(), 1)
      }
    }
    await context.close()
  }
}

async function assertMorphCauses(browser) {
  for (const width of [412, 1365]) {
    const surface = width === 412 ? 'topbar' : 'sidebar'
    const nav = width === 412 ? '.pill-nav' : '.side-nav'
    const home = width === 412 ? '.identity-text-link' : '.side-nav .resume-home-nav-link'
    const context = await analyticsContext(browser, {
      viewport: { width, height: 1200 },
      isMobile: width === 412,
      hasTouch: width === 412,
      // Playwright request routing disables the cache and otherwise injects
      // no-cache headers, turning ordinary navigation into a session reset.
      // Set the normal case explicitly; the hard-reload case overrides it below.
      extraHTTPHeaders: { 'Cache-Control': 'max-age=0', Pragma: '' },
    })
    const page = await context.newPage()
    // No stored cause: a direct load reverses to the responsive navigation.
    await page.goto(`${baseUrl}/en/publications`, { waitUntil: 'networkidle' })
    assert.equal(
      await page.locator('.transition-page-title').getAttribute('data-font-morph'),
      `publications-title::${surface}`,
    )
    await page.locator(home).click()
    await page.waitForURL(`${baseUrl}/en`)
    await page.waitForFunction(
      () => !document.documentElement.hasAttribute('data-font-morph-active'),
    )

    for (const route of ['resume', 'publications', 'projects']) {
      for (const cause of ['card', surface]) {
        await page.evaluate(() => {
          globalThis.__causeEvents = []
          if (!globalThis.__causeObserver) {
            globalThis.__causeObserver = true
            window.addEventListener('font-morph:record', (event) =>
              globalThis.__causeEvents.push(event.detail),
            )
          }
        })
        const key = cause === 'card' ? `${route}-title` : `${route}-title::${surface}`
        const source =
          cause === 'card'
            ? `.quick-links [data-font-morph="${key}"]`
            : `${nav} [data-page-link="${route}"]`
        await page.locator(source).click()
        await page.waitForURL(`${baseUrl}/en/${route}`)
        await page.waitForFunction(() => globalThis.__causeEvents.length >= 1)
        await page.waitForFunction(
          () => !document.documentElement.hasAttribute('data-font-morph-active'),
        )
        assert.equal(
          await page.locator('.transition-page-title').getAttribute('data-font-morph'),
          key,
        )
        assert.equal(
          await page.locator('[data-page-link]').count(),
          0,
          'page links are homepage-only on every inner route',
        )
        if (route !== 'resume') {
          assert.equal(await page.locator(`.pill-nav [data-section="${route}"]`).count(), 1)
          assert.equal(
            await page.locator('.pill-nav a').count(),
            1,
            'a collection topbar contains only its own page',
          )
        }
        await page.locator(home).click()
        await page.waitForURL(`${baseUrl}/en`)
        await page.waitForFunction(() => globalThis.__causeEvents.length >= 2)
        // Non-participating labels must not disappear while the reverse morph runs.
        const other = route === 'resume' ? 'projects' : 'resume'
        assert.equal(
          await page
            .locator(`${nav} [data-page-link="${other}"] span`)
            .evaluate((element) => getComputedStyle(element).opacity),
          '1',
        )
        await page.waitForFunction(
          () => !document.documentElement.hasAttribute('data-font-morph-active'),
        )
        const events = await page.evaluate(() => globalThis.__causeEvents)
        assert.equal(events[0].key, key)
        assert.equal(events[1].key, key)
        assert.equal(events[0].source.style.fontRole, 'sans')
        assert.equal(events[1].target.style.fontRole, 'sans')
        const settledWeight = await page
          .locator(source)
          .evaluate((element) => getComputedStyle(element).fontWeight)
        assert.equal(events[0].source.style.fontWeight, cause === 'card' ? '500' : '400')
        assert.equal(events[1].target.style.fontWeight, settledWeight)
      }
      // Both visits are now in history. Each must return to its own link,
      // even though the most recent click selected the navigation surface.
      if (route === 'publications') {
        const card = 'publications-title'
        const navigation = `${card}::${surface}`
        for (const direction of ['goBack', 'goForward']) {
          const keys = [navigation, navigation, card, card]
          if (direction === 'goForward') keys.reverse()
          for (const [index, key] of keys.entries()) {
            await page.evaluate(() => (globalThis.__causeEvents = []))
            await page[direction]()
            await page.waitForFunction(() => globalThis.__causeEvents.length > 0)
            await page.waitForFunction(
              () => !document.documentElement.hasAttribute('data-font-morph-active'),
            )
            const events = await page.evaluate(() => globalThis.__causeEvents)
            assert.equal(events.length, 1)
            assert.equal(events[0].key, key)
            assert.equal(events[0].source.style.fontRole, index % 2 ? 'serif' : 'sans')
            assert.equal(events[0].target.style.fontRole, index % 2 ? 'sans' : 'serif')
          }
        }
      }
    }
    if (width === 1365) {
      await page.locator('.side-nav [data-page-link="publications"]').click()
      await page.waitForURL(`${baseUrl}/en/publications`)
      await page.waitForFunction(() =>
        document.documentElement.hasAttribute('data-font-morph-active'),
      )
      await page.setViewportSize({ width: 412, height: 1200 })
      await page.waitForFunction(
        () => !document.documentElement.hasAttribute('data-font-morph-active'),
      )
      assert.equal(
        await page.locator('.transition-page-title').getAttribute('data-font-morph'),
        'publications-title::topbar',
      )
      await page.locator('.identity-text-link').click()
      await page.waitForURL(`${baseUrl}/en`)
      await page.waitForFunction(
        () => !document.documentElement.hasAttribute('data-font-morph-active'),
      )
      await page.setViewportSize({ width, height: 1200 })
    }
    // A new document preserves a cause; a cache-bypass session reset clears it.
    await page.locator('.quick-links [data-font-morph="publications-title"]').click()
    await page.waitForURL(`${baseUrl}/en/publications`)
    await page.waitForFunction(
      () => !document.documentElement.hasAttribute('data-font-morph-active'),
    )
    await page.goto(`${baseUrl}/es/publications`, { waitUntil: 'networkidle' })
    assert.equal(
      await page.locator('.transition-page-title').getAttribute('data-font-morph'),
      'publications-title',
    )
    await page.setExtraHTTPHeaders({ 'Cache-Control': 'no-cache' })
    await page.reload({ waitUntil: 'networkidle' })
    assert.equal(
      await page.locator('.transition-page-title').getAttribute('data-font-morph'),
      `publications-title::${surface}`,
    )
    await context.close()
  }
}

async function assertRecordingReplay(browser) {
  const context = await analyticsContext(browser, {
    viewport: { width: 412, height: 915 },
    hasTouch: true,
    isMobile: true,
  })
  const page = await context.newPage()
  const problems = []
  const externalRequests = new Set()
  await installViolationObserver(page)
  await page.goto(`${baseUrl}/en/missing-page`, { waitUntil: 'networkidle' })
  // Chromium reports the intentional 404 main-document response as a console
  // error. Begin runtime observation after that expected response is complete.
  observePage(page, problems, externalRequests)

  const avatar = page.locator('.mobile-header .avatar-hold')
  const box = await avatar.boundingBox()
  assert.ok(box, 'the recording avatar must be visible')
  const pointer = {
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    button: 0,
    buttons: 1,
    clientX: box.x + box.width / 2,
    clientY: box.y + box.height / 2,
  }
  await avatar.dispatchEvent('pointerdown', pointer)
  await page.waitForTimeout(1150)
  await avatar.dispatchEvent('pointerup', { ...pointer, buttons: 0 })

  const stop = page.getByRole('button', { name: 'Stop recording' })
  await stop.waitFor({ state: 'visible', timeout: 30_000 })

  await page.locator('.not-found-home-link').click()
  await page.waitForURL(`${baseUrl}/en`)
  await page.locator('.pill-nav [data-section="contact"]').click()
  await page.waitForTimeout(250)

  await page.locator('.quick-links [data-font-morph="publications-title"]').click()
  await page.waitForURL(`${baseUrl}/en/publications`)
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-font-morph-active'))
  await page.locator('.identity-text-link').click()
  await page.waitForURL(`${baseUrl}/en`)
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-font-morph-active'))
  await page.evaluate(() => {
    window.__turns = []
    window.addEventListener('font-morph:record', ({ detail }) => {
      window.__turns.push(detail)
      window.__firstLayer ??= document.querySelector('.font-morph-layer')
    })
  })
  await page.locator('.pill-nav [data-page-link="publications"]').click()
  await page.waitForURL(`${baseUrl}/en/publications`)
  await page.waitForFunction(() => window.__turns.length === 1)
  await page.waitForTimeout(350)
  for (let i = 0; i < 6; i++) {
    if (i % 2) await page.goForward()
    else await page.goBack()
    await page.waitForURL(i % 2 ? `${baseUrl}/en/publications` : `${baseUrl}/en`)
    await page.waitForFunction((n) => window.__turns.length >= n, i + 2)
    assert.equal(
      await page.evaluate(
        () => window.__firstLayer === document.querySelector('.font-morph-layer'),
      ),
      true,
      'Back and Forward must keep the same live renderer',
    )
    if (i === 0) await page.waitForTimeout(100)
  }
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-font-morph-active'))
  await page.locator('#cgm summary').click()
  await page.waitForTimeout(250)

  await stop.click()
  try {
    await page.locator('.replay-overlay-box #stage').waitFor({ state: 'visible', timeout: 45_000 })
  } catch (error) {
    const diagnostics = {
      violations: await pageViolations(page),
      problems,
      styles: await page.evaluate(() =>
        [...document.querySelectorAll('style')].map((style) => ({
          id: style.id,
          nonce: style.nonce,
          rules: style.sheet?.cssRules.length ?? null,
        })),
      ),
    }
    throw new Error(`Replay did not become visible: ${JSON.stringify(diagnostics)}`, {
      cause: error,
    })
  }
  await page.locator('#downloadJson svg').waitFor({ state: 'attached' })
  await page.locator('#darkToggle svg').waitFor({ state: 'attached' })

  const downloadStarted = page.waitForEvent('download')
  await page.locator('#downloadJson').click()
  const download = await downloadStarted
  const downloadPath = await download.path()
  assert.ok(downloadPath, 'the replay JSON download must complete')
  const recordedBundle = JSON.parse(await readFile(downloadPath, 'utf8'))
  // Export keeps original timestamps. Seek on the same clock as the player.
  const { isDirectedClick } = analyzePointerInput(recordedBundle.events)
  const timeline = compressTimeline(
    recordedBundle.events,
    detectDoubleClicks(recordedBundle.events, isDirectedClick),
    isDirectedClick,
  )
  const turns = timeline.filter(
    (event) => event.type === 5 && event.data?.tag === 'font-morph' && event.data.payload.segment,
  )
  assert.deepEqual(
    turns.map((event) => event.data.payload.segment.to),
    [0, 1, 0, 1, 0, 1],
  )
  for (const { data } of turns) {
    assert.ok(data.payload.segment.from > 0 && data.payload.segment.from < 1)
  }
  const backdropEvents = await page.locator('dialog[open]').evaluate((dialog, recording) => {
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(
      new File([JSON.stringify(recording)], 'recording.json', { type: 'application/json' }),
    )
    return ['dragover', 'drop'].map((type) => {
      const event = new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true })
      dialog.dispatchEvent(event)
      return event.defaultPrevented
    })
  }, recordedBundle)
  assert.deepEqual(
    backdropEvents,
    [true, true],
    'backdrop file drops must never navigate the browser',
  )
  for (const key of ['publications-title', 'publications-title::topbar']) {
    assert.ok(
      recordedBundle.events.some(
        (event) =>
          event.type === 5 && event.data?.tag === 'font-morph' && event.data.payload?.key === key,
      ),
      `recording must preserve the ${key} source`,
    )
  }
  assert.ok(
    recordedBundle.events.some((event) => event.type === 5 && event.data?.tag === 'font-morph'),
    'Publications navigation must record the compact font-morph event',
  )
  const snapshotRoot = recordedBundle.events.find((event) => event.type === 2)?.data?.node
  const snapshotNodes = snapshotRoot ? [snapshotRoot] : []
  let missingHeadingNode
  while (snapshotNodes.length > 0) {
    const node = snapshotNodes.pop()
    if (node?.type === 3 && node.textContent === 'Sorry, page not found.') {
      missingHeadingNode = node
      break
    }
    snapshotNodes.push(...(node?.childNodes ?? []))
  }
  assert.ok(missingHeadingNode, 'the initial 404 heading must be present in the snapshot')
  assert.equal(
    recordedBundle.overlay.ja[missingHeadingNode.id],
    'すみません。リンク先は利用できません。',
    'the recorded 404 heading must be available in the Japanese overlay',
  )

  const track = page.locator('#track')
  const trackBox = await track.boundingBox()
  assert.ok(trackBox, 'the replay scrubber must be measurable')
  const scrubTo = async (fraction) => {
    const clientX = trackBox.x + trackBox.width * fraction
    const clientY = trackBox.y + trackBox.height / 2
    const pointer = { pointerId: 7, pointerType: 'mouse', clientX, clientY, buttons: 1 }
    await track.dispatchEvent('pointerdown', pointer)
    await track.dispatchEvent('pointerup', { ...pointer, buttons: 0 })
    await page.waitForTimeout(350)
  }

  // Confirm that the compact events actually reconstruct painted Glyphflux
  // frames inside the modal, not merely that their JSON payloads were saved.
  for (const locale of ['en', 'es', 'ja']) {
    await page.locator(`#flags button[data-loc="${locale}"]`).click()
    await scrubTo(0)
    await page.locator('#playBtn').click()
    await page.waitForFunction(
      () => {
        const canvas = document.querySelector('#director canvas[data-font-morph-renderer="sdf"]')
        if (!canvas?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false
        const context = canvas.getContext('2d')
        if (!context || !canvas.width || !canvas.height) return false
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
        return pixels.some((value, index) => index % 4 === 3 && value > 0)
      },
      null,
      { timeout: 30_000 },
    )
    await page.locator('#playBtn').click()
    const firstTime = timeline[0].timestamp
    const duration = timeline.at(-1).timestamp - firstTime
    for (const time of [
      (turns[0].timestamp + turns[1].timestamp) / 2,
      turns.at(-1).timestamp + turns.at(-1).data.payload.duration / 2,
    ]) {
      await scrubTo((time - firstTime) / duration)
      const painted = await page
        .locator('#director canvas[data-font-morph-renderer="sdf"]')
        .evaluate((canvas) =>
          canvas
            .getContext('2d')
            .getImageData(0, 0, canvas.width, canvas.height)
            .data.some((value, index) => index % 4 === 3 && value > 0),
        )
      assert.ok(painted, `Interrupted ${locale} replay must have visible ink`)
    }
    console.log(`Replay reconstructed a visible Glyphflux frame: ${locale}.`)
  }
  await page.locator('#flags button[data-loc="en"]').click()
  const replayDocument = page.frameLocator('#player iframe')
  await scrubTo(0)
  assert.equal(await replayDocument.locator('.not-found').count(), 1)
  assert.equal(
    await replayDocument.locator('.not-found h2').textContent(),
    'Sorry, page not found.',
  )

  const japaneseFlag = page.locator('#flags button[data-loc="ja"]')
  await japaneseFlag.click()
  await page.waitForTimeout(1_000)
  assert.equal(await japaneseFlag.getAttribute('class'), 'active')
  assert.equal(
    await replayDocument.locator('.not-found h2').textContent(),
    'すみません。リンク先は利用できません。',
  )

  // The route mutation may land at the recording's final timestamp; 99.9%
  // is not guaranteed to include it when the recording is short.
  await scrubTo(1)
  assert.equal(await replayDocument.locator('.not-found').count(), 0)
  assert.equal(await replayDocument.locator('#publications').count(), 1)
  assert.equal(await replayDocument.locator('.transition-page-title').textContent(), '発表論文')
  assert.equal(await replayDocument.locator('#cgm').evaluate((element) => element.open), true)
  assert.equal(
    await replayDocument.locator('#cgm .resume-entry-details a').innerText(),
    '論文を開く ↗',
  )

  assert.deepEqual(await pageViolations(page), [], 'recording and replay must not violate the CSP')
  assert.deepEqual([...externalRequests], [], 'recording and replay must stay on the app origin')
  assert.deepEqual(problems, [], 'recording and replay must not report runtime errors')
  if (accessibilityScans)
    await assertAccessible(page, 'recording replay dialog', { sandboxedReplay: true })
  await page.locator('.replay-close').focus()
  for (let index = 0; index < 20; index += 1) {
    await page.keyboard.press('Tab')
    assert.equal(
      await page.evaluate(() => Boolean(document.activeElement?.closest('dialog[open]'))),
      true,
      'replay must confine keyboard focus, including the replay iframe',
    )
  }
  await page.locator('.replay-close').focus()
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'detached' })
  const tools = page.locator('.mobile-header .identity-tools')
  const open = tools.getByRole('button', { name: 'Open recording', exact: true })
  await open.focus()
  await tools.locator('input[type="file"]').setInputFiles({
    name: 'recording.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(recordedBundle)),
  })
  await page.locator('dialog[open] #stage').waitFor({ timeout: 45_000 })
  await page.locator('.replay-close').click()
  assert.equal(
    await open.evaluate((el) => el === document.activeElement),
    true,
    'closing replay restores its opener',
  )
  await context.close()
}

async function assertKeyboardNavigation(browser) {
  for (const locale of ['en', 'es', 'ja']) {
    for (const mobile of [false, true]) {
      const context = await analyticsContext(browser, {
        viewport: mobile ? { width: 412, height: 915 } : { width: 1440, height: 1000 },
        isMobile: mobile,
        hasTouch: mobile,
      })
      const page = await context.newPage()
      await page.goto(`${baseUrl}/${locale}`)
      await page.locator('.cg-cell[tabindex="0"]').waitFor()
      await page.keyboard.press('Tab')
      assert.equal(
        await page.locator('.skip-link').evaluate((el) => el === document.activeElement),
        true,
      )
      await page.keyboard.press('Enter')
      assert.equal(await page.locator('main').evaluate((el) => el === document.activeElement), true)
      assert.equal(await page.locator('.cg-cell[tabindex="0"]').count(), 1)
      await page.locator('.cg-cell[tabindex="0"]').focus()
      await page.keyboard.press('Home')
      const first = page.locator('[data-contribution-date]').first()
      assert.equal(await first.evaluate((el) => el === document.activeElement), true)
      assert.ok(await first.getAttribute('aria-label'))
      await page.keyboard.press('Enter')
      assert.equal(await first.getAttribute('aria-pressed'), 'true')
      await page.keyboard.press('End')
      assert.equal(
        await page
          .locator('[data-contribution-date]')
          .last()
          .evaluate((el) => el === document.activeElement),
        true,
      )
      const nav = page.locator(`${mobile ? '.pill-nav' : '.side-nav'} [data-page-link="resume"]`)
      await nav.focus()
      await page.keyboard.press('Enter')
      await page.waitForURL(`${baseUrl}/${locale}/resume`)
      await page.waitForFunction(() => document.activeElement?.matches('main h1, main h2'))
      await page.goBack()
      await page.waitForURL(new RegExp(`/${locale}(?:#.*)?$`))
      await page.waitForFunction(
        (selector) => document.activeElement?.matches(selector),
        `${mobile ? '.pill-nav' : '.side-nav'} [data-page-link="resume"]`,
      )
      if (mobile) {
        const cell = page.locator('[data-contribution-date]').last()
        const pointer = { pointerId: 9, pointerType: 'touch', bubbles: true }
        await cell.dispatchEvent('pointerdown', pointer)
        await cell.dispatchEvent('pointermove', { ...pointer, clientX: 100 })
        await cell.dispatchEvent('pointercancel', pointer)
        assert.equal(await cell.getAttribute('aria-pressed'), 'false', 'a swipe is not a tap')
        await cell.tap()
        assert.equal(
          await cell.getAttribute('aria-pressed'),
          'true',
          'touch taps still select cells',
        )
      } else if (locale === 'en') {
        const start = page.locator('.sidebar .identity-tools button').first()
        await start.focus()
        await page.keyboard.press('Enter')
        const stop = page.getByRole('button', { name: 'Stop recording', exact: true })
        await stop.waitFor({ state: 'visible' })
        await stop.focus()
        await page.keyboard.press('Enter')
        await page.locator('dialog[open] #stage').waitFor({ timeout: 45_000 })
        await page.keyboard.press('Escape')
        await page.locator('dialog').waitFor({ state: 'detached' })
      }
      await context.close()
    }
  }
}

const serverOutput = []
const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
})
server.stdout.on('data', (chunk) => serverOutput.push(chunk.toString()))
server.stderr.on('data', (chunk) => serverOutput.push(chunk.toString()))

let browser
try {
  await waitForServer(server, serverOutput)
  await assertHttpPolicy()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  if (accessibilityScans && !replayOnly && !preferencesOnly) await assertAccessibleRoutes(browser)
  if (!replayOnly) {
    await assertBrowserPreferences(browser, { baseUrl, createContext: analyticsContext })
  }
  if (!replayOnly && !preferencesOnly) {
    await assertKeyboardNavigation(browser)
    console.log('Keyboard navigation passed (desktop/mobile, en/es/ja).')
  }
  if (!preferencesOnly) {
    await assertRecordingReplay(browser)
    console.log('Recording and replay passed.')
  }
  if (!accessibilityScans && !replayOnly && !preferencesOnly) {
    await assertBrowserPolicy(browser)
    console.log('Browser policy passed.')
    await assertStableSidebarGeometry(browser)
    await assertStableContributionSummaryGeometry(browser)
    await assertInlineStylesheetBlocked(browser)
    console.log('Layout and stylesheet policy passed.')
    await assertCollectionNavigation(browser)
    console.log('Collection navigation passed.')
    await assertMorphCauses(browser)
    console.log('Morph causes passed.')
  }
  console.log('Security regression checks passed.')
} finally {
  await browser?.close()
  stopProcess(server)
  if (server.exitCode === null) {
    await Promise.race([once(server, 'exit'), new Promise((resolve) => setTimeout(resolve, 2_000))])
  }
}
