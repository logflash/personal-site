import ui from '../content/ui/labels'
import { invariant } from '../content/ui/invariants'
import { useRememberedState } from '../hooks/usePageMemory'
import { Copy } from './Copy'

const copy = ui.pqueue
// Start with four free leaves. Each incoming value sets a new maximum,
// so every push travels the full height of this complete binary tree.
const pushes = [87, 96, 97, 98]

function PushSchedule({ levels, overlap }: { levels: number; overlap: boolean }) {
  const interval = overlap ? 2 : levels
  const cycles = (pushes.length - 1) * interval + levels
  const columns = levels * pushes.length
  return (
    <div className="queue-schedule">
      <div className="queue-stat">
        <strong>
          <Copy text={overlap ? copy.pipelined : copy.serial} />
        </strong>
        <span>
          {cycles} <Copy text={copy.cycles} />
        </span>
      </div>
      {pushes.map((value, i) => (
        <div key={value} className="queue-job" data-push={value}>
          <span>
            {invariant.push} {value}
          </span>
          <div className="queue-track" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
            {Array.from({ length: columns }, (_, clock) => (
              <i
                key={clock}
                className={
                  clock >= i * interval && clock < i * interval + levels ? 'busy' : undefined
                }
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function QueuePerformance() {
  const [levels, setLevels] = useRememberedState('pqueue:height', 9)
  return (
    <div className="tool-demo queue-performance">
      <div className="tool-switch">
        {[4, 6, 9].map((depth) => (
          <button
            type="button"
            key={depth}
            aria-pressed={depth === levels}
            onClick={() => setLevels(depth)}
          >
            {2 ** depth - 1} <Copy text={copy.slots} />
          </button>
        ))}
      </div>
      <PushSchedule levels={levels} overlap={false} />
      <PushSchedule levels={levels} overlap />
      <div className="queue-totals">
        <div className="queue-stat">
          <Copy text={copy.latency} />
          <span>
            {levels} <Copy text={copy.cycles} />
          </span>
        </div>
        <div className="queue-stat">
          <Copy text={copy.interval} />
          <span>
            2 <Copy text={copy.cycles} />
          </span>
        </div>
      </div>
    </div>
  )
}
