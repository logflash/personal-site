import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright-core'
import { switchLocaleInPlace } from './regression/locale.mjs'

const base = process.env.EXPERIMENT_BASE_URL ?? 'http://localhost:5173'
const name = process.env.TEST_BROWSER ?? 'chrome'
const browser = await ({ firefox, webkit }[name]?.launch() ?? chromium.launch({ channel: name }))

async function check(width, recording) {
  const page = await browser.newPage({ viewport: { width, height: 850 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base + '/en/resume', { waitUntil: 'networkidle' })
  const stop = page.getByRole('button', { name: 'Stop recording', exact: true })
  if (recording) {
    const avatar = page.locator('.avatar-hold:visible').first()
    await avatar.hover()
    await page.mouse.down()
    await page.waitForTimeout(1150)
    await page.mouse.up()
    await stop.waitFor()
    await page.waitForFunction(() => document.documentElement.classList.contains('gt-recording'))
    await page.waitForTimeout(300)
  }
  const column = page.locator(recording ? '.content' : 'html')
  const y = () => column.evaluate((el) => el.scrollTop)
  const link = page.locator('nav a[href$="#experience"]:visible').first()
  const click = () => link.evaluate((el) => el.click())
  const wait = async () => {
    await page.waitForTimeout(60)
    await page.waitForFunction(() => !document.body.hasAttribute('data-section-scrolling'))
  }
  const mid = () =>
    column.evaluate(
      (el) =>
        new Promise((resolve, reject) => {
          const start = performance.now()
          function check() {
            if (el.scrollTop > 60 && document.body.hasAttribute('data-section-scrolling'))
              return resolve(el.scrollTop)
            if (performance.now() - start > 1500)
              return reject(Error('No intermediate scroll at ' + el.scrollTop))
            requestAnimationFrame(check)
          }
          check()
        }),
    )
  const target = () =>
    column.evaluate((el) => {
      const rect = el === document.scrollingElement ? null : el.getBoundingClientRect()
      const scale = rect ? rect.height / el.clientHeight : 1
      return (
        el.scrollTop +
        (document.querySelector('#experience').getBoundingClientRect().top - (rect?.top ?? 0)) /
          scale -
        16
      )
    })
  const assertArrival = async () => {
    await wait()
    const actual = await y()
    const expected = await target()
    assert.ok(Math.abs(actual - expected) < 2, 'expected ' + expected + ' got ' + actual)
    if (recording) assert.equal(await page.evaluate(() => scrollY), 0)
  }
  const box = page.locator('#education details').first()
  await box.locator('summary').evaluate((el) => el.click())
  await page.waitForTimeout(350)
  await click()
  assert.ok((await mid()) < (await target()))
  await page.goBack()
  await wait()
  assert.equal(await y(), 0)
  await page.goForward()
  await mid()
  for (let i = 0; i < 3; i++) {
    await page.goBack()
    await page.waitForTimeout(45)
    await page.goForward()
    await page.waitForTimeout(65)
  }
  await assertArrival()
  await page.goBack()
  await wait()
  assert.equal(await y(), 0)
  assert.ok(await box.evaluate((el) => el.open))
  if (recording) await page.waitForTimeout(300)
  await page.goForward()
  await mid()
  if (!recording) {
    await switchLocaleInPlace(page, 'ja')
    await assertArrival()
    await page.goBack()
    await wait()
    assert.equal(await y(), 0)
    assert.ok(page.url().endsWith('/ja/resume'))
    await page.goForward()
    await mid()
    await page.evaluate(() => window.dispatchEvent(new WheelEvent('wheel', { deltaY: 1 })))
    const paused = await y()
    await page.waitForTimeout(450)
    assert.equal(await y(), paused)
    assert.ok(paused < (await target()))
    await click()
    await assertArrival()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goBack()
    await page.waitForTimeout(60)
    assert.equal(await y(), 0)
  } else {
    await assertArrival()
    await page.waitForTimeout(450)
    await stop.click()
    await page.locator('#stage iframe').waitFor({ timeout: 45000 })
    for (const locale of ['en', 'es', 'ja']) {
      await page.locator('#stage').hover()
      if (locale !== 'en') await page.locator('#flags button[data-loc="' + locale + '"]').click()
      const track = page.locator('#track')
      const rect = await track.boundingBox()
      for (const fraction of [0, 1]) {
        const pointer = {
          pointerId: 7,
          pointerType: 'mouse',
          clientX: rect.x + rect.width * fraction,
          clientY: rect.y + rect.height / 2,
          buttons: 1,
        }
        await track.dispatchEvent('pointerdown', pointer)
        await track.dispatchEvent('pointerup', { ...pointer, buttons: 0 })
        await page.waitForTimeout(400)
        if (fraction === 0 && locale === 'ja') {
          // Play through the repeated reversals in the translated document.
          await page.locator('#playBtn').click()
          const inRange = (min, max) =>
            page.waitForFunction(
              ([min, max]) => {
                const y = document
                  .querySelector('#stage iframe')
                  ?.contentDocument?.querySelector('.content')?.scrollTop
                return y >= min && y <= max
              },
              [min, max],
            )
          await inRange(100, 900)
          await inRange(1000, Infinity)
          await inRange(0, 40)
        }
      }
      const result = await page
        .frameLocator('#stage iframe')
        .locator('.content')
        .evaluate((el) => ({
          y: el.scrollTop,
          top:
            ((el.querySelector('#experience').getBoundingClientRect().top -
              el.getBoundingClientRect().top) *
              el.clientHeight) /
            el.getBoundingClientRect().height,
          open: el.querySelector('#education details').open,
        }))
      console.log(name, width, locale, result)
      assert.ok(result.open && result.y > 0 && Math.abs(result.top - 16) < 2)
    }
  }
  assert.deepEqual(errors, [])
  console.log(name, width, recording ? 'replay passed' : 'history passed')
  await page.close()
}
try {
  for (const width of [1440, 390]) {
    if (!process.argv.includes('--replay-only')) await check(width, false)
    await check(width, true)
  }
} finally {
  await browser.close()
}
