import type { SourceText } from '../lib/displayText'
import { useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'

export function Copy({ text }: { text: SourceText }) {
  const gt = useTranslate()
  return <span data-_gt-hash={translationHash(text)}>{gt(text)}</span>
}
