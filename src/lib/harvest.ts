import type { HarvestOptions } from 'gt-rrweb'
import { translationHashes } from '../generated/translationHashes'
import { calendarFormatter } from './contributionLabels'

// Reuse the synchronously available source index for bare text. Marked
// messages carry their own hash and variables in the recording.
export const harvestMessages: HarvestOptions = {
  hashMessage: (message) =>
    Object.hasOwn(translationHashes, message) ? translationHashes[message] : undefined,
  formatMessageTree: (tree, locale, variables) => calendarFormatter(tree, locale)(variables),
}
