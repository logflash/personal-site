import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { THEME_STORAGE_KEY } from '../../src/lib/theme.ts'
import { analyticsContext, baseUrl } from './browser.mjs'

// axe tags are incremental across versions. Include A and AA for each.
const wcagAA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']
// axe leaves these A/AA checks off even when their level tags are selected.
const additionalRules = {
  'css-orientation-lock': { enabled: true },
  'label-content-name-mismatch': { enabled: true },
  'p-as-heading': { enabled: true },
  'table-fake-caption': { enabled: true },
  'td-has-header': { enabled: true },
}

export async function assertAccessible(page, label, { sandboxedReplay = false } = {}) {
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
  const builder = new AxeBuilder({ page }).options({
    rules: additionalRules,
    ...(sandboxedReplay && { iframes: false }),
  })
  if (sandboxedReplay) {
    // The captured document deliberately disables scripts. Scan the dialog,
    // controls and iframe element, but don't execute axe inside the recording.
    // Live versions of the captured routes are scanned separately above.
    builder.setLegacyMode(true)
  }
  let timeout
  const results = await Promise.race([
    // options() replaces the builder configuration, so apply tags last.
    builder.withTags(wcagAA).analyze(),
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

export async function assertAccessibleRoutes(browser) {
  const files = await readdir(new URL('../../src/routes/', import.meta.url))
  const projects = files.flatMap((file) => {
    const match = /^\$locale_\.projects\.([\w-]+)\.tsx$/.exec(file)
    return match && match[1] !== 'index' ? ['/projects/' + match[1]] : []
  })
  const routes = [
    '',
    '/resume',
    '/publications',
    '/projects',
    '/missing-page',
    '/resume/general-translation',
    ...projects,
  ]
  // Keep each locale's storage and theme independent.
  await Promise.all(
    ['en', 'es', 'ja'].map(async (locale) => {
      for (const mobile of [false, true]) {
        const context = await analyticsContext(browser, {
          viewport: mobile ? { width: 412, height: 915 } : { width: 1440, height: 1000 },
          isMobile: mobile,
          hasTouch: mobile,
          colorScheme: 'light',
        })
        // Start every route in light mode. Clicking a theme left over from
        // the previous route before hydration can lose the first input.
        await context.addInitScript((key) => localStorage.removeItem(key), THEME_STORAGE_KEY)
        try {
          for (const route of routes) {
            const page = await context.newPage()
            const response = await page.goto(`${baseUrl}/${locale}${route}`, {
              waitUntil: 'load',
              timeout: 60000,
            })
            assert.equal(response.status(), route === '/missing-page' ? 404 : 200, route)
            await page.locator('main').first().waitFor()
            if (route === '/resume/general-translation')
              await page.locator('.gt-chart svg').first().waitFor({ state: 'attached' })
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
            await page.close()
            console.log(
              `Accessibility scan passed: ${mobile ? 'mobile' : 'desktop'} /${locale}${route}.`,
            )
          }
        } finally {
          await context.close()
        }
      }
    }),
  )
}

async function assertCalendarScale(page, mobile) {
  const scale = page.locator('.cg-legend').getByRole('slider')
  await page.locator('.cg-summary').focus()
  await page.keyboard.press('Tab')
  await page.waitForFunction(() => {
    const el = document.activeElement
    if (!el.matches('.cg-scale:focus-visible')) return false
    const { left, top, width, height } = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(left + width / 2, top + height / 2))
  })
  assert.ok(await scale.getAttribute('aria-label'))
  const reset = await scale.getAttribute('aria-valuetext')
  assert.ok(reset)
  const box = await scale.boundingBox()
  assert.ok(box.width >= 24 && box.height >= 24)
  for (const [i, count] of [1, 2, 4, 8, 16, 32].entries()) {
    await page.keyboard.press('ArrowRight')
    assert.equal(await scale.getAttribute('aria-valuenow'), String(i + 1))
    assert.ok((await scale.getAttribute('aria-valuetext')).startsWith(count + '+'))
    assert.equal(await scale.locator('[data-active]').getAttribute('data-minimum'), String(count))
  }
  await page.keyboard.press('Home')
  assert.equal(await scale.getAttribute('aria-valuetext'), reset)
  if (mobile) {
    // At narrow widths Chromium can redirect a tap to the link above the scale.
    await scale.scrollIntoViewIfNeeded()
    const track = await scale.boundingBox()
    const swatch = await scale.locator('[data-minimum="4"]').boundingBox()
    for (const y of [track.y + 1, track.y + track.height - 1]) {
      await page.touchscreen.tap(swatch.x + swatch.width / 2, y)
      assert.equal(await scale.getAttribute('aria-valuenow'), '3')
      await scale.press('Escape')
    }
  }
}

export async function assertKeyboardNavigation(browser) {
  for (const locale of ['en', 'es', 'ja']) {
    for (const mobile of [false, true]) {
      const context = await analyticsContext(browser, {
        viewport: mobile ? { width: 412, height: 915 } : { width: 1440, height: 1000 },
        isMobile: mobile,
        hasTouch: mobile,
      })
      const page = await context.newPage()
      await page.goto(`${baseUrl}/${locale}`)
      await page.locator('.cg-grid .cg-cell[tabindex="0"]').waitFor()
      await page.keyboard.press('Tab')
      assert.equal(
        await page.locator('.skip-link').evaluate((el) => el === document.activeElement),
        true,
      )
      await page.keyboard.press('Enter')
      assert.equal(await page.locator('main').evaluate((el) => el === document.activeElement), true)
      assert.equal(await page.locator('.cg-grid .cg-cell[tabindex="0"]').count(), 1)
      await assertCalendarScale(page, mobile)
      await page.locator('.cg-grid .cg-cell[tabindex="0"]').focus()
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
      await page.waitForFunction(() =>
        document.activeElement?.matches('main h1[data-font-morph^="resume-title"]'),
      )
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
