<script setup>
// Clock-exact moves (Web Animations API, not frame-stepped JS). steps: [{ at: click, x, y, scale, rotate, opacity,
// ms, ease, delay, via: [{x, y, ...}, ...] }]; the state at a click is the last step with at <= click (step 0 = start).
// ease: any CSS easing ('linear', 'ease-in-out', 'cubic-bezier(...)', 'steps(4)'); via = intermediate keyframes.
// Paging back plays the move into the earlier state.
import { onMounted, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'

const props = defineProps({ steps: { type: Array, required: true } })
const { $clicks } = useSlideContext()
const el = ref(null)
const D = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }
const state = (s) => ({ ...D, ...s })
const frame = (s) => ({
  transform: `translate(${s.x}px, ${s.y}px) rotate(${s.rotate}deg) scale(${s.scale})`,
  opacity: s.opacity,
})
const at = (c) => [...props.steps].filter((s) => (s.at ?? 0) <= c).pop() ?? props.steps[0]

let anim = null
function go(c, prev) {
  const to = at(c)
  const back = prev !== undefined && c < prev
  const timing = back ? at(prev) : to // going back uses the timing of the step being undone
  const now = anim ? getComputedStyle(el.value) : null
  const start = now
    ? { transform: now.transform, opacity: now.opacity }
    : frame(state(at(prev ?? c)))
  const mid = back ? [] : (to.via ?? []).map((v) => frame(state({ ...to, ...v })))
  if (anim) anim.cancel()
  anim = el.value.animate([start, ...mid, frame(state(to))], {
    duration: prev === undefined ? 0 : (timing.ms ?? 600),
    delay: prev === undefined ? 0 : (timing.delay ?? 0),
    easing: timing.ease ?? 'ease-in-out',
    fill: 'forwards',
  })
}
onMounted(() => go($clicks.value))
watch($clicks, (c, p) => go(c, p))
</script>

<template>
  <div ref="el" style="position: absolute; left: 0; top: 0; will-change: transform"><slot /></div>
</template>
