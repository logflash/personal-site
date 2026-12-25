import { useLayoutEffect, useRef, useState } from 'react'
import { createPageMemory } from '../../repos/navmemo/src/index'
import { departureViewport } from '../lib/timetable'
import ui from '../content/ui/labels'
import { useTranslate } from '../lib/i18n'
import { Copy } from './Copy'
import '../styles/timetable.css'

const copy = ui.navmemo
const stops = [copy.central, copy.museum, copy.airportStop]
const departures = [
  [5, copy.park],
  [15, copy.local],
  [20, copy.airport],
  [30, copy.park],
  [40, copy.local],
  [50, copy.airport],
  [55, copy.park],
] as const

function Time({ minute }: { minute: number }) {
  return (
    <time>
      {10}:{minute < 10 && 0}
      {minute}
    </time>
  )
}

export function NavmemoDemo() {
  const gt = useTranslate()
  const [screen, setScreen] = useState<'departures' | 'route' | 'returned'>('departures')
  const route = screen === 'route'
  const returned = screen === 'returned'
  const action = useRef<HTMLButtonElement>(null)
  const [ready, setReady] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const stopsPanel = useRef<HTMLDetailsElement>(null)
  // Keep the embedded timetable independent of the outer page's anchors and history.
  const [memory] = useState(() => createPageMemory())
  const [view] = useState(() => departureViewport(() => list.current!))

  useLayoutEffect(() => {
    const saved = memory.get('departures')
    if (saved) action.current?.focus({ preventScroll: true })
    const panel = stopsPanel.current
    if (!panel || !list.current) return
    list.current.dataset.position = ''
    if (returned && saved) {
      memory.restore(saved)
      panel.open = memory.read('stops') === true
      view.restore(saved.position)
    } else {
      panel.open = true
      view.restore({ section: 'airport-express', y: 0 })
    }
    list.current.dataset.position = JSON.stringify(view.capture())
    setReady(true)
  }, [screen, view, memory])

  function openRoute() {
    const snapshot = memory.capture(view.capture())
    snapshot.values.stops = stopsPanel.current!.open
    memory.store('departures', snapshot)
    setScreen('route')
  }

  return (
    <div className="tool-demo timetable">
      <div className="train-heading">
        <svg
          viewBox="0 0 24 24"
          width="21"
          height="21"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
        >
          <rect x="5" y="2" width="14" height="16" rx="4" />
          <path d="M5 11h14M12 3v8M9 18l-4 4m10-4 4 4M8 14h2m4 0h2" />
        </svg>
        <Copy key={route ? 'route' : 'list'} text={route ? copy.airport : copy.departures} />
        {route && (
          <button ref={action} type="button" onClick={() => setScreen('returned')}>
            <span aria-hidden="true">← </span>
            <Copy text={copy.return} />
          </button>
        )}
      </div>
      {route ? (
        <div className="train-route">
          {stops.map((stop, index) => (
            <div key={index}>
              <Time minute={[20, 28, 45][index]} />
              <i aria-hidden="true" />
              <Copy text={stop} />
            </div>
          ))}
        </div>
      ) : (
        <div
          className="train-list"
          ref={list}
          tabIndex={0}
          onScroll={(event) => {
            event.currentTarget.dataset.position = JSON.stringify(view.capture())
          }}
          role="region"
          aria-label={gt(copy.departures)}
        >
          {departures.map(([minute, name]) => {
            if (minute === 15 && !returned) return null
            const selected = minute === 20
            return (
              <div
                key={minute}
                data-departure={minute}
                id={selected ? 'airport-express' : undefined}
              >
                <Time minute={minute} />
                <div>
                  {selected ? (
                    <button ref={action} type="button" disabled={!ready} onClick={openRoute}>
                      <Copy text={name} />
                      <span aria-hidden="true"> →</span>
                    </button>
                  ) : (
                    <Copy text={name} />
                  )}
                  {minute === 15 && (
                    <small>
                      <Copy text={copy.newTrain} />
                    </small>
                  )}
                  {selected && (
                    <details ref={stopsPanel} open>
                      <summary>
                        <Copy text={copy.stops} />
                      </summary>
                      {stops.map((stop, index) => (
                        <span key={index}>
                          {index > 0 && ' → '}
                          <Copy text={stop} />
                        </span>
                      ))}
                    </details>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
      <div className="tool-notes" role="status">
        <Copy key={screen} text={route ? copy.added : returned ? copy.restored : copy.remember} />
        {returned && (
          <button type="button" onClick={() => setScreen('departures')}>
            <Copy text={ui.tools.restart} />
          </button>
        )}
      </div>
    </div>
  )
}
