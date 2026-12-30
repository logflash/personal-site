// Recheck the bundle that requested the recorder. A transient import failure
// on a still-current build should leave the page alone.
export async function reloadStaleRecorder(entry: string | undefined) {
  if (!navigator.onLine || !entry) return false
  try {
    const response = await fetch(import.meta.url, {
      method: 'HEAD',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    if (response.status !== 404 && response.status !== 410) return false
    if (entry !== history.state?.__TSR_key) return false
    // Keep the intent on this history entry only, without notifying the router.
    History.prototype.replaceState.call(
      history,
      { ...history.state, recorderRetry: Date.now() },
      '',
    )
    location.reload()
    return true
  } catch {
    return false
  }
}

export function consumeRecorderRetry() {
  if (!history.state?.recorderRetry) return false
  const { recorderRetry, ...state } = history.state
  History.prototype.replaceState.call(history, state, '')
  const navigation = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined
  const age = Date.now() - recorderRetry
  return navigation?.type === 'reload' && age >= 0 && age < 30_000
}
