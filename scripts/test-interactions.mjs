// Run against the production build. Asset failures target Vite's hashed chunks.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, test } from 'node:test'
import { chromium } from 'playwright-core'
import { switchLocaleInPlace } from './regression/locale.mjs'

const browser = await chromium.launch({ channel: process.env.TEST_BROWSER ?? 'chrome' })
const base = process.env.EXPERIMENT_BASE_URL ?? 'http://localhost:3000'
after(() => browser.close())

async function visit(t, path, width = 1440, height = 740) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 500,
    isMobile: width < 500,
  })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.goto(base + path, { waitUntil: 'networkidle' })
  return page
}
const settled = async (page) => {
  await page.waitForLoadState('networkidle')
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-font-morph-active'))
}
async function start(page) {
  await page
    .locator('.identity-tools button')
    .first()
    .evaluate((el) => el.click())
  const stop = page.getByRole('button', { name: 'Stop recording', exact: true })
  await stop.waitFor()
  return stop
}
async function blockAsset(page, asset) {
  let hits = 0
  const pattern = '**/assets/' + asset + '-*.js'
  await page.route(pattern, (route) => {
    hits++
    return route.fulfill({ status: 404 })
  })
  return async () => {
    assert.ok(hits > 0, asset)
    await page.unroute(pattern)
  }
}
test('a missing player can retry the imported file and partial recordings are rejected', async (t) => {
  const page = await visit(t, '/en/projects/mojilint')
  const stop = await start(page)
  await page.locator('.orbit-demo .tool-switch button').last().click()
  const next = page.locator('.tool-nav button').last()
  for (let i = 0; i < 3; i++) await next.click()
  assert.equal(await next.innerText(), 'Start over')
  await page.waitForTimeout(400)
  await stop.click()
  const download = page.waitForEvent('download')
  await page.locator('#downloadJson').click()
  const file = await (await download).path()
  const bundle = JSON.parse(await readFile(file, 'utf8'))
  const incomplete = structuredClone(bundle)
  const snapshot = incomplete.events.find((event) => event.type === 2)
  delete snapshot.data.node.childNodes.find((node) => node.tagName === 'html').childNodes
  const mutation = (data) => [
    ...bundle.events,
    { type: 3, timestamp: bundle.events.at(-1).timestamp + 1, data: { source: 0, ...data } },
  ]
  for (const invalid of [
    incomplete,
    [...bundle.events, snapshot],
    mutation({ adds: [{ node: null }], texts: [], attributes: [], removes: [] }),
    mutation({ adds: [], attributes: [], removes: [] }),
    mutation({ adds: [], texts: [], attributes: [null], removes: [] }),
    { ...bundle, locales: {} },
    bundle.events.map(({ timestamp: _, ...event }) => event),
  ]) {
    const probe = await visit(t, '/en')
    await probe
      .locator('.identity-tools input')
      .first()
      .setInputFiles({
        name: 'broken.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(invalid)),
      })
    await probe.getByText('Invalid recording file', { exact: true }).first().waitFor()
    assert.equal(await probe.locator('.replay-overlay').count(), 0)
  }
  const imported = await visit(t, '/en')
  const input = imported.locator('.identity-tools input').first()
  await input.setInputFiles({
    name: 'partial.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify([
        { type: 3, timestamp: 1 },
        { type: 3, timestamp: 2 },
      ]),
    ),
  })
  await imported.getByText('Invalid recording file', { exact: true }).first().waitFor()
  assert.equal(await imported.locator('.replay-overlay').count(), 0)
  const restore = await blockAsset(imported, 'ReplayOverlay')
  await input.setInputFiles(file)
  await imported.locator('.replay-error button').waitFor()
  await restore()
  await imported.locator('.replay-error button').click()
  await imported.locator('#flags [data-loc=ja]').click()
  await imported.waitForFunction(() => document.querySelector('#played')?.style.width === '100%')
  const label = imported.frameLocator('#player iframe').locator('.tool-nav button').last()
  assert.equal(await label.innerText(), '最初から')
  const track = imported.locator('#track')
  for (const end of [false, true]) {
    await track.evaluate((el, end) => {
      const r = el.getBoundingClientRect()
      for (const type of ['pointerdown', 'pointerup'])
        el.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerId: 7,
            pointerType: 'mouse',
            clientX: end ? r.right + 1 : r.left - 1,
            clientY: r.top + r.height / 2,
            buttons: type === 'pointerdown' ? 1 : 0,
          }),
        )
    }, end)
    await label.filter({ hasText: end ? '最初から' : '次へ' }).waitFor()
  }
})
test('recorded focus leaves Escape available to the replay dialog', async (t) => {
  const page = await visit(t, '/en/projects/mojilint')
  const stop = await start(page)
  await page.locator('.orbit-demo .tool-switch button').last().click()
  await page.waitForTimeout(500)
  await stop.click()
  await page.waitForFunction(() => document.querySelector('#played')?.style.width === '100%')
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BUTTON')
  await page.keyboard.press('Escape')
  await page.locator('.replay-overlay').waitFor({ state: 'hidden' })
  assert.ok(await page.locator('.identity-tools button').first().isEnabled())
})

test('a translated A* recording labels the running animation Pause', async (t) => {
  const page = await visit(t, '/en/projects/astar')
  const stop = await start(page)
  const flight = page.locator('.flight')
  await flight.getByText('Play', { exact: true }).click()
  await flight.getByText('Pause', { exact: true }).waitFor()
  await page.waitForTimeout(400)
  await stop.click()
  await page.locator('#flags [data-loc=ja]').click()
  await page.waitForFunction(() => document.querySelector('#played')?.style.width === '100%')
  await page.frameLocator('#player iframe').locator('.flight').getByText('一時停止').waitFor()
})
for (const asset of ['forecastCapture', 'es', 'replay'])
  test('weather demo recovers from missing ' + asset, async (t) => {
    const page = await visit(t, '/en/projects/gt-rrweb')
    const restore = await blockAsset(page, asset)
    const demo = page.locator('.walkthrough-demo')
    const btn = demo.locator('.walkthrough-record')
    await btn.click()
    if (asset === 'forecastCapture') {
      await demo.locator('[role=alert]').waitFor({ timeout: 5000 })
      assert.ok(await page.locator('.identity-tools button').first().isEnabled())
      await restore()
      await btn.click()
    }
    await demo.locator('.record-stop').waitFor()
    await demo.frameLocator('.forecast-frame').getByText('Tokyo').click()
    await page.waitForTimeout(400)
    await btn.click()
    if (asset !== 'forecastCapture') {
      await demo.locator('[role=alert]').waitFor()
      await restore()
      await demo.getByText('Try again', { exact: true }).click()
    }
    await demo.locator('#flags button[data-loc=es]').click()
    await demo.frameLocator('#player iframe').getByText('Lluvia ligera').waitFor()
  })
test('host language switches retain paused weather playback', async (t) => {
  const page = await visit(t, '/en/projects/gt-rrweb')
  const btn = page.locator('.walkthrough-demo .walkthrough-record')
  await btn.click()
  await page.locator('.record-stop').waitFor()
  const forecast = page.frameLocator('.forecast-frame')
  for (const city of ['Tokyo', 'Madrid', 'Boston', 'Tokyo']) {
    await forecast.getByText(city).click()
    await page.waitForTimeout(550)
  }
  await btn.click()
  await page.locator('#played').waitFor({ state: 'attached' })
  await page.waitForFunction(() => parseFloat(document.querySelector('#played')?.style.width) > 10)
  await page.locator('#playBtn').evaluate((el) => el.click())
  await page.locator('#flags button[data-loc=es]').click()
  const progress = () => page.locator('#played').evaluate((el) => parseFloat(el.style.width))
  const before = await progress()
  assert.ok(before > 0 && before < 100)
  await switchLocaleInPlace(page, 'ja')
  await page.locator('#flags button.active[data-loc=ja]').waitFor()
  await page.waitForTimeout(400)
  assert.ok(Math.abs(before - (await progress())) < 1)
})
for (const width of [390, 1440])
  test('solar modal fits replay at ' + width, async (t) => {
    const page = await visit(t, '/en/projects/solar', width)
    const stop = await start(page)
    await page.locator('.solar-zoom').click()
    const fits = (el) => {
      const rect = el.getBoundingClientRect()
      const frame = el.ownerDocument.querySelector('.layout').getBoundingClientRect()
      return (
        rect.top >= frame.top &&
        rect.bottom <= frame.bottom &&
        rect.left >= frame.left &&
        rect.right <= frame.right
      )
    }
    assert.ok(await page.locator('dialog[open]').evaluate(fits))
    await page.locator('dialog .tool-switch button').last().click()
    await page.waitForTimeout(1300)
    await page.locator('dialog header button').click()
    await stop.click()
    const modal = page.frameLocator('#player iframe').locator('dialog[open]')
    await modal.waitFor()
    assert.ok(await modal.evaluate(fits))
  })
for (const width of [390, 1440])
  test('publications retain the fragment and expose one author row at ' + width, async (t) => {
    const page = await visit(t, '/en/publications#sweetdeep', width, 844)
    const row = page.locator('#sweetdeep')
    const text = await row.locator('summary').evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const selection = getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      const text = selection.toString()
      selection.removeAllRanges()
      return text
    })
    assert.equal(text.match(/Ian Henriques/g)?.length, 1, text)
    const count = await page.evaluate(() => history.length)
    await row.locator('summary').click()
    await page.waitForTimeout(500)
    assert.equal(await page.evaluate(() => history.length), count)
    assert.equal(new URL(page.url()).hash, '#sweetdeep')
    await row.locator('summary').click()
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined })
      document.execCommand = () => false
    })
    await row.locator('.publication-actions button').last().click()
    await row.locator('textarea').waitFor()
    await switchLocaleInPlace(page, 'es')
    await row.locator('textarea').waitFor({ state: 'detached' })
  })
for (const width of [390, 1440]) {
  test('failed site locale preserves the current visit and can retry at ' + width, async (t) => {
    const page = await visit(t, '/en/projects?topic=tooling', width)
    const picker = page.locator('.locale-switcher:visible')
    const visitState = () =>
      page.evaluate(() => ({
        url: location.href,
        key: history.state.__TSR_key,
        length: history.length,
        locale: document.cookie
          .split('; ')
          .find((item) => item.startsWith('generaltranslation.locale=')),
      }))
    const before = await visitState()
    const restore = await blockAsset(page, 'ja')
    async function select() {
      if (width === 390) await picker.locator('select').selectOption('ja')
      else {
        await picker.locator('button').press('ArrowUp')
        await page.keyboard.press('Enter')
      }
    }
    await select()
    const alert = picker.getByRole('alert')
    await alert.waitFor()
    if (width === 1440) {
      await page.keyboard.press('Escape')
      await alert.waitFor({ state: 'hidden' })
      await select()
      await alert.waitFor()
    }
    assert.deepEqual(await visitState(), before)
    assert.equal(await picker.locator('select').inputValue(), 'en')
    assert.equal(
      await page.locator('button[data-project-topic=tooling]').getAttribute('aria-pressed'),
      'true',
    )
    await restore()
    await select()
    await page.waitForURL('**/ja/projects?topic=tooling')
    await page.waitForFunction(() => document.documentElement.lang === 'ja')
    await alert.waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => history.length), before.length)
  })
}
test('slow site locale does not override a newer selection', async (t) => {
  const page = await visit(t, '/en/projects', 390)
  let release
  const gate = new Promise((resolve) => (release = resolve))
  const asset = '**/assets/ja-*.js'
  await page.route(asset, async (route) => {
    await gate
    await route.continue()
  })
  const picker = page.locator('.locale-switcher-native:visible')
  const requested = page.waitForRequest(asset)
  await picker.selectOption('ja')
  await requested
  const finished = page.waitForResponse(asset)
  try {
    await picker.selectOption('es')
    await page.waitForURL('**/es/projects')
  } finally {
    release()
  }
  await finished
  // The router updates the URL before React commits the translated page.
  await page.locator('html[lang=es]').waitFor({ state: 'attached' })
  await settled(page)
  assert.equal(await page.locator('html').getAttribute('lang'), 'es')
  assert.equal(page.url(), base + '/es/projects')
})

test('open language picker follows the current filter on Back', async (t) => {
  const page = await visit(t, '/en/projects?topic=systems')
  await page.locator('button[data-project-topic=tooling]').click()
  await page.waitForURL('**/projects?topic=tooling')
  await page.locator('.locale-switcher-trigger:visible').click()
  await page.goBack()
  await page.waitForURL('**/projects?topic=systems')
  await page.locator('[data-locale=es]:visible').click()
  await page.waitForURL('**/es/projects?topic=systems')
})
test('keyboard focus belongs to a single project list visit', async (t) => {
  const page = await visit(t, '/en/projects')
  const link = (slug) => page.locator('main a[href="/en/projects/' + slug + '"]').first()
  async function open(item, path) {
    await item.press('Enter')
    await page.waitForURL(base + path)
    await settled(page)
  }
  await open(link('solar'), '/en/projects/solar')
  await open(page.locator('.transition-page-heading-action a'), '/en/projects')
  await open(link('navmemo'), '/en/projects/navmemo')
  for (const path of ['/en/projects', '/en/projects/solar', '/en/projects']) {
    await page.goBack()
    await page.waitForURL(base + path)
    await settled(page)
  }
  await page.locator('main a[href="/en/projects/solar"]:focus').waitFor()
})
test('landscape controls, graph summary, browser shortcuts and modified Home click', async (t) => {
  const page = await visit(t, '/en#contact', 915, 412)
  await page.locator('.sidebar .theme-toggle').click()
  await page.locator('.sidebar .locale-switcher-trigger').click()
  await page.locator('[data-locale=es]:visible').waitFor()
  await page.keyboard.press('Escape')
  const popup = page.context().waitForEvent('page', { timeout: 6000 })
  await page.locator('.side-nav [data-section=home]').click({ modifiers: ['Control'] })
  const tab = await popup
  await tab.waitForURL(base + '/en')
  await tab.close()
  assert.equal(new URL(page.url()).hash, '#contact')
  const grid = page.locator('.cg-grid')
  const cell = grid.locator('[data-contribution-date]').last()
  await cell.hover()
  await grid.dispatchEvent('pointermove', { pointerType: 'mouse' })
  await page.waitForFunction(() => document.querySelector('.cg-summary-slot')?.innerText.trim())
  await cell.focus()
  assert.ok(
    await cell.evaluate((el) =>
      ['Home', 'ArrowLeft'].every((key) =>
        el.dispatchEvent(
          new KeyboardEvent('keydown', {
            bubbles: true,
            cancelable: true,
            key,
            ctrlKey: key === 'Home',
            altKey: key === 'ArrowLeft',
          }),
        ),
      ),
    ),
  )
})
test('slider values announce the displayed percentage, time and speed', async (t) => {
  const page = await visit(t, '/es/projects/glyphflux')
  const range = page.locator('.glyph-range input')
  await range.fill('850')
  assert.equal(await range.getAttribute('aria-valuetext'), '85%')
  await page.goto(base + '/es/projects/astar', { waitUntil: 'networkidle' })
  for (const input of await page.locator('.flight-clock input').all()) {
    await input.press('End')
    const label = await input.getAttribute('aria-valuetext')
    assert.ok(label)
    assert.ok((await input.locator('..').innerText()).includes(label))
  }
})
test('weather controls fit with enlarged city and condition text', async (t) => {
  const page = await visit(t, '/es/projects/gt-rrweb', 320, 600)
  await page.locator('.forecast').evaluate((el) => (el.style.fontSize = '28px'))
  const fits = (el) => {
    const box = el.getBoundingClientRect()
    return [...el.querySelectorAll('button')].every((button) => {
      const r = button.getBoundingClientRect()
      return (
        r.top >= box.top && r.bottom <= box.bottom && r.left >= box.left && r.right <= box.right
      )
    })
  }
  assert.ok(await page.locator('.forecast').evaluate(fits))
})
test('language changes during a Glyphflux animation retain the target', async (t) => {
  const page = await visit(t, '/es/projects/glyphflux')
  await page.locator('.glyph-demo button').last().click()
  await page.waitForFunction(
    () => Number(document.querySelector('.glyph-track').dataset.progress) > 0,
  )
  await switchLocaleInPlace(page, 'en')
  await page.locator('.glyph-track[data-progress="1000"]').waitFor()
})
test('a pinned timetable language, stops and the selected row survive navigation', async (t) => {
  const page = await visit(t, '/en/projects/navmemo', 390)
  const restore = await blockAsset(page, 'ja')
  await page.locator('.train-toolbar select').selectOption('ja')
  const error = page.locator('.timetable [role=status]').filter({ hasText: 'Couldn’t load' })
  await error.waitFor()
  assert.equal(await page.locator('.train-toolbar select').inputValue(), 'en')
  await restore()
  await page.locator('.train-toolbar select').selectOption('ja')
  await page.locator('[data-train-language=ja]').waitFor()
  await error.waitFor({ state: 'hidden' })
  const list = page.locator('.train-list')
  await list.evaluate((el) => (el.scrollTop = 0))
  const train = list.locator('[data-departure="20"]')
  await train.locator('summary').click()
  const offset = () =>
    train.evaluate(
      (el) => el.getBoundingClientRect().top - el.parentElement.getBoundingClientRect().top,
    )
  const before = await offset()
  await train.locator('button').click()
  await page.locator('.train-arrows button').first().click()
  assert.ok(Math.abs((await offset()) - before) < 1)
  await page.locator('.transition-page-heading-action a').evaluate((el) => el.click())
  await page.waitForURL('**/en/projects')
  await settled(page)
  await page.goBack()
  await page.locator('[data-train-language=ja] details[open]').waitFor()
  assert.equal(await page.locator('.train-toolbar select').inputValue(), 'ja')
  assert.ok(Math.abs((await offset()) - before) < 1)
})
test('paused safety demo restores the actual frame', async (t) => {
  const page = await visit(t, '/en/projects/safety')
  const demo = page.locator('.safety-loop')
  await demo.scrollIntoViewIfNeeded()
  await page.waitForFunction(() =>
    document.querySelector('.safety-loop .safety-token').style.transform.includes('2px'),
  )
  await demo.locator('button').click()
  const state = () =>
    demo
      .locator('.safety-token')
      .first()
      .evaluate((el) => el.style.transform)
  const before = await state()
  assert.match(before, /2px/)
  await page.locator('.transition-page-heading-action a').evaluate((el) => el.click())
  await page.waitForURL('**/en/projects')
  await settled(page)
  await page.goBack()
  await settled(page)
  assert.equal(await state(), before)
  assert.equal(await demo.locator('button').innerText(), 'Play')
})
test('slide navigation retries a failed deck without a reload or automatic loop', async (t) => {
  const page = await visit(t, '/en/resume/general-translation', 390, 780)
  const next = page.locator('#slides .gt-transport button').last()
  await page.locator('.gt-slide img').waitFor()
  let requests = 0
  const pdf = '**/slides/en/slidesgo.pdf'
  await page.route(pdf, (route) => {
    requests++
    return route.fulfill({ status: 404 })
  })
  await next.tap()
  const error = page.locator('.gt-slide').getByText(/Couldn.t load/)
  await error.waitFor()
  await page.waitForLoadState('networkidle')
  assert.equal(requests, 1)
  await page.unroute(pdf)
  await next.tap()
  await page.locator('.gt-slide img[src^="data:"]').waitFor()
  assert.equal(await page.locator('#slides output').innerText(), '5 / 14')
})

test('a failed Lottie translation cannot keep playing the previous language', async (t) => {
  const page = await visit(t, '/en/resume/general-translation')
  const demo = page.locator('#lottie')
  const svg = demo.locator('.gt-chart svg').first()
  await svg.waitFor()
  await demo.locator('.gt-playback').click()
  const range = demo.locator('input[type=range]')
  await range.press('Home')
  await range.press('ArrowRight')
  const value = await range.inputValue()
  const asset = '**/ramp/de/*.lottie'
  let hits = 0
  await page.route(asset, (route) => {
    hits++
    return route.fulfill({ status: 404 })
  })
  await demo.locator('button[lang=de]').click()
  await demo.getByRole('alert').waitFor()
  assert.equal(hits, 1)
  assert.equal(await svg.isVisible(), false)
  await page.unroute(asset)
  await demo.getByRole('button', { name: 'Try again' }).click()
  await svg.waitFor()
  assert.equal(await range.inputValue(), value)
  assert.equal(await demo.locator('button[aria-pressed=true][lang]').getAttribute('lang'), 'de')
})

test('standalone links use one text-sized arrow without an underline', async (t) => {
  const page = await visit(t, '/en/publications#cgm', 390, 844)
  for (const [route, selector] of [
    ['/en/publications#cgm', 'a.quick-link, #cgm .resume-entry-details > a'],
    ['/en/projects/interp', '.ip-example a'],
    ['/en/resume/general-translation', '.gt-example > a, .gt-article .section > a'],
  ]) {
    if (page.url() !== base + route) await page.goto(base + route, { waitUntil: 'networkidle' })
    const links = page.locator(selector)
    assert.ok(await links.count(), route)
    for (const link of await links.all()) {
      const style = await link.evaluate((el) => {
        const arrow = el.querySelector('svg.link-arrow[aria-hidden="true"]')
        const css = getComputedStyle(el)
        return {
          decoration: css.textDecorationLine,
          size: parseFloat(css.fontSize),
          width: arrow.getBoundingClientRect().width,
          height: arrow.getBoundingClientRect().height,
          direction: getComputedStyle(arrow.querySelector('path')).rotate,
          external: el.target === '_blank',
        }
      })
      assert.equal(style.decoration, 'none')
      assert.equal(style.width, style.size)
      assert.equal(style.height, style.size)
      assert.equal(style.direction, style.external ? '-45deg' : 'none')
    }
  }
})

test('external arrows stretch symmetrically and respect reduced motion', async (t) => {
  const page = await visit(t, '/en/publications')
  const link = page.locator('a.quick-link[target="_blank"]').first()
  const arrow = link.locator('.link-arrow')
  const measure = () =>
    arrow.evaluate((el) => {
      const shaft = getComputedStyle(el.querySelector('line'))
      const head = getComputedStyle(el.querySelector('path'))
      const start = -parseFloat(shaft.strokeDashoffset)
      const end = start + parseFloat(shaft.strokeDasharray)
      const shift = head.transform === 'none' ? 0 : new DOMMatrix(head.transform).e
      return { start, end, shift }
    })
  const settle = () =>
    arrow.evaluate(async (el) => {
      await Promise.all(el.getAnimations({ subtree: true }).map((animation) => animation.finished))
    })
  const resting = await measure()
  assert.deepEqual(resting, { start: 2, end: 14, shift: 0 })
  const before = await link.boundingBox()
  await link.hover()
  await settle()
  const { start, end, shift } = await measure()
  assert.equal(start, 0.4)
  assert.equal(end, 15.6)
  assert.equal(shift, 1.6)
  assert.deepEqual(await link.boundingBox(), before)
  await page.mouse.move(0, 0)
  await link.hover()
  await page.mouse.move(0, 0)
  await settle()
  assert.deepEqual(await measure(), resting)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await link.hover()
  assert.deepEqual(await measure(), resting)
})

test('Slidev link has a non-color cue', async (t) => {
  const page = await visit(t, '/en/projects/slideshows')
  assert.equal(
    await page
      .locator('.slide-credit a')
      .first()
      .evaluate((el) => getComputedStyle(el).textDecorationLine),
    'underline',
  )
})

test('compact navigation reveals focus and distinguishes ancestors', async (t) => {
  const page = await visit(t, '/es', 360, 750)
  const nav = page.locator('.pill-nav')
  await nav.locator('[data-page-link=projects]').focus()
  await page.keyboard.press('Tab')
  const last = nav.locator('[data-section=contact]:focus')
  await last.waitFor()
  const rect = await last.boundingBox()
  assert.ok(rect.x >= 0 && rect.x + rect.width <= 360)
  await page.goto(base + '/es/projects/navmemo', { waitUntil: 'networkidle' })
  assert.equal(
    await page
      .locator('.identity-text-link[aria-current],.transition-page-heading-action a[aria-current]')
      .count(),
    0,
  )
})

test('calendar stays centered with square days and equal gaps at fractional scales', async (t) => {
  const page = await visit(t, '/en')
  const session = await page.context().newCDPSession(page)
  for (const scale of [0.9, 0.5, 0.8, 0.75, 1]) {
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: Math.round(1280 / scale),
      height: 900,
      deviceScaleFactor: scale,
      mobile: false,
    })
    await page.waitForFunction(() => {
      const rect = (el) => el.getBoundingClientRect()
      const grid = rect(document.querySelector('.cg-grid'))
      const card = rect(document.querySelector('.quick-links a'))
      const pixel = (x) => Math.round(x * devicePixelRatio)
      if (pixel(grid.left) - pixel(card.left) !== pixel(card.right) - pixel(grid.right))
        return false
      const day = rect(document.querySelector('.cg-grid .cg-cell'))
      const side = Math.round(day.width * devicePixelRatio)
      const pitch = Math.round(((grid.height - day.height) * devicePixelRatio) / 6)
      const near = (css, px) => Math.abs(css * devicePixelRatio - px) < 0.05
      return [...document.querySelectorAll('.cg-week')].every((week, x) =>
        [...week.children].every((cell, y) => {
          const box = rect(cell)
          return (
            near(box.width, side) &&
            near(box.height, side) &&
            near(box.left - grid.left, x * pitch) &&
            near(box.top - grid.top, y * pitch)
          )
        }),
      )
    })
  }
  const fullWidth = (await page.locator('.cg-grid').boundingBox()).width
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: 1024,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await page.waitForFunction(() => {
    const graph = document.querySelector('.cg-scroller')
    return graph.scrollWidth > graph.clientWidth
  })
  assert.equal((await page.locator('.cg-grid').boundingBox()).width, fullWidth)
})

test('mobile resizing leaves calendar cells and gaps unchanged', async (t) => {
  const page = await visit(t, '/en', 720, 844)
  const sizes = () =>
    page.locator('.cg-grid').evaluate((grid) => {
      const first = grid.querySelector('.cg-cell').getBoundingClientRect()
      const second = grid.querySelector('.cg-week:nth-child(2) .cg-cell').getBoundingClientRect()
      return [
        grid.getBoundingClientRect().width,
        first.width,
        first.height,
        second.left - first.right,
      ]
    })
  const initial = await sizes()
  for (const width of [701, 700, 699, 679, 678, 677, 390, 375, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)))
    // Translated DOMRects can differ by a few millionths of a CSS pixel.
    const current = await sizes()
    assert.ok(
      current.every((value, i) => Math.abs(value - initial[i]) < 0.01),
      'calendar geometry at ' + width,
    )
  }
})

test('calendar anchors the chosen edge without mistaking a resize clamp for a scroll', async (t) => {
  const page = await visit(t, '/en', 390, 844)
  const graph = page.locator('.cg-scroller')
  const frame = () =>
    page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
  for (const anchor of ['newest', 0, 125]) {
    await graph.evaluate((el, x) => {
      el.scrollLeft = x === 'newest' ? el.scrollWidth : x
    }, anchor)
    await frame()
    for (const width of [320, 620, 375, 720, 390]) {
      await page.setViewportSize({ width, height: 844 })
      await frame()
      const [left, max] = await graph.evaluate((el) => [
        el.scrollLeft,
        el.scrollWidth - el.clientWidth,
      ])
      assert.equal(left, anchor === 'newest' ? max : Math.min(max, anchor), anchor + ' at ' + width)
    }
  }
})

test('calendar slides across the overflow boundary and keeps the chosen week', async (t) => {
  const page = await visit(t, '/en', 1034, 800)
  const graph = page.locator('.cg-scroller')
  const resize = async (width) => {
    await page.setViewportSize({ width, height: 800 })
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
  }
  const sliding = () =>
    graph.evaluate((el) =>
      ['.cg-grid', '.cg-months'].map(
        (selector) => el.querySelector(selector).getAnimations().length,
      ),
    )
  assert.deepEqual(await sliding(), [0, 0])
  await resize(1010)
  assert.deepEqual(await sliding(), [1, 1])
  // Reverse after the spring has moved far enough to need a return journey.
  await graph.evaluate((el) => {
    for (const selector of ['.cg-grid', '.cg-months']) {
      const slide = el.querySelector(selector).getAnimations()[0]
      slide.pause()
      slide.currentTime = 120
    }
  })
  await resize(1034)
  assert.deepEqual(await sliding(), [1, 1])
  await graph.evaluate((el) =>
    Promise.all(
      el
        .querySelector('.cg-grid')
        .getAnimations()
        .map((a) => a.finished),
    ),
  )
  assert.equal(await graph.evaluate((el) => el.scrollWidth - el.clientWidth), 0)
  await resize(390)
  await graph.hover()
  await page.mouse.wheel(100, 0)
  await page.waitForFunction(() => document.querySelector('.cg-scroller').scrollLeft > 0)
  assert.deepEqual(await sliding(), [0, 0])
  const position = await graph.evaluate((el) => el.scrollLeft)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await resize(1034)
  assert.deepEqual(await sliding(), [0, 0])
  await resize(390)
  assert.deepEqual(await sliding(), [0, 0])
  assert.equal(await graph.evaluate((el) => el.scrollLeft), position)
})

test('calendar uses its final geometry before hydration on reload', async (t) => {
  const page = await visit(t, '/en')
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: 1600,
    height: 900,
    deviceScaleFactor: 0.8,
    mobile: false,
  })
  const geometry = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.cg-grid, .cg-grid .cg-cell, .cg-months span')].map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return [x, y, width, height]
      }),
    )
  let release
  const gate = new Promise((resolve) => (release = resolve))
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() === 'script') await gate
    await route.continue()
  })
  let initial
  try {
    await page.reload({ waitUntil: 'commit' })
    await page.locator('.cg-grid').waitFor()
    await page.evaluate(() => document.fonts.ready.then(() => true))
    initial = await geometry()
    // At 80% zoom the 12px pitch rounds to 10 physical pixels.
    assert.equal((await page.locator('.cg-grid .cg-cell').first().boundingBox()).width, 10)
  } finally {
    release()
  }
  await page.waitForLoadState('networkidle')
  assert.deepEqual(await geometry(), initial)
})

test('legend previews contribution thresholds without pinning them', async (t) => {
  const page = await visit(t, '/en')
  const legend = page.locator('.cg-swatch')
  const muted = page.locator('.cg-grid [data-muted]')
  const zero = page.locator('.cg-legend .cg-cell').first()
  const hint = page.locator('.cg-hint')
  assert.equal(await page.locator('.cg-legend .cg-cell').count(), 7)
  assert.equal(await legend.count(), 6)
  await legend.first().hover()
  await zero.hover()
  assert.equal(await hint.count(), 0)
  assert.equal(await muted.count(), 0)
  assert.equal(await zero.evaluate((cell) => cell.tabIndex), -1)
  const first = await legend.first().boundingBox()
  const second = await legend.nth(1).boundingBox()
  assert.equal(second.x - (first.x + first.width), 3)
  const last = await legend.last().boundingBox()
  const y = first.y + first.height / 2
  const more = await page.locator('.cg-more').boundingBox()
  for (let x = last.x + last.width / 2; x < more.x + more.width - 1; x++) {
    await page.mouse.move(x, y)
    assert.equal(await legend.last().getAttribute('data-active'), 'true')
  }
  await page.mouse.move(more.x + more.width + 2, y)
  assert.equal(await muted.count(), 0)
  for (const direction of [1, -1]) {
    const start = direction === 1 ? first : last
    for (let offset = 0; offset <= last.x - first.x; offset++) {
      await page.mouse.move(start.x + first.width / 2 + direction * offset, y)
      assert.equal(await page.locator('.cg-swatch[data-active]').count(), 1)
    }
  }
  // A taller legend used to push the vertically centered caption down by 5px.
  const grid = await page.locator('.cg-grid').boundingBox()
  const caption = await page.locator('.cg-summary').boundingBox()
  assert.equal(caption.y - (grid.y + grid.height), 24)
  for (const [index, minimum] of [1, 2, 4, 8, 16, 32].entries()) {
    await legend.nth(index).hover()
    await page.locator('.cg-swatch[data-active]').waitFor()
    assert.equal(await hint.innerText(), minimum + '+ contributions')
    await page.locator('.cg-legend').evaluate(async (el) => {
      await Promise.all(el.getAnimations({ subtree: true }).map((animation) => animation.finished))
    })
    const dimmed = await page
      .locator('.cg-legend .cg-cell')
      .evaluateAll((cells) => cells.map((cell) => Number(getComputedStyle(cell).opacity) < 1))
    assert.deepEqual(
      dimmed,
      [0, 1, 2, 4, 8, 16, 32].map((count) => count < minimum),
    )
    const correct = await page.locator('[data-contribution-date]').evaluateAll(
      (days, min) =>
        days.every((day) => {
          const count = parseInt(day.title, 10)
          const belowThreshold = count < min
          return day.hasAttribute('data-muted') === belowThreshold
        }),
      minimum,
    )
    assert.ok(correct, 'contribution threshold ' + minimum)
  }
  await legend.nth(2).hover()
  await legend.nth(2).click()
  assert.ok((await muted.count()) > 0)
  await page.mouse.move(0, 0)
  assert.equal(await muted.count(), 0)
  const scale = page.getByRole('slider', { name: 'Minimum contributions per day' })
  const box = await scale.boundingBox()
  assert.ok(box.width >= 24 && box.height >= 24)
  await page.locator('.cg-summary').focus()
  await page.keyboard.press('Tab')
  assert.ok(await scale.evaluate((el) => el.matches(':focus-visible')))
  assert.equal(await scale.getAttribute('aria-valuetext'), 'All days')
  for (const [index, count] of [1, 2, 4, 8, 16, 32].entries()) {
    await page.keyboard.press('ArrowRight')
    assert.equal(await scale.getAttribute('aria-valuenow'), String(index + 1))
    assert.equal(await scale.getAttribute('aria-valuetext'), count + '+ contributions')
    assert.equal(await hint.innerText(), await scale.getAttribute('aria-valuetext'))
    assert.equal(
      await page.locator('.cg-swatch[data-active]').getAttribute('data-minimum'),
      String(count),
    )
  }
  await page.keyboard.press('ArrowDown')
  assert.equal(await scale.getAttribute('aria-valuenow'), '5')
  await page.keyboard.press('Home')
  assert.equal(await muted.count(), 0)
  await page.keyboard.press('End')
  assert.ok((await muted.count()) > 0)
  await page.keyboard.press('Escape')
  assert.equal(await muted.count(), 0)
  assert.equal(await hint.count(), 0)
  await page.keyboard.press('Tab')
  assert.equal(await page.locator('.cg-legend :focus').count(), 0)
})

test('localized threshold hints stay reachable and leave the next card clear', async (t) => {
  for (const locale of ['es', 'ja']) {
    const page = await visit(t, '/' + locale, 900, 850)
    const card = page.locator('.quick-links')
    const scale = page.locator('.cg-scale')
    const hint = page.locator('.cg-hint')
    const before = await card.boundingBox()
    await page.locator('.cg-more').hover()
    const label = await scale.getAttribute('aria-valuetext')
    assert.match(label, /^32\+ /)
    assert.equal(await hint.innerText(), label)
    const box = await hint.boundingBox()
    assert.ok(before.y - box.y - box.height >= 12)
    assert.equal(
      await hint.evaluate((el) => getComputedStyle(el).color),
      await scale.evaluate((el) => getComputedStyle(el).color),
    )
    assert.deepEqual(await card.boundingBox(), before)
    await page.mouse.move(box.x + box.width - 6, box.y + box.height / 2, { steps: 12 })
    assert.equal(await hint.innerText(), label)
    await page.keyboard.press('Escape')
    assert.equal(await hint.count(), 0)
    assert.equal(await scale.getAttribute('aria-valuenow'), '0')
  }
})

test('theme changes switch foregrounds and surfaces together', async (t) => {
  for (const width of [390, 1440]) {
    const page = await visit(t, '/en', width)
    const header = width === 390 ? '.mobile-header' : '.sidebar'
    const toggle = page.locator(header + ' .theme-toggle')
    const before = await toggle.boundingBox()
    for (const theme of ['dark', 'light']) {
      await toggle.click()
      await page.waitForFunction((value) => document.documentElement.dataset.theme === value, theme)
      const transitions = await page.evaluate(
        (selector) =>
          [
            document.body,
            document.querySelector(selector),
            document.querySelector(selector + ' .theme-toggle'),
            document.querySelector('.contact-row a'),
          ]
            .flatMap((el) => el.getAnimations().map((a) => a.transitionProperty))
            .filter((property) => ['background-color', 'color'].includes(property)),
        header,
      )
      assert.deepEqual(transitions, [])
      assert.deepEqual(await toggle.boundingBox(), before)
    }
  }
})

test('direct day feedback takes precedence over a stored threshold', async (t) => {
  const page = await visit(t, '/en')
  const high = page.locator('.cg-scale')
  await high.focus()
  await page.keyboard.press('End')
  const day = page.locator('.cg-grid [data-muted][title^="0 "]').last()
  const opacity = () =>
    day.evaluate(async (el) => {
      await Promise.all(
        el
          .getAnimations()
          .filter((a) => a.transitionProperty === 'opacity')
          .map((a) => a.finished),
      )
      return getComputedStyle(el).opacity
    })
  assert.equal(await opacity(), '0.18')
  await day.focus()
  assert.equal(await opacity(), '1')
  await page.locator('.cg-summary').focus()
  assert.equal(await opacity(), '0.18')
  await day.hover()
  assert.equal(await opacity(), '1')
  await page.mouse.move(0, 0)
  assert.equal(await opacity(), '0.18')
  assert.equal(await high.getAttribute('aria-valuenow'), '6')
})

test('legend colors settle gradually and respect reduced motion', async (t) => {
  const page = await visit(t, '/en')
  const high = page.locator('.cg-swatch').last()
  const sample = () =>
    page.evaluate(() => {
      const day = document.querySelector('.cg-grid [data-contribution-date][title^="0 "]')
      const low = document.querySelector('.cg-swatch')
      return [day, low].map((el) => {
        const fade = el
          .getAnimations()
          .find((animation) => animation.transitionProperty === 'opacity')
        fade.pause()
        const duration = fade.effect.getTiming().duration
        const values = [0, 0.3, 0.6, 1].map((fraction) => {
          fade.currentTime = duration * fraction
          return Number(getComputedStyle(el).opacity)
        })
        fade.finish()
        return { duration, values }
      })
    })
  await high.hover()
  const attack = await sample()
  await page.mouse.move(0, 0)
  const release = await sample()
  for (const [index, { duration, values }] of attack.entries()) {
    assert.ok(values.every((value, i) => !i || value < values[i - 1]))
    assert.ok(release[index].duration > duration)
    assert.ok(release[index].values.every((value, i, a) => !i || value > a[i - 1]))
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await high.hover()
  assert.equal(
    await page
      .locator('.cg-grid [data-muted]')
      .first()
      .evaluate((el) => getComputedStyle(el).opacity),
    '0.18',
  )
  assert.equal(
    await page
      .locator('.cg-swatch')
      .first()
      .evaluate((el) => getComputedStyle(el).opacity),
    '0.3',
  )
})

test('copy confirms only the selected publication action without resizing', async (t) => {
  const page = await visit(t, '/en/publications', 360, 750)
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }),
  )
  await page.locator('.publication-entry summary').first().tap()
  const actions = page.locator('.publication-actions').first()
  const button = actions.locator('button').nth(1)
  const before = await actions.boundingBox()
  await button.tap()
  await button.locator('.copy-confirm:visible').waitFor()
  assert.equal(await actions.locator('.copy-confirm:visible').count(), 1)
  assert.deepEqual(await actions.boundingBox(), before)
  await button.locator('.copy-confirm').waitFor({ state: 'hidden' })
})

test('filtered project returns to the same card and respects reduced motion', async (t) => {
  const page = await visit(t, '/es/projects', 360, 800)
  await page.evaluate(() => {
    window.returnCards = []
    document.addEventListener('animationstart', (event) => {
      if (event.animationName === 'project-return') window.returnCards.push(event.target.pathname)
    })
  })
  const filters = page.locator('.project-filters button')
  const boxes = await filters.evaluateAll((buttons) =>
    buttons.map((button) => button.getBoundingClientRect()),
  )
  assert.equal(boxes[0].x, boxes[2].x)
  assert.equal(boxes[1].x, boxes[3].x)
  await filters.last().tap()
  await page.waitForURL('**/projects?topic=tooling')
  await settled(page)
  for (const motion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion: motion })
    await page.locator('a.project[href$="/navmemo"]').tap()
    await page.waitForURL('**/projects/navmemo')
    await settled(page)
    await page.locator('.transition-page-heading-action a').tap()
    await page.waitForURL('**/projects?topic=tooling')
    await settled(page)
    if (motion === 'no-preference') await page.waitForFunction(() => window.returnCards.length > 0)
    assert.deepEqual(await page.evaluate(() => window.returnCards), ['/es/projects/navmemo'])
  }
})

test('touch uses one sticky selection across days and thresholds', async (t) => {
  const page = await visit(t, '/en', 390, 844)
  const four = page.locator('.cg-swatch[data-minimum="4"]')
  const day = page.locator('.cg-grid [data-contribution-date]').last()
  const selected = page.locator('.cg-cell[aria-pressed=true], .cg-swatch[data-active]')
  const box = await four.boundingBox()
  const scale = await page.locator('.cg-scale').boundingBox()
  await page.touchscreen.tap(box.x + box.width / 2, scale.y + 1)
  assert.equal(await four.getAttribute('data-active'), 'true')
  assert.equal(await page.locator('.cg-hint').count(), 0)
  await four.tap()
  assert.equal(await selected.count(), 0)
  await four.tap()
  await day.tap()
  assert.equal(await day.getAttribute('aria-pressed'), 'true')
  assert.equal(await selected.count(), 1)
  await four.tap()
  assert.equal(await four.getAttribute('data-active'), 'true')
  assert.equal(await selected.count(), 1)
  await page.locator('.intro').first().tap()
  assert.equal(await selected.count(), 0)
})
