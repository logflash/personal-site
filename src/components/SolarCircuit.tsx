import { useRef } from 'react'
import { circuitLabels } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useRememberedState } from '../hooks/usePageMemory'
import { Copy } from './Copy'

const copy = ui.solar
// Fit the export's coordinates to the 614px content width of the open card.
const unitsPerPixel = 1114 / 614
// The VB supply crosses the gate and VS traces without joining them.
const bootstrap = 'M374 296H454a9 9 0 0 0 18 0H535a9 9 0 0 0 18 0H579V461H554'

// Preserve Figure 9's component coordinates. Expand the input net into
// the INA3221 breakout and connect the bootstrap diode to VB, not VS.
const schematic = (
  <svg
    viewBox="0 -100 1114 730"
    aria-hidden="true"
    fill="none"
    strokeLinejoin="round"
    strokeLinecap="round"
  >
    <g className="solar-wires" stroke="var(--wire)" strokeWidth="2">
      <path d="M82 -30H175M226 -30H315V70H405M150 -30V2M250 -30V2M74 19H120M74 45H120M150 61V86M250 61V86" />
      <path d="M521 70H677M748 70H1025V97M1025 148V159H633V134M633 113V70M837 70V107M837 121V159M837 159V177" />
      <path d="M463 124V222M463 273V319H357M357 284H374V383M374 398V426H544V70M357 426H374M533 461H357M508 461V372M143 461V577H250V569M214 569V595" />
      <path d={bootstrap} />
      <path d="M744 370H786M744 410H786M951 370H998M951 410H998M868 446V467M849 467H887L868 486Z" />
    </g>
    <g stroke="var(--part)" strokeWidth="3">
      <path d="M8 -48H64L82 -30L64 -12H8ZM51 373H125L143 390L125 408H51Z" strokeWidth="2" />
      <path d="M175 -40H226V-20H175Z" />
      <rect x="120" y="2" width="170" height="59" fill="var(--chip)" />
      <rect x="786" y="333" width="165" height="113" fill="var(--chip)" />
      <circle cx="463" cy="82" r="39" />
      <path d="M405 70H438V94M488 94V70H521M438 70V59H457M469 59H488V70M457 53V65M469 53L457 59L469 65Z" />
      <path d="M432 95H445M457 95H469M481 95H494M438 102H488M463 102V124M463 94V70H488M457 78H469L463 89Z" />
      <circle cx="438" cy="70" r="4" fill="var(--part)" />
      <circle cx="488" cy="70" r="4" fill="var(--part)" />
      <path d="M453 222H473V273H453ZM352 383H397M352 398H397M533 446V476L554 461ZM554 446V476M618 113H648M618 134H648L633 113ZM816 107H859M816 121H859M1015 97H1035V148H1015Z" />
      <path d="M677 70a9 10 0 0 1 18 0a9 10 0 0 1 18 0a9 10 0 0 1 18 0a8.5 10 0 0 1 17 0" />
      <path
        d="M250 248V177M241 194L250 177L259 194M508 373V355M499 372L508 355L517 372M819 177H855L837 195ZM196 595H232L214 613Z"
        strokeWidth="2"
      />
      <rect x="178" y="248" width="143" height="286" fill="var(--chip)" />
      <path
        d="M143 390H178M143 426H178M143 461H178M321 284H357M321 319H357M321 426H357M321 461H357M321 497H357M214 534V569M250 534V569"
        strokeWidth="2"
      />
    </g>
    <path
      stroke="var(--trace)"
      strokeWidth="2"
      d="M134 417l18 18m0 -18l-18 18M348 488l18 18m0 -18l-18 18"
    />
    <g className="solar-junctions" fill="var(--wire)">
      {[
        [544, 70],
        [150, -30],
        [250, -30],
        [374, 296],
        [633, 70],
        [837, 70],
        [837, 159],
        [374, 426],
        [508, 461],
        [214, 577],
      ].map(([cx, cy]) => (
        <circle key={cx + '-' + cy} cx={cx} cy={cy} r="5.5" />
      ))}
    </g>
    <g className="solar-ink" transform={`scale(${unitsPerPixel})`}>
      {circuitLabels.map(([x, y, text, rotate], i) => (
        <text
          key={i}
          transform={`translate(${x / unitsPerPixel} ${y / unitsPerPixel}) rotate(${rotate ?? 0})`}
          fill={i < 2 || /^\d+$/.test(text) ? 'var(--part)' : 'var(--notation)'}
        >
          {text}
        </text>
      ))}
    </g>
    <g stroke="var(--trace)" strokeWidth="6">
      <path className="solar-sensor" d="M150 -30V2M250 -30V2M74 19H120M74 45H120" />
      <path className="solar-input" d="M82 -30H175M226 -30H315V70H350M306 12L315 24L324 12" />
      <path className="solar-feed" d="M350 70H438V95H488V70H633" />
      <path className="solar-return" d="M837 159H633V70M624 101L633 89L642 101" />
      <path
        className="solar-output"
        d="M633 70H677a9 10 0 0 1 18 0a9 10 0 0 1 18 0a9 10 0 0 1 18 0a8.5 10 0 0 1 17 0H1025V97M943 61L955 70L943 79M1025 148V159H837"
      />
      <path
        className="solar-gate"
        d="M143 390H178M321 319H463V273M463 222V102M454 196L463 184L472 196M321 284H374V383M374 398V426H544V70M321 426H374M508 372V461H533M951 370H998"
      />
      <path className="solar-sensor" d="M744 370H786M744 410H786" />
      <g className="solar-gate">
        <path
          d="M451 296h3a9 9 0 0 0 18 0h3M532 296h3a9 9 0 0 0 18 0h3"
          stroke="var(--bg)"
          strokeWidth="12"
        />
        <path d={bootstrap} />
      </g>
    </g>
  </svg>
)

export function SolarCircuit() {
  const [mode, setMode] = useRememberedState('solar:mode', 0)
  const viewer = useRef<HTMLDialogElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  function focusCircuit(index: number) {
    if (!viewer.current?.open || !viewport.current) return
    const scroll = viewport.current
    scroll.scrollLeft = [0.34, 1, 1, 0][index] * scroll.scrollWidth - scroll.clientWidth / 2
    scroll.scrollTop = index === 0 ? (scroll.scrollHeight - scroll.clientHeight) / 2 : 0
  }
  const controls = (
    <div className="tool-switch">
      {[copy.gate, copy.on, copy.off, copy.sensor].map((text, i) => (
        <button
          key={i}
          type="button"
          aria-pressed={mode === i}
          onClick={() => {
            setMode(i)
            focusCircuit(i)
          }}
        >
          <Copy text={text} />
        </button>
      ))}
    </div>
  )
  const captions = [copy.bootstrap, copy.charging, copy.discharging, copy.sensing]
  return (
    <div className="tool-demo solar-circuit" data-mode={mode}>
      {controls}
      <div className="solar-sheet">
        {schematic}
        <button
          type="button"
          className="solar-zoom"
          aria-haspopup="dialog"
          onClick={() => {
            viewer.current?.showModal()
            focusCircuit(mode)
          }}
        >
          <svg
            viewBox="0 0 20 20"
            width="16"
            height="16"
            aria-hidden="true"
            stroke="currentColor"
            fill="none"
            strokeWidth="1.6"
            strokeLinecap="round"
          >
            <circle cx="8" cy="8" r="6" />
            <path d="M12.5 12.5L18 18M5.5 8H10.5M8 5.5V10.5" />
          </svg>
          <Copy text={copy.zoom} />
        </button>
      </div>
      <div className="tool-notes" aria-live="polite">
        {captions.map((text, i) => (
          <div key={i} style={{ visibility: mode === i ? 'visible' : 'hidden' }}>
            <Copy text={text} />
          </div>
        ))}
      </div>
      <dialog ref={viewer} aria-labelledby="solar-diagram-heading">
        <header>
          <strong id="solar-diagram-heading">
            <Copy text={copy.hardware} />
          </strong>
          <button type="button" onClick={() => viewer.current?.close()}>
            <Copy text={copy.close} />
          </button>
        </header>
        {controls}
        <div className="solar-scroll" tabIndex={0} ref={viewport}>
          {schematic}
        </div>
        <div className="tool-notes" aria-live="polite">
          <Copy text={captions[mode]} />
        </div>
      </dialog>
    </div>
  )
}
