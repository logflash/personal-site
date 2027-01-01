import type { GTReplayerBundle } from 'gt-rrweb/replay'

// A malformed descendant can break replay even when the root looks valid.
// Walk iteratively so deeply nested input cannot exhaust the parser stack.
function isNodeTree(root: unknown): boolean {
  const pending = [root]
  while (pending.length) {
    const node = pending.pop()
    if (!node || typeof node !== 'object' || !('type' in node) || !Number.isInteger(node.type))
      return false
    if (node.type === 2 && (!('tagName' in node) || typeof node.tagName !== 'string')) return false
    if (node.type === 0 || node.type === 2) {
      if (!('childNodes' in node) || !Array.isArray(node.childNodes)) return false
      for (const child of node.childNodes) pending.push(child)
    }
  }
  return true
}

function isEventStream(events: unknown): events is GTReplayerBundle['events'] {
  if (!Array.isArray(events) || events.length < 2) return false
  let hasSnapshot = false
  for (const event of events) {
    if (
      !Number.isInteger(event?.type) ||
      !Number.isFinite(event.timestamp) ||
      !event.data ||
      typeof event.data !== 'object'
    )
      return false
    if (event.type === 2) {
      const root = event.data.node
      if (
        root?.type !== 0 ||
        !isNodeTree(root) ||
        !root.childNodes.some(
          (child: { type: number; tagName?: string }) =>
            child.type === 2 && child.tagName === 'html',
        )
      )
        return false
      hasSnapshot = true
    }
    if (event.type === 3 && event.data.source === 0) {
      const { adds, texts, attributes, removes } = event.data
      for (const changes of [texts, attributes, removes]) {
        if (!Array.isArray(changes) || !changes.every((change) => Number.isInteger(change?.id)))
          return false
      }
      if (!Array.isArray(adds) || !adds.every((add) => isNodeTree(add?.node))) return false
    }
  }
  return hasSnapshot
}

/**
 * Parse a dropped file's text into a replayer bundle. Accepts the two shapes a
 * gt-rrweb recording downloads as: the full bundle ({ events, locales, overlay })
 * or a raw rrweb events array. Returns null for anything else.
 */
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
