import { useRememberedState } from '../hooks/usePageMemory'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { sweep } from '../data/solarSweep'
import { Copy } from './Copy'

const copy = ui.solar
// Steady-state means in mW from Figures 14, 16, 18, 20 and 21.
// Each row records [panel, load] for P&O, then GD. These are separate
// measurements, not estimates read from the manual sweep.
const trials = [
  {
    start: 10,
    readings: [
      [39.2, 9.8],
      [38.8, 13.5],
    ],
  },
  {
    start: 20,
    readings: [
      [57.3, 16.0],
      [50.2, 18.3],
    ],
  },
  {
    start: 30,
    readings: [
      [38.2, 10.7],
      [21.8, 12.0],
    ],
  },
  {
    start: 60,
    readings: [
      [25.15, 8.25],
      [12.53, 10.7],
    ],
  },
]

export function SolarTrials() {
  const [selected, setSelected] = useRememberedState('solar:trial', 1)
  return (
    <>
      <div className="solar-methods">
        {[
          [copy.perturb, copy.fixed],
          [copy.gradient, copy.variable],
          [copy.comparison, copy.trial],
        ].map(([heading, description], i) => (
          <div key={i}>
            <h4>
              <Copy text={heading} />
            </h4>
            <p>
              <Copy text={description} />
            </p>
          </div>
        ))}
      </div>
      <div className="tool-demo solar-trials">
        <div id="solar-start">
          <Copy text={copy.start} />
        </div>
        <div className="tool-switch" role="group" aria-labelledby="solar-start">
          {trials.map(({ start }, i) => (
            <button
              key={start}
              type="button"
              aria-pressed={selected === i}
              onClick={() => setSelected(i)}
            >
              {start}%
            </button>
          ))}
        </div>
        <table aria-live="polite">
          <thead>
            <tr>
              {[copy.method, copy.panel, copy.load].map((label, i) => (
                <th key={i} scope="col">
                  <Copy text={label} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trials[selected].readings.map((pair, i) => (
              <tr key={i}>
                <th scope="row">{i === 0 ? invariant.perturb : invariant.gradient}</th>
                {pair.map((n, j) => (
                  <td key={j}>
                    <span style={{ width: (n / 60) * 100 + '%' }} />
                    {n} {invariant.milliwatts}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
const curve = sweep
  .map((mw, i) => (i ? 'L' : 'M') + (i + 18) + ' ' + (800 - Math.round(mw * 10)))
  .join('')

export function SolarSweep() {
  const [duty, setDuty] = useRememberedState('solar:duty', 22)
  const power = Math.round(sweep[Math.round(duty * 4.98) - 18])
  return (
    <div className="tool-demo solar-sweep">
      <div className="solar-readings">
        <span>
          <Copy text={copy.measured} />
        </span>
        <strong>
          ≈ {power} {invariant.milliwatts}
        </strong>
      </div>
      <div className="solar-plot" aria-hidden="true">
        {[0, 20, 40, 60, 80].map((t) => (
          <span className="solar-y" key={t} style={{ bottom: t * 1.25 + '%' }}>
            {t}
          </span>
        ))}
        {[0, 20, 40, 60, 80, 100].map((t) => (
          <span className="solar-x" key={t} style={{ left: t + '%' }}>
            {t}%
          </span>
        ))}
        <span className="solar-mw">{invariant.milliwatts}</span>
        <svg viewBox="0 0 498 800" preserveAspectRatio="none">
          <path
            d="M0 0H498M0 200H498M0 400H498M0 600H498M99.6 0V800M199.2 0V800M298.8 0V800M398.4 0V800M498 0V800"
            fill="none"
            stroke="var(--line)"
          />
          <path d={curve + 'V800H18Z'} fill="var(--trace)" fillOpacity=".09" />
          <path d="M0 0V800H498" fill="none" stroke="var(--mut)" />
          <path
            d={`M0 ${800 - 10 * power}H${4.98 * duty}V800`}
            fill="none"
            stroke="var(--mut)"
            strokeDasharray="3 4"
          />
          <path
            d={curve}
            stroke="var(--trace)"
            strokeWidth="2"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
        <i style={{ left: duty + '%', bottom: power * 1.25 + '%' }} />
      </div>
      <label className="solar-duty">
        <Copy text={copy.duty} />
        <input
          type="range"
          min="4"
          max="100"
          value={duty}
          aria-valuetext={duty + '%, ≈ ' + power + ' ' + invariant.milliwatts}
          onChange={(e) => setDuty(e.currentTarget.valueAsNumber)}
        />
        <output>{duty}%</output>
      </label>
      <div className="solar-pwm" aria-hidden="true">
        {invariant.pwm}
        <svg viewBox="0 0 400 32" preserveAspectRatio="none">
          {[0, 100, 200, 300].map((x) => (
            <path
              key={x}
              d={duty === 100 ? `M${x} 3h100` : `M${x} 29V3h${duty}V29H${x + 100}`}
              fill="none"
              stroke="var(--trace)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      </div>
    </div>
  )
}
