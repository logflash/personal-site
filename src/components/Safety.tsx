import { useEffect, useRef, useState } from 'react'
import ui from '../content/ui/labels'
import { useRememberedState } from '../hooks/usePageMemory'
import { formatNumber, useLocale, useTranslate } from '../lib/i18n'
import { Copy } from './Copy'

const c = ui.pacman
const lanes = [1, 4, 7, 10]
const stops = Array.from({ length: 10 }, (_, i) => i + 1)

function Paths() {
  return (
    <g className="safety-paths">
      {lanes.map((n) => (
        <path key={n} d={`M1 ${n} h9 M${n} 1 v9`} />
      ))}
      {stops.flatMap((x) =>
        stops.map((y) =>
          lanes.includes(x) || lanes.includes(y) ? (
            <circle key={x * 12 + y} cx={x} cy={y} r=".07" />
          ) : null,
        ),
      )}
    </g>
  )
}

function Pellet({ x, y }: { x: number; y: number }) {
  return <circle cx={x} cy={y} r=".2" fill="white" stroke="var(--pellet-edge)" strokeWidth=".04" />
}

function Token({
  from,
  to = from,
  player = false,
}: {
  from: number
  to?: number
  player?: boolean
}) {
  const x = from % 12,
    y = Math.floor(from / 12)
  const dx = (to % 12) - x,
    dy = Math.floor(to / 12) - y
  return (
    <g
      className="safety-token"
      style={{ transform: `translate(${x}px,${y}px)` }}
      color={player ? 'var(--runner)' : 'var(--pursuer)'}
    >
      {from !== to && (
        <path
          transform={`rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}
          d="M.4 0H.7M.57 -.13L.7 0 .57 .13"
          stroke={player ? 'var(--runner-edge)' : 'currentColor'}
          strokeWidth=".09"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      )}
      <g fill="currentColor">
        {player ? (
          <circle r=".32" stroke="var(--runner-edge)" strokeWidth=".05" />
        ) : (
          <path d="M-.3 0a.3 .3 0 0 1 .6 0v.3h-.6Z" />
        )}
      </g>
    </g>
  )
}

function Key() {
  return (
    <div className="safety-key">
      {[c.player, c.ghosts, c.pellet].map((label, i) => (
        <span key={i}>
          <i />
          <Copy text={label} />
        </span>
      ))}
    </div>
  )
}

// Cell ids are row * 12 + column, as in value_iteration_multi_opt.cpp.
// Pellets 55 and 100, duration 6. Only the inward pair traps the right move.
const replies = [
  [51, 55],
  [49, 55],
  [51, 57],
  [49, 57],
] as const

function GhostArrow({ right }: { right: boolean }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
      <path
        d="M2 8h12m-4-4 4 4-4 4"
        transform={right ? undefined : 'translate(16 0) scale(-1 1)'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Junction() {
  const [move, setMove] = useRememberedState('safety:move', 0)
  const [pair, setPair] = useRememberedState('safety:reply', 0)
  const gt = useTranslate()
  const [left, right] = replies[pair]
  const message = move ? c.escape : pair === 0 ? c.trap : c.lucky
  return (
    <div className="tool-demo safety-example">
      <div className="tool-switch">
        {[c.right, c.down].map((label, i) => (
          <button key={i} type="button" aria-pressed={move === i} onClick={() => setMove(i)}>
            <Copy text={label} />
          </button>
        ))}
      </div>
      <div className="safety-layout">
        <div>
          <svg viewBox="-.5 -.5 12 12" role="img" aria-label={gt(c.diagram)}>
            <Paths />
            <Pellet x={7} y={4} />
            <Pellet x={4} y={8} />
            <Token from={50} to={left} />
            <Token from={56} to={right} />
            <Token player from={52} to={move ? 64 : 53} />
          </svg>
          <Key />
        </div>
        <div className="safety-controls">
          <Copy text={c.responses} />
          <div className="tool-switch">
            {replies.map(([a, b], i) => (
              <button
                type="button"
                key={i}
                aria-label={`${a === 51 ? '→' : '←'} ${b === 55 ? '←' : '→'}`}
                aria-pressed={pair === i}
                onClick={() => setPair(i)}
              >
                <GhostArrow right={a === 51} />
                <GhostArrow right={b === 57} />
              </button>
            ))}
          </div>
          <div>
            <Copy text={c.safe} /> <strong>{move ? 4 : 3} / 4</strong>
          </div>
        </div>
      </div>
      <div className="safety-caption" aria-live="polite">
        {[c.trap, c.lucky, c.escape].map((text, i) => (
          <div key={i} aria-hidden={message !== text}>
            <Copy text={text} />
          </div>
        ))}
      </div>
    </div>
  )
}

// Report, Fig. 2. Each row gives survival and win counts out of 1,000.
const rates = [
  [
    [1000, 10],
    [807, 503],
    [769, 418],
    [1000, 519],
  ],
  [
    [1000, 738],
    [937, 937],
    [838, 838],
    [1000, 1000],
  ],
]
export function Results() {
  const [strategy, setStrategy] = useRememberedState('safety:strategy', 0)
  const locale = useLocale()
  return (
    <div className="tool-demo safety-results">
      <div className="tool-switch">
        {[c.optimal, c.greedy].map((text, i) => (
          <button
            type="button"
            key={i}
            aria-pressed={strategy === i}
            onClick={() => setStrategy(i)}
          >
            <Copy text={text} />
          </button>
        ))}
      </div>
      <table>
        <thead>
          <tr>
            {[c.strategy, c.survive, c.win].map((text, i) => (
              <th key={i} scope="col">
                <Copy text={text} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[c.policy, c.penalty, c.reachable, c.filtered].map((label, i) => (
            <tr key={i}>
              <th scope="row">
                <Copy text={label} />
              </th>
              {rates[strategy][i].map((n, j) => (
                <td key={j}>
                  <div>
                    <span>
                      <i style={{ width: `${n / 10}%` }} />
                    </span>
                    {formatNumber(locale, n / 1000, 1, 'percent')}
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

// The two observed states from Fig. 8, cropped to the top of the maze.
export function Stalemate() {
  const board = useRef<SVGSVGElement>(null)
  const [frame, setFrame] = useRememberedState('safety:frame', false)
  const [paused, setPaused] = useRememberedState('safety:paused', false)
  const [reduced, setReduced] = useState(false)
  const [visible, setVisible] = useState(false)
  const playing = !paused && !reduced
  const gt = useTranslate()

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const syncMotion = () => setReduced(motion.matches)
    syncMotion()
    motion.addEventListener('change', syncMotion)
    let onScreen = false
    const syncVisibility = () => setVisible(onScreen && !document.hidden)
    const observer = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting
      syncVisibility()
    })
    observer.observe(board.current!)
    document.addEventListener('visibilitychange', syncVisibility)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', syncVisibility)
      motion.removeEventListener('change', syncMotion)
    }
  }, [])

  useEffect(() => {
    if (!visible || !playing) return
    const timer = window.setInterval(() => setFrame((previous) => !previous), 800)
    return () => window.clearInterval(timer)
  }, [visible, playing])

  return (
    <div className="tool-demo safety-loop">
      <svg ref={board} viewBox="0 0 11 3" role="img" aria-label={gt(c.stalemate)}>
        <Paths />
        <Pellet x={1} y={1} />
        <Pellet x={10} y={1} />
        <Token player from={frame ? 31 : 19} />
        <Token from={frame ? 28 : 16} />
        <Token from={frame ? 13 : 25} />
      </svg>
      <Key />
      <div className="tool-switch">
        <button
          type="button"
          onClick={() => {
            setReduced(false)
            setPaused(playing)
          }}
        >
          <Copy text={playing ? ui.pqueue.pause : ui.pqueue.play} />
        </button>
      </div>
    </div>
  )
}
