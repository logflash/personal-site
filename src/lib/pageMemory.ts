import { pageScroller, scrollGeometry } from './pageScroll'

export const PAGE_MEMORY_KEY = 'ian-site-page-memory-v1'

// Runs in <head>, before SSR content can paint. Hydration restores disclosures
// and filters; usePageMemory then measures the restored layout and reveals it.
// Fresh loads/reloads and blocked storage retain the normal SSR paint. If the
// client bundle fails to load, the watchdog still makes the document readable.
export const READING_RESTORE_BOOT_SCRIPT = `(()=>{try{const memory=JSON.parse(sessionStorage.getItem('${PAGE_MEMORY_KEY}')||'null');const navigation=performance.getEntriesByType('navigation')[0];if(navigation?.type==='back_forward'&&memory?.entries?.[history.state?.__TSR_key]){document.documentElement.dataset.initialReading='';history.scrollRestoration='manual';setTimeout(()=>document.documentElement.removeAttribute('data-initial-reading'),5000)}}catch{}})()`

export interface ReadingPosition {
  y: number
  section?: string
  atBottom?: boolean
  anchor?: string
  offset?: number
  graphX?: number
}

export interface ReadingSnapshot {
  position: ReadingPosition
  values: Record<string, string | boolean>
}

interface PageMemory {
  entries: Record<string, ReadingSnapshot>
}

let cache: PageMemory | undefined
let activeValues: ReadingSnapshot['values'] = {}
export const RESTORE_VALUES_EVENT = 'site:restore-reading-values'
export const READING_LAYOUT_READY_EVENT = 'site:reading-layout-ready'

export function pageMemory(): PageMemory {
  if (cache) return cache
  try {
    const saved = JSON.parse(sessionStorage.getItem(PAGE_MEMORY_KEY) ?? 'null')
    if (saved?.entries) cache = saved
  } catch {
    // Storage can be disabled. Keep the same behavior within this document.
  }
  cache ??= { entries: {} }
  activeValues = { ...initialSnapshot()?.values }
  return cache
}

export function initialSnapshot() {
  const memory = cache ?? pageMemory()
  const navigation = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined
  return navigation?.type === 'back_forward' ? memory.entries[history.state?.__TSR_key] : undefined
}

export function restoreValues(snapshot: ReadingSnapshot | undefined, samePage: boolean) {
  activeValues = { ...snapshot?.values }
  if (samePage) document.dispatchEvent(new Event(RESTORE_VALUES_EVENT))
}

export function persistPageMemory() {
  try {
    const memory = pageMemory()
    // Bound history bookkeeping during long browsing sessions.
    memory.entries = Object.fromEntries(Object.entries(memory.entries).slice(-80))
    sessionStorage.setItem(PAGE_MEMORY_KEY, JSON.stringify(memory))
  } catch {
    // A full or unavailable session store must never prevent navigation.
  }
}

export function rememberValue(key: string, value: string | boolean) {
  pageMemory()
  activeValues[key] = value
}

export function readValue(key: string) {
  pageMemory()
  return activeValues[key]
}

export function captureSnapshot(): ReadingSnapshot {
  // Native toggle events are queued. Read the actual disclosure state even
  // when a traversal follows a click in the same task.
  const values = { ...activeValues }
  for (const entry of document.querySelectorAll<HTMLDetailsElement>(
    'details[data-reading-anchor]',
  )) {
    values[entry.dataset.readingAnchor!] = entry.open
  }
  return { position: capturePosition(), values }
}

export function capturePosition(): ReadingPosition {
  const scroller = pageScroller()
  const offset = scrollGeometry(scroller)
  const anchors = [...document.querySelectorAll<HTMLElement>('main [data-reading-anchor]')].filter(
    (element) =>
      element.getClientRects().length && offset(element.getBoundingClientRect().bottom) > 0,
  )
  // Prefer the entry crossing the reading line, including a long open entry.
  const anchor =
    anchors.filter((element) => offset(element.getBoundingClientRect().top) <= 100).at(-1) ??
    anchors[0]
  return {
    y: scroller.scrollTop,
    atBottom:
      scroller.scrollTop > 0 &&
      scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 2,
    anchor: anchor?.dataset.readingAnchor,
    offset: anchor && offset(anchor.getBoundingClientRect().top),
    graphX: document.querySelector<HTMLElement>('.cg-scroller')?.scrollLeft,
  }
}
