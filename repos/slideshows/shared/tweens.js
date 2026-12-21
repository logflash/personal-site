// Each ref owns one animation; retargeting starts from its current value.
export function createTweens({
  requestFrame = requestAnimationFrame,
  cancelFrame = cancelAnimationFrame,
  now = () => performance.now(),
} = {}) {
  const frames = new Map()

  function tween(value, to, duration, instant = false) {
    if (frames.has(value)) cancelFrame(frames.get(value))
    frames.delete(value)
    const from = value.value
    if (instant || duration <= 0 || from === to) {
      value.value = to
      return
    }
    const start = now()
    const step = (time) => {
      const progress = Math.min((time - start) / duration, 1)
      value.value = from + (to - from) * progress
      if (progress < 1) frames.set(value, requestFrame(step))
      else frames.delete(value)
    }
    frames.set(value, requestFrame(step))
  }

  function stop() {
    for (const frame of frames.values()) cancelFrame(frame)
    frames.clear()
  }

  return { tween, stop }
}
