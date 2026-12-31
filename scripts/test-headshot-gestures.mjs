import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright-core'

const base = process.env.EXPERIMENT_BASE_URL ?? 'http://localhost:4178'
for (const [name, engine, options] of [
  ['Edge', chromium, { channel: 'msedge' }],
  ['Chrome', chromium, { channel: 'chrome' }],
  ['Firefox', firefox, {}],
  ['WebKit', webkit, {}],
].filter(([name]) => !process.env.TEST_BROWSER || process.env.TEST_BROWSER === name)) {
  const browser = await engine.launch({ ...options, headless: true })
  try {
    for (const touch of [false, true]) {
      const context = await browser.newContext({
        viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
        hasTouch: touch,
      })
      // WebKit upgrades even localhost subresources to HTTPS. The local
      // production preview only speaks HTTP.
      if (engine === webkit && /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) {
        await context.route(base + '/**', async (route) => {
          if (!route.request().isNavigationRequest()) return route.continue()
          const response = await route.fetch({ maxRetries: 2 })
          await route.fulfill({ response, headers: previewHeaders(response) })
        })
      }
      // The image bytes and noindex headers are checked separately; this suite
      // exercises native popup handling without repeatedly downloading 19 MB.
      await context.route('**/headshot.png', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'text/plain',
          body: 'Headshot destination',
        }),
      )
      await context.route('**/repo', (route) =>
        route.fulfill({ contentType: 'text/plain', body: 'Repository destination' }),
      )
      const page = await context.newPage()
      await page.addInitScript(() => {
        window.shortcutFocusRequests = 0
        const open = window.open.bind(window)
        window.open = (...args) => {
          const tab = open(...args)
          if (tab) {
            const focus = tab.focus.bind(tab)
            tab.focus = () => {
              window.shortcutFocusRequests++
              focus()
            }
          }
          return tab
        }
      })
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      const recorderRequests = []
      page.on('request', (request) => {
        if (/\/RecordingRuntime[.-]/.test(request.url())) recorderRequests.push(request.url())
      })
      const avatar = () => page.locator('.avatar-hold:visible')
      const open = async (action, path = '/headshot.png') => {
        const focusRequests = await page.evaluate(() => window.shortcutFocusRequests)
        const popupPromise = context.waitForEvent('page')
        await action()
        const popup = await popupPromise
        await popup.waitForURL(base + path)
        await popup.waitForLoadState('domcontentloaded')
        assert.equal(await popup.evaluate(() => window.opener), null)
        assert.equal(
          await page.evaluate(() => window.shortcutFocusRequests),
          focusRequests + 1,
          'each shortcut must request foreground focus',
        )
        await popup.close()
        assert.equal(context.pages().length, 1)
      }
      const copyright = page.locator('.copyright:visible')
      const press = () => (touch ? copyright.tap() : copyright.click())
      for (const locale of ['en', 'es', 'ja']) {
        await page.goto(`${base}/${locale}`, { waitUntil: 'networkidle' })
        if (touch) {
          await avatar().tap()
          await avatar().tap()
          assert.equal(context.pages().length, 1, 'one or two taps must not open the headshot')
          await open(() => avatar().tap())
          await avatar().tap()
          await page.waitForTimeout(500)
          await avatar().tap()
          await avatar().tap()
          assert.equal(context.pages().length, 1, 'a pause resets the tap sequence')
          await page.waitForTimeout(500)
        } else {
          await avatar().click()
          await avatar().click()
          assert.equal(context.pages().length, 1, 'one or two clicks must not open the headshot')
          await open(() => avatar().click())
          await avatar().click()
          await page.waitForTimeout(500)
          await avatar().click()
          await avatar().click()
          assert.equal(context.pages().length, 1, 'a pause resets the click sequence')
          for (const modifier of ['Control', 'Meta']) {
            await open(() => avatar().click({ modifiers: [modifier] }))
          }
        }
        await press()
        await press()
        assert.equal(context.pages().length, 1, 'two copyright presses do nothing')
        await page.waitForTimeout(500)
        await press()
        await press()
        assert.equal(context.pages().length, 1, 'a pause resets copyright presses')
        await open(press, '/repo')
        assert.equal(page.url(), `${base}/${locale}`, 'original tab stays on the site')
      }
      assert.deepEqual(recorderRequests, [], 'photo gestures must not load the recorder')
      if (!touch) {
        await page.setViewportSize({ width: 390, height: 844 })
        await open(() => avatar().click({ clickCount: 3 }))
        await open(() => avatar().click({ modifiers: ['Control'], delay: 1100 }))
        assert.deepEqual(recorderRequests, [], 'holding Ctrl+click must not prepare recording')
      }

      // A real held gesture still starts gt-rrweb. Synthetic pointer events
      // let the same hold test run in all browser engines.
      if (!touch) await page.setViewportSize({ width: 1440, height: 740 })
      const section = touch ? 'experience' : 'skills'
      await page.goto(`${base}/en/resume#${section}`, { waitUntil: 'networkidle' })
      const originalY = await page.evaluate(() => scrollY)
      assert.ok(originalY > 0)
      const pointer = {
        pointerId: 1,
        pointerType: touch ? 'touch' : 'mouse',
        isPrimary: true,
        button: 0,
        buttons: 1,
      }
      // A short press warms the download. A full second press must still
      // work while that same request is blocked on a slow connection.
      const runtime = /\/RecordingRuntime[.-]/
      const pending = page.waitForRequest(runtime)
      const gate = Promise.withResolvers()
      await page.route(
        runtime,
        async (route) => {
          await gate.promise
          await route.continue()
        },
        { times: 1 },
      )
      await avatar().dispatchEvent('pointerdown', pointer)
      await pending
      await avatar().dispatchEvent('pointerup', { ...pointer, buttons: 0 })
      await avatar().dispatchEvent('pointerdown', pointer)
      await page.waitForTimeout(1150)
      await avatar().dispatchEvent('pointerup', { ...pointer, buttons: 0 })
      gate.resolve()
      await page
        .getByRole('button', { name: 'Stop recording', exact: true })
        .waitFor({ state: 'visible', timeout: 30_000 })
      assert.equal(context.pages().length, 1, 'holding must not open the photo')
      const framedY = await page.locator('.content').evaluate((column, y) => {
        return [column.scrollTop, Math.min(y, column.scrollHeight - column.clientHeight)]
      }, originalY)
      assert.ok(Math.abs(framedY[0] - framedY[1]) < 2)
      // Simulate the old player asset disappearing after capture started.
      await page.route(/\/ReplayOverlay[.-]/, (route) => route.fulfill({ status: 404 }))
      // Avoid Playwright scrolling the mobile footer into view.
      for (let i = 0; i < 3; i++) {
        await copyright.dispatchEvent('pointerdown', pointer)
        await copyright.dispatchEvent('pointerup', { ...pointer, buttons: 0 })
      }
      assert.equal(context.pages().length, 1, 'recording suppresses the repository shortcut')
      await page.getByRole('button', { name: 'Stop recording', exact: true }).click()
      await page.locator('.replay-overlay #player iframe').waitFor()
      for (let i = 0; i < 3; i++) {
        await copyright.dispatchEvent('pointerdown', pointer)
        await copyright.dispatchEvent('pointerup', { ...pointer, buttons: 0 })
      }
      assert.equal(context.pages().length, 1, 'replay suppresses the repository shortcut')
      await page.locator('.replay-close').click()
      assert.equal(page.url(), base + '/en/resume#' + section)
      assert.ok(Math.abs((await page.evaluate(() => scrollY)) - originalY) < 2)
      assert.deepEqual(errors, [])
      if (touch && recorderRequests.some((url) => url.includes('/assets/'))) {
        await checkStaleRecorder(context, pointer)
        if (name === 'Chrome') {
          await checkStaleRecorder(context, pointer, 'persistent')
          await checkStaleRecorder(context, pointer, 'current')
        }
      }
      console.log(
        name,
        touch ? 'touch' : 'desktop + compact desktop',
        'photo and repository shortcuts and recording hold passed',
      )
      await context.close()
    }
  } finally {
    await browser.close()
  }
}

function previewHeaders(response) {
  const headers = response.headers()
  const csp = 'content-security-policy'
  if (headers[csp] && /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base)) {
    headers[csp] = headers[csp].replace('upgrade-insecure-requests', '')
  }
  return headers
}

async function checkStaleRecorder(context, pointer, mode = 'upgrade') {
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  const url = base + '/en/projects?topic=tooling'
  let documents = 0
  let checks = 0
  const requests = []
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents++
    if (/\/RecordingRuntime[.-]/.test(request.url())) requests.push(request.url())
  })
  // Serve a prior build on the first visit. The page itself stays current
  // on reload and supplies the real, differently named recorder chunk.
  await page.route(url, async (route) => {
    if (documents > 1 && mode !== 'persistent') return route.fallback()
    const response = await route.fetch({ maxRetries: 2 })
    const body = (await response.text()).replaceAll('/assets/', '/assets/prior/')
    await route.fulfill({ response, body, headers: previewHeaders(response) })
  })
  await page.route(base + '/assets/prior/**', async (route) => {
    const request = route.request()
    if (request.method() === 'HEAD') {
      checks++
      if (mode !== 'current') return route.continue()
    }
    if (request.url().includes('/RecordingRuntime-')) return route.continue()
    const upstream = request.url().replace('/assets/prior/', '/assets/')
    const response = await route.fetch({ url: upstream, maxRetries: 2 })
    if (!upstream.includes('/index-') || request.method() === 'HEAD')
      return route.fulfill({ response })
    const body = (await response.text()).replaceAll(
      /RecordingRuntime-[\w-]+\.js/g,
      'RecordingRuntime-obsolete.js',
    )
    await route.fulfill({ response, body })
  })
  await page.goto(url, { waitUntil: 'networkidle' })
  const avatar = page.locator('.avatar-hold:visible')
  const failure = page.waitForResponse(/\/RecordingRuntime-obsolete\.js$/)
  await avatar.dispatchEvent('pointerdown', pointer)
  await page.waitForTimeout(300)
  await avatar.dispatchEvent('pointerup', { ...pointer, buttons: 0 })
  assert.equal((await failure).status(), 404)
  assert.equal(checks, 0)
  assert.equal(documents, 1)
  const failed =
    mode === 'upgrade'
      ? null
      : page.waitForEvent('console', (message) =>
          message.text().includes('Unable to load the recording runtime'),
        )
  await avatar.dispatchEvent('pointerdown', pointer)
  if (failed) await failed
  else await page.getByRole('button', { name: 'Stop recording', exact: true }).waitFor()
  assert.equal(documents, mode === 'current' ? 1 : 2)
  assert.equal(checks, 1)
  assert.equal(page.url(), url)
  if (mode === 'upgrade') assert.notEqual(requests[0], requests.at(-1))
  assert.equal(await page.evaluate(() => history.state.recorderRetry), undefined)
  await page.close()
}
