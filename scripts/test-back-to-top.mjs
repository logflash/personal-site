import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright-core'

const base = process.env.EXPERIMENT_BASE_URL ?? 'http://localhost:5173'
const engines = {
  chrome: () => chromium.launch({ channel: 'chrome', headless: true }),
  msedge: () => chromium.launch({ channel: 'msedge', headless: true }),
  firefox: () => firefox.launch({ headless: true }),
  webkit: () => webkit.launch({ headless: true }),
}

for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(engines)) {
  const browser = await engines[name]()
  try {
    const mobile = await browser.newPage({ viewport: { width: 390, height: 700 }, hasTouch: true })
    const headings = mobile.locator('.resume-page .h-row h3')
    const positions = () =>
      headings.evaluateAll((nodes) =>
        nodes.map((node) => {
          const rect = node.getBoundingClientRect()
          // Firefox rounds viewport-relative coordinates differently after scrolling.
          return [rect.left, rect.top + scrollY, rect.width, rect.height].map((n) => n.toFixed(2))
        }),
      )
    for (const locale of ['en', 'es', 'ja']) {
      await mobile.goto(`${base}/${locale}/resume`, { waitUntil: 'networkidle' })
      await mobile.evaluate(() => document.fonts.ready.then(() => undefined))
      const arrow = mobile.locator('.resume-page .back-to-top').first()
      await arrow.waitFor({ state: 'hidden' })
      const before = await positions()
      const initialLength = await mobile.evaluate(() => history.length)
      assert.ok(before.length)
      await mobile.evaluate(() => scrollTo({ top: 80, behavior: 'instant' }))
      await arrow.waitFor({ state: 'visible' })
      assert.deepEqual(await positions(), before, 'showing the arrow must not move headings')
      await arrow.tap()
      await mobile.waitForFunction(() => scrollY === 0)
      await arrow.waitFor({ state: 'hidden' })
      assert.deepEqual(await positions(), before, 'hiding the arrow must not move headings')
      assert.equal(await mobile.evaluate(() => history.length), initialLength)
      await mobile.locator('nav a[href$="#experience"]:visible').first().tap()
      await mobile.waitForFunction(
        () =>
          location.hash === '#experience' &&
          scrollY > 0 &&
          !document.body.hasAttribute('data-section-scrolling'),
      )
      const sectionKey = await mobile.evaluate(() => history.state.__TSR_key)
      await mobile.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
      await mobile.waitForFunction(() => !location.hash)
      assert.equal(await mobile.evaluate(() => history.length), initialLength + 2)
      const topKey = await mobile.evaluate(() => history.state.__TSR_key)
      for (let turn = 0; turn < 3; turn++) {
        await mobile.goBack()
        await mobile.waitForFunction(
          (key) => history.state.__TSR_key === key && location.hash === '#experience',
          sectionKey,
        )
        await mobile.goForward()
        await mobile.waitForFunction(
          (key) => history.state.__TSR_key === key && !location.hash,
          topKey,
        )
      }
      await mobile.goBack()
      await mobile.waitForFunction(
        () =>
          location.hash === '#experience' &&
          !document.body.hasAttribute('data-section-scrolling') &&
          scrollY > 0,
      )
      assert.equal(await mobile.evaluate(() => history.state.__TSR_key), sectionKey)
      const offset = await mobile
        .locator('#experience')
        .evaluate(
          (el) => el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop),
        )
      assert.ok(Math.abs(offset) < 2, 'manual scroll Back returns to the section margin')
      await mobile.goForward()
      await mobile.waitForFunction(() => !location.hash && scrollY === 0)
      assert.equal(await mobile.evaluate(() => history.state.__TSR_key), topKey)
      assert.equal(await mobile.evaluate(() => history.length), initialLength + 2)
    }
    await mobile.close()
    const page = await browser.newPage({ viewport: { width: 390, height: 500 }, hasTouch: false })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    for (const locale of ['en', 'es', 'ja']) {
      await page.goto(`${base}/${locale}#contact`, { waitUntil: 'networkidle' })
      await page.locator('#contact').scrollIntoViewIfNeeded()
      const previousY = await page.evaluate(() => scrollY)
      const historyLength = await page.evaluate(() => history.length)
      await page.locator('#contact .back-to-top').click()
      await page.waitForFunction(() => scrollY === 0 && location.hash === '')
      // Catch a delayed reading-position restoration undoing the click.
      await page.waitForTimeout(400)
      assert.equal(await page.evaluate(() => scrollY), 0)
      assert.equal(await page.evaluate(() => history.length), historyLength + 1)
      assert.equal(await page.locator('.back-to-top:visible').count(), 0)
      await page.goBack()
      await page.waitForFunction(
        (y) => location.hash === '#contact' && Math.abs(scrollY - y) < 2,
        previousY,
      )
      await page.goForward()
      await page.waitForFunction(() => !location.hash && scrollY === 0)

      await page.goto(`${base}/${locale}/missing-page`, { waitUntil: 'networkidle' })
      await page.locator('.not-found-specimen[data-ready]').waitFor()
      await page.evaluate(() => scrollTo({ top: 80, behavior: 'instant' }))
      await page.locator('.not-found-page .back-to-top').click()
      await page.waitForFunction(() => scrollY === 0)
    }

    await page.goto(`${base}/en`, { waitUntil: 'networkidle' })
    await page.locator('.avatar-hold:visible').hover()
    await page.mouse.down()
    await page.getByRole('button', { name: 'Stop recording', exact: true }).waitFor()
    await page.mouse.up()
    await page.waitForFunction(() => document.documentElement.classList.contains('gt-recording'))
    // Firefox can carry the old document position into the new scroll frame.
    // Establish a sampled top position so the following scroll is an event,
    // rather than merely part of the recorder's initial full snapshot.
    await page
      .locator('.content')
      .evaluate((element) => element.scrollTo({ top: 0, behavior: 'instant' }))
    await page.waitForTimeout(200)
    await page.locator('#contact').scrollIntoViewIfNeeded()
    await page.waitForFunction(() => document.querySelector('.content').scrollTop > 0)
    await page.locator('#contact .h-link').click()
    await page.waitForURL(`${base}/en#contact`)
    // Let rrweb's scroll sampling capture the nonzero position before returning.
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(() => scrollY), 0, 'only the capture column scrolls')
    await page.locator('#contact .back-to-top').click()
    await page.waitForFunction(() => document.querySelector('.content').scrollTop === 0)
    assert.equal(await page.evaluate(() => location.hash), '')
    await page.waitForFunction(() => !document.body.hasAttribute('data-page-scrolled'))
    await page.waitForTimeout(400)
    assert.equal(await page.locator('.content').evaluate((element) => element.scrollTop), 0)
    await page.getByRole('button', { name: 'Stop recording', exact: true }).click()
    await page.locator('.replay-overlay-box #stage iframe').waitFor({ timeout: 60000 })
    const downloaded = page.waitForEvent('download')
    await page.locator('#downloadJson').click()
    const bundle = JSON.parse(await readFile(await (await downloaded).path(), 'utf8'))
    const scrolls = bundle.events.filter((event) => event.type === 3 && event.data.source === 3)
    const moved = scrolls.find((event) => event.data.y > 0)
    assert.ok(moved, 'rrweb records the scroll down inside the capture frame')
    assert.equal(
      scrolls.filter((event) => event.data.id === moved.data.id).at(-1).data.y,
      0,
      'the same recorded scroller returns to the top',
    )
    await page.locator('#track').evaluate((track) => {
      const rect = track.getBoundingClientRect()
      for (const type of ['pointerdown', 'pointerup']) {
        track.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            clientX: rect.right + 1,
            clientY: rect.y + rect.height / 2,
          }),
        )
      }
    })
    await page.waitForFunction(() => {
      const doc = document.querySelector('#stage iframe')?.contentDocument
      return (
        doc?.querySelector('.content')?.scrollTop === 0 &&
        !doc.body.hasAttribute('data-page-scrolled')
      )
    })
    assert.deepEqual(errors, [])
    console.log(
      `${name}: compact mouse back-to-top passed in en/es/ja, 404, gt-rrweb recording and replay.`,
    )
  } finally {
    await browser.close()
  }
}
