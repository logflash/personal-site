import { hashContent } from 'gt-i18n/internal'
import type { ContextualMessage } from './displayText'

// Only the local lookup needs a composite key. GT still computes the catalog hash.
export function messageKey(message: string | ContextualMessage) {
  return typeof message === 'string'
    ? message
    : '\0' + JSON.stringify([message.text, message.context])
}

// Shared by extraction and Vite's preview of text that hasn't been applied yet.
export function sourceMessageHash(message: string | ContextualMessage) {
  return typeof message === 'string'
    ? hashContent(message, { $format: 'MESSAGE_TREE' })
    : hashContent(message.text, { $format: 'MESSAGE_TREE', $context: message.context })
}
