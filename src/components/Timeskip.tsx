import { useHydrated } from '@tanstack/react-router'
import { useLayoutEffect, useState } from 'react'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import samples from '../data/timeskip.json'
import { useRememberedState } from '../hooks/usePageMemory'
import { formatNumber, useLocale, useTranslate } from '../lib/i18n'
import { Copy } from './Copy'

const c = ui.timeskip
// U-Maze Eq-Net, epoch 20. SVG coordinates in thousandths of a maze cell (y inverted).
// CPU seed 0, every fourth reverse diffusion step, then the original dense samples.
// Guidance sweep: CUDA seed 1, same noise and endpoints at each penalty.
const plans = samples.plans
const denoising = plans[0].frames.length - 1
const noiseFrameMs = 70
const travelFrameMs = 30
const noiseDuration = denoising * noiseFrameMs

function elapsedAt(tick: number) {
  return Math.min(tick, denoising) * noiseFrameMs + Math.max(0, tick - denoising) * travelFrameMs
}
type Run = (typeof samples.guided)[number]
function points(line: string) {
  return line.split(' ').map((point) => point.split(',').map(Number))
}
function Maze({ run, frame, position }: { run: Run; frame?: string; position?: number }) {
  const gt = useTranslate()
  const track = points(run.track)
  const moving = position !== undefined
  const hit = run.collision >= 0 && !frame && (!moving || position >= run.collision)
  const [x, y] = track[run.collision] ?? []
  const cursor = moving ? track[position] : undefined
  return (
    <svg viewBox="-1660 -1660 3320 3320" role="img" aria-label={gt(c.maze)}>
      <rect x="-1660" y="-1660" width="3320" height="3320" rx="65" fill="var(--wall)" />
      <path d="M-1500 -1500H1500V1500H-1500V500H500V-500H-1500Z" fill="var(--bg)" />
      <g fill="none" stroke="currentColor" strokeWidth="22" strokeLinejoin="round">
        <polyline points={frame ?? run.track} opacity={frame ? 0.36 : moving ? 0.35 : 1} />
        {moving && <polyline points={track.slice(0, position + 1).join(' ')} />}
      </g>
      {points(frame ?? run.knots).map(([cx, cy], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r="32"
          stroke="currentColor"
          strokeWidth="16"
          fill="var(--bg)"
        />
      ))}
      <circle cx="-1000" cy="-1000" r="65" stroke="var(--bg)" strokeWidth="16" fill="var(--fg)" />
      <path
        d="M-1000 910l90 90-90 90-90-90Z"
        fill="var(--goal)"
        stroke="var(--bg)"
        strokeWidth="16"
      />
      {cursor && (
        <circle
          cx={cursor[0]}
          cy={cursor[1]}
          r="68"
          stroke="var(--bg)"
          strokeWidth="20"
          fill="currentColor"
        />
      )}
      {hit && (
        <g transform={`translate(${x} ${y})`}>
          <circle r="94" fill="var(--bg)" />
          <path
            d="M-53 -53L53 53M-53 53L53 -53"
            stroke="var(--impact)"
            strokeWidth="38"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  )
}
function Legend() {
  return (
    <div className="ts-key">
      <Copy text={c.start} />
      <Copy text={c.goal} />
    </div>
  )
}
export function Planning() {
  const ready = useHydrated()
  const [mode, setMode] = useRememberedState('timeskip:model', 1)
  const [tick, setTick] = useRememberedState('timeskip:frame', -1)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const playing = startedAt !== null
  const gt = useTranslate()
  const run = plans[mode]
  const last = run.track.split(' ').length - 1
  const end = denoising + last
  const time = tick < 0 ? end : Math.min(tick, end)
  const noisy = time < denoising
  const phase = noisy ? c.noise : c.motion
  const step = noisy ? time * 4 : time - denoising
  const total = noisy ? denoising * 4 : last
  // Anchor both phases to the playback clock so slow paints don't stretch the trip.
  useLayoutEffect(() => {
    if (startedAt === null) return
    let frame: number
    const advance = (now: number) => {
      const elapsed = Math.max(0, now - startedAt)
      const next =
        elapsed < noiseDuration
          ? Math.floor(elapsed / noiseFrameMs)
          : denoising + Math.floor((elapsed - noiseDuration) / travelFrameMs)
      if (next >= end) {
        setStartedAt(null)
        setTick(-1)
      } else if (next !== time) setTick(next)
      else frame = requestAnimationFrame(advance)
    }
    frame = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(frame)
  }, [startedAt, time, end, setTick])
  return (
    <div className="tool-demo ts-plan">
      <div className="tool-switch">
        {[c.fixed, c.skip].map((label, i) => (
          <button
            type="button"
            key={i}
            disabled={!ready}
            aria-pressed={mode === i}
            onClick={() => {
              if (mode !== i) {
                setMode(i)
                if (!noisy) {
                  setStartedAt(null)
                  setTick(-1)
                }
              }
            }}
          >
            <Copy text={label} />
          </button>
        ))}
      </div>
      <div className="ts-stage">
        <Maze
          run={run}
          frame={noisy ? run.frames[time] : undefined}
          position={!noisy && time < end ? time - denoising : undefined}
        />
        <div className="ts-side">
          <Legend />
          <div className="ts-readout">
            <div className="ts-phase">
              <span aria-hidden={!noisy}>
                <Copy text={c.noise} />
              </span>
              <span aria-hidden={noisy}>
                <Copy text={c.motion} />
              </span>
            </div>
            <b>
              {step} / {total}
            </b>
          </div>
          <div className="ts-status" aria-live="polite">
            <span
              aria-hidden={time !== end && (noisy || run.collision < 0 || step < run.collision)}
            >
              <Copy text={run.collision < 0 ? c.success : c.hit} />
            </span>
          </div>
        </div>
      </div>
      <div className="ts-controls">
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            const from = time === end ? 0 : time
            if (!playing) setTick(from)
            setStartedAt(playing ? null : performance.now() - elapsedAt(from))
          }}
        >
          <Copy text={playing ? ui.pqueue.pause : ui.pqueue.play} />
        </button>
        <input
          disabled={!ready}
          aria-label={gt(c.scrub)}
          aria-valuetext={gt(phase) + ' ' + step + ' / ' + total}
          type="range"
          min="0"
          max={end}
          value={time}
          onChange={(e) => {
            setStartedAt(null)
            setTick(e.currentTarget.valueAsNumber)
          }}
        />
      </div>
    </div>
  )
}

export function TimeWeight() {
  return (
    <>
      <var>{invariant.timeWeight}</var>
      <sub>{invariant.timeSubscript}</sub>
    </>
  )
}

export function Guidance() {
  const ready = useHydrated()
  const [index, setIndex] = useRememberedState('timeskip:penalty', 0)
  const run = samples.guided[index]
  const locale = useLocale()
  const gt = useTranslate()
  return (
    <div className="tool-demo ts-guidance">
      <div className="ts-stage">
        <Maze run={run} />
        <div className="ts-side">
          <div className="ts-readout">
            <Copy text={c.totalSteps} />
            <b>{run.track.split(' ').length - 1}</b>
          </div>
          <div className="ts-status" aria-live="polite">
            <Copy text={run.collision < 0 ? c.success : c.hit} />
          </div>
        </div>
      </div>
      <div className="tool-switch" role="group" aria-label={gt(c.penalty)}>
        {samples.guided.map((_, i) => (
          <button
            key={i}
            type="button"
            disabled={!ready}
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
          >
            <TimeWeight /> = {formatNumber(locale, (5 + i) / 1000, 3)}
          </button>
        ))}
      </div>
    </div>
  )
}

// Report, Figure 8. Each pair is [fixed interval, timeskip] out of 100 trials.
const rates = [
  [
    [50, 86],
    [55, 94],
    [13, 52],
  ],
  [
    [66, 93],
    [61, 88],
    [36, 78],
  ],
]
export function SolveRates() {
  const ready = useHydrated()
  const [net, setNet] = useRememberedState('timeskip:net', 1)
  const locale = useLocale()
  return (
    <div className="tool-demo ts-rates">
      <div className="tool-switch">
        {[invariant.unet, invariant.eqnet].map((name, i) => (
          <button
            key={name}
            type="button"
            disabled={!ready}
            aria-pressed={net === i}
            onClick={() => setNet(i)}
          >
            {name}
          </button>
        ))}
      </div>
      <table>
        <thead>
          <tr>
            {[c.environment, c.fixedRate, c.skipRate].map((label, i) => (
              <th key={i} scope="col">
                <Copy text={label} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[c.open, c.u, c.medium].map((maze, i) => (
            <tr key={i}>
              <th scope="row">
                <Copy text={maze} />
              </th>
              {rates[net][i].map((n, j) => (
                <td key={j}>
                  <div>
                    <span>
                      <i style={{ width: n + '%' }} />
                    </span>
                    {formatNumber(locale, n / 100, 0, 'percent')}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
