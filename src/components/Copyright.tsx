import { profile } from '../data/site'
import { useRecordingRuntime } from '../hooks/useRecordingRuntime'
import { useTripleTap } from '../hooks/useTripleTap'

export function Copyright() {
  const { status } = useRecordingRuntime()
  const taps = useTripleTap('/repo')
  const enabled = () => status === 'idle' && !document.querySelector('.replay-overlay')
  return (
    <span
      className="copyright"
      onPointerDown={(event) => (enabled() ? taps.begin(event) : taps.reset())}
      onPointerUp={(event) => (enabled() ? taps.finish(event) : taps.reset())}
      onPointerLeave={taps.leave}
      onPointerCancel={taps.reset}
    >
      © {profile.copyrightYear} {profile.name}
    </span>
  )
}
