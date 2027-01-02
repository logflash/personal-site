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

test('legend previews, pins and clears contribution ranges', async (t) => {
  const page = await visit(t, '/en')
  const legend = page.locator('.cg-legend button')
  const muted = page.locator('.cg-grid [data-muted]')
  await legend.nth(2).hover()
  assert.ok((await muted.count()) > 0)
  await page.mouse.move(0, 0)
  assert.equal(await muted.count(), 0)
  await legend.first().focus()
  await page.keyboard.press('Tab')
  assert.ok((await muted.count()) > 0)
  await page.keyboard.press('Enter')
  assert.equal(await legend.nth(1).getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('Escape')
  assert.equal(await muted.count(), 0)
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
