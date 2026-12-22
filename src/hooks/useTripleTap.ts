import { useRef, type PointerEvent } from 'react'

const TAP_INTERVAL_MS = 450
const TAP_DURATION_MS = 300

export function openShortcut(path: '/headshot.png' | '/repo') {
  // Detach the opener before navigating, while retaining a handle for focus.
  const tab = window.open('about:blank', '_blank')
  if (!tab) return
  tab.opener = null
  tab.focus()
  tab.location.replace(path)
}

export function useTripleTap(path: '/headshot.png' | '/repo') {
  const taps = useRef({ count: 0, lastAt: 0, startedAt: null as number | null })
  const reset = () => {
    taps.current.count = 0
    taps.current.startedAt = null
  }
  const begin = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || event.ctrlKey || event.metaKey) {
      reset()
      return false
    }
    taps.current.startedAt = event.timeStamp
    return true
  }
  const finish = (event: PointerEvent) => {
    const state = taps.current
    const start = state.startedAt
    state.startedAt = null
    if (start === null) return
    if (
      !event.isPrimary ||
      event.ctrlKey ||
      event.metaKey ||
      event.timeStamp - start > TAP_DURATION_MS
    ) {
      reset()
      return
    }
    state.count = event.timeStamp - state.lastAt <= TAP_INTERVAL_MS ? state.count + 1 : 1
    state.lastAt = event.timeStamp
    if (state.count === 3) {
      reset()
      openShortcut(path)
    }
  }
  // Touch pointers leave the element after each tap, even without movement.
  const leave = () => {
    taps.current.startedAt = null
  }
  return { begin, finish, leave, reset }
}
