import type { GTReplayerBundle } from 'gt-rrweb/replay'

/**
 * Parse a dropped file's text into a replayer bundle. Accepts the two shapes a
 * gt-rrweb recording downloads as: the full bundle ({ events, locales, overlay })
 * or a raw rrweb events array. Returns null for anything else.
 */
// A partial stream of incremental updates has no document to replay.
function isEventStream(events: unknown): events is GTReplayerBundle['events'] {
  return (
    Array.isArray(events) &&
    events.length >= 2 &&
    events.some(
      (event) =>
        event?.type === 2 &&
        event.data?.node?.type === 0 &&
        Array.isArray(event.data.node.childNodes) &&
        event.data.node.childNodes.some((node: { tagName?: string }) => node?.tagName === 'html'),
    ) &&
    events.every(
      (event) =>
        !!event &&
        typeof event === 'object' &&
        Number.isInteger(event.type) &&
        Number.isFinite(event.timestamp) &&
        event.data !== null &&
        typeof event.data === 'object',
    )
  )
}

export function parseRecording(text: string): GTReplayerBundle | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  if (isEventStream(parsed)) return { events: parsed }
  if (parsed && typeof parsed === 'object') {
    const bundle = parsed as Partial<GTReplayerBundle>
    if (
      bundle.locales !== undefined &&
      (!Array.isArray(bundle.locales) ||
        !bundle.locales.every((locale) => typeof locale === 'string' && locale.trim()))
    )
      return null
    if (isEventStream(bundle.events)) return parsed as GTReplayerBundle
  }
  return null
}
