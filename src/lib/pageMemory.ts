import { pageScroller, scrollGeometry } from './pageScroll'

export const PAGE_MEMORY_KEY = 'ian-site-page-memory-v1'

// Runs in <head>, before SSR content can paint. Hydration restores disclosures
// and filters; usePageMemory then measures the restored layout and reveals it.
// Fresh loads/reloads and blocked storage retain the normal SSR paint. If the
// client bundle fails to load, the watchdog still makes the document readable.
export const READING_RESTORE_BOOT_SCRIPT = `(()=>{try{if(performance.getEntriesByType('navigation')[0]?.type!=='back_forward')return;const memory=JSON.parse(sessionStorage.getItem('${PAGE_MEMORY_KEY}')||'null');if(memory?.entries?.[history.state?.__TSR_key]){document.documentElement.dataset.initialReading='';history.scrollRestoration='manual';setTimeout(()=>document.documentElement.removeAttribute('data-initial-reading'),5000)}}catch{}})()`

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

type PageMemory = Map<string, ReadingSnapshot>
const MAX_ENTRIES = 80

export function storeSnapshot(memory: PageMemory, key: string, snapshot: ReadingSnapshot) {
  // Refresh the insertion order so a newly revisited entry survives eviction.
  memory.delete(key)
  memory.set(key, snapshot)
  if (memory.size > MAX_ENTRIES) memory.delete(memory.keys().next().value!)
}

let cache: PageMemory | undefined
let activeValues: ReadingSnapshot['values'] = {}
export const RESTORE_VALUES_EVENT = 'site:restore-reading-values'
export const READING_LAYOUT_READY_EVENT = 'site:reading-layout-ready'

export function pageMemory(): PageMemory {
  if (cache) return cache
  try {
    const saved = JSON.parse(sessionStorage.getItem(PAGE_MEMORY_KEY) ?? 'null')
    if (saved?.entries)
      cache = new Map(Object.entries<ReadingSnapshot>(saved.entries).slice(-MAX_ENTRIES))
  } catch {
    // Storage can be disabled. Keep the same behavior within this document.
  }
  cache ??= new Map()
  activeValues = { ...initialSnapshot()?.values }
  return cache
}

export function initialSnapshot() {
  const memory = cache ?? pageMemory()
  const navigation = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined
  return navigation?.type === 'back_forward' ? memory.get(history.state?.__TSR_key) : undefined
}

export function restoreValues(snapshot: ReadingSnapshot | undefined, samePage: boolean) {
  activeValues = { ...snapshot?.values }
  if (samePage) document.dispatchEvent(new Event(RESTORE_VALUES_EVENT))
}

export function persistPageMemory() {
  try {
    const entries = Object.fromEntries(pageMemory())
    sessionStorage.setItem(PAGE_MEMORY_KEY, JSON.stringify({ entries }))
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

export function captureSnapshot(position?: ReadingPosition): ReadingSnapshot {
  // Native toggle events are queued. Read the actual disclosure state even
  // when a traversal follows a click in the same task.
  const values = { ...activeValues }
  for (const entry of document.querySelectorAll<HTMLDetailsElement>(
    'details[data-reading-anchor]',
  )) {
    const key = entry.dataset.readingAnchor!
    // Closed is the default except for fragment-addressable disclosures,
    // where an explicit false must override the deep link.
    if (entry.open || entry.id) values[key] = entry.open
    else delete values[key]
  }
  return { position: position ?? capturePosition(), values }
}

export function capturePosition(): ReadingPosition {
  const scroller = pageScroller()
  const offset = scrollGeometry(scroller)
  // Keep the last visible anchor crossing the reading line, or the first
  // visible anchor below it. Measure each rectangle only once.
  let anchor: string | undefined
  let anchorTop: number | undefined
  for (const element of document.querySelectorAll<HTMLElement>('main [data-reading-anchor]')) {
    const rect = element.getBoundingClientRect()
    if (offset(rect.bottom) <= 0 || (!rect.width && !rect.height)) continue
    const top = offset(rect.top)
    if (anchorTop === undefined || top <= 100) {
      anchor = element.dataset.readingAnchor
      anchorTop = top
    }
  }
  return {
    y: scroller.scrollTop,
    atBottom:
      scroller.scrollTop > 0 &&
      scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 2,
    anchor,
    offset: anchorTop,
    graphX: document.querySelector<HTMLElement>('.cg-scroller')?.scrollLeft,
  }
}
