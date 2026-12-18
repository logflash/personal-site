import { onScopeDispose } from 'vue'
import { createTweens } from '../utils/tweens.js'

export function useTweens() {
  const { tween, stop } = createTweens()
  onScopeDispose(stop)
  return tween
}
