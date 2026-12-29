import { useHydrated } from '@tanstack/react-router'
import { atlasGroups, sceneTimes } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import atlas from '../data/fmri.json'
import { useRememberedState } from '../hooks/usePageMemory'
import { formatNumber, useLocale, useTranslate } from '../lib/i18n'
import { Copy } from './Copy'

const c = ui.fmri
const places = [c.homeScene, c.bus, c.office]
const visits = [0, 1, 2, 0, 1, 2, 0, 1]

export function SceneTimeline() {
  const [test, setTest] = useRememberedState('fmri:visit', 4)
  const ready = useHydrated()
  const gt = useTranslate()
  return (
    <div className="tool-demo fm-visits">
      <div className="tool-switch" role="group" aria-label={gt(c.visits)}>
        {visits.map((place, i) => (
          <button
            type="button"
            key={i}
            disabled={!ready}
            aria-pressed={test === i}
            onClick={() => setTest(i)}
          >
            <span className="fm-time">{sceneTimes[i]}</span>
            <Copy text={places[place]} />
          </button>
        ))}
      </div>
      <div className="fm-split" aria-live="polite">
        <div>
          <Copy text={c.training} />
          <strong>
            {places.map((place, j) => (
              <span key={j}>
                <Copy text={place} /> × {visits.filter((v, i) => i !== test && v === j).length}
              </span>
            ))}
          </strong>
        </div>
        <div>
          <Copy text={c.test} />
          <strong>
            <Copy text={places[visits[test]]} /> <span>{sceneTimes[test]}</span>
          </strong>
        </div>
      </div>
    </div>
  )
}

const scores = [
  [c.mpfc, 0.6125],
  [c.whole, 0.55],
  [c.ppa, 0.53125],
  [c.chance, 1 / 3],
] as const

export function RegionComparison() {
  const locale = useLocale()
  return (
    <div className="tool-demo fm-scores">
      <strong>
        <Copy text={c.accuracy} />
      </strong>
      {scores.map(([label, score], i) => (
        <div key={i}>
          <Copy text={label} />
          <span className="fm-track">
            <i style={{ width: score * 100 + '%' }} />
          </span>
          <b>{formatNumber(locale, score, 1, 'percent')}</b>
        </div>
      ))}
    </div>
  )
}

// Reference surfaces only (public/fmri-atlas.txt). Values are pooled across hemispheres
// by group, matching the corrected table in main.ipynb, not per-vertex measurements.
export function CorticalMap() {
  const [selected, setSelected] = useRememberedState('fmri:atlas', 0)
  const locale = useLocale()
  const gt = useTranslate()
  const ready = useHydrated()
  const { views, accuracy } = atlas
  const low = Math.min(...accuracy)
  const high = Math.max(...accuracy)
  return (
    <div className="tool-demo fm-atlas">
      <div className="fm-brains">
        {[c.left, c.right].map((label, h) => (
          <div key={h}>
            <strong>
              <Copy text={label} />
            </strong>
            {[c.outer, c.inner].map((surface, s) => {
              const view = views[2 * h + s]
              return (
                <div key={s}>
                  <svg viewBox="0 0 1000 700" aria-hidden="true" fillRule="evenodd">
                    <path className="fm-outline" d={view.outline} />
                    <path className="fm-folds" d={view.folds} />
                    {view.regions.map(
                      (d, i) =>
                        d && (
                          <path
                            key={i}
                            d={d}
                            data-active={selected === i}
                            fillOpacity={0.32 + (0.68 * (accuracy[i] - low)) / (high - low)}
                            onClick={() => setSelected(i)}
                          >
                            <title>{atlasGroups[i]}</title>
                          </path>
                        ),
                    )}
                  </svg>
                  <Copy text={surface} />
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <div className="fm-picker">
        {[-1, 1].map((dir) => (
          <button
            key={dir}
            type="button"
            disabled={!ready}
            aria-label={gt(dir === 1 ? c.next : c.prev)}
            onClick={() => setSelected((selected + dir + accuracy.length) % accuracy.length)}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path
                d={dir === 1 ? 'M7 4l6 6-6 6' : 'M13 4l-6 6 6 6'}
                stroke="currentColor"
                strokeWidth="1.5"
                fill="none"
              />
            </svg>
          </button>
        ))}
        <div aria-live="polite">
          <b>{atlasGroups[selected]}</b>
          <span>
            {selected + 1} / {accuracy.length}
          </span>
          <span>
            <Copy text={c.accuracy} /> = {formatNumber(locale, accuracy[selected], 1, 'percent')}
          </span>
        </div>
      </div>
    </div>
  )
}
