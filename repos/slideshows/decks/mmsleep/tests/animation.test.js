import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectScope, nextTick, ref } from 'vue'
import { createTweens } from '../../../shared/tweens.js'
import { useClickTracks, useTweens } from '../../../shared/useTweens.js'

function clock() {
  let time = 0
  let id = 0
  const frames = new Map()
  return {
    requestFrame(callback) {
      frames.set(++id, callback)
      return id
    },
    cancelFrame(key) {
      frames.delete(key)
    },
    now: () => time,
    advance(ms) {
      time += ms
      const pending = [...frames.values()]
      frames.clear()
      for (const callback of pending) callback(time)
    },
    pending: () => frames.size,
  }
}

test('reverses from the current value and cancels the previous direction', () => {
  const driver = clock()
  const { tween } = createTweens(driver)
  const value = ref(0)
  tween(value, 1, 1000)
  driver.advance(400)
  assert.equal(value.value, 0.4)
  tween(value, 0, 400)
  assert.equal(driver.pending(), 1)
  driver.advance(200)
  assert.equal(value.value, 0.2)
  driver.advance(200)
  assert.equal(value.value, 0)
  assert.equal(driver.pending(), 0)
})

test('independent channels retain their own durations', () => {
  const driver = clock()
  const { tween } = createTweens(driver)
  const a = ref(0)
  const b = ref(0)
  tween(a, 1, 600)
  tween(b, 1, 2400)
  driver.advance(600)
  assert.equal(a.value, 1)
  assert.equal(b.value, 0.25)
  assert.equal(driver.pending(), 1)
  driver.advance(1800)
  assert.equal(b.value, 1)
  assert.equal(driver.pending(), 0)
})

test('instant restoration cancels a pending animation before any frame', () => {
  const driver = clock()
  const { tween } = createTweens(driver)
  const value = ref(0)
  tween(value, 1, 900)
  tween(value, 0.75, 900, true)
  assert.equal(value.value, 0.75)
  assert.equal(driver.pending(), 0)
  driver.advance(2000)
  assert.equal(value.value, 0.75)
})

test('zero duration and unchanged targets do not schedule frames', () => {
  const driver = clock()
  const { tween } = createTweens(driver)
  const value = ref(0)
  tween(value, 1, 0)
  assert.equal(value.value, 1)
  tween(value, 1, 900)
  assert.equal(driver.pending(), 0)
})

function installClock(t) {
  const driver = clock()
  const originalRequest = globalThis.requestAnimationFrame
  const originalCancel = globalThis.cancelAnimationFrame
  globalThis.requestAnimationFrame = driver.requestFrame
  globalThis.cancelAnimationFrame = driver.cancelFrame
  t.after(() => {
    if (originalRequest) globalThis.requestAnimationFrame = originalRequest
    else delete globalThis.requestAnimationFrame
    if (originalCancel) globalThis.cancelAnimationFrame = originalCancel
    else delete globalThis.cancelAnimationFrame
  })
  t.mock.method(performance, 'now', driver.now)
  return driver
}

test('click tracks restore deep links, ignore unrelated clicks and reverse mid-sweep', async (t) => {
  const driver = installClock(t)
  const scope = effectScope()
  t.after(() => scope.stop())
  const clicks = ref(2)
  const progress = scope.run(() => useClickTracks(clicks, { proportional: true })(2, 1000))
  assert.equal(progress.value, 1)
  clicks.value = 1
  await nextTick()
  driver.advance(250)
  assert.equal(progress.value, 0.75)
  clicks.value = 0
  await nextTick()
  driver.advance(250)
  assert.equal(progress.value, 0.5)
  clicks.value = 2
  await nextTick()
  driver.advance(500)
  assert.equal(progress.value, 1)
  assert.equal(driver.pending(), 0)
})

test('disposing a Vue scope cancels every channel', (t) => {
  const driver = installClock(t)
  const scope = effectScope()
  const a = ref(0)
  const b = ref(0)
  scope.run(() => {
    const tween = useTweens()
    tween(a, 1, 900)
    tween(b, 1, 1600)
  })
  assert.equal(driver.pending(), 2)
  scope.stop()
  assert.equal(driver.pending(), 0)
  driver.advance(3000)
  assert.equal(a.value, 0)
  assert.equal(b.value, 0)
})
