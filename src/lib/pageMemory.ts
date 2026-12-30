import {
  createPageMemory,
  createViewport,
  type ReadingPosition as Position,
} from '../../repos/navmemo/src/index'
import { pageScroller } from './pageScroll'

export const PAGE_MEMORY_KEY = 'ian-site-page-memory-v1'

// Runs in <head>, before SSR content can paint. Hydration restores disclosures
// and filters; usePageMemory then measures the restored layout and reveals it.
// Fresh loads and ordinary reloads and blocked storage retain the normal SSR paint. If the
// client bundle fails to load, the watchdog still makes the document readable.
export const READING_RESTORE_BOOT_SCRIPT = `(()=>{try{if(performance.getEntriesByType('navigation')[0]?.type!=='back_forward'&&!history.state?.recorderRetry)return;const memory=JSON.parse(sessionStorage.getItem('${PAGE_MEMORY_KEY}')||'null');if(memory?.entries?.[history.state?.__TSR_key]){document.documentElement.dataset.initialReading='';history.scrollRestoration='manual';setTimeout(()=>document.documentElement.removeAttribute('data-initial-reading'),5000)}}catch{}})()`

export const READING_LAYOUT_READY_EVENT = 'site:reading-layout-ready'
export interface ReadingPosition extends Position {
  graphX?: number
}

function initialKey(): string | undefined {
  const navigation = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined
  return navigation?.type === 'back_forward' || history.state?.recorderRetry
    ? history.state?.__TSR_key
    : undefined
}

export const memory = createPageMemory({ storageKey: PAGE_MEMORY_KEY, initialKey })
export const readValue = memory.read
export const viewport = createViewport({ scroller: pageScroller })
export function initialSnapshot() {
  const key = initialKey()
  return key ? memory.get(key) : undefined
}
export function capturePosition(): ReadingPosition {
  return {
    ...viewport.capture(),
    graphX: document.querySelector<HTMLElement>('.cg-scroller')?.scrollLeft,
  }
}
