import { translationHashes } from '../generated/translationHashes'
import type { ContextualMessage } from './displayText'
import { messageKey } from './messageKey'

export function translationHash(message: string | ContextualMessage) {
  const key = messageKey(message)
  const hash = translationHashes[key]
  if (typeof hash !== 'string') {
    throw new Error(
      `Message is missing from the English GTJSON catalog: ${JSON.stringify(message)}`,
    )
  }
  return hash
}
