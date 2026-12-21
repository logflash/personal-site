import { useSlideContext } from '@slidev/client'
import { useClickTracks } from '../../../shared/useTweens.js'
import { easeInOutCubic } from '../../../shared/easing.js'

// Independent tracks let a presenter reverse a build before it settles.
export function useBuild() {
  const { $clicks } = useSlideContext()
  const track = useClickTracks($clicks, {
    proportional: true,
    instant: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  })
  return (at, ms) => {
    const progress = track(at, ms)
    return () => easeInOutCubic(progress.value)
  }
}
