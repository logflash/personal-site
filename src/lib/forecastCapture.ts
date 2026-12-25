// This entry runs inside the forecast frame. rrweb observes its own window
// and document, so no site navigation or other page content is captured.
import { record } from '@rrweb/record'
import type { GTReplayerBundle } from 'gt-rrweb/replay'

const events: GTReplayerBundle['events'] = []
const stop = record({
  emit: (event) => events.push(event),
  sampling: { mousemove: false },
  maskAllInputs: true,
  inlineStylesheet: false,
})
if (stop) {
  document.dispatchEvent(
    new CustomEvent('forecast-ready', {
      detail: () => {
        stop()
        return events
      },
    }),
  )
}
