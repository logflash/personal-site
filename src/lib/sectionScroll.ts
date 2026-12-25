import { capturePosition, type ReadingPosition } from './pageMemory'
import { pageScroller, scrollGeometry, syncScrollControls } from './pageScroll'

let releaseTrip: (() => void) | undefined
let motion: { destination: ReadingPosition; stop: () => void } | undefined

export function sectionDestination() {
  return motion?.destination
}

export function stopSectionScroll() {
  motion?.stop()
  releaseTrip?.()
}

export function readingTop(position: ReadingPosition, scroller = pageScroller()) {
  if (position.section) {
    const target = scroller.ownerDocument.getElementById(position.section)
    if (target) {
      const distance = scrollGeometry(scroller)(target.getBoundingClientRect().top)
      return (
        scroller.scrollTop + distance - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0)
      )
    }
  }
  if (position.atBottom) return scroller.scrollHeight - scroller.clientHeight
  if (position.anchor && position.offset !== undefined && position.y > 0) {
    const anchor = [
      ...scroller.ownerDocument.querySelectorAll<HTMLElement>('main [data-reading-anchor]'),
    ].find((element) => element.dataset.readingAnchor === position.anchor)
    if (anchor?.getClientRects().length) {
      return (
        scroller.scrollTop +
        scrollGeometry(scroller)(anchor.getBoundingClientRect().top) -
        position.offset
      )
    }
  }
  return position.y
}

// Retarget from the displayed frame. Keep the intended endpoint separate from
// intermediate scroll events so a quick Back / Forward can finish the trip.
export function scrollToSection(
  destination: ReadingPosition,
  behavior: 'smooth' | 'instant' = 'smooth',
) {
  stopSectionScroll()
  const scroller = pageScroller()
  const start = scroller.scrollTop
  const end = Math.max(
    0,
    Math.min(readingTop(destination, scroller), scroller.scrollHeight - scroller.clientHeight),
  )
  const distance = end - start
  const move = (top: number) => scroller.scrollTo({ top, behavior: 'instant' })
  if (scroller !== document.scrollingElement) {
    // rrweb captures this once per journey. Its scroll samples still supply
    // the timing, including interrupted journeys and timeline seeks.
    const hold = () => {
      if (!motion && Math.abs(scroller.scrollTop - end) > 1) releaseTrip?.()
    }
    releaseTrip = () => {
      scroller.removeEventListener('scroll', hold)
      scroller.removeAttribute('data-section-trip')
      releaseTrip = undefined
    }
    scroller.setAttribute(
      'data-section-trip',
      JSON.stringify({ origin: capturePosition(), end, destination }),
    )
    scroller.addEventListener('scroll', hold)
  }
  if (
    behavior === 'instant' ||
    Math.abs(distance) < 2 ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    move(end)
    syncScrollControls()
    return
  }

  const duration = Math.min(390, 12 * Math.sqrt(Math.abs(distance)))
  const started = performance.now()
  const listeners = new AbortController()
  const { signal } = listeners
  let frame = 0
  let last = start
  const stop = () => {
    if (Math.abs(scroller.scrollTop - end) > 1) releaseTrip?.()
    cancelAnimationFrame(frame)
    listeners.abort()
    document.body.removeAttribute('data-section-scrolling')
    motion = undefined
    syncScrollControls()
  }
  document.body.setAttribute('data-section-scrolling', '')
  motion = { destination, stop }
  window.addEventListener('wheel', stop, { passive: true, signal })
  window.addEventListener('touchmove', stop, { passive: true, signal })
  window.addEventListener(
    'keydown',
    (event) => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key))
        stop()
    },
    { signal },
  )
  const tick = (now: number) => {
    if (pageScroller() !== scroller || Math.abs(scroller.scrollTop - last) > 1) return stop()
    const t = Math.min(1, Math.max(0, (now - started) / duration))
    move(start + distance * t * t * (3 - 2 * t))
    last = scroller.scrollTop
    if (t < 1) frame = requestAnimationFrame(tick)
    else stop()
  }
  move(start)
  frame = requestAnimationFrame(tick)
}
