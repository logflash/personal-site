import type { InvariantText } from './displayText'
import { CSP_NONCE_META_SELECTOR } from './security'
import captureUrl from './forecastCapture.ts?worker&url'
import forecastCss from '../styles/forecast.css?raw'

// These are static Vite assets, not user-facing copy. Create the script
// in the host document so its same-origin Trusted Types policy applies.
export function installForecastFrame(doc: Document) {
  const nonce = document.querySelector<HTMLMetaElement>(CSP_NONCE_META_SELECTOR)?.content ?? ''
  const style = doc.createElement('style')
  style.nonce = nonce
  style.textContent = forecastCss as InvariantText
  const script = document.createElement('script')
  script.nonce = nonce
  script.text = ('import(' + JSON.stringify(captureUrl) + ')') as InvariantText
  doc.head.append(style, script)
}
