import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

// Mirror each SDF draw into an uncropped reference in the same frame.
// Compare alpha, allowing for subpixel rounding in Canvas2D drawImage.
function mirror() {
  // Repaint each worker request on the full viewport, then mirror the
  // main-thread coverage corrections on top of that reference.
  const frames = new WeakMap()
  const submitted = new Map()
  const post = Worker.prototype.postMessage
  let draw
  Worker.prototype.postMessage = function (packet, ...args) {
    if (packet.input?.fields) {
      draw = window.createPainter(packet.input.fields, (n) => new OffscreenCanvas(n, n))
      if (!this.monitor) {
        this.monitor = true
        const next = this.onmessage
        this.onmessage = (e) => {
          const job = submitted.get(e.data.id)
          if (job && e.data.result) frames.set(e.data.result, job)
          submitted.delete(e.data.id)
          next(e)
        }
      }
    }
    if (packet.input?.frame) submitted.set(packet.id, { frame: packet.input.frame, draw })
    return post.call(this, packet, ...args)
  }
  const painting = new WeakMap()
  const proto = CanvasRenderingContext2D.prototype
  const { setTransform, drawImage } = proto
  const refs = new WeakMap()
  window.samples = []
  proto.setTransform = function (...args) {
    setTransform.apply(this, args)
    if (this.canvas.dataset.fontMorphRenderer !== 'sdf' || args.length !== 6) return
    const [dpr, , , , dx, dy] = args
    const width = Math.round(innerWidth * dpr)
    const height = Math.round(innerHeight * dpr)
    let ref = refs.get(this)
    if (!ref) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      ref = canvas.getContext('2d', { willReadFrequently: true })
      refs.set(this, ref)
    }
    ref.resetTransform()
    ref.globalAlpha = 1
    ref.globalCompositeOperation = 'source-over'
    ref.clearRect(0, 0, width, height)
    const job = painting.get(this)
    if (job) {
      ref.surface ??= new OffscreenCanvas(width, height)
      job.draw(ref.surface.getContext('2d'), { ...job.frame, x: 0, y: 0 })
      const bitmap = ref.surface.transferToImageBitmap()
      drawImage.call(ref, bitmap, 0, 0)
      bitmap.close()
      painting.delete(this)
    }
    queueMicrotask(() => {
      const w = this.canvas.width
      const h = this.canvas.height
      const full = ref.getImageData(0, 0, width, height).data
      const small = this.getImageData(0, 0, w, h).data
      let lost = 0,
        ink = 0,
        difference = 0,
        coverage = 0
      for (let y = 0, i = 3; y < height; y++) {
        for (let x = 0; x < width; x++, i += 4) {
          if (full[i]) ink++
          coverage += full[i]
          if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) {
            if (full[i]) lost++
          } else difference += Math.abs(full[i] - small[((y + dy) * w + x + dx) * 4 + 3])
        }
      }
      samples.push({
        worker: !!job,
        spring: job && (job.frame.tx !== 0 || job.frame.ty !== 0),
        lost,
        ink,
        drift: difference / Math.max(1, coverage),
        area: (w * h) / (width * height),
      })
    })
    ref.origin = [dx, dy]
  }
  proto.drawImage = function (...args) {
    if (frames.has(args[0])) {
      painting.set(this, frames.get(args[0]))
      return drawImage.apply(this, args)
    }
    const ref = refs.get(this)
    if (ref) {
      const { a, b, c, d, e, f } = this.getTransform()
      const [dx, dy] = ref.origin
      ref.setTransform(a, b, c, d, e - dx, f - dy)
      ref.globalAlpha = this.globalAlpha
      ref.globalCompositeOperation = this.globalCompositeOperation
      drawImage.apply(ref, args)
    }
    drawImage.apply(this, args)
  }
}

// Hold one bitmap across a history traversal. A new spring must start
// immediately and the superseded bitmap must be closed without painting.
async function delayedTurn() {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    hasTouch: true,
  })
  p.setDefaultTimeout(12000)
  await p.addInitScript(() => {
    window.turns = []
    window.bits = 0
    window.bad = 0
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (packet, ...args) {
      if (packet.input?.frame && window.bits === 3) {
        scrollBy({ top: 90, behavior: 'instant' })
      }
      if (packet.input?.fields && !this.hooked) {
        this.hooked = true
        const next = this.onmessage
        this.onmessage = (e) => {
          if (e.data.result instanceof ImageBitmap && ++window.bits === 5) {
            window.held = e.data.result
            window.release = () => next(e)
            return
          }
          next(e)
        }
      }
      return post.call(this, packet, ...args)
    }
    const draw = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      if (args[0] === window.held) window.bad++
      return draw.apply(this, args)
    }
    addEventListener('font-morph:record', (e) => window.turns.push(e.detail.segment))
  })
  await p.goto(base + '/en', { waitUntil: 'networkidle', timeout: 60000 })
  await p.locator('.quick-links [data-font-morph="projects-title"]').tap()
  await p.waitForFunction(() => window.held)
  assert.ok(await p.evaluate(() => scrollY > 80))
  await p.goBack()
  await p.waitForFunction(() => window.turns.length >= 2 && window.bits >= 7)
  await p.evaluate(() => window.release())
  await p.goForward()
  await p.waitForFunction(() => window.turns.length >= 3)
  await p.waitForFunction(() => !document.documentElement.hasAttribute('data-font-morph-active'))
  const result = await p.evaluate(() => ({
    stalePaints: window.bad,
    heldWidth: window.held.width,
    directions: window.turns.slice(1).map((turn) => turn.to),
    velocity: window.turns[1].motion.phaseVelocity,
    vertical: window.turns[1].motion.velocity.top,
  }))
  assert.equal(result.stalePaints, 0)
  assert.equal(result.heldWidth, 0)
  assert.deepEqual(result.directions, [0, 1])
  assert.ok(result.velocity > 0)
  assert.ok(Math.abs(result.vertical) < 10, 'Scroll delta leaked into spring velocity')
  assert.equal(await p.locator('.font-morph-blend-root').count(), 0)
  await p.close()
  console.log('Delayed frame discarded across spring reversals.')
}

async function scrollDuringMorph() {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2.625,
    hasTouch: true,
  })
  await p.addInitScript(() => {
    const read = CanvasRenderingContext2D.prototype.getImageData
    window.reads = 0
    window.jobs = 0
    CanvasRenderingContext2D.prototype.getImageData = function (...args) {
      if (window.jobs) window.reads++
      return read.apply(this, args)
    }
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (message, ...args) {
      const frame = message.input?.frame
      if (frame) {
        window.jobs++
        if (frame.outlineProgress < 0.55) {
          scrollBy({ top: 2, behavior: 'instant' })
        } else if (!window.shift) {
          // Hold a late frame across a scroll. Both the displayed bitmap and
          // its replacement should move with the nearly settled heading.
          const next = this.onmessage
          this.onmessage = (event) => {
            if (event.data.id !== message.id) return next(event)
            this.onmessage = next
            const canvas = document.querySelector('canvas.font-morph-layer')
            const top = canvas.getBoundingClientRect().top
            const before = scrollY
            scrollBy({ top: 32, behavior: 'instant' })
            // No scroll event or animation callback has run yet. The browser
            // must be able to move this layer while JavaScript is busy.
            const immediate = canvas.getBoundingClientRect().top - top
            requestAnimationFrame(() => {
              const moved = scrollY - before
              const held = canvas.getBoundingClientRect().top - top
              next(event)
              setTimeout(() => {
                const offset =
                  canvas.getBoundingClientRect().top -
                  (frame.y * innerHeight) / Math.round(innerHeight * frame.ratio)
                window.shift = { moved, immediate, held, offset }
              }, 0)
            })
          }
        }
      }
      return post.call(this, message, ...args)
    }
  })
  await p.goto(base + '/ja', { waitUntil: 'networkidle', timeout: 60000 })
  await p.locator('.quick-links [data-font-morph="projects-title"]').tap()
  await p.waitForFunction(
    () => window.jobs && !document.documentElement.hasAttribute('data-font-morph-active'),
  )
  const stats = await p.evaluate(() => ({
    reads: window.reads,
    jobs: window.jobs,
    shift: window.shift,
  }))
  console.log('Scroll during worker frames', stats)
  assert.equal(stats.reads, 0, 'Scrolling triggered synchronous pixel calibration')
  assert.ok(
    Math.abs(stats.shift.immediate + stats.shift.moved) < 1,
    'The heading waited for JavaScript before following the page',
  )
  assert.ok(
    Math.abs(stats.shift.held + stats.shift.moved) < 4,
    'Displayed bitmap froze during scroll',
  )
  assert.ok(stats.shift?.moved > 20 && Math.abs(stats.shift.offset + stats.shift.moved) < 4)
  await p.close()
}

const base = process.env.EXPERIMENT_BASE_URL ?? 'http://localhost:4242'
const browser = await chromium.launch({ channel: process.env.TEST_BROWSER ?? 'chrome' })
try {
  await scrollDuringMorph()
  await delayedTurn()
  for (const [locale, width, dpr] of [
    ['en', 390, 3],
    ['es', 375, 2.625],
    ['ja', 360, 2],
    ['en', 1365, 1],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height: 844 },
      deviceScaleFactor: dpr,
      hasTouch: true,
    })
    p.setDefaultTimeout(10000)
    await p.addInitScript(mirror)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(base + '/' + locale, { waitUntil: 'networkidle', timeout: 45000 })
    await p.evaluate(async () => {
      window.createPainter = (await import('/repos/glyphflux/src/paint.ts')).createPainter
    })
    const wait = async () => {
      await p.waitForFunction(() => samples.length > 0)
      await p.waitForFunction(
        () => !document.documentElement.hasAttribute('data-font-morph-active'),
      )
    }
    const report = async (spring = false) => {
      const frames = await p.evaluate(() => window.samples.splice(0))
      const where = `${p.url()} at ${width}px`
      assert.ok(
        frames.some((f) => f.ink > 0 && f.area < 0.5),
        where,
      )
      assert.ok(
        frames.some((f) => f.worker),
        'missing worker ' + where,
      )
      if (spring)
        assert.ok(
          frames.some((f) => f.spring),
          'missing spring ' + where,
        )
      for (const f of frames) {
        assert.equal(f.lost, 0, where)
        // Allow subpixel rounding inside the canvas, never missing ink outside it.
        assert.ok(f.drift < 0.005, `${where} relative alpha difference ${f.drift}`)
      }
      assert.deepEqual(errors, [])
      console.log(where, frames.length, 'frames passed')
    }
    await p.locator('.quick-links [data-font-morph="projects-title"]').tap()
    await wait()
    await report()
    await p.waitForTimeout(800)
    const link = p.locator('.project [data-font-morph="safety-title"]')
    await link.scrollIntoViewIfNeeded()
    await p.waitForTimeout(400)
    await link.tap()
    await wait()
    await report()
    await p.goBack()
    await p.waitForFunction(() => samples.length >= 4)
    await p.goForward()
    await p.waitForURL('**/projects/safety')
    await wait()
    assert.equal(await p.locator('.font-morph-blend-root').count(), 0)
    await report(true)
    await p.close()
  }
} finally {
  await browser.close()
}
