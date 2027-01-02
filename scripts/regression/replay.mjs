import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { segmentBox } from '../../repos/glyphflux/src/timing.ts'
import {
  analyzePointerInput,
  compressTimeline,
  detectDoubleClicks,
} from '../../repos/gt-rrweb/src/replay/director.ts'
import {
  analyticsContext,
  baseUrl,
  observePage,
  installViolationObserver,
  pageViolations,
} from './browser.mjs'
import { assertAccessible } from './accessibility.mjs'

export async function assertRecordingReplay(browser, accessibilityScans) {
  const context = await analyticsContext(browser, {
    viewport: { width: 412, height: 915 },
    hasTouch: true,
    isMobile: true,
  })
  const page = await context.newPage()
  const problems = []
  const externalRequests = new Set()
  await installViolationObserver(page)
  await page.goto(`${baseUrl}/en/missing-page`, { waitUntil: 'networkidle' })
  // Chromium reports the intentional 404 main-document response as a console
  // error. Begin runtime observation after that expected response is complete.
  observePage(page, problems, externalRequests)

  const avatar = page.locator('.mobile-header .avatar-hold')
  const box = await avatar.boundingBox()
  assert.ok(box, 'the recording avatar must be visible')
  const pointer = {
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    button: 0,
    buttons: 1,
    clientX: box.x + box.width / 2,
    clientY: box.y + box.height / 2,
  }
  await avatar.dispatchEvent('pointerdown', pointer)
  await page.waitForTimeout(1150)
  await avatar.dispatchEvent('pointerup', { ...pointer, buttons: 0 })

  const stop = page.getByRole('button', { name: 'Stop recording' })
  await stop.waitFor({ state: 'visible', timeout: 30_000 })

  await page.locator('.not-found-home-link').click()
  await page.waitForURL(`${baseUrl}/en`)
  await page.locator('.pill-nav [data-section="contact"]').click()
  await page.waitForTimeout(250)

  await page.locator('.quick-links [data-font-morph="publications-title"]').click()
  await page.waitForURL(`${baseUrl}/en/publications`)
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-font-morph-active'))
  await page.locator('.identity-text-link').click()
  await page.waitForURL(`${baseUrl}/en`)
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-font-morph-active'))
  await page.evaluate(() => {
    window.__turns = []
    window.addEventListener('font-morph:record', ({ detail }) => {
      window.__turns.push(detail)
      window.__firstLayer ??= document.querySelector('.font-morph-layer')
    })
  })
  await page.locator('.pill-nav [data-page-link="publications"]').click()
  await page.waitForURL(`${baseUrl}/en/publications`)
  await page.waitForFunction(() => window.__turns.length === 1)
  await page.waitForTimeout(350)
  for (let i = 0; i < 6; i++) {
    if (i % 2) await page.goForward()
    else await page.goBack()
    await page.waitForURL(i % 2 ? `${baseUrl}/en/publications` : `${baseUrl}/en`)
    await page.waitForFunction((n) => window.__turns.length >= n, i + 2)
    assert.equal(
      await page.evaluate(
        () => window.__firstLayer === document.querySelector('.font-morph-layer'),
      ),
      true,
      'Back and Forward must keep the same live renderer',
    )
    // A reversal before the worker paints has zero duration and therefore
    // no midpoint to seek to. Keep each turn short, but let it paint.
    if (i < 5) {
      const transform = await page.evaluate(() => window.__firstLayer.style.transform)
      await page.waitForFunction(
        (previous) => window.__firstLayer.style.transform !== previous,
        transform,
      )
    }
  }
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-font-morph-active'))
  await page.locator('#cgm summary').click()
  await page.waitForTimeout(250)

  await stop.click()
  try {
    await page.locator('.replay-overlay-box #stage').waitFor({ state: 'visible', timeout: 45_000 })
  } catch (error) {
    const diagnostics = {
      violations: await pageViolations(page),
      problems,
      styles: await page.evaluate(() =>
        [...document.querySelectorAll('style')].map((style) => ({
          id: style.id,
          nonce: style.nonce,
          rules: style.sheet?.cssRules.length ?? null,
        })),
      ),
    }
    throw new Error(`Replay did not become visible: ${JSON.stringify(diagnostics)}`, {
      cause: error,
    })
  }
  await page.locator('#downloadJson svg').waitFor({ state: 'attached' })
  await page.locator('#darkToggle svg').waitFor({ state: 'attached' })

  const downloadStarted = page.waitForEvent('download')
  await page.locator('#downloadJson').click()
  const download = await downloadStarted
  const downloadPath = await download.path()
  assert.ok(downloadPath, 'the replay JSON download must complete')
  const recordedBundle = JSON.parse(await readFile(downloadPath, 'utf8'))
  // Export keeps original timestamps. Seek on the same clock as the player.
  const { isDirectedClick } = analyzePointerInput(recordedBundle.events)
  const timeline = compressTimeline(
    recordedBundle.events,
    detectDoubleClicks(recordedBundle.events, isDirectedClick),
    isDirectedClick,
  )
  const turns = timeline.filter(
    (event) => event.type === 5 && event.data?.tag === 'font-morph' && event.data.payload.segment,
  )
  assert.deepEqual(
    turns.map((event) => event.data.payload.segment.to),
    [0, 1, 0, 1, 0, 1],
  )
  const chain = timeline
    .filter((event) => event.type === 5 && event.data?.tag === 'font-morph')
    .slice(-7)
  assert.equal(chain[0].data.payload.segment, undefined, 'settled navigation starts a fresh path')
  for (const [index, { data, timestamp }] of turns.entries()) {
    assert.ok(data.payload.segment.from > 0 && data.payload.segment.from < 1)
    assert.ok(
      Math.abs(timestamp - chain[index].timestamp - data.payload.segment.previousElapsed) < 0.01,
      'replay must retain the time to the last painted frame',
    )
  }
  const backdropEvents = await page.locator('dialog[open]').evaluate((dialog, recording) => {
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(
      new File([JSON.stringify(recording)], 'recording.json', { type: 'application/json' }),
    )
    return ['dragover', 'drop'].map((type) => {
      const event = new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true })
      dialog.dispatchEvent(event)
      return event.defaultPrevented
    })
  }, recordedBundle)
  assert.deepEqual(
    backdropEvents,
    [true, true],
    'backdrop file drops must never navigate the browser',
  )
  for (const key of ['publications-title', 'publications-title::topbar']) {
    assert.ok(
      recordedBundle.events.some(
        (event) =>
          event.type === 5 && event.data?.tag === 'font-morph' && event.data.payload?.key === key,
      ),
      `recording must preserve the ${key} source`,
    )
  }
  assert.ok(
    recordedBundle.events.some((event) => event.type === 5 && event.data?.tag === 'font-morph'),
    'Publications navigation must record the compact font-morph event',
  )
  const snapshotRoot = recordedBundle.events.find((event) => event.type === 2)?.data?.node
  const snapshotNodes = snapshotRoot ? [snapshotRoot] : []
  let missingHeadingNode
  while (snapshotNodes.length > 0) {
    const node = snapshotNodes.pop()
    if (node?.type === 3 && node.textContent === 'Sorry, page not found.') {
      missingHeadingNode = node
      break
    }
    snapshotNodes.push(...(node?.childNodes ?? []))
  }
  assert.ok(missingHeadingNode, 'the initial 404 heading must be present in the snapshot')
  assert.equal(
    recordedBundle.overlay.ja[missingHeadingNode.id],
    'すみません。リンク先は利用できません。',
    'the recorded 404 heading must be available in the Japanese overlay',
  )

  const track = page.locator('#track')
  const trackBox = await track.boundingBox()
  assert.ok(trackBox, 'the replay scrubber must be measurable')
  const scrubTo = async (fraction) => {
    const clientX = trackBox.x + trackBox.width * fraction
    const clientY = trackBox.y + trackBox.height / 2
    const pointer = { pointerId: 7, pointerType: 'mouse', clientX, clientY, buttons: 1 }
    await track.dispatchEvent('pointerdown', pointer)
    await track.dispatchEvent('pointerup', { ...pointer, buttons: 0 })
    await page.waitForTimeout(350)
  }

  // Confirm that the compact events actually reconstruct painted Glyphflux
  // frames inside the modal, not merely that their JSON payloads were saved.
  for (const locale of ['en', 'es', 'ja']) {
    await page.locator(`#flags button[data-loc="${locale}"]`).click()
    await scrubTo(0)
    await page.locator('#playBtn').click()
    await page.waitForFunction(
      () => {
        const canvas = document.querySelector('#director canvas[data-font-morph-renderer="sdf"]')
        if (!canvas?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false
        const context = canvas.getContext('2d')
        if (!context || !canvas.width || !canvas.height) return false
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
        return pixels.some((value, index) => index % 4 === 3 && value > 0)
      },
      null,
      { timeout: 30_000 },
    )
    await page.locator('#playBtn').click()
    const firstTime = timeline[0].timestamp
    const duration = timeline.at(-1).timestamp - firstTime
    for (const [index, turn] of turns.entries()) {
      const { segment, source, target, duration: leg } = turn.data.payload
      const end = turns[index + 1]?.timestamp ?? turn.timestamp + leg
      assert.ok(end > turn.timestamp, `Turn ${index} needs a painted frame before reversal`)
      const time = (turn.timestamp + end) / 2
      await scrubTo((time - firstTime) / duration)
      const center = await page
        .locator('#director canvas[data-font-morph-renderer="sdf"]')
        .evaluate((canvas) => {
          const { width, height } = canvas
          const { data } = canvas.getContext('2d').getImageData(0, 0, width, height)
          let left = width,
            right = -1,
            top = height,
            bottom = -1
          for (let i = 0; i < width * height; i++) {
            if (data[4 * i + 3] < 32) continue
            left = Math.min(left, i % width)
            right = Math.max(right, i % width)
            top = Math.min(top, Math.floor(i / width))
            bottom = Math.max(bottom, Math.floor(i / width))
          }
          if (right < 0) return null
          // Glyphflux paints into a translated, cropped canvas. Compare its ink
          // in the replay viewport's coordinates, just like the recorded boxes.
          const layer = canvas.getBoundingClientRect()
          const frame = canvas.closest('#director').getBoundingClientRect()
          return [
            (layer.left - frame.left + ((left + right + 1) / (2 * width)) * layer.width) /
              frame.width,
            (layer.top - frame.top + ((top + bottom + 1) / (2 * height)) * layer.height) /
              frame.height,
          ]
        })
      assert.ok(center, `Interrupted ${locale} replay must have visible ink`)
      if (locale === 'en') {
        const box = segmentBox(
          (time - turn.timestamp) / leg,
          segment,
          (segment.to ? target : source).rect,
        )
        assert.ok(
          Math.abs(center[0] - box.left - box.width / 2) < box.width / 8 &&
            Math.abs(center[1] - box.top - box.height / 2) < box.height / 3,
          `Turn ${index}: ink at ${center}, expected within ${JSON.stringify(box)}`,
        )
      }
      const publications = await page.frameLocator('#player iframe').locator('#cgm').count()
      assert.equal(
        publications,
        segment.to,
        `The destination page must already match the moving heading in ${locale}`,
      )
    }
    console.log(`Replay reconstructed a visible Glyphflux frame: ${locale}.`)
  }
  await page.locator('#flags button[data-loc="en"]').click()
  const replayDocument = page.frameLocator('#player iframe')
  await scrubTo(0)
  assert.equal(await replayDocument.locator('.not-found').count(), 1)
  assert.equal(
    await replayDocument.locator('.not-found h2').textContent(),
    'Sorry, page not found.',
  )

  const japaneseFlag = page.locator('#flags button[data-loc="ja"]')
  await japaneseFlag.click()
  await page.waitForTimeout(1_000)
  assert.equal(await japaneseFlag.getAttribute('class'), 'active')
  assert.equal(
    await replayDocument.locator('.not-found h2').textContent(),
    'すみません。リンク先は利用できません。',
  )

  // The route mutation may land at the recording's final timestamp; 99.9%
  // is not guaranteed to include it when the recording is short.
  await scrubTo(1)
  assert.equal(await replayDocument.locator('.not-found').count(), 0)
  assert.equal(await replayDocument.locator('#publications').count(), 1)
  assert.equal(await replayDocument.locator('.transition-page-title').textContent(), '発表論文')
  assert.equal(await replayDocument.locator('#cgm').evaluate((element) => element.open), true)
  const paper = replayDocument.locator('#cgm .resume-entry-details a')
  assert.equal((await paper.innerText()).trim(), '論文を開く')
  assert.equal(await paper.locator('svg.link-arrow[aria-hidden="true"] path').count(), 1)

  assert.deepEqual(await pageViolations(page), [], 'recording and replay must not violate the CSP')
  assert.deepEqual([...externalRequests], [], 'recording and replay must stay on the app origin')
  assert.deepEqual(problems, [], 'recording and replay must not report runtime errors')
  if (accessibilityScans)
    await assertAccessible(page, 'recording replay dialog', { sandboxedReplay: true })
  await page.locator('.replay-close').focus()
  // Make the pointer leave the stage so keyboard focus must reveal the controls.
  await page.mouse.move(0, 0)
  const visited = new Set()
  for (let index = 0; index < 20; index += 1) {
    await page.keyboard.press('Tab')
    // A native modal allows a stop in browser chrome. The very next Tab
    // must return to the dialog, never to the document behind it.
    if (await page.evaluate(() => !document.hasFocus() && document.activeElement === document.body))
      await page.keyboard.press('Tab')
    assert.equal(
      await page.evaluate(() => {
        const el = document.activeElement
        return (
          document.hasFocus() &&
          !!el.closest('dialog[open]') &&
          !el.matches('iframe') &&
          el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
        )
      }),
      true,
      'replay focus must stay on visible dialog controls outside the recorded iframe',
    )
    visited.add(
      await page.evaluate(() => document.activeElement.id || document.activeElement.className),
    )
  }
  assert.ok(visited.has('playBtn') && visited.has('replay-close'))
  await page.locator('.replay-close').focus()
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'detached' })
  const tools = page.locator('.mobile-header .identity-tools')
  const open = tools.getByRole('button', { name: 'Open recording', exact: true })
  await open.focus()
  await tools.locator('input[type="file"]').setInputFiles({
    name: 'recording.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(recordedBundle)),
  })
  await page.locator('dialog[open] #stage').waitFor({ timeout: 45_000 })
  await page.locator('.replay-close').click()
  assert.equal(
    await open.evaluate((el) => el === document.activeElement),
    true,
    'closing replay restores its opener',
  )
  await context.close()
}
