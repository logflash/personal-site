import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import AxeBuilder from '@axe-core/playwright'
import { checkSolarWiring } from './regression/solar-wiring.mjs'
import { switchLocaleInPlace } from './regression/locale.mjs'

const baseUrl = process.env.EXPERIMENT_BASE_URL ?? 'http://localhost:5174'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []

// Tracks stop at arrival, but the icons remain in the airspace. Check the
// rendered footprint (including rotors), not just the physical collision radius.
const { avoidance } = JSON.parse(await readFile('src/data/astar.json', 'utf8'))
for (let frame = 0; frame < Math.max(...avoidance.map((path) => path.length)); frame++) {
  const positions = avoidance.map((path) => path[Math.min(frame, path.length - 1)])
  for (const [i, [x, y]] of positions.entries()) {
    for (const [u, v] of positions.slice(i + 1)) {
      assert.ok(Math.hypot(x - u, y - v) > 2.3, `Overlapping drones at frame ${frame}`)
    }
  }
}

async function settled(page) {
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-font-morph-active'))
  await page.evaluate(() => document.fonts.ready)
}

async function accessible(page, label) {
  await settled(page)
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  assert.deepEqual(
    results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) })),
    [],
    label,
  )
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    `${label}: horizontal overflow`,
  )
}

// Direct links must render the filtered list before hydration, including
// on a first visit with no saved history or JavaScript.
async function checkProjectLinks(locale) {
  const page = await browser.newPage({ javaScriptEnabled: false })
  for (const [topic, index, count] of [
    ['ml-robotics', 1, 6],
    ['systems', 2, 3],
    ['tooling', 3, 5],
    ['unknown', 0, 14],
  ]) {
    const response = await page.goto(`${baseUrl}/${locale}/projects?topic=${topic}`)
    assert.equal(response.status(), 200)
    assert.equal(
      await page.locator('.project-filters button').nth(index).getAttribute('aria-pressed'),
      'true',
    )
    assert.equal(await page.locator('.project:visible').count(), count)
    for (const destination of [
      `/${locale}/projects/navmemo`,
      `/${locale}/projects/mojilint`,
      `/${locale}/projects/glyphflux`,
      `/${locale}/projects/gt-rrweb`,
      `/${locale}/projects/slideshows`,
    ]) {
      assert.equal(
        await page.locator(`a.project[href="${destination}"]:visible`).count(),
        topic === 'tooling' || topic === 'unknown' ? 1 : 0,
      )
    }
    assert.equal(
      await page.locator(`a.project[href="/${locale}/projects/hart-mac"]:visible`).count(),
      topic === 'systems' || topic === 'tooling' ? 0 : 1,
    )
    assert.equal(
      await page.locator('link[rel="canonical"]').getAttribute('href'),
      `https://ianhenriques.com/${locale}/projects`,
    )
  }
  await page.close()
}

function timetablePosition(list) {
  const bounds = list.getBoundingClientRect()
  const express = list.querySelector('[data-departure="20"]')
  const previous = express.previousElementSibling
  const time = document.createRange()
  time.selectNodeContents(previous.querySelector('time'))
  const text = time.getBoundingClientRect()
  // Replay may scale the whole iframe. Compare offsets in the list's CSS pixels.
  return {
    y: list.scrollTop,
    cut: (bounds.top - text.top) / text.height,
    top: ((express.getBoundingClientRect().top - bounds.top) * list.clientHeight) / bounds.height,
    partial:
      previous.getBoundingClientRect().top < bounds.top &&
      previous.getBoundingClientRect().bottom > bounds.top,
    open: express.querySelector('details').open,
  }
}

async function checkLottieSeeking(page) {
  await page.goto(`${baseUrl}/en/resume/general-translation#lottie`)
  const slider = page.locator('#lottie input')
  await page.waitForSelector('#lottie input:enabled')
  const thumb = page.locator('#lottie .gt-range i')
  assert.equal(await slider.inputValue(), '650')
  await slider.press('Home')
  assert.equal(await thumb.evaluate((el) => el.style.left), '0%')
  const chart = page.locator('.gt-chart')
  await slider.fill('421')
  const direct = await chart.screenshot()
  for (const value of ['1000', '0', '975', '12', '421']) await slider.fill(value)
  assert.ok(direct.equals(await chart.screenshot()), 'Seeking changed the same Lottie frame')

  const old = await chart.locator(':scope > div').elementHandle()
  await page.locator('#lottie button[lang="ja"]').click()
  await slider.fill('782')
  await page.waitForFunction((el) => !el.isConnected, old)
  assert.equal(await slider.inputValue(), '782')
  assert.equal(await thumb.evaluate((el) => el.style.left), '78.2%')
  const toggle = page.locator('#lottie .gt-transport button')
  const track = () =>
    slider.evaluate((el) => {
      const { left, width } = el.getBoundingClientRect()
      return [left, width]
    })
  const paused = await track()
  await toggle.click()
  assert.deepEqual(await track(), paused)
  await toggle.click()
  assert.deepEqual(await track(), paused)
}

async function checkToolPages(page, locale, width) {
  for (const id of [
    'navmemo',
    'mojilint',
    'glyphflux',
    'pacbot',
    'solar',
    'pqueue',
    'astar',
    'hart-mac',
    'interp',
    'fmri',
    'timeskip',
    'safety',
  ]) {
    await page.locator(`.project [data-font-morph="${id}-title"]`).click()
    await page.waitForURL(`${baseUrl}/${locale}/projects/${id}`)
    await page.locator('.tool-demo').first().waitFor()
    await settled(page)
    const length = await page.evaluate(() => history.length)
    if (id === 'hart-mac') {
      const slider = page.locator('.hart-controls input')
      await slider.fill('14')
      await page.locator('.hart-controls button').click()
      await page.waitForFunction(
        () => document.querySelector('.hart-controls input').valueAsNumber < 14,
      )
      await slider.fill('11')
      assert.equal(await page.locator('.hart-pair b').last().innerText(), '36 × 36')
      const replay = page.locator('.hart-replay button')
      assert.equal(await replay.last().getAttribute('aria-pressed'), 'true')
      await replay.first().click()
      assert.equal(await page.locator('.hart-cross').count(), 0)
      await replay.last().click()
      assert.equal(await page.locator('.hart-cross').count(), 2)
      for (const [i, count] of [1296, 1152, 1024].entries()) {
        await page.locator('.hart-prune button').nth(i).click()
        assert.equal(
          (await page.locator('.hart-mask path').getAttribute('d')).split('M').length - 1,
          count,
        )
      }
      const bars = await page
        .locator('.hart-guidance rect')
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().right))
      const target = await page.locator('.hart-target span').boundingBox()
      const center = target.x + target.width / 2
      assert.ok(bars[1] > center && center > bars[2])
    } else if (id === 'interp') {
      const demo = page.locator('.ip-demo')
      const time = demo.locator('input')
      await time.fill('96')
      const side = await demo.locator('.ip-commands').innerText()
      const before = await demo.locator('.ip-camera').innerHTML()
      await time.fill('155')
      assert.notEqual(await demo.locator('.ip-commands').innerText(), side)
      assert.notEqual(await demo.locator('.ip-camera').innerHTML(), before)
      await demo.locator('button').click()
      await page.waitForFunction(() => document.querySelector('.ip-demo input').valueAsNumber > 155)
      await time.fill('96')
      const layers = page.locator('.ip-blocks button')
      assert.equal(await layers.count(), 12)
      for (const button of await page.locator('.ip-chain .tool-switch button').all()) {
        await button.click()
        for (const i of [0, 6, 7, 9, 11]) {
          await layers.nth(i).click()
          assert.equal(await layers.nth(i).getAttribute('aria-pressed'), 'true')
          assert.match(await page.locator('.ip-readout > b').innerText(), new RegExp(i + '$'))
        }
      }
      const clips = new Set()
      for (const button of await page.locator('.ip-robot button').all()) {
        await button.click()
        clips.add(await page.locator('.ip-example a').getAttribute('href'))
      }
      assert.equal(clips.size, 3)
    } else if (id === 'fmri') {
      const visits = page.locator('.fm-visits button')
      assert.equal(await visits.count(), 8)
      for (let i = 0; i < 8; i++) {
        await visits.nth(i).click()
        const counts = await page.locator('.fm-split strong').first().innerText()
        assert.equal(
          counts.match(/\d+/g).reduce((sum, n) => sum + Number(n), 0),
          7,
        )
        assert.equal(
          await page.locator('.fm-split strong span').last().innerText(),
          await visits.nth(i).locator('.fm-time').innerText(),
        )
      }
      const arrows = page.locator('.fm-picker button')
      await arrows.first().click()
      await arrows.last().click()
      const names = new Set()
      for (let i = 0; i < 18; i++) {
        names.add(await page.locator('.fm-picker b').innerText())
        assert.ok(await page.locator('.fm-brains [data-active=true]').count())
        await arrows.last().click()
      }
      assert.equal(names.size, 18)
    } else if (id === 'timeskip') {
      const plan = page.locator('.ts-plan')
      const slider = plan.locator('input')
      const play = plan.locator('.ts-controls button')
      const path = plan.locator('polyline').first()
      await slider.fill('0')
      const initial = await path.getAttribute('points')
      await play.click()
      await page.waitForFunction(() => document.querySelector('.ts-plan input').valueAsNumber > 1)
      await play.click()
      assert.notEqual(await path.getAttribute('points'), initial)
      await plan.locator('button').first().click()
      await slider.press('End')
      assert.equal(await plan.locator('svg g[transform]').count(), 1)
      await plan.locator('button').nth(1).click()
      assert.equal(await plan.locator('svg g[transform]').count(), 0)
      const rates = page.locator('.ts-rates')
      assert.match(await rates.locator('td').last().innerText(), /78/)
      await rates.locator('button').first().click()
      assert.match(await rates.locator('td').last().innerText(), /52/)
      const sweep = page.locator('.ts-guidance')
      for (const [i, steps] of [126, 111, 83].entries()) {
        await sweep.locator('button').nth(i).click()
        assert.equal(await sweep.locator('b').innerText(), String(steps))
        assert.equal(await sweep.locator('svg g[transform]').count(), i === 2 ? 1 : 0)
      }
    } else if (id === 'safety') {
      const demo = page.locator('.safety-example')
      const sizes = await demo.locator('.safety-controls button').evaluateAll((buttons) => {
        const measure = () =>
          buttons.flatMap((button) =>
            Array.from(button.querySelectorAll('svg'), (icon) => {
              const { width, height } = icon.getBoundingClientRect()
              return [width, height]
            }),
          )
        const original = measure()
        for (const button of buttons) button.style.fontSize = '85%'
        const scaled = measure()
        for (const button of buttons) button.style.removeProperty('font-size')
        return [...original, ...scaled]
      })
      assert.deepEqual(sizes, Array(16).fill([16, 16]))
      const height = await demo.evaluate((el) => el.offsetHeight)
      for (const move of [0, 1]) {
        await demo.locator('button').nth(move).click()
        for (const reply of [0, 1, 2, 3]) {
          await demo.locator('.safety-controls button').nth(reply).click()
          assert.equal(await demo.locator('strong').innerText(), move ? '4 / 4' : '3 / 4')
          const shown = demo.locator('.safety-caption > div').nth(move ? 2 : reply ? 1 : 0)
          assert.equal(await shown.getAttribute('aria-hidden'), 'false')
          assert.equal(await demo.evaluate((el) => el.offsetHeight), height)
        }
      }
      const results = page.locator('.safety-results')
      assert.match(await results.locator('td').last().innerText(), /51[.,]9/)
      await results.locator('button').last().click()
      assert.match(await results.locator('td').last().innerText(), /100[.,]0/)
      const playback = page.locator('.safety-loop button')
      await playback.scrollIntoViewIfNeeded()
      const label = await playback.innerText()
      await playback.click()
      assert.notEqual(await playback.innerText(), label)
    } else if (id === 'astar') {
      const flight = page.locator('.flight')
      await flight.locator('button').last().click()
      assert.equal(await flight.locator('input').inputValue(), '30')
      assert.match(await flight.locator('.flight-caption').innerText(), /5[.,]73/)
      await flight.locator('button').first().click()
      assert.equal(await flight.locator('input').inputValue(), '30')
      assert.equal(await flight.locator('.flight-track > path').count(), 1)
      const speed = page.locator('.flight-model input')
      await speed.fill('0')
      assert.match(await page.locator('.flight-model b').innerText(), /17[.,]96/)
      await speed.fill('5')
      assert.match(await page.locator('.flight-model b').innerText(), /17[.,]29/)
      await page.locator('.scan button').last().click()
      assert.equal(await page.locator('.scan line').count(), 36)
      const steps = page.locator('.search-tree .tool-switch button')
      await steps.nth(1).click()
      assert.equal(await page.locator('.tree-calc span').last().innerText(), '62 = 39 + 8 + 15')
      await steps.last().click()
      assert.equal(await page.locator('.score-row[data-best=true] button').innerText(), '67')
      assert.equal(await page.locator('.flight-rates tbody tr').count(), 5)
    } else if (id === 'pqueue') {
      const repo = page.locator('#code a[href="https://github.com/logflash/Priority-Queue-Accel"]')
      assert.equal(await repo.getAttribute('target'), '_blank')
      const architecture = page.locator('.heap-architecture')
      assert.deepEqual(await architecture.locator('[data-slot="1"]').allTextContents(), [
        '81',
        '87',
      ])
      const mode = page.locator('.heap-demo > .tool-switch:first-child button')
      const cycle = page.locator('#heap-cycle')
      const heap = () =>
        page
          .locator('.heap-demo .heap-tree [data-slot]')
          .evaluateAll((nodes) =>
            nodes
              .sort((a, b) => a.dataset.slot - b.dataset.slot)
              .map((node) => Number(node.innerText)),
          )
      assert.equal(await cycle.inputValue(), '1')
      const expected = [96, 64, 87, 38, 52, 81, 47, 21, 12, 32, 18, 59, 73]
      for (const [i, count] of [8, 6].entries()) {
        await mode.nth(i).click()
        assert.equal(await cycle.getAttribute('max'), String(count))
        for (let tick = 1; tick <= count; tick++) {
          await cycle.fill(String(tick))
          const values = await heap()
          assert.equal(values[0], tick === count ? 96 : tick >= 4 ? 87 : 81)
          assert.equal(values.includes(96), tick >= count - 3)
          assert.equal(await page.locator('.heap-signal .current').innerText(), String(tick))
          assert.equal(
            await page.locator('.heap-strip .busy[data-current]').count(),
            i && (tick === 3 || tick === 4) ? 2 : 1,
          )
          if (tick === 4) {
            assert.equal(values[5], i ? 96 : 73)
            assert.equal(await page.locator('.heap-demo [marker-end]').count(), i + 1)
          }
        }
        assert.deepEqual(await heap(), expected)
      }
      await cycle.fill('3')
      await page.locator('.heap-controls button').last().click()
      await mode.first().click()
      assert.equal(await cycle.inputValue(), '4')
      assert.equal((await heap()).includes(96), false)
      const chart = page.locator('.queue-performance')
      for (const [i, levels] of [4, 6, 9].entries()) {
        await chart.locator('button').nth(i).click()
        const totals = chart.locator('.queue-schedule .queue-stat > span')
        assert.deepEqual(
          (await totals.allTextContents()).map((s) => parseInt(s, 10)),
          [levels * 4, levels + 6],
        )
        assert.equal(await chart.locator('.busy').count(), levels * 8)
      }
      await page.goBack()
      await page.locator('.project-filters').waitFor()
      await settled(page)
      await page.goForward()
      await cycle.waitFor()
      await settled(page)
      assert.equal(await cycle.inputValue(), '4')
      assert.equal(await chart.locator('button').last().getAttribute('aria-pressed'), 'true')
      assert.equal(await mode.first().getAttribute('aria-pressed'), 'true')
    } else if (id === 'solar') {
      await checkSolarWiring(page)
      const circuit = page.locator('.solar-circuit')
      const controls = circuit.locator(':scope > .tool-switch button')
      const height = await circuit.evaluate((el) => el.offsetHeight)
      for (const [index, trace] of ['gate', 'feed', 'return', 'sensor'].entries()) {
        await controls.nth(index).click()
        assert.ok(await circuit.locator(`.solar-sheet .solar-${trace}`).first().isVisible())
        assert.equal(await circuit.evaluate((el) => el.offsetHeight), height)
      }
      await circuit.locator('.solar-zoom').click()
      const viewer = circuit.getByRole('dialog')
      await viewer.locator('.tool-switch button').nth(1).click()
      assert.ok(await viewer.locator('.solar-feed').isVisible())
      await page.keyboard.press('Escape')
      await viewer.waitFor({ state: 'hidden' })
      const build = page.locator('.solar-build')
      for (const i of [1, 0, 2]) {
        await build.locator('button').nth(i).click()
        assert.equal(await build.getAttribute('data-part'), String(i))
      }
      const trials = page.locator('.solar-trials')
      for (const [i, power] of [9.8, 16, 10.7, 8.25].entries()) {
        await trials.locator('button').nth(i).click()
        assert.equal(
          await trials.locator('tbody tr').first().locator('td').last().innerText(),
          power + ' mW',
        )
      }
      const slider = page.locator('.solar-duty input')
      for (const duty of ['4', '100', '38']) {
        await slider.fill(duty)
        assert.equal(await page.locator('.solar-duty output').innerText(), duty + '%')
        assert.match(await page.locator('.solar-readings strong').innerText(), /\d+ mW/)
      }
      await page.goBack()
      await page.locator('.project-filters').waitFor()
      await settled(page)
      await page.goForward()
      await circuit.waitFor()
      await settled(page)
      assert.equal(await controls.nth(1).getAttribute('aria-pressed'), 'true')
      assert.equal(await slider.inputValue(), '38')
      assert.equal(await build.getAttribute('data-part'), '2')
      assert.equal(await trials.locator('button').last().getAttribute('aria-pressed'), 'true')
    } else if (id === 'pacbot') {
      const diagram = page.locator('.pac-diagram')
      const controls = diagram.locator('button')
      const height = await diagram.evaluate((el) => el.offsetHeight)
      const coverage = await diagram.locator('.pac-ceiling > path').evaluateAll((paths) =>
        paths.map((path) =>
          path
            .getAttribute('d')
            .split('M')
            .slice(1)
            .map((line) => line.split('L')[1]),
        ),
      )
      assert.deepEqual(
        coverage.map((markers) => markers.length),
        [4, 4],
      )
      assert.equal(new Set(coverage.flat()).size, 6)
      assert.deepEqual(coverage[0].slice(2), coverage[1].slice(0, 2))
      assert.equal(await diagram.locator('.pac-ghost').count(), 4)
      assert.equal(
        (await diagram.locator('.pac-pellets').getAttribute('d')).split('M').length - 1,
        177,
      )
      const projector = diagram.getByRole('switch')
      assert.ok(await projector.isChecked())
      assert.equal(await diagram.locator('.pac-beam').count(), 1)
      await projector.click()
      assert.equal(await diagram.locator('.pac-ghost:visible').count(), 0)
      assert.equal(await diagram.locator('.pac-pellets').isVisible(), false)
      for (const i of [1, 0, 1]) {
        await controls.nth(i).click()
        assert.equal(await diagram.locator('.pac-beam').count(), 0)
        assert.equal(await diagram.locator('.pac-ghost:visible').count(), i ? 4 : 0)
        assert.equal(await diagram.locator('.pac-pellets').isVisible(), Boolean(i))
        assert.equal(await controls.nth(i).getAttribute('aria-pressed'), 'true')
        assert.equal(await diagram.evaluate((el) => el.offsetHeight), height)
        if (i) assert.equal(await diagram.locator('.pac-ceiling').isVisible(), false)
        else await diagram.locator('.pac-ceiling').waitFor()
      }
      const flow = page.locator('.pac-system')
      assert.equal(await flow.locator('.pac-node > h4').count(), 6)
      await diagram.locator('.pac-coordinates span').first().waitFor()
      assert.deepEqual(await diagram.locator('.pac-coordinates span').allTextContents(), [
        '0',
        '15',
        '30',
      ])
      const messages = await flow.locator('.pac-message').allTextContents()
      assert.match(messages[0], /\(5, 18\).*3/)
      assert.match(messages[1], /159/)
      await page.goBack()
      await page.locator('.project-filters').waitFor()
      await settled(page)
      await page.goForward()
      await diagram.waitFor()
      await settled(page)
      assert.equal(await controls.last().getAttribute('aria-pressed'), 'true')
    } else if (id === 'navmemo') {
      const train = page.locator('.train-list')
      const express = train.locator('[data-departure="20"]')
      const arrows = page.locator('.train-arrows button')
      const hint = page.locator('.timetable .tool-notes')
      const position = () => train.evaluate(timetablePosition)
      await page.locator('.train-list[data-position]').waitFor()
      const initial = await position()
      assert.ok(initial.cut > 0.2 && initial.cut < 0.8)
      for (const open of [true, false]) {
        if (open) await express.locator('summary').click()
        const before = await position()
        assert.equal(before.open, open)
        assert.ok(Math.abs(before.top - initial.top) <= 1)
        await express.locator('button').click()
        await page.locator('.train-route').waitFor()
        assert.match(await hint.innerText(), /10:15/)
        await arrows.first().click()
        const back = await position()
        assert.equal(await page.locator(':focus').getAttribute('id'), 'train-20')
        assert.equal(back.open, open)
        assert.ok(back.partial && Math.abs(back.top - before.top) <= 1)
        await arrows.nth(1).click()
        assert.ok(await page.locator('.train-heading button:focus').count())
        assert.doesNotMatch(await hint.innerText(), /10:15/)
        await page.locator('.train-heading button').click()
        assert.equal(await train.locator('[data-departure="15"]').count(), 1)
        const restored = await position()
        assert.equal(restored.open, open)
        assert.ok(restored.y > before.y)
        assert.ok(Math.abs(restored.top - before.top) <= 1)
        await express.locator('summary').click()
        await arrows.first().click()
        await arrows.first().click()
        assert.equal((await position()).open, open)
        await arrows.nth(1).click()
        await arrows.nth(1).click()
        assert.equal((await position()).open, !open)
        const nextLocale = locale === 'es' ? 'ja' : 'es'
        await page.locator('.train-toolbar select').selectOption(nextLocale)
        await page.locator(`.timetable [lang="${nextLocale}"] .train-list`).waitFor()
        assert.equal((await position()).open, !open)
        assert.ok(Math.abs((await position()).top - before.top) <= 1)
        assert.equal(await page.locator('html').getAttribute('lang'), locale)
        await train.locator('[data-departure="30"] button').click()
        assert.doesNotMatch(await hint.innerText(), /10:15/)
        await page.locator('.train-heading button').click()
        assert.doesNotMatch(await hint.innerText(), /10:15/)
        assert.equal(await train.locator('[data-departure="15"]').count(), 1)
        await arrows.last().click()
        assert.equal(await train.locator('[data-departure="15"]').count(), 0)
        assert.equal((await position()).y, initial.y)
      }
      // A user-chosen offset must win over the reset preview, even when
      // expanding the preceding departure shifts the selected train down.
      await train.evaluate((el) => (el.scrollTop += 11))
      await train.locator('[data-departure="5"] summary').click()
      const moved = await position()
      await express.locator('button').press('Enter')
      assert.ok(
        await page.locator('.train-heading button').evaluate((el) => el === document.activeElement),
      )
      await page.keyboard.press('Enter')
      assert.ok(await express.locator('button').evaluate((el) => el === document.activeElement))
      assert.ok(Math.abs((await position()).top - moved.top) <= 1)
      await arrows.last().click()
      await train.evaluate((el) => (el.scrollTop = 0))
      const lastVisible = train.locator('[data-departure="40"] button')
      const rowOffset = () =>
        lastVisible.evaluate(
          (el) =>
            el.getBoundingClientRect().top - el.closest('.train-list').getBoundingClientRect().top,
        )
      const originalOffset = await rowOffset()
      await lastVisible.press('Enter')
      await page.keyboard.press('Enter')
      assert.ok(Math.abs((await rowOffset()) - originalOffset) <= 1)
      assert.ok(await lastVisible.evaluate((button) => document.activeElement === button))
      await arrows.last().click()
    } else if (id === 'mojilint') {
      const next = page.locator('.orbit-demo .tool-nav button').last()
      for (let step = 0; step < 7; step++) await next.click()
      assert.match(await page.locator('.orbit-source').innerText(), /no unclassified text/)
      for (const [index, play] of ['Play', 'Reproducir', '再生'].entries()) {
        await page.locator('.orbit-languages button').nth(index).click()
        assert.equal(await page.locator('.orbit-actions button').first().innerText(), play)
        assert.equal((await page.locator('.orbit-logo').innerText()).trim(), 'Orbit')
      }
      await next.click()
      assert.match(await page.locator('.orbit-source').innerText(), /literal/)
    } else {
      await page.locator('.glyph-track[data-rendered]').waitFor()
      await page.locator('.glyph-demo button').last().click()
      await page.locator('.glyph-track[data-progress="1000"]').waitFor()
      await page.locator('.glyph-range input').fill('850')
      assert.equal(await page.locator('.glyph-range output').innerText(), '85%')
      const selection = page.locator('.glyph-selection')
      await selection.scrollIntoViewIfNeeded()
      const box = await selection.boundingBox()
      await page.mouse.move(box.x + 2, box.y + box.height / 2)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2, { steps: 8 })
      await page.mouse.up()
      assert.equal(
        await page.evaluate(() => getSelection().toString().trim()),
        await selection.innerText(),
      )
      await page.evaluate(() => getSelection().removeAllRanges())
    }
    await accessible(page, `${locale} ${width} ${id}`)
    assert.equal(await page.evaluate(() => history.length), length)
    await page.goBack()
    await page.locator('.project-filters').waitFor()
    await settled(page)
    assert.equal(await page.locator('.tool-artwork').count(), 0)
  }
}

try {
  for (const locale of process.argv.includes('--replay-only') ? [] : ['en', 'es', 'ja']) {
    await checkProjectLinks(locale)
    for (const width of [1440, 320]) {
      const context = await browser.newContext({
        viewport: { width, height: 1000 },
        reducedMotion: width === 320 ? 'reduce' : 'no-preference',
      })
      await context.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async (text) => {
              window.__copied = text
            },
          },
        })
        window.__morphs = []
        addEventListener('font-morph:record', (event) => window.__morphs.push(event.detail))
      })
      const page = await context.newPage()
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(`${baseUrl}/${locale}/projects`, { waitUntil: 'networkidle' })
      const initialLength = await page.evaluate(() => history.length)
      const filters = page.locator('.project-filters button')
      const firstYearGap = () =>
        page
          .locator('.project-group:visible h3')
          .first()
          .evaluate(
            (heading) =>
              heading.getBoundingClientRect().top -
              document.querySelector('.project-count').getBoundingClientRect().bottom,
          )
      await settled(page)
      const expectedGap = await firstYearGap()
      for (const [index, count] of [14, 6, 3, 5].entries()) {
        await filters.nth(index).click()
        const topic = ['', 'ml-robotics', 'systems', 'tooling'][index]
        await page.waitForURL(`${baseUrl}/${locale}/projects${topic ? '?topic=' + topic : ''}`)
        await page.waitForFunction(
          (i) =>
            document.querySelectorAll('.project-filters button')[i].getAttribute('aria-pressed') ===
            'true',
          index,
        )
        assert.equal(await page.locator('.project:visible').count(), count)
        assert.equal(await firstYearGap(), expectedGap)
        assert.equal(await filters.nth(index).getAttribute('aria-pressed'), 'true')
        assert.equal(await page.evaluate(() => history.length), initialLength + index)
        assert.match(await page.locator('.project-count').innerText(), new RegExp(`${count} / 14`))
        for (const group of await page.locator('.project-group:visible').all())
          assert.ok(await group.locator('.project:visible').count())
      }
      await page.reload({ waitUntil: 'networkidle' })
      assert.equal(await page.locator('.project:visible').count(), 5)
      await filters.first().focus()
      await page.keyboard.press('Enter')
      await page.waitForURL(`${baseUrl}/${locale}/projects`)
      await page.waitForFunction(
        () =>
          document.querySelector('.project-filters button').getAttribute('aria-pressed') === 'true',
      )
      assert.equal(await page.evaluate(() => history.length), initialLength + 4)
      assert.equal(await page.locator('.project:visible').count(), 14)
      await accessible(page, `${locale} ${width} projects`)
      if (locale === 'en' && width === 1440)
        await page.screenshot({ path: '.gt-experiment-projects.png', fullPage: true })
      await checkToolPages(page, locale, width)
      if (locale === 'en' && width === 320) await checkLottieSeeking(page)

      await page.goto(`${baseUrl}/${locale}/publications#cgm`, { waitUntil: 'networkidle' })
      const preprint = page.locator('#cgm[open]')
      const cgmUrl = 'https://arxiv.org/abs/2612.43702v1'
      assert.equal(await preprint.locator('a').getAttribute('href'), cgmUrl)
      await preprint.locator('.publication-actions button').first().click()
      assert.ok((await page.evaluate(() => window.__copied)).endsWith(cgmUrl))
      await preprint.locator('.publication-actions button').nth(1).click()
      const cgmBibtex = await page.evaluate(() => window.__copied)
      assert.match(cgmBibtex, /^@misc\{henriques2026cgm,/)
      assert.ok(cgmBibtex.includes('eprint = {2612.43702v1}'))
      assert.ok(cgmBibtex.includes(cgmUrl))
      assert.equal(cgmBibtex.match(/ and /g).length, 11)
      await accessible(page, `${locale} ${width} preprint`)
      await page.goto(`${baseUrl}/${locale}/publications#sweetdeep`, { waitUntil: 'networkidle' })
      assert.equal(await page.locator('#sweetdeep').getAttribute('open'), '')
      const buttons = page.locator('#sweetdeep .publication-actions button')
      await buttons.nth(0).click()
      assert.match(await page.evaluate(() => window.__copied), /Henriques, I\..+Jha, N\. K\./)
      assert.match(
        await page.evaluate(() => window.__copied),
        /https:\/\/doi.org\/10.48550\/arXiv.2512.03471/,
      )
      await buttons.nth(1).click()
      const bibtex = await page.evaluate(() => window.__copied)
      assert.match(bibtex, /^@misc\{henriques2025sweetdeep,/)
      assert.match(bibtex, /archivePrefix = \{arXiv\}/)
      assert.equal(bibtex.match(/ and /g).length, 13)
      assert.equal(await page.locator('.citation-text').count(), 0)
      await buttons.nth(2).click()
      assert.equal(
        await page.evaluate(() => window.__copied),
        `${baseUrl}/${locale}/publications#sweetdeep`,
      )
      await page.evaluate(() => {
        document.execCommand = () => false
        navigator.clipboard.writeText = async () => {
          throw new Error('Permission denied')
        }
      })
      await buttons.nth(1).click()
      await page.waitForFunction(() => document.activeElement?.matches('.citation-text'))
      assert.equal(
        await page.locator('.citation-text').evaluate((el) => el.selectionEnd - el.selectionStart),
        bibtex.length,
      )
      await accessible(page, `${locale} ${width} citation`)
      if (locale === 'en' && width === 1440)
        await page.screenshot({ path: '.gt-experiment-citation.png', fullPage: true })

      await page.goto(`${baseUrl}/${locale}`, { waitUntil: 'networkidle' })
      await page.locator('.colophon > summary').click()
      const specimen = page.locator('.type-specimen')
      await specimen.click()
      await settled(page)
      assert.equal(await page.locator('.specimen-serif').count(), 1)
      await specimen.click()
      await settled(page)
      assert.equal(await page.locator('.specimen-sans').count(), 1)
      if (width === 1440) {
        const morphs = await page.evaluate(() => window.__morphs)
        assert.equal(morphs.length, 2, 'the specimen must perform real Glyphflux morphs')
        assert.ok(
          morphs.every(
            (morph) =>
              morph.key === 'colophon-specimen' &&
              morph.source.translationHash &&
              morph.target.translationHash,
          ),
        )
      }
      await accessible(page, `${locale} ${width} colophon light`)
      await page.locator('.theme-toggle:visible').click()
      await page.waitForTimeout(300)
      await accessible(page, `${locale} ${width} colophon dark`)
      if (width === 320 && locale === 'ja')
        await page.screenshot({ path: '.gt-experiment-japanese-mobile.png', fullPage: true })
      console.log(
        `Passed ${locale} at ${width}px: filters, citations, clipboard fallback, deep link, type specimen, accessibility, themes.`,
      )
      await context.close()
    }
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`${baseUrl}/en`, { waitUntil: 'networkidle' })
  await page.locator('.colophon > summary').click()
  await page.locator('.colophon-record').click()
  const stop = page.getByRole('button', { name: 'Stop recording', exact: true })
  await stop.waitFor({ state: 'visible', timeout: 30000 })
  await page.locator('.type-specimen').click()
  await settled(page)
  await page.waitForTimeout(300)
  await page.locator('.type-specimen').click()
  await settled(page)
  await page.locator('.quick-links [data-font-morph="projects-title"]').click()
  await page.waitForURL(`${baseUrl}/en/projects`)
  await settled(page)
  await page.locator('.project-filters button').nth(3).click()
  await page.waitForTimeout(400)
  await stop.click()
  await page.locator('.replay-overlay-box #stage').waitFor({ state: 'visible', timeout: 45000 })
  const downloadStarted = page.waitForEvent('download')
  await page.locator('#downloadJson').click()
  const download = await downloadStarted
  const bundle = JSON.parse(await readFile(await download.path(), 'utf8'))
  await writeFile('.gt-experiment-recording.json', JSON.stringify(bundle))
  assert.equal(
    bundle.events.filter(
      (event) =>
        event.type === 5 &&
        event.data?.tag === 'font-morph' &&
        event.data.payload?.key === 'colophon-specimen',
    ).length,
    2,
  )
  const track = page.locator('#track')
  const scrub = async (fraction) => {
    await track.evaluate((element, position) => {
      for (const type of ['pointerdown', 'pointerup']) {
        const box = element.getBoundingClientRect()
        element.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerId: 7,
            pointerType: 'mouse',
            clientX: position === 0 ? box.left - 1 : box.right + 1,
            clientY: box.top + box.height / 2,
            buttons: type === 'pointerdown' ? 1 : 0,
          }),
        )
      }
    }, fraction)
    await page.waitForTimeout(350)
  }
  const frame = page.frameLocator('#player iframe')
  for (const [locale, title] of [
    ['en', 'About this site'],
    ['es', 'Acerca de este sitio'],
    ['ja', 'このサイトについて'],
  ]) {
    await page.locator(`#flags button[data-loc="${locale}"]`).click()
    await scrub(0)
    assert.equal(await frame.locator('.colophon > summary').innerText(), title)
    await page.locator('#playBtn').click()
    await page.waitForFunction(
      () => {
        const canvas = document.querySelector('#director canvas[data-font-morph-renderer="sdf"]')
        if (!canvas?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false
        const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data
        return pixels?.some((value, index) => index % 4 === 3 && value > 0)
      },
      null,
      { timeout: 30000 },
    )
    await page.locator('#playBtn').click()
    await scrub(1)
    assert.equal(await frame.locator('.project:visible').count(), 5)
    assert.equal(await frame.locator('a.project[href$="/projects/mojilint"]:visible').count(), 1)
    assert.equal(
      await frame.locator('.project-filters button').nth(3).getAttribute('aria-pressed'),
      'true',
    )
    console.log(
      `Passed ${locale} recording: translated colophon, painted Glyphflux replay, project filter state, seeking.`,
    )
  }
  await page.locator('.replay-close').focus()
  await page.keyboard.press('Escape')
  await page.locator('.replay-overlay').waitFor({ state: 'hidden' })
  // Start outside the demo so seeking has to reconstruct its nested scroller.
  await page.locator('.avatar-hold:visible').first().hover()
  await page.mouse.down()
  await stop.waitFor({ timeout: 30000 })
  await page.mouse.up()
  await page.locator('.project [data-font-morph="navmemo-title"]').click()
  await page.locator('.train-list').waitFor()
  await settled(page)
  await page.locator('[data-departure="20"] summary').click()
  await page.locator('.train-toolbar select').selectOption('es')
  await page.locator('[data-train-language="es"] .train-list').waitFor()
  const recorded = await page.locator('.train-list').evaluate(timetablePosition)
  assert.ok(recorded.partial)
  await page.locator('[data-departure="20"] button').click()
  await page.locator('.train-heading button').click()
  await page.waitForTimeout(400)
  await stop.click()
  await page.locator('.replay-overlay-box #stage').waitFor({ timeout: 45000 })
  for (const locale of ['en', 'es', 'ja']) {
    await page.locator(`#flags button[data-loc="${locale}"]`).click()
    await scrub(0)
    await scrub(1)
    const train = frame.locator('.train-list')
    assert.equal(await frame.locator('.train-toolbar select').inputValue(), 'es')
    assert.equal(await frame.locator('.train-heading').innerText(), 'Salidas')
    const replayed = await train.evaluate(timetablePosition)
    assert.ok(replayed.open && replayed.partial)
    assert.ok(Math.abs(replayed.top - recorded.top) <= 1)
  }
  await page.locator('.replay-close').focus()
  await page.keyboard.press('Escape')
  await page.locator('.replay-overlay').waitFor({ state: 'hidden' })
  await page.goBack()
  await page.locator('.project-filters').waitFor()
  await settled(page)
  await page.locator('.project [data-font-morph="gt-rrweb-title"]').click()
  const demo = page.locator('.walkthrough-demo')
  const record = demo.locator('.colophon-record')
  await record.waitFor()
  await settled(page)
  await record.click()
  await demo.locator('.record-stop').waitFor()
  const forecast = demo.frameLocator('.forecast-frame')
  await forecast.getByText('Tokyo').click()
  const toggle = page.locator('.theme-toggle:visible')
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
  const original = await theme()
  await toggle.click()
  assert.notEqual(await theme(), original)
  assert.equal(await forecast.locator('html').getAttribute('data-theme'), await theme())
  await toggle.click()
  await switchLocaleInPlace(page, 'ja')
  await demo.locator('.record-stop').waitFor()
  assert.equal(await forecast.locator('.forecast-temp').innerText(), '19°')
  await forecast.getByText('°F').click()
  assert.ok(await page.locator('.identity-tools button').first().isDisabled())
  await record.click()
  await demo.locator('#flags button.active[data-loc="ja"]').waitFor()
  await page.waitForFunction(() => {
    const doc = document.querySelector('.walkthrough-demo iframe')?.contentDocument
    return doc?.body?.innerText.includes('小雨') && doc.body.innerText.includes('66°')
  })
  assert.equal(await page.evaluate(() => typeof window.gtRecorder), 'undefined')
  await switchLocaleInPlace(page, 'en')
  await demo.locator('#flags button.active[data-loc="en"]').waitFor()
  await demo.locator('#flags button[data-loc="ja"]').click()
  await demo.locator('.forecast-close').click()

  // A whole-site capture must see only the passive forecast.
  const avatar = page.locator('.avatar-hold:visible').first()
  await avatar.hover()
  await page.mouse.down()
  try {
    await stop.waitFor({ timeout: 15000 })
  } finally {
    await page.mouse.up()
  }
  assert.ok(await record.isDisabled())
  assert.equal(await demo.locator('iframe').count(), 0)
  await stop.click()
  await page.waitForSelector('.replay-overlay #player iframe')
  await page.waitForFunction(() => {
    const doc = document.querySelector('.replay-overlay #player iframe')?.contentDocument
    return doc?.querySelector('.walkthrough-demo .forecast') != null
  })
  assert.equal(await frame.locator('.walkthrough-demo iframe').count(), 0)
  await page.locator('.replay-close').click()
  await record.click()
  await demo.locator('.record-stop').waitFor()
  await page.goBack()
  await page.locator('.project-filters').waitFor()
  assert.ok(await page.locator('.identity-tools button').first().isEnabled())
  console.log('Passed isolated demo capture, localized replay and navigation cleanup.')

  await page.goto(`${baseUrl}/en/projects/glyphflux`, { waitUntil: 'networkidle' })
  await avatar.hover()
  await page.mouse.down()
  try {
    await stop.waitFor({ timeout: 20000 })
  } finally {
    await page.mouse.up()
  }
  const controls = page.locator('.glyph-demo button')
  await controls.last().click()
  await page.waitForTimeout(180)
  await controls.first().click()
  await page.waitForTimeout(160)
  await page.locator('.glyph-range input').fill('365')
  await page.waitForTimeout(400)
  await stop.click()
  await page.locator('.replay-overlay-box #stage').waitFor({ timeout: 45000 })
  for (const [locale, word] of [
    ['en', 'Projects'],
    ['es', 'Proyectos'],
    ['ja', 'プロジェクト'],
  ]) {
    await page.locator(`#flags button[data-loc="${locale}"]`).click()
    await scrub(0)
    await page.locator('#playBtn').click()
    await page.waitForFunction(() => document.querySelector('#played')?.style.width === '100%')
    await frame.locator('.glyph-track[data-rendered][data-progress="365"]').waitFor()
    assert.equal(await frame.locator('.glyph-start').innerText(), word)
    assert.equal(await frame.locator('.glyph-end').innerText(), word)
    assert.equal(await frame.locator('.glyph-range input').inputValue(), '365')
    assert.ok(
      await page.locator('#director canvas.tool-artwork').evaluate((canvas) =>
        canvas
          .getContext('2d')
          .getImageData(0, 0, canvas.width, canvas.height)
          .data.some((v, i) => i % 4 === 3 && v > 0),
      ),
    )
  }
  console.log('Passed interrupted controlled morph and translated replay.')
  await page.locator('.replay-close').click()

  await page.goto(`${baseUrl}/ja/projects/gt-rrweb`, { waitUntil: 'networkidle' })
  await record.click()
  await demo.locator('.record-stop').waitFor()
  await forecast.getByText('東京').click()
  const madrid = forecast.getByText('マドリード')
  const hit = await madrid.evaluate((el) => ({
    x: Math.round(el.clientWidth * 0.8),
    y: Math.round(el.clientHeight * 0.3),
  }))
  await madrid.click({ position: hit })
  await record.click()
  await page.waitForFunction(
    () => document.querySelector('.walkthrough-demo #played')?.style.width === '100%',
  )
  for (const language of ['es', 'en', 'ja']) {
    await demo.locator(`#flags button[data-loc="${language}"]`).click()
    await page.waitForFunction(() => {
      const player = document.querySelector('.walkthrough-demo')
      const iframe = player.querySelector('iframe')
      const target = iframe.contentDocument.querySelector('.forecast-tabs [aria-pressed="true"]')
      const rect = target.getBoundingClientRect()
      const box = iframe.getBoundingClientRect()
      const scale = box.width / iframe.clientWidth
      const cursor = player.querySelector('#cursor').getBoundingClientRect()
      const x = ((cursor.left - box.left) / scale - rect.left) / rect.width
      const y = ((cursor.top - box.top) / scale - rect.top) / rect.height
      return Math.abs(x - 0.8) < 0.04 && Math.abs(y - 0.3) < 0.05
    })
  }
  console.log('Passed relative click positioning across translated button sizes.')
  await context.close()
  assert.deepEqual(errors, [], 'browser errors')
} finally {
  await browser.close()
}
