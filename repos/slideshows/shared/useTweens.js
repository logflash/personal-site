import { onScopeDispose, ref, watch } from 'vue'
import { createTweens } from './tweens.js'

export function useTweens() {
  const { tween, stop } = createTweens()
  onScopeDispose(stop)
  return tween
}

// Each track follows one click threshold. Unrelated clicks leave it running.
export function useClickTracks(clicks, { proportional = false, instant = () => false } = {}) {
  const tween = useTweens()
  return (at, duration = 900) => {
    const active = () => clicks.value >= at
    const progress = ref(Number(active()))
    watch(active, (enabled) => {
      const target = Number(enabled)
      const distance = proportional ? Math.abs(target - progress.value) : 1
      tween(progress, target, duration * distance, instant())
    })
    return progress
  }
}
