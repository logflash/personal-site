import assert from 'node:assert/strict'
import { analyticsContext, baseUrl } from './browser.mjs'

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

export async function assertStableSidebarGeometry(browser) {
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

export async function assertStableContributionSummaryGeometry(browser) {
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
