import type { ReadingPosition } from './pageMemory'
import { readingTop } from './sectionScroll'

// gt-rrweb writes a scroll sample only when it changes. Keep the raw sample
// separate from the translated position so paused frames cannot accumulate drift.
const samples = new WeakMap<Element, { raw: number; applied: number; trip: string }>()

export function alignReplaySection(doc: Document) {
  const column = doc.querySelector('.content[data-section-trip]')
  const trip = column?.getAttribute('data-section-trip')
  if (!column || !trip) return
  const previous = samples.get(column)
  const current = column.scrollTop
  const raw = previous?.trip === trip && previous.applied === current ? previous.raw : current
  const { origin, end, destination } = JSON.parse(trip) as {
    origin: ReadingPosition
    end: number
    destination: ReadingPosition
  }
  const start = origin.y
  // The final sampled scroll can precede the final frame. A completed trip
  // keeps its destination until the next manual scroll or navigation.
  const settled = !doc.body.hasAttribute('data-section-scrolling')
  const progress =
    settled || start === end ? 1 : Math.min(1, Math.max(0, (raw - start) / (end - start)))
  const target = Math.max(
    0,
    Math.min(readingTop(destination, column), column.scrollHeight - column.clientHeight),
  )
  const from = readingTop(origin, column)
  const adjusted = from + progress * (target - from)
  if (Math.abs(current - adjusted) > 0.5) column.scrollTop = adjusted
  samples.set(column, { raw, applied: column.scrollTop, trip })
}
