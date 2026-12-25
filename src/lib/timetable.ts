import { createViewport } from '../../repos/navmemo/src/index'

export function departureViewport(scroller?: () => Element) {
  return createViewport({ scroller, anchorAttribute: 'data-departure', readingLine: 1 })
}

// Recorded pixels can land on a different train after translation. Use the
// same row and within-row offset as the live timetable, including after seeks.
const replay = departureViewport()
export function alignReplayTimetable(doc: Document) {
  const list = doc.querySelector<HTMLElement>('.train-list[data-position]')
  const position = list?.dataset.position
  if (!list || !position) return
  let saved
  try {
    saved = JSON.parse(position)
  } catch {
    return
  }
  if (!Number.isFinite(saved?.y)) return
  const top = replay.top(saved, list)
  if (Math.abs(list.scrollTop - top) > 0.5) list.scrollTop = top
}
