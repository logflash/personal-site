import { nextTick, onBeforeUnmount, onMounted } from 'vue'

// Canvas labels need the font before measurement. A slide may leave during the load.
export function onChartReady(init) {
  let disposed = false
  let cleanup
  onBeforeUnmount(() => {
    disposed = true
    cleanup?.()
  })
  onMounted(async () => {
    try {
      await document.fonts.load('12px "IBM Plex Sans"')
    } catch {
      // Use the browser's fallback font when the deck is offline.
    }
    if (!disposed) cleanup = init()
  })
}

export function useDelayedLayout(measure, delay) {
  let disposed = false
  let timer
  onBeforeUnmount(() => {
    disposed = true
    clearTimeout(timer)
  })
  return async () => {
    await nextTick()
    if (disposed) return
    clearTimeout(timer)
    timer = setTimeout(measure, delay)
  }
}
