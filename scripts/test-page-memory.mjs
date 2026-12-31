import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { switchLocaleInPlace } from './regression/locale.mjs'

const base = process.env.EXPERIMENT_BASE_URL ?? 'http://localhost:5173'
const browser = await chromium.launch({
  channel: process.env.TEST_BROWSER ?? 'chrome',
  headless: true,
})
const errors = []
async function settled(page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-font-morph-active'))
  await page.waitForTimeout(100)
  await page.waitForFunction(() => !document.body.hasAttribute('data-section-scrolling'))
}
async function navigate(page, path) {
  // Exercise the site's actual links without Playwright scrolling a mobile
  // navigation control into view and changing the position being tested.
  await page
    .locator(`a[href="${path}"]:visible`)
    .first()
    .evaluate((link) => link.click())
  await page.waitForURL(`${base}${path}`)
  await settled(page)
}
async function readAt(page, selector) {
  await page.locator(selector).evaluate((element) => {
    scrollTo({ top: scrollY + element.getBoundingClientRect().top - 80, behavior: 'instant' })
  })
  await page.waitForTimeout(120)
  return page.locator(selector).evaluate((element) => element.getBoundingClientRect().top)
}

async function checkProjectReturns(width) {
  const page = await browser.newPage({ viewport: { width, height: 540 }, hasTouch: width === 390 })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && /hydrat/i.test(message.text())) errors.push(message.text())
  })
  const action = page.locator(
    width === 390 ? '.transition-page-heading-action-control' : '.side-nav .resume-home-nav-link',
  )
  const position = () => page.evaluate(() => scrollY)
  const visit = async (path) => {
    await page.waitForURL(base + path)
    await settled(page)
  }
  await page.goto(base + '/en/resume')
  await settled(page)
  await action.press('Enter')
  await visit('/en')
  await page.locator('main:focus').waitFor()
  await page.keyboard.press('Tab')
  await page.waitForTimeout(350)
  assert.equal(await position(), 0, 'Keyboard return to Home must not skip to Contact')
  for (const hash of ['#projects', '#main-content']) {
    const path = '/en/projects' + hash
    await page.goto(base + path)
    await settled(page)
    await page.evaluate(() => scrollTo({ top: 65, behavior: 'instant' }))
    const animated = await page.evaluateHandle(() => {
      let started = false
      const observer = new MutationObserver(() => {
        started = true
      })
      observer.observe(document.body, { attributeFilter: ['data-section-scrolling'] })
      return () => {
        observer.disconnect()
        return started
      }
    })
    await page.locator('button[data-project-topic="tooling"]').click()
    await visit('/en/projects?topic=tooling')
    assert.equal(await animated.evaluate((read) => read()), false, 'Filtering skips hash animation')
    await animated.dispose()
    assert.equal(await position(), 0)
    await page.goBack()
    await visit(path)
    assert.ok(Math.abs((await position()) - 65) < 2, 'Back restores the fragment and position')
    await page.goForward()
    await visit('/en/projects?topic=tooling')
    assert.equal(await position(), 0)
  }
  const filtered = '/en/projects?topic=tooling'
  await page.locator('.skip-link').evaluate((link) => link.click())
  await visit(filtered + '#main-content')
  await page.goBack()
  await visit(filtered)
  await page.goForward()
  await visit(filtered + '#main-content')
  assert.equal(
    await page.locator('button[data-project-topic="tooling"]').getAttribute('aria-pressed'),
    'true',
  )
  await page.goto(base + '/en/projects')
  await settled(page)
  // Returning from a detail seeds the list position once. A new filter
  // starts at the top even when the old position is beyond the shorter list.
  await page.evaluate(() => scrollTo({ top: 1200, behavior: 'instant' }))
  const originalY = await position()
  await navigate(page, '/en/projects/solar')
  await action.evaluate((link) => link.click())
  await visit('/en/projects')
  assert.ok(Math.abs((await position()) - originalY) < 2, 'Return restores the unfiltered list')
  await page.evaluate(() => scrollTo({ top: 65, behavior: 'instant' }))
  const listLength = await page.evaluate(() => history.length)
  await page.locator('button[data-project-topic="tooling"]').click()
  let locale = 'en'
  const list = () => '/' + locale + '/projects?topic=tooling'
  await visit(list())
  assert.equal(await position(), 0, 'Filtering must not reapply the original return position')
  assert.equal(await page.evaluate(() => history.length), listLength + 1)
  await page.evaluate(() => scrollTo({ top: 80, behavior: 'instant' }))
  await page.goBack()
  await visit('/en/projects')
  assert.ok(Math.abs((await position()) - 65) < 2, 'Back restores the unfiltered list position')
  await page.goForward()
  await visit(list())
  assert.ok(Math.abs((await position()) - 80) < 2, 'Forward restores the filtered list position')
  await navigate(page, '/en/projects/mojilint')
  await page.goBack()
  await visit(list())
  await page.locator('button[data-project-topic="systems"]').click()
  await visit('/en/projects?topic=systems')
  assert.equal(await position(), 0)
  assert.equal(
    await page.evaluate(() => window.navigation.canGoForward),
    false,
    'Changing filters after Back discards the previous detail page',
  )
  await page.goBack()
  await visit(list())
  assert.ok(Math.abs((await position()) - 80) < 2, 'Back restores Tooling after a filter change')
  for (const [index, slug] of [
    'mojilint',
    'glyphflux',
    'gt-rrweb',
    'slideshows',
    'navmemo',
  ].entries()) {
    const detail = () => '/' + locale + '/projects/' + slug
    const y = 45 + index * 28
    await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y)
    // history.length also counts Forward entries that the new navigation replaces.
    const entryIndex = await page.evaluate(() => history.state.__TSR_index)
    await navigate(page, detail())
    if (index === 1) {
      await page.reload()
      await settled(page)
    }
    if (index === 2) {
      await page.locator('#features .hash').evaluate((link) => link.click())
      await visit(detail() + '#features')
    }
    const previous = new URL(page.url())
    const detailY = await position()
    assert.equal(await action.getAttribute('href'), list())
    await action.evaluate((link) => link.click())
    await visit(list())
    assert.equal(
      await page.evaluate(() => history.state.__TSR_index),
      entryIndex + (index === 2 ? 3 : 2),
    )
    assert.ok(Math.abs((await position()) - y) < 2, slug + ' returns to its list position')
    await page.evaluate(() => scrollTo({ top: 19, behavior: 'instant' }))
    await page.goBack()
    await visit(previous.pathname + previous.hash)
    assert.ok(Math.abs((await position()) - detailY) < 2)
    await page.goForward()
    await visit(list())
    assert.ok(Math.abs((await position()) - 19) < 2, 'Forward uses the new list entry')
  }
  const firstCard = page.locator('a.project[href$="/mojilint"]')
  const offset = await readAt(page, 'a.project[href$="/mojilint"]')
  await navigate(page, '/en/projects/mojilint')
  locale = 'ja'
  await switchLocaleInPlace(page, locale)
  await settled(page)
  await action.evaluate((link) => link.click())
  await visit(list())
  assert.ok(Math.abs((await firstCard.boundingBox()).y - offset) < 2, 'translated card offset')
  await page.goto(base + '/ja/projects/glyphflux')
  await settled(page)
  await action.evaluate((link) => link.click())
  await visit('/ja/projects')
  assert.equal(await position(), 0)

  // The timetable is a second scroll container within the same history entry.
  await navigate(page, '/ja/projects/navmemo')
  const trains = page.locator('.train-list')
  const express = trains.locator('[data-departure="20"]')
  await express.locator('summary').click()
  await trains.evaluate((el) => (el.scrollTop += 7))
  const trainOffset = () =>
    trains.evaluate(
      (el) =>
        el.querySelector('[data-departure="20"]').getBoundingClientRect().top -
        el.getBoundingClientRect().top,
    )
  const original = await trainOffset()
  async function checkTrain() {
    const offset = await trainOffset()
    assert.ok(
      Math.abs(offset - original) <= 1,
      `train moved from ${original} to ${offset} at ${width}px`,
    )
    assert.equal(await express.locator('details').evaluate((el) => el.open), true)
  }
  await switchLocaleInPlace(page, 'es')
  await settled(page)
  await checkTrain()
  const leaveAndReturn = async () => {
    await action.evaluate((link) => link.click())
    await visit('/es/projects')
    await page.goBack()
    await visit('/es/projects/navmemo')
  }
  await leaveAndReturn()
  await checkTrain()
  await express.locator('button').evaluate((button) => button.click())
  await page.locator('.train-route').waitFor()
  await leaveAndReturn()
  await page.locator('.train-heading button').click()
  await checkTrain()
  assert.equal(await trains.locator('[data-departure="15"]').count(), 1)
  await page.goForward()
  await visit('/es/projects')
  await page.goBack()
  await visit('/es/projects/navmemo')
  await checkTrain()
  assert.equal(await trains.locator('[data-departure="15"]').count(), 1)
  await page.close()
  console.log('Passed independent project return entries, reload, hashes and locale at', width)
}

try {
  if (!process.argv.includes('--hash-only')) {
    for (const width of [1440, 390]) await checkProjectReturns(width)
  }
  for (const width of process.argv.includes('--edges-only') ? [] : [1440, 390]) {
    for (const locale of ['en', 'es', 'ja']) {
      const context = await browser.newContext({ viewport: { width, height: 850 } })
      const page = await context.newPage()
      page.setDefaultTimeout(15000)
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(`${base}/${locale}`)
      await settled(page)
      await navigate(page, `/${locale}/resume`)
      await page.locator('#education .resume-entry').nth(1).locator('summary').click()
      await page.locator('#education .resume-entry').nth(2).locator('summary').click()
      const readEducation = '[data-reading-anchor^="resume:Princeton University:Sep 2021"]'
      await readAt(page, readEducation)
      const snapshot = () =>
        page.evaluate(() => ({
          key: history.state?.__TSR_key,
          y: scrollY,
          boxes: [...document.querySelectorAll('.resume-entry')].map((el) => el.open),
          skills: [...document.querySelectorAll('.resume-skill-card-toggle')].map((el) =>
            el.getAttribute('aria-expanded'),
          ),
        }))
      const education = await snapshot()
      // Desktop uses a real sidebar click; mobile uses the same href without
      // first scrolling its non-sticky navigation into view.
      const link = page.locator('nav a[href$="#experience"]:visible').first()
      if (width === 1440) await link.click()
      else await link.evaluate((el) => el.click())
      await page.waitForURL(`${base}/${locale}/resume#experience`)
      await settled(page)
      const experienceKey = (await snapshot()).key
      assert.equal(await page.locator('html').getAttribute('data-active-section'), 'experience')
      if (width === 1440) {
        assert.equal(
          await page.locator('.side-nav a[aria-current="page"]').count(),
          1,
          'only the selected section is current',
        )
      }
      assert.ok(
        experienceKey && experienceKey !== education.key,
        'hash navigation has its own persistent history key',
      )
      await page.locator('#experience .resume-entry').nth(0).locator('summary').click()
      await page.locator('#experience .resume-entry').nth(1).locator('summary').click()
      await page
        .locator('#experience .resume-entry')
        .nth(1)
        .evaluate((el) => {
          scrollTo({ top: scrollY + el.getBoundingClientRect().top - 120, behavior: 'instant' })
        })
      await page.waitForTimeout(150)
      const experience = await snapshot()
      // Repeated visits must not overwrite either entry's independent state.
      for (let cycle = 0; cycle < 2; cycle++) {
        await page.goBack()
        await settled(page)
        const back = await snapshot()
        assert.equal(await page.locator('html').getAttribute('data-active-section'), 'resume')
        assert.equal(back.key, education.key)
        assert.deepEqual(
          back.boxes,
          education.boxes,
          'hash Back restores education disclosure state',
        )
        assert.ok(
          Math.abs(back.y - education.y) < 4,
          `hash Back restores reading position: ${back.y} vs ${education.y}`,
        )
        await page.goForward()
        await settled(page)
        const forward = await snapshot()
        assert.equal(await page.locator('html').getAttribute('data-active-section'), 'experience')
        assert.equal(forward.key, experience.key)
        assert.deepEqual(
          forward.boxes,
          experience.boxes,
          'hash Forward restores experience disclosure state',
        )
        assert.ok(
          Math.abs(forward.y - experience.y) < 4,
          `hash Forward restores reading position: ${forward.y} vs ${experience.y}`,
        )
      }
      // Heading anchors use the same history-aware navigation as the sidebar.
      await page.locator('#skills .h-link').evaluate((el) => el.click())
      await page.waitForURL(`${base}/${locale}/resume#skills`)
      await settled(page)
      await page.locator('.resume-skill-card-toggle').first().click()
      await settled(page)
      const skills = await snapshot()
      assert.ok(skills.key && skills.key !== experience.key)
      await page.goBack()
      await settled(page)
      assert.deepEqual((await snapshot()).skills, experience.skills)
      await page.goForward()
      await settled(page)
      assert.deepEqual((await snapshot()).skills, skills.skills)
      assert.ok(
        Math.abs((await snapshot()).y - skills.y) < 4,
        'heading anchor restores skill position',
      )
      console.log(
        `Passed ${locale} ${width}px: independent hash history, disclosures, positions, heading anchors, skill cards`,
      )
      await context.close()
    }
  }
  for (const width of process.argv.includes('--edges-only') || process.argv.includes('--hash-only')
    ? []
    : [1440, 390]) {
    for (const locale of ['en', 'es', 'ja']) {
      const context = await browser.newContext({ viewport: { width, height: 850 } })
      const page = await context.newPage()
      page.setDefaultTimeout(15000)
      console.log(`Testing ${locale} ${width}px`)
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(`${base}/${locale}/resume`)
      await settled(page)
      console.log('Loaded resume')
      const entries = page.locator('.resume-entry')
      await entries.nth(1).locator('summary').click()
      await entries.nth(2).locator('summary').click()
      await page.locator('.resume-skill-card-toggle').first().click()
      await settled(page)
      const selector = '[data-reading-anchor^="resume:Princeton University:Sep 2021"]'
      const before = await readAt(page, selector)
      await navigate(page, `/${locale}`)
      await page.goBack()
      await settled(page)
      assert.equal(
        await entries.nth(1).evaluate((el) => el.open),
        true,
        'Back restores disclosures',
      )
      assert.equal(await entries.nth(2).evaluate((el) => el.open), true)
      assert.equal(
        await page.locator('.resume-skill-card-toggle').first().getAttribute('aria-expanded'),
        'true',
      )
      assert.ok(
        Math.abs(
          (await page.locator(selector).evaluate((el) => el.getBoundingClientRect().top)) - before,
        ) < 4,
        'Back restores reading position',
      )
      await page.goForward()
      await settled(page)
      await navigate(page, `/${locale}/projects`)
      await page.locator('.project-filters button').nth(2).click()
      await navigate(page, `/${locale}`)
      await page.goBack()
      await page.waitForURL(`${base}/${locale}/projects?topic=systems`)
      await settled(page)
      assert.equal(
        await page.locator('.project-filters button').nth(2).getAttribute('aria-pressed'),
        'true',
        'Back restores filter',
      )
      await navigate(page, `/${locale}`)
      await navigate(page, `/${locale}/resume`)
      assert.equal(
        await entries.nth(1).evaluate((el) => el.open),
        false,
        'ordinary navigation starts fresh',
      )
      assert.equal(await page.evaluate(() => scrollY), 0)
      await entries.nth(2).locator('summary').click()
      await readAt(page, selector)
      const nextLocale = { en: 'es', es: 'ja', ja: 'en' }[locale]
      await switchLocaleInPlace(page, nextLocale)
      await page.waitForURL(`${base}/${nextLocale}/resume`)
      await settled(page)
      assert.equal(
        await entries.nth(2).evaluate((el) => el.open),
        true,
        'language preserves disclosure',
      )
      assert.ok(
        Math.abs(
          (await page.locator(selector).evaluate((el) => el.getBoundingClientRect().top)) - 80,
        ) < 4,
        'language preserves semantic reading position',
      )
      await page.reload()
      await settled(page)
      assert.equal(await entries.nth(2).evaluate((el) => el.open), false, 'refresh starts fresh')
      assert.equal(await page.evaluate(() => scrollY), 0)
      await page.goto(`${base}/${locale}/publications#sweetdeep`)
      await settled(page)
      assert.equal(
        await page.locator('#sweetdeep').evaluate((el) => el.open),
        true,
        'explicit deep link expands paper',
      )
      await page.locator('#sweetdeep summary').click()
      await navigate(page, '/' + locale)
      await page.goBack()
      await settled(page)
      assert.equal(
        await page.locator('#sweetdeep').evaluate((el) => el.open),
        false,
        'Back respects an explicitly collapsed deep link',
      )
      console.log(
        `Passed ${locale} ${width}px: history, filters, disclosures, skills, language position, fresh navigation, refresh, deep link`,
      )
      await context.close()
    }
  }
  if (!process.argv.includes('--hash-only')) {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({
        viewport: { width, height: 850 },
        hasTouch: width === 390,
      })
      page.setDefaultTimeout(10000)
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(base + '/en')
      await settled(page)
      if (width === 390) {
        // Switch during the first morph. The old English outlines must
        // never be reversed into the Japanese destination.
        await page.evaluate(() => {
          window.started = false
          addEventListener('font-morph:record', () => (window.started = true), { once: true })
        })
        await page.locator('.quick-links [data-font-morph="resume-title"]').click()
        await page.waitForFunction(() => window.started)
      } else await navigate(page, '/en/resume')
      await page.evaluate(() => {
        const entries = document.querySelectorAll('#education details')
        entries[0].open = true
        entries[1].open = true
        entries[1].open = false
        document.querySelector('.resume-skill-card-toggle').click()
        scrollTo({ top: 16, behavior: 'instant' })
        window.turns = []
        addEventListener('font-morph:record', ({ detail }) => {
          window.turns.push([detail.source.text, detail.target.text])
        })
      })
      const picker = page.locator('.locale-switcher:visible')
      if (await picker.locator('select').isVisible())
        await picker.locator('select').selectOption('ja')
      else {
        await picker.locator('.locale-switcher-trigger').click()
        await picker.locator('[data-locale="ja"]').click()
      }
      await page.waitForSelector('html[lang="ja"] .transition-page-title')
      assert.equal(await page.locator('.font-morph-layer').count(), 0)
      const read = () =>
        page.evaluate(() => ({
          y: scrollY,
          boxes: [...document.querySelectorAll('#education details')].map((entry) => entry.open),
          skill: document.querySelector('.resume-skill-card-toggle').getAttribute('aria-expanded'),
        }))
      const expected = await read()
      assert.deepEqual(expected.boxes.slice(0, 2), [true, false])
      for (let i = 0; i < 8; i++) {
        if (i % 2) await page.goForward()
        else await page.goBack()
        await page.waitForFunction((count) => window.turns.length === count, i + 1)
        assert.equal(page.url(), base + (i % 2 ? '/ja/resume' : '/ja'))
        if (!i) await page.waitForTimeout(350)
        if (i % 2) {
          await page.waitForFunction(() => document.querySelector('#education details'))
          await page.evaluate(
            () =>
              new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          )
          assert.deepEqual(await read(), expected)
        }
      }
      await settled(page)
      assert.deepEqual(await page.evaluate(() => window.turns), Array(8).fill(['履歴書', '履歴書']))
      await page.close()
      console.log('Passed translated Back/Forward morphs and restored disclosures at', width)
    }
    const context = await browser.newContext({
      viewport: { width: 390, height: 850 },
      hasTouch: true,
    })
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(`${base}/en`)
    await settled(page)
    const graph = page.locator('.cg-scroller')
    assert.equal(await graph.count(), 1, 'contribution graph is available')
    await graph.evaluate((element) => {
      element.scrollLeft = 150
    })
    const graphX = await graph.evaluate((element) => element.scrollLeft)
    await navigate(page, '/en/projects')
    await page.locator('.project-filters button').nth(3).click()
    await page.locator('.locale-switcher-native:visible').selectOption('ja')
    await page.waitForURL(`${base}/ja/projects?topic=tooling`)
    await settled(page)
    assert.equal(
      await page.locator('.project-filters button').nth(3).getAttribute('aria-pressed'),
      'true',
      'language preserves filter',
    )
    await page.goBack()
    await settled(page)
    assert.equal(page.url(), base + '/ja/projects')
    await page.goBack()
    await settled(page)
    assert.equal(page.url(), `${base}/ja`)
    assert.ok(
      Math.abs((await graph.evaluate((element) => element.scrollLeft)) - graphX) < 2,
      'Back restores graph horizontal scroll',
    )
    await page.goForward()
    await settled(page)
    assert.equal(page.url(), base + '/ja/projects')
    await page.goForward()
    await settled(page)
    assert.equal(page.url(), base + '/ja/projects?topic=tooling')
    assert.equal(
      await page.locator('.project-filters button').nth(3).getAttribute('aria-pressed'),
      'true',
      'Forward preserves the translated filter',
    )
    await context.close()
    console.log('Passed mobile graph scroll, translated filter, and translated history')

    const blocked = await browser.newContext()
    await blocked.addInitScript(() => {
      Object.defineProperty(window, 'sessionStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError')
        },
      })
    })
    const fallback = await blocked.newPage()
    fallback.setDefaultTimeout(15000)
    fallback.on('pageerror', (error) => errors.push(error.message))
    await fallback.goto(`${base}/en/projects`)
    await settled(fallback)
    await fallback.locator('.project-filters button').nth(1).click()
    await navigate(fallback, '/en')
    await fallback.goBack()
    await settled(fallback)
    assert.equal(
      await fallback.locator('.project-filters button').nth(1).getAttribute('aria-pressed'),
      'true',
      'in-memory fallback when storage is blocked',
    )
    await blocked.close()
    console.log('Passed navigation with sessionStorage blocked')
  }
  assert.deepEqual(errors, [], 'browser errors')
} finally {
  await browser.close()
}
