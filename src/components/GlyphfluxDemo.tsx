import { useEffect, useRef, useState } from 'react'
import ui from '../content/ui/labels'
import { useTranslate } from '../lib/i18n'
import { mountSpecimen } from '../lib/glyphSpecimen'
import { translationHash } from '../lib/translationHash'
import { Copy } from './Copy'

export function GlyphfluxDemo() {
  const gt = useTranslate()
  const word = gt(ui.navigation.projects)
  const [progress, setProgress] = useState(0)
  const percent = Math.round(progress / 10)
  const frame = useRef(0)
  const track = useRef<HTMLDivElement>(null)
  useEffect(() => mountSpecimen(track.current!), [word])
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  function move(target: number) {
    cancelAnimationFrame(frame.current)
    const start = performance.now()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || progress === target) {
      setProgress(target)
      return
    }
    const duration = 760 * Math.sqrt(Math.abs(target - progress) / 1000)
    function animate(time: number) {
      const t = Math.min(1, Math.max(0, (time - start) / duration))
      setProgress(Math.round(progress + (target - progress) * t * t * (3 - 2 * t)))
      if (t < 1) frame.current = requestAnimationFrame(animate)
    }
    frame.current = requestAnimationFrame(animate)
  }
  return (
    <div className="tool-demo glyph-demo">
      <div
        className="glyph-track"
        ref={track}
        data-progress={progress}
        data-nearest={progress < 500 ? 'sans' : 'serif'}
      >
        <div className="glyph-surface rr-block" aria-hidden="true" />
        <span
          className="glyph-start"
          aria-hidden="true"
          data-_gt-hash={translationHash(ui.navigation.projects)}
        >
          {word}
        </span>
        <span className="glyph-selection" data-_gt-hash={translationHash(ui.navigation.projects)}>
          {word}
        </span>
        <span
          className="glyph-end"
          aria-hidden="true"
          data-_gt-hash={translationHash(ui.navigation.projects)}
        >
          {word}
        </span>
      </div>
      <label className="glyph-range">
        <span>
          <Copy text={ui.tools.progress} />
        </span>
        <input
          type="range"
          min={0}
          max={1000}
          value={progress}
          aria-valuetext={percent + '%'}
          onChange={(event) => {
            cancelAnimationFrame(frame.current)
            setProgress(event.currentTarget.valueAsNumber)
          }}
        />
        <output>{percent}%</output>
      </label>
      <div className="tool-switch">
        {[ui.tools.sans, ui.tools.serif].map((text, index) => (
          <button
            key={index}
            type="button"
            aria-pressed={progress === index * 1000}
            onClick={() => move(index * 1000)}
          >
            <Copy text={text} />
          </button>
        ))}
      </div>
    </div>
  )
}
