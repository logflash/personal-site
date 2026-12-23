import { translationHashes } from '../generated/translationHashes'
import type { ContextualMessage } from './displayText'
import { messageKey, sourceMessageHash } from './messageKey'

export function translationHash(message: string | ContextualMessage) {
  const key = messageKey(message)
  const hash = translationHashes[key]
  if (typeof hash !== 'string') {
    // HMR can deliver a content edit before Mojilint updates the generated index.
    if (import.meta.env.DEV) return sourceMessageHash(message)
    throw new Error(
      `Message is missing from the English GTJSON catalog: ${JSON.stringify(message)}`,
    )
  }
  return hash
}
