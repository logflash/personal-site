import { useState } from 'react'
import { languageNames } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { orbit } from '../content/ui/orbit'
import { useLocale } from '../lib/i18n'
import { Copy } from './Copy'
import '../styles/orbit.css'

const copy = ui.tools
const starts = [0, 2, 4]
const notes = [
  copy.check,
  copy.instrument,
  copy.diff,
  copy.empty,
  copy.filled,
  copy.dry,
  copy.apply,
  copy.verified,
]
const locales = ['en', 'es', 'ja'] as const
export function MojilintDemo() {
  const locale = useLocale()
  const [lang, setLang] = useState<'en' | 'es' | 'ja'>(locale === 'es' ? 'es' : 'ja')
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const language = step >= 6 ? lang : 'en'
  const frame = orbit.frames[step]
  const last = step === notes.length - 1
  return (
    <div className="tool-demo orbit-demo">
      <div className="tool-switch">
        {orbit.commands.map((command, index) => (
          <button
            type="button"
            key={index}
            aria-pressed={step >= starts[index] && step < (starts[index + 1] ?? notes.length)}
            onClick={() => setStep(starts[index])}
          >
            <code>{command}</code>
          </button>
        ))}
      </div>
      <div className="orbit-body">
        <div className="orbit-app">
          <div className="orbit-languages">
            {locales.map((item) => (
              <button
                key={item}
                type="button"
                lang={item}
                onClick={() => setLang(item)}
                aria-pressed={lang === item}
              >
                {languageNames[item]}
              </button>
            ))}
          </div>
          <div className="orbit-logo">
            <svg viewBox="0 0 72 72" aria-hidden="true" width="66" height="66">
              <circle
                cx="36"
                cy="36"
                r="27"
                fill="none"
                stroke="currentColor"
                opacity=".45"
                strokeWidth="1.5"
              />
              <circle cx="36" cy="36" r="14" fill="#ffcc58" stroke="#b37b24" />
              <g style={{ animationPlayState: playing ? 'running' : 'paused' }}>
                <circle cx="55" cy="17" r="6" fill="#9881dc" stroke="#674ab6" />
              </g>
            </svg>
            {orbit.brand}
          </div>
          <div className="orbit-actions" lang={language}>
            {orbit[language].map((label, index) => (
              <button
                key={index}
                type="button"
                aria-pressed={playing === (index === 0)}
                onClick={() => setPlaying(index === 0)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="orbit-source" lang="en" tabIndex={0} key={step}>
          <code>{frame[0]}</code>
          <pre>{frame[1]}</pre>
          {frame.length === 4 && (
            <>
              <code>{frame[2]}</code>
              <pre>{frame[3]}</pre>
            </>
          )}
        </div>
      </div>
      <div aria-live="polite" className="orbit-notes">
        {notes.map((text, index) => (
          <div key={index} style={{ visibility: step === index ? 'visible' : 'hidden' }}>
            <Copy text={text} />
          </div>
        ))}
      </div>
      <div className="orbit-nav">
        <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)}>
          ← <Copy text={copy.back} />
        </button>
        <span>
          {step + 1} / {notes.length}
        </span>
        <button type="button" onClick={() => setStep(last ? 0 : step + 1)}>
          <Copy text={last ? copy.restart : copy.next} />
          {!last && ' →'}
        </button>
      </div>
    </div>
  )
}
