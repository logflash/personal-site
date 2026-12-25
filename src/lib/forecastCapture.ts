// This entry runs inside the forecast frame. rrweb observes its own window
// and document, so no site navigation or other page content is captured.
import { record } from '@rrweb/record'
import { captureClickPosition } from 'gt-rrweb/harvest'
import type { GTReplayerBundle } from 'gt-rrweb/replay'

const events: GTReplayerBundle['events'] = []
const stop = record({
  emit: (event) => events.push(captureClickPosition(event, record.mirror)),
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
