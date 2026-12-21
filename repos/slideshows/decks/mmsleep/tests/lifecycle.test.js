import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRenderer, h } from 'vue'
import { onChartReady, useDelayedLayout } from '../composables/useChartLifecycle.js'

// Exercise actual Vue mount/unmount hooks without a browser or chart canvas.
function mount(setup) {
  const renderer = createRenderer({
    createElement: () => ({}),
    insert() {},
    remove() {},
  })
  const app = renderer.createApp({
    setup() {
      setup()
      return () => h('div')
    },
  })
  app.mount({})
  return () => app.unmount()
}

function fontLoad(t) {
  const { promise, resolve } = Promise.withResolvers()
  globalThis.document = { fonts: { load: () => promise } }
  t.after(() => {
    delete globalThis.document
  })
  return resolve
}

test('a chart is disposed exactly once, even if another slide mounts before fonts load', async (t) => {
  const loaded = fontLoad(t)
  const events = []
  function slide(name) {
    return mount(() =>
      onChartReady(() => {
        events.push('init ' + name)
        return () => events.push('destroy ' + name)
      }),
    )
  }
  const leaveFirst = slide('first')
  leaveFirst()
  const leaveSecond = slide('second')
  loaded()
  await Promise.resolve()
  leaveSecond()
  assert.deepEqual(events, ['init second', 'destroy second'])
})

test('unmount cancels measurements both before and after the next Vue tick', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let measure
  let calls = 0
  const leave = mount(() => {
    measure = useDelayedLayout(() => calls++, 50)
  })
  await Promise.all([measure(), measure()])
  t.mock.timers.tick(50)
  assert.equal(calls, 1)
  await measure()
  const pending = measure()
  leave()
  await pending
  t.mock.timers.tick(100)
  assert.equal(calls, 1)
})
