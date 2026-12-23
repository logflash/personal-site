import assert from 'node:assert/strict'
import { analyticsContext, baseUrl } from './browser.mjs'

export async function assertStatsNavigation(browser) {
  const context = await analyticsContext(browser, { viewport: { width: 1365, height: 915 } })
  try {
    const page = await context.newPage()
    const responses = []
    page.on('response', (response) => {
      if (response.url().includes('/_serverFn/')) responses.push(response)
    })
    await page.goto(baseUrl + '/en', { waitUntil: 'networkidle' })
    const start = Date.now()
    const visit = async (seconds, path, expected) => {
      await page.clock.setFixedTime(new Date(start + seconds * 1000))
      // Do not hover first. Intent preloading would mask the navigation cache.
      await page
        .locator(`.side-nav a[href="${path}"]`)
        .first()
        .evaluate((link) => link.click())
      await page.waitForURL(baseUrl + path, { waitUntil: 'networkidle' })
      await page.waitForFunction(
        () => !document.documentElement.hasAttribute('data-font-morph-active'),
      )
      assert.equal(responses.length, expected, `GitHub requests at ${seconds}s on ${path}`)
    }
    await visit(1, '/en/projects', 1)
    await visit(30, '/en', 1)
    await visit(61, '/en#contact', 1)
    await visit(62, '/en/projects', 1)
    await visit(63, '/en', 2)
    await visit(303, '/en/projects', 3)
    for (const response of responses) assert.equal(response.status(), 200)

    const url = responses[0].url()
    for (const headers of [
      {},
      { origin: 'https://other.invalid' },
      { 'sec-fetch-site': 'cross-site' },
    ]) {
      const rejected = await fetch(url, { headers })
      assert.equal(rejected.status, 403, 'server functions require a same-origin request')
    }
  } finally {
    await context.close()
  }
}

export async function assertCollectionNavigation(browser) {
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
          assert.equal(await page.locator('.project').count(), 12)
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

export async function assertMorphCauses(browser) {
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
