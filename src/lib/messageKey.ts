import type { ContextualMessage } from './displayText'

// Only the local lookup needs a composite key. GT still computes the catalog hash.
export function messageKey(message: string | ContextualMessage) {
  return typeof message === 'string'
    ? message
    : '\0' + JSON.stringify([message.text, message.context])
}
