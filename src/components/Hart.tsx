import { useHydrated } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useRememberedState } from '../hooks/usePageMemory'
import { formatNumber, useLocale, useTranslate } from '../lib/i18n'
import { Copy } from './Copy'

const c = ui.hart
const scales = [1, 2, 3, 4, 5, 7, 9, 12, 16, 21, 27, 36, 48, 64]

// Sample a stylized desert scene in a 100-unit square. These colors stand
// in for visual tokens, not decoded activations from a model checkpoint.
const palette = [
  '#81c5db',
  '#ffe8ac',
  '#d98965',
  '#f6bd79',
  '#ffe4ac',
  '#c37250',
  '#174d48',
  '#308462',
  '#76b968',
  '#142f34',
  '#ef6355',
]
function desert(x: number, y: number) {
  const d = Math.abs(x - 50)
  const sun = Math.hypot(x - 76, y - 23) < 13
  const body = d < 12 && y < 80 && (y >= 32 || Math.hypot(d, y - 32) < 12)
  const height = x < 50 ? 54 : 46
  const arm =
    (d > 20 && d < 31 && y > height - 12 && y < height) ||
    Math.hypot(d - 25.5, y - height + 12) < 5.5 ||
    (y >= height && d >= 10 && d <= 31 && Math.hypot(Math.max(0, d - 19), y - height) < 12)
  if (Math.hypot(d - 5, y - 39) < 1.7 || (d < 4 && Math.abs(y - 45 + (d * d) / 6) < 1.1)) return 9
  if (Math.hypot(x - 42, y - 22) < 4) return 10
  if (body) return x > 56 ? 6 : x < 44 ? 8 : 7
  if (arm) return y > height + 6 || (d > 27 && x > 50) ? 6 : x < 50 && d > 27 ? 8 : 7
  if (((x - 59) / 26) ** 2 + ((y - 80) / 4) ** 2 < 1) return 5
  if (y > 88 + 4 * Math.cos(x * 0.07)) return 3
  if (y > 73 + 3 * Math.sin(x * 0.08)) return 4
  if (y > 61 + 5 * Math.cos(x * 0.1)) return 3
  if (y > 33 + Math.min(Math.abs(x - 14) * 1.15 + 10, Math.abs(x - 84) * 0.85 + 14)) return 2
  return sun ? 1 : 0
}

// One SVG path per color keeps thousands of grid cells out of the DOM.
function cells(n: number) {
  const colors = Array.from({ length: n * n }, (_, i) =>
    desert((((i % n) + 0.5) * 100) / n, ((Math.floor(i / n) + 0.5) * 100) / n),
  )
  const paths = palette.map(() => '')
  for (let i = 0; i < colors.length;) {
    const x = i % n,
      y = Math.floor(i / n),
      color = colors[i]
    let width = 1
    while (x + width < n && colors[i + width] === color) width++
    paths[color] += `M${x} ${y}h${width}v1h-${width}Z`
    i += width
  }
  return paths
}
function Scene({ n, detail = false }: { n: number; detail?: boolean }) {
  const paths = useMemo(() => cells(n), [n])
  return (
    <svg viewBox={`0 0 ${n} ${n}`} aria-hidden="true">
      <g shapeRendering="crispEdges">
        {paths.map((path, i) => path && <path key={i} d={path} fill={palette[i]} />)}
      </g>
      {detail && (
        <g transform={`scale(${n / 100})`} fill="none" strokeLinecap="round">
          <path
            d="M42 50V76M46 51V78M50 52V78M54 51V78M58 50V76M26 42V52Q26 60 36 60M74 35V44Q74 52 64 52"
            stroke="#add876"
            strokeWidth=".8"
          />
          <path d="M15 82h8m-2 4h4m50 7h9m-3-3h7M5 70h8m63-4h10" stroke="#cb744e" strokeWidth="1" />
          <g fill="#ff8072">
            {[0, 72, 144, 216, 288].map((a) => (
              <ellipse key={a} cx="42" cy="19" rx="2.2" ry="3.6" transform={`rotate(${a} 42 22)`} />
            ))}
          </g>
          <circle cx="42" cy="22" r="2" fill="#ffe898" />
          <path d="M28 19l3 2 3-2m-21 8 4 2 4-2" stroke="#245367" strokeWidth="1.1" />
        </g>
      )}
    </svg>
  )
}

export function Generation() {
  const gt = useTranslate()
  const ready = useHydrated()
  const [selected, setStep] = useRememberedState('hart:scale', -1)
  const step = selected < 0 ? 9 : selected
  const [playing, play] = useState(false)
  const last = scales.length
  useEffect(() => {
    if (!playing || step >= last) return
    const id = setTimeout(
      () => {
        setStep(step + 1)
        if (step + 1 === last) play(false)
      },
      step < 6 ? 165 : 350,
    )
    return () => clearTimeout(id)
  }, [playing, step, last, setStep])
  const n = scales[step]
  return (
    <div className="tool-demo hart-generation">
      <div className="hart-note">
        <Copy text={c.prompt} />
      </div>
      <div className="hart-pair">
        <div>
          <b>
            <Copy text={c.illustration} />
          </b>
          <Scene n={128} detail />
        </div>
        <div>
          <b>
            {step === last ? (
              <Copy text={c.detail} />
            ) : (
              <>
                {n} × {n}
              </>
            )}
          </b>
          <Scene n={step === last ? 128 : scales[step]} detail={step === last} />
        </div>
      </div>
      <div className="hart-controls">
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            if (selected < 0 || step === last) setStep(0)
            play(!playing)
          }}
        >
          <Copy text={playing ? ui.pqueue.pause : ui.pqueue.play} />
        </button>
        <input
          aria-label={gt(c.grid)}
          aria-valuetext={step === last ? gt(c.detail) : gt(c.grid) + ' ' + n + ' × ' + n}
          type="range"
          min={0}
          max={last}
          value={step}
          disabled={!ready}
          onChange={(e) => {
            play(false)
            setStep(e.currentTarget.valueAsNumber)
          }}
        />
      </div>
    </div>
  )
}

export function Replay() {
  const ready = useHydrated(),
    gt = useTranslate()
  const [mode, setMode] = useRememberedState('hart:replay', 1)
  return (
    <div className="tool-demo hart-replay">
      <div className="tool-switch" role="group" aria-label={gt(c.replay)}>
        {[c.accumulated, c.strict].map((text, i) => (
          <button
            type="button"
            key={i}
            disabled={!ready}
            aria-pressed={i === mode}
            onClick={() => setMode(i)}
          >
            <Copy text={text} />
          </button>
        ))}
      </div>
      <div className="hart-chain" aria-hidden="true">
        {[invariant.cuda, invariant.mlx].map((name, j) => (
          <div key={name} className={j ? 'hart-mac-row' : 'hart-ref-row'}>
            <b>{name}</b>
            {scales.slice(0, 3).map((n, i) => (
              <span key={n}>
                {i > 0 && (
                  <svg className={j && mode ? 'hart-cross' : undefined}>
                    <line
                      x1="0"
                      y1={j && mode ? '0' : '100%'}
                      x2="100%"
                      y2="100%"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                    <svg x="100%" y="100%" overflow="visible">
                      <path
                        d={j && mode ? 'M-6 -4L0 0 0 -7' : 'M-5 -4L0 0 -5 4'}
                        stroke="currentColor"
                        strokeWidth="1.6"
                        fill="none"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </svg>
                )}
                {n} × {n}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="hart-note" aria-live="polite">
        <Copy text={mode ? c.reset : c.carry} />
      </div>
    </div>
  )
}

// Use color distance as a visual proxy for distance from the mean token.
// The keep fractions are FastVAR's; the selected locations are illustrative.
function mask(n: number, keep: number) {
  const rgb = palette.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)))
  const pixels = Array.from(
    { length: n * n },
    (_, i) => rgb[desert((((i % n) + 0.5) * 100) / n, ((Math.floor(i / n) + 0.5) * 100) / n)],
  )
  const mean = [0, 1, 2].map((k) => pixels.reduce((a, x) => a + x[k], 0) / pixels.length)
  return pixels
    .map((p, i) => ({ i, d: p.reduce((a, x, j) => a + (x - mean[j]) ** 2, 0) }))
    .sort((a, b) => b.d - a.d || ((a.i * 7919) % 65537) - ((b.i * 7919) % 65537))
    .slice(0, keep)
    .map(({ i }) => `M${i % n} ${Math.floor(i / n)}h.87v.87h-.87Z`)
    .join('')
}
export function Pruning() {
  const [index, setIndex] = useRememberedState('hart:pruning', 2)
  const ready = useHydrated(),
    gt = useTranslate(),
    locale = useLocale()
  const grids = scales.slice(-3)
  const n = grids[index],
    count = n * n,
    keep = count / 2 ** index
  const path = useMemo(() => mask(n, keep), [n, keep])
  return (
    <div className="tool-demo hart-prune">
      <div className="tool-switch" role="group" aria-label={gt(c.grid)}>
        {grids.map((value, i) => (
          <button
            key={value}
            type="button"
            disabled={!ready}
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
          >
            {value} × {value}
          </button>
        ))}
      </div>
      <div className="hart-mask">
        <svg viewBox={`0 0 ${n} ${n}`} aria-hidden="true">
          <path d={path} fill="var(--ink)" />
        </svg>
        <div aria-live="polite">
          {[c.fresh, c.reuse].map((text, i) => {
            const k = i ? count - keep : keep
            return (
              <div key={i}>
                <Copy text={text} />
                <b>
                  {formatNumber(locale, k, 0)} ({formatNumber(locale, k / count, 0, 'percent')})
                </b>
              </div>
            )
          })}
        </div>
      </div>
      <div className="hart-note">
        <Copy text={c.mask} />
      </div>
    </div>
  )
}

// Mean warm latency on the same 16 prompts, in seconds (report §4).
const times = [
  [84.6, 110.8],
  [20.5, 14.3],
]
export function Timings() {
  const locale = useLocale()
  return (
    <div className="tool-demo hart-timing">
      <div className="hart-note">
        <Copy text={c.timing} />
      </div>
      {times.map((row, i) => (
        <div key={i}>
          <b>
            <Copy text={i ? c.tuned : c.original} />
          </b>
          {row.map((value, j) => (
            <div className="hart-bar" key={j}>
              <Copy text={j ? c.fast : c.base} />
              <svg aria-hidden="true">
                <rect width={`${(value / 110.8) * 100}%`} height="10" rx="2" />
              </svg>
              <strong>{formatNumber(locale, value, 1)}</strong>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
export function Guidance() {
  const locale = useLocale()
  const rows = [18.4, 10.97, 9.29]
  return (
    <div className="tool-demo hart-timing hart-guidance">
      <div className="hart-note">
        <Copy text={c.timing} />
      </div>
      {rows.map((value, i) => (
        <div className="hart-bar" key={i}>
          <Copy text={[c.baseline, c.kernel, c.cutoff][i]} />
          <svg aria-hidden="true">
            <rect width={`${value * 5}%`} height="10" rx="2" />
          </svg>
          <strong>{formatNumber(locale, value, 2)}</strong>
        </div>
      ))}
      <div className="hart-target">
        <Copy text={c.target} />
      </div>
    </div>
  )
}
