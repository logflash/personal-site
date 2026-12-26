import { createViewport, type ReadingPosition } from '../../repos/navmemo/src/index'

export function departureViewport(list?: Element, selected?: Element) {
  // The list fits four rows. Read one row down, or at the train being opened.
  const row = selected?.getBoundingClientRect()
  const readingLine =
    list &&
    (row ? row.top + row.height / 2 - list.getBoundingClientRect().top : list.clientHeight / 4)
  return createViewport({
    scroller: list && (() => list),
    anchorAttribute: 'data-departure',
    readingLine,
  })
}

export function departurePosition(value?: string): ReadingPosition | undefined {
  if (!value) return
  try {
    const saved = JSON.parse(value)
    if (Number.isFinite(saved?.y)) return saved
  } catch {
    // Ignore incomplete session data or recording attributes.
  }
}

// Recorded pixels can land on a different train after translation. Use the
// same row and within-row offset as the live timetable, including after seeks.
const replay = departureViewport()
export function alignReplayTimetable(doc: Document) {
  const browser = doc.querySelector('.timetable')
  if (!browser) return
  const language = browser
    .querySelector('[data-train-language]')
    ?.getAttribute('data-train-language')
  const picker = browser.querySelector('select')
  if (picker && language && picker.value !== language) {
    const option = Array.from(picker.options).find((item) => item.value === language)
    if (option) option.selected = true
  }
  const list = browser.querySelector<HTMLElement>('.train-list[data-position]')
  const saved = departurePosition(list?.dataset.position)
  if (!list || !saved) return
  const top = replay.top(saved, list)
  if (Math.abs(list.scrollTop - top) > 0.5) list.scrollTop = top
}
