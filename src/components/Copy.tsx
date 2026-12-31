import type { SourceText } from '../lib/displayText'
import { useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'

export function Copy({ text }: { text: SourceText }) {
  const gt = useTranslate()
  const hash = translationHash(text)
  // Replay translations are indexed by rrweb node ID. A new message needs
  // its own text node even when React would normally reuse the span.
  return (
    <span key={hash} data-_gt-hash={hash}>
      {gt(text)}
    </span>
  )
}
