import { LinkArrow } from './LinkArrow'
import { useHydrated } from '@tanstack/react-router'
import ui from '../content/ui/labels'
import { useRememberedState } from '../hooks/usePageMemory'
import { formatNumber, useLocale, useTranslate } from '../lib/i18n'
import { Copy } from './Copy'
import { blockWidth, cameraHalfFov } from './LeKiwi'

const c = ui.interp
// Probe and steering results from the project report, in hundredths.
// Each series runs from the first transformer block (0) to the last (11).
const commands = [
  {
    label: c.forward,
    probe: [21, 47, 48, 65, 73, 79, 85, 89, 89, 90, 91, 90],
    flip: [0, 0, 0, 2, 2, 4, 11, 94, 95, 100, 100, 100],
  },
  {
    label: c.side,
    probe: [9, 43, 41, 69, 82, 86, 89, 91, 92, 93, 94, 94],
    flip: [7, 18, 58, 20, 55, 57, 70, 72, 73, 97, 100, 100],
  },
  {
    label: c.turn,
    probe: [4, 33, 40, 57, 66, 75, 88, 91, 90, 90, 90, 90],
    flip: [7, 4, 28, 77, 83, 54, 84, 86, 86, 87, 99, 100],
  },
]

function Block() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 46">
      <g fill="none" stroke="currentColor" strokeWidth="1.2">
        <path d="M0 28H48M2 28V10H17V28M24 28V10H39V28M39 28V34L24 43" />
        <rect x="3" y="3" width="13" height="14" rx="2" className="ip-attention" />
        <rect x="25" y="3" width="13" height="14" rx="2" className="ip-mlp" />
        {[17, 39].map((x) => (
          <g key={x} transform={`translate(${x} 28)`}>
            <circle r="5" fill="var(--bg)" />
            <path d="M-3 0H3M0 -3V3" />
          </g>
        ))}
        <circle cx="24" cy="43" r="2.4" fill="currentColor" />
      </g>
    </svg>
  )
}

export function ProbeChain() {
  const [axis, setAxis] = useRememberedState('interp:axis', 0)
  const [layer, setLayer] = useRememberedState('interp:layer', 6)
  const ready = useHydrated()
  const locale = useLocale()
  const gt = useTranslate()
  const { probe, flip } = commands[axis]
  return (
    <div className="tool-demo ip-chain">
      <div className="tool-switch" role="group" aria-label={gt(c.actions)}>
        {commands.map(({ label }, i) => (
          <button
            key={i}
            type="button"
            disabled={!ready}
            aria-pressed={i === axis}
            onClick={() => setAxis(i)}
          >
            <Copy text={label} />
          </button>
        ))}
      </div>
      <div className="ip-key">
        <span>
          <i className="ip-attention" />
          <Copy text={c.attention} />
        </span>
        <span>
          <i className="ip-mlp" />
          <Copy text={c.mlp} />
        </span>
        <span>
          <i className="ip-tap" />
          <Copy text={c.tap} />
        </span>
      </div>
      <div className="ip-note">
        <Copy text={c.layers} />
      </div>
      <div className="ip-blocks" role="group" aria-label={gt(c.layers)}>
        {probe.map((_, i) => (
          <button
            key={i}
            type="button"
            disabled={!ready}
            aria-pressed={layer === i}
            onClick={() => setLayer(i)}
          >
            <Block />
            <span>
              <span className="sr-only">
                <Copy text={c.layer} />{' '}
              </span>
              {i}
            </span>
            <span className="ip-bars" aria-hidden="true">
              <i style={{ height: probe[i] + '%' }} />
              <i style={{ height: flip[i] + '%' }} />
            </span>
          </button>
        ))}
      </div>
      <div className="ip-readout" aria-live="polite" aria-atomic="true">
        <b>
          <Copy text={c.layer} /> {layer}
        </b>
        <span>
          <i />
          <Copy text={c.read} /> <b>{formatNumber(locale, probe[layer] / 100, 2)}</b>
        </span>
        <span>
          <i />
          <Copy text={c.flip} /> <b>{formatNumber(locale, flip[layer] / 100, 0, 'percent')}</b>
        </span>
      </div>
    </div>
  )
}

const runs = [
  { label: c.baseline, caption: c.normalCaption, video: 'SqWRPWIBLCE', offset: 0 },
  { label: c.strafe, caption: c.sideCaption, video: 'ZmJC5fLJ_e4', offset: -54 },
  { label: c.rotate, caption: c.turnCaption, video: 'hlqGfMQTWb8', offset: 54 },
]

const wheelTop = 21
const wheelThickness = 6
const targetWidth = blockWidth(2 * (wheelTop + wheelThickness))
const reach = 106
const halfSpan = reach * Math.sin(cameraHalfFov)
const depth = reach * Math.cos(cameraHalfFov)

export function RobotSteering() {
  const [run, setRun] = useRememberedState('interp:run', 0)
  const ready = useHydrated()
  const gt = useTranslate()
  const { offset, caption, video } = runs[run]
  const angle = (Math.atan2(-offset, 86) * 180) / Math.PI
  const pose = `translate(${offset} 111) rotate(${angle})`
  return (
    <div className="tool-demo ip-robot">
      <div className="tool-switch" role="group" aria-label={gt(c.demo)}>
        {runs.map(({ label }, i) => (
          <button
            key={i}
            type="button"
            disabled={!ready}
            aria-pressed={i === run}
            onClick={() => setRun(i)}
          >
            <Copy text={label} />
          </button>
        ))}
      </div>
      <div className="ip-example">
        <svg aria-hidden="true" viewBox="-126 0 252 180">
          <path
            transform={`${pose} translate(0 -20)`}
            d={`M0 0L${-halfSpan} ${-depth}A${reach} ${reach} 0 0 1 ${halfSpan} ${-depth}Z`}
            fill="var(--wash)"
          />
          <path d="M0 166V24" stroke="var(--mut)" strokeDasharray="3 5" opacity=".6" />
          <rect
            x={-targetWidth / 2}
            y="12"
            width={targetWidth}
            height="13"
            rx="2"
            fill="#48b37b"
            stroke="#207953"
          />
          <g fill="none" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            {run === 0 ? (
              <path d="M0 165V147M-5 152L0 147L5 152" stroke="var(--ink)" />
            ) : (
              <g transform={`scale(${run === 1 ? 1 : -1} 1)`}>
                <path
                  d="M0 154H-54M-48 148L-54 154L-48 160"
                  stroke={run === 1 ? 'var(--ink)' : 'currentColor'}
                />
                <path
                  d="M-86 91A38 38 0 0 1 -28 83M-29 74L-28 83L-37 84"
                  stroke={run === 2 ? 'var(--ink)' : 'currentColor'}
                />
              </g>
            )}
          </g>
          <g transform={pose}>
            <path
              d="M-25 -7Q-24 -16 -13 -17H13Q24 -16 25 -7L9 22Q0 28 -9 22Z"
              fill="var(--bg)"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            {[0, 120, 240].map((r) => (
              <rect
                key={r}
                x="-10"
                y={wheelTop}
                width="20"
                height={wheelThickness}
                rx="2"
                fill="currentColor"
                transform={`rotate(${r})`}
              />
            ))}
            <rect x="-9" y="-20" width="18" height="8" rx="2" fill="var(--ink)" />
            <circle r="7" fill="var(--wash)" stroke="var(--ink)" />
          </g>
        </svg>
        <div aria-live="polite">
          <Copy text={caption} />
          <a href={`https://youtu.be/${video}`} target="_blank" rel="noreferrer">
            <Copy text={run === 0 ? c.video : c.videoNote} /> <LinkArrow />
          </a>
        </div>
      </div>
    </div>
  )
}
