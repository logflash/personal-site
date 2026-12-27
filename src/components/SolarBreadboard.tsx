import { useRememberedState } from '../hooks/usePageMemory'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { Copy } from './Copy'

const copy = ui.solar

function Pins({ x, y, n, pitch = 16 }: { x: number; y: number; n: number; pitch?: number }) {
  return (
    <g fill="#34363a" stroke="#dbb56e" strokeWidth="2.5">
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} cx={x + i * pitch} cy={y} r="4" />
      ))}
    </g>
  )
}

function Wire({ d, color }: { d: string; color: string }) {
  return (
    <g fill="none" strokeLinecap="round">
      <path
        d={d}
        stroke="#17171b"
        strokeOpacity=".32"
        strokeWidth="10"
        transform="translate(0 2)"
      />
      <path className="board-wire" d={d} stroke={color} strokeWidth="8" />
      <path d={d} stroke="white" strokeOpacity=".22" strokeWidth="2" transform="translate(0 -2)" />
    </g>
  )
}

// Horizontal rails, 30 isolated five-hole strips per bank, pitch 16.
// Upper strips y=232..296, lower y=344..408. The DIP straddles the gap.
// Cable bends and obscured rows are reconstructed, not measured from the photo.
const black = '#34323b',
  red = '#cc4137'
const board = (
  <svg viewBox="0 0 700 515" aria-hidden="true" className="solar-board">
    <defs>
      <pattern id="solar-holes" width="16" height="16" patternUnits="userSpaceOnUse">
        <rect x="4" y="4" width="8" height="8" rx="1.5" fill="#bcb6a8" />
        <rect x="5.5" y="5.5" width="5" height="5" rx="1" fill="#55524e" />
      </pattern>
    </defs>
    <rect x="86" y="167" width="500" height="321" rx="8" fill="#bcb9af" />
    <rect x="86" y="160" width="500" height="321" rx="8" fill="#f3efe2" stroke="#a5a295" />
    {[176, 224, 336, 432].map((y) => (
      <rect
        key={y}
        x="96"
        y={y}
        width="480"
        height={y === 224 || y === 336 ? 80 : 32}
        fill="url(#solar-holes)"
      />
    ))}
    <path d="M86 320H586" stroke="#cec8be" strokeWidth="7" />
    <path d="M98 169H575M98 424H575" stroke="#d45249" strokeWidth="3" />
    <path d="M98 214H575M98 471H575" stroke="#5378bc" strokeWidth="3" />
    <Wire d="M104 200C60 206 55 413 120 456" color={black} />
    <g fill="var(--fg)" textAnchor="end">
      <text x="72" y="189">
        {invariant.vdd}
      </text>
      <text x="72" y="206">
        {invariant.ground}
      </text>
      <text x="72" y="445">
        {invariant.vcc}
      </text>
      <text x="72" y="462">
        {invariant.ground}
      </text>
    </g>
    <g className="board-control">
      {/* USB left. GND, 0..12 below, VIN, GND, 3.3 V, 23..13 above. */}
      <rect
        x="96"
        y="253"
        width="225"
        height="118"
        rx="4"
        fill="#154a41"
        stroke="#0e342e"
        strokeWidth="3"
      />
      <Pins x={104} y={264} n={14} />
      <Pins x={104} y={360} n={14} />
      <rect
        x="82"
        y="291"
        width="43"
        height="42"
        rx="3"
        fill="#a5a8ac"
        stroke="#505159"
        strokeWidth="3"
      />
      <rect x="145" y="285" width="47" height="47" fill="#24262c" rx="2" />
      <rect x="210" y="282" width="24" height="17" rx="2" fill="#cbc7bd" />
      <rect x="265" y="280" width="24" height="22" rx="3" fill="#b4b0a8" />
      <circle cx="277" cy="291" r="8" fill="#494947" />
      <text x="205" y="330">
        {invariant.teensy}
      </text>
      <Wire d="M120 232V200" color={black} />
      <Wire d="M136 232V184" color={red} />
      <Wire d="M104 408V456" color={black} />
      <Wire d="M360 232V200" color={black} />
      <Wire d="M392 232V200" color={black} />
      <Wire d="M360 392V456" color={black} />
      <Wire d="M424 232V184" color={red} />
      <Wire d="M168 392C202 461 319 402 319 313S397 285 408 248" color="#e09d19" />
    </g>
    <g className="board-converter">
      {/* DIP-14, notch left: pin 1 lower left, HIN (10) above column 408. */}
      {Array.from({ length: 7 }, (_, i) => (
        <rect
          key={i}
          className="board-dip"
          x={341 + i * 16}
          y="293"
          width="6"
          height="54"
          fill="#98979c"
        />
      ))}
      <path d="M333 300H451V340H333V329a9 9 0 0 0 0-18Z" fill="#26262c" />
      <circle cx="344" cy="333" r="3" fill="#adadaf" />
      <text x="364" y="325">
        {invariant.driver}
      </text>
      {/* VCC and D1 (band at VB), positive plate of C1 at VB. */}
      <Wire d="M376 392V440" color={red} />
      <path data-component="D1" d="M376 408H424" stroke="#81848b" strokeWidth="3" />
      <path data-component="C1" d="M408 376H424" stroke="#81848b" strokeWidth="3" />
      <rect x="388" y="402" width="25" height="12" fill="#343337" rx="2" />
      <path data-band="D1" d="M409 402V414" stroke="#d5dce4" strokeWidth="4" />
      <circle cx="416" cy="376" r="17" fill="#272833" />
      <circle cx="416" cy="376" r="12" fill="#c3c2b6" />
      <path data-band="C1" d="M399 376H406" stroke="#fff" strokeWidth="3" />
      {/* HO through R1 to gate. VS to switch node. */}
      <path data-component="R1" d="M472 360H440" stroke="#71777e" strokeWidth="3" />
      <path data-component="R2" d="M568 392V456" stroke="#71777e" strokeWidth="3" />
      <rect x="444" y="355" width="24" height="10" rx="4" fill="#80b7dd" />
      <path d="M449 355V365" stroke="#7e4527" strokeWidth="3" />
      <path d="M455 355V365M460 355V365" stroke={black} strokeWidth="3" />
      <Wire d="M472 344V296" color="#348878" />
      <Wire d="M408 392Q447 414 504 376" color="#328f7f" />
      <Wire d="M504 344V296" color="#378373" />
      <rect x="560" y="408" width="16" height="31" rx="6" fill="#87b6ce" />
      <path d="M560 414H576M560 426H576" stroke="#754025" strokeWidth="4" />
      <path d="M560 420H576" stroke={black} strokeWidth="4" />
      {/* D2 cathode at switch node. L1 leads to C2 and the load. */}
      <path data-component="D2" d="M504 392V456" stroke="#98633e" strokeWidth="3" />
      <path
        data-component="L1"
        d="M504 360V320H552V360"
        stroke="#98633e"
        strokeWidth="3"
        fill="none"
      />
      <rect x="497" y="409" width="14" height="30" fill="#343337" rx="2" />
      <path data-band="D2" d="M497 414H511" stroke="#d5dce4" strokeWidth="4" />
      <Wire d="M552 376H568" color="#4168a0" />
      <Wire d="M536 408V456" color={black} />
      {Array.from({ length: 9 }, (_, i) => (
        <g key={i} transform={`translate(0 ${i * 6})`}>
          <rect
            x="514"
            y="295"
            width="44"
            height="8"
            rx="4"
            fill="#c27432"
            stroke="#86431f"
            strokeWidth="1.5"
          />
          <path d="M520 297H539" stroke="#fcc787" strokeWidth="2" />
        </g>
      ))}
      <path data-component="C2" d="M536 392H552" stroke="#81848b" strokeWidth="3" />
      <circle cx="544" cy="397" r="24" fill="#252630" />
      <circle cx="544" cy="397" r="18" fill="#dedcd4" stroke="#a6a7a4" strokeWidth="2" />
      <path d="M532 385L556 409M556 385L532 409" stroke="#aaa89f" strokeWidth="2" />
      <path data-band="C2" d="M520 397H530" stroke="white" strokeWidth="3" />
      {/* Drain doubles as the tab. Identify terminals by function. */}
      {[472, 488, 504].map((x) => (
        <path key={x} className="board-lead" d={`M${x} 262V280`} stroke="#929398" strokeWidth="5" />
      ))}
      <rect x="462" y="209" width="52" height="54" rx="2" fill="#303033" />
      <rect x="462" y="208" width="52" height="28" fill="#acb2b3" stroke="#606766" />
      {[invariant.gate, invariant.drain, invariant.source].map((name, i) => (
        <text key={name} x={467 + 16 * i} y="255">
          {name}
        </text>
      ))}
      <path d="M484 215L556 191L564 214L488 229Z" fill="#b8c2cd" stroke="#646875" strokeWidth="2" />
      <path
        d="M549 186L650 150Q667 147 672 174L673 185L560 224Z"
        fill="#c4d9f2"
        stroke="#738aa4"
        strokeWidth="2"
      />
    </g>
    <g className="board-sensor">
      {/* Breakout ports by function; module header order varies by vendor. */}
      <rect
        x="378"
        y="24"
        width="230"
        height="129"
        rx="6"
        fill="#174150"
        stroke="#0c3036"
        strokeWidth="3"
      />
      {[388, 458, 528].map((x) => (
        <g key={x}>
          <rect
            x={x}
            y="32"
            width="60"
            height="26"
            fill="#477367"
            stroke="#7ea397"
            strokeWidth="2"
          />
          <Pins x={x + 15} y={45} n={2} pitch={30} />
          <rect
            x={x + 7}
            y="66"
            width="46"
            height="13"
            fill="#303139"
            stroke="#bdbdbd"
            strokeWidth="2"
          />
        </g>
      ))}
      <text x="461" y="102">
        {invariant.monitor}
      </text>
      <text x="539" y="14" fill="var(--fg)" textAnchor="end">
        {invariant.pv}
      </text>
      <Wire d="M543 45V8" color="#329572" />
      <Wire d="M573 45C642 -17 678 39 665 168" color="#9f998a" />
      {[invariant.ground, invariant.monitorPower, invariant.scl, invariant.sda].map((name, i) => (
        <text key={name} x={407 + i * 53} y="127" textAnchor="middle">
          {name}
        </text>
      ))}
      <Wire d="M407 143Q379 175 344 200" color={black} />
      <Wire d="M460 143L456 184" color={red} />
      <Wire d="M513 143C334 161 235 74 232 232" color="#3767b4" />
      <Wire d="M566 143C556 197 266 93 248 232" color="#de9732" />
    </g>
  </svg>
)

export function SolarBreadboard() {
  const [part, setPart] = useRememberedState('solar:part', 0)
  return (
    <div className="tool-demo solar-build" data-part={part}>
      <div className="tool-switch">
        {[<Copy key="converter" text={copy.converter} />, invariant.teensy, invariant.monitor].map(
          (text, i) => (
            <button key={i} type="button" aria-pressed={part === i} onClick={() => setPart(i)}>
              {text}
            </button>
          ),
        )}
      </div>
      {board}
      <div className="tool-notes" aria-live="polite">
        {[copy.clip, copy.control, copy.calibration].map((text, i) => (
          <div key={i} style={{ visibility: part === i ? 'visible' : 'hidden' }}>
            <Copy text={text} />
          </div>
        ))}
      </div>
    </div>
  )
}
