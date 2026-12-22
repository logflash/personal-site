import type { LocalizedText } from './displayText'
import { formatMessageTree, isMessageTree } from '@generaltranslation/icu'

// GitHub calendar dates are ISO days. Format in UTC so they stay on the
// same day when replayed in a different time zone.
export function calendarFormatter(tree: unknown, locale: string) {
  if (!isMessageTree(tree)) throw new Error('Missing calendar translation for ' + locale)
  return (variables: Record<string, string | number | boolean | null>) =>
    formatMessageTree(tree, locale, variables, { formats: {}, timeZone: 'UTC' }) as LocalizedText
}
