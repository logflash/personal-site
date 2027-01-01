import { useEffect, useId, useState } from 'react'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useRememberedState } from '../hooks/usePageMemory'
import { useTranslate } from '../lib/i18n'
import { Copy } from './Copy'

const copy = ui.pqueue
// One-based register addresses. Each parent reads the previous clock's
// values. The two-cycle spacing keeps simultaneous swaps disjoint.
const initial = [0, 81, 64, 73, 38, 52, 59, 47, 21, 12, 32, 18]
const pushes = [87, 96]
const values = [...initial.slice(1), ...pushes]

function trace(pipelined: boolean) {
  const interval = pipelined ? 2 : 4
  const captions = [
    copy.insert,
    copy.first,
    ...(pipelined ? [copy.overlap, copy.double] : [copy.wait, copy.single, copy.start, copy.climb]),
    copy.near,
    pipelined ? copy.endFast : copy.endSlow,
  ]
  const frames = [initial]
  for (let step = 0; step < captions.length; step++) {
    const prev = frames[step]
    const next = prev.slice()
    for (let parent = 1; 2 * parent < prev.length; parent++) {
      const left = parent * 2
      const child = prev[left + 1] > prev[left] ? left + 1 : left
      if (prev[child] > prev[parent]) {
        next[parent] = prev[child]
        next[child] = prev[parent]
      }
    }
    if (step === 0) next.push(pushes[0])
    if (step === interval) next.push(pushes[1])
    frames.push(next)
  }
  return { interval, captions, frames }
}

const serial = trace(false)
const parallel = trace(true)

const positions = Array.from({ length: 16 }, (_, i) => {
  const level = Math.floor(Math.log2(i || 1))
  const width = 2 ** level
  return { x: ((i - width + 0.5) * 100) / width, y: 12.5 + level * 25 }
})

function Heap({
  frames,
  cycle,
  zoom = false,
  before = false,
}: {
  frames: number[][]
  cycle: number
  zoom?: boolean
  before?: boolean
}) {
  const marker = useId()
  const previous = frames[cycle - 1]
  const current = frames[cycle]
  const heap = before ? previous : current
  // Zoom in on one parent and its children for the architecture example.
  const slots = zoom ? [1, 2, 3] : positions.slice(1).map((_, i) => i + 1)
  const point = (i: number) =>
    zoom ? { x: i === 1 ? 50 : i === 2 ? 21 : 79, y: i === 1 ? 20 : 80 } : positions[i]
  return (
    <div className="heap-tree" aria-hidden="true">
      <svg>
        <defs>
          {pushes.map((value) => (
            <marker
              key={value}
              data-push={value}
              id={marker + '-' + value}
              viewBox="0 0 10 10"
              refX="5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M0 0 10 5 0 10 2 5Z" />
            </marker>
          ))}
        </defs>
        {slots.slice(1).map((i) => {
          const parent = Math.floor(i / 2)
          const a = point(i),
            b = point(parent)
          const swap = current[i] === previous[parent] && current[parent] === previous[i]
          return (
            <g key={i} data-push={swap ? previous[i] : undefined}>
              <line
                x1={a.x + '%'}
                y1={a.y + '%'}
                x2={b.x + '%'}
                y2={b.y + '%'}
                className={i >= heap.length ? 'empty' : swap ? 'active' : undefined}
              />
              {swap && (!zoom || before) && (
                <line
                  x1={a.x + '%'}
                  y1={a.y + '%'}
                  x2={(a.x + b.x) / 2 + '%'}
                  y2={(a.y + b.y) / 2 + '%'}
                  className="active"
                  markerEnd={`url(#${marker}-${previous[i]})`}
                />
              )}
            </g>
          )
        })}
      </svg>
      {slots
        .filter((i) => i >= heap.length)
        .map((i) => (
          <span
            key={-i}
            className="empty"
            style={{ left: point(i).x + '%', top: point(i).y + '%' }}
          />
        ))}
      {values.map((value) => {
        const i = heap.indexOf(value)
        if (!slots.includes(i)) return null
        const { x, y } = point(i)
        return (
          <span
            key={value}
            data-slot={i}
            data-value={value}
            data-push={Math.max(previous[i] ?? value, current[i])}
            style={{ left: x + '%', top: y + '%' }}
            className={previous[i] !== current[i] ? 'active' : undefined}
          >
            {value}
          </span>
        )
      })}
    </div>
  )
}

export function QueueArchitecture() {
  return (
    <div className="tool-demo heap-architecture">
      <div className="heap-branches">
        {[copy.before, copy.after].map((label, i) => (
          <div key={i}>
            <Copy text={label} />
            <Heap frames={parallel.frames} cycle={4} zoom before={i === 0} />
          </div>
        ))}
      </div>
      <div className="heap-caption">
        <Copy text={copy.swap} />
      </div>
    </div>
  )
}

export function PriorityQueueDemo() {
  const gt = useTranslate()
  const [pipelined, setPipelined] = useRememberedState('pqueue:parallel', true)
  const [clock, setCycle] = useRememberedState('pqueue:clock', 1)
  const [playing, setPlaying] = useState(false)
  const { captions, frames, interval } = pipelined ? parallel : serial
  const last = captions.length
  const cycle = Math.min(clock, last)
  const end = cycle === last
  function seek(target: number) {
    setPlaying(false)
    setCycle(target)
  }
  useEffect(() => {
    if (!playing || end) return
    const timer = window.setTimeout(() => {
      setCycle(cycle + 1)
      if (cycle + 1 === last) setPlaying(false)
    }, 1600)
    return () => window.clearTimeout(timer)
  }, [playing, cycle, end, last, setCycle])

  return (
    <div className="tool-demo heap-demo">
      <div className="tool-switch">
        {[copy.serial, copy.pipelined].map((label, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={pipelined === Boolean(i)}
            onClick={() => {
              setPlaying(false)
              setPipelined(Boolean(i))
            }}
          >
            <Copy text={label} />
          </button>
        ))}
      </div>
      <Heap frames={frames} cycle={cycle} />
      <div className="heap-caption" role="status">
        {Array.from(new Set([...serial.captions, ...parallel.captions])).map((text, i) => (
          <span key={i} aria-hidden={text !== captions[cycle - 1]}>
            <Copy text={text} />
          </span>
        ))}
      </div>
      <div className="heap-clock">
        <label htmlFor="heap-cycle">
          <Copy text={copy.cycle} />
        </label>
        <div className="heap-signal">
          {serial.captions.map((_, i) => (
            <span key={i} aria-hidden="true" className={i + 1 === cycle ? 'current' : undefined}>
              {i < last ? i + 1 : null}
            </span>
          ))}
          <input
            id="heap-cycle"
            type="range"
            min={1}
            max={last}
            value={cycle}
            style={{ width: (last / serial.captions.length) * 100 + '%' }}
            onChange={(event) => seek(event.currentTarget.valueAsNumber)}
          />
        </div>
        {pushes.map((value, i) => (
          <div key={value} className="heap-row" data-push={value} aria-hidden="true">
            <span>
              {invariant.push} {value}
            </span>
            <div className="heap-strip">
              {captions.map((_, j) => (
                <i
                  key={j}
                  className={j >= i * interval && j < i * interval + 4 ? 'busy' : undefined}
                  data-current={j + 1 === cycle || undefined}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="tool-switch heap-controls">
        <button
          type="button"
          disabled={cycle === 1}
          aria-label={gt(copy.previous)}
          onClick={() => seek(cycle - 1)}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="m13 4-6 6 6 6" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => {
            if (end) setCycle(1)
            setPlaying(!playing)
          }}
        >
          <Copy text={playing ? copy.pause : end ? copy.again : copy.play} />
        </button>
        <button
          type="button"
          disabled={end}
          aria-label={gt(copy.next)}
          onClick={() => seek(cycle + 1)}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="m7 4 6 6-6 6" />
          </svg>
        </button>
      </div>
    </div>
  )
}
