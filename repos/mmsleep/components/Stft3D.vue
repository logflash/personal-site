<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import D from '../data/bands.json'

const props = defineProps({
  left: { type: Number, default: 250 },
  width: { type: Number, default: 640 }, // rate axis before rotating (slide px)
  base: { type: Number, default: 330 }, // slide y of 0 bpm before rotating
  radius: { type: Number, default: 110 }, // px at the peak magnitude
  yaw: { type: Number, default: 40 },
  pitch: { type: Number, default: 20 }, // degrees, before rotating
  showAt: { type: Number, default: 2 },
  unwindAt: { type: Number, default: 3 },
  turnAt: { type: Number, default: 4 },
  hideAt: { type: Number, default: 7 },
  unwindMs: { type: Number, default: 1500 },
  turnMs: { type: Number, default: 1400 },
  rate: { type: Number, default: 5 }, // exponential decay of the angles over the unwind (e-folds)
})
const { $clicks } = useSlideContext()
const svg = ref(null)
const u = ref(0) // unwind progress 0..1 (linear time)
const tv = ref(0) // turn progress 0..1 (linear time)
const col = ref(null) // spectrogram plot area in slide px
const visible = computed(() => $clicks.value >= props.showAt && $clicks.value < props.hideAt)
const FMAX = 240
const font = "font: 400 11px 'IBM Plex Sans', sans-serif"

// rotations as quaternions [w, x, y, z]. Camera: x right, y up, z toward the viewer.
// World: rate -> x, imaginary -> y, real -> -z. A: yaw then pitch. B: rate -> y (up), real -> x (right), imaginary -> -z.
const rad = (d) => (d * Math.PI) / 180
const qmul = (a, b) => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
]
const axis = (x, y, z, d) => [
  Math.cos(rad(d) / 2),
  x * Math.sin(rad(d) / 2),
  y * Math.sin(rad(d) / 2),
  z * Math.sin(rad(d) / 2),
]
function slerp(a, b, t) {
  let d = a.reduce((s, v, i) => s + v * b[i], 0)
  if (d < 0) {
    b = b.map((v) => -v)
    d = -d
  }
  if (d > 0.9995) return a.map((v, i) => v + (b[i] - v) * t)
  const th = Math.acos(d),
    s = Math.sin(th)
  return a.map((v, i) => (Math.sin((1 - t) * th) * v + Math.sin(t * th) * b[i]) / s)
}
const rot = (q, v) => {
  const p = qmul(qmul(q, [0, ...v]), [q[0], -q[1], -q[2], -q[3]])
  return [p[1], p[2], p[3]]
}
const QA = qmul(axis(1, 0, 0, props.pitch), axis(0, 1, 0, -props.yaw))
const QB = [0.5, -0.5, -0.5, 0.5] // x -> y, y -> -z, z -> -x

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
// phases decay together at an exponential rate: angle = phase * left, left falls as exp(-rate t) (shifted to end at 0)
const left = computed(() => {
  const t = u.value,
    r = props.rate
  return (Math.exp(-r * t) - Math.exp(-r)) / (1 - Math.exp(-r))
})
const turn = computed(() => ease(tv.value)) // 0..1: the view turns
const q = computed(() => slerp(QA, QB, turn.value))
const LB = computed(() => (col.value ? col.value.bottom - col.value.top : 330)) // the column's bpm axis length
function project(f, re, im) {
  // f bpm, re/im px -> slide px
  const e = turn.value,
    L = props.width + (LB.value - props.width) * e
  const [x, y] = rot(q.value, [(f / FMAX) * L, im, -re])
  const A = [props.left, props.base],
    Bo = col.value ? [col.value.right + 24, col.value.bottom] : A
  return [A[0] + (Bo[0] - A[0]) * e + x, A[1] + (Bo[1] - A[1]) * e - y]
}
const pts = computed(() =>
  D.fft.map(([db, ph], j) => {
    const f = j * D.fft_res,
      r = props.radius * 10 ** (db / 20),
      a = ph * left.value
    return { f, o: project(f, 0, 0), p: project(f, r * Math.cos(a), r * Math.sin(a)) }
  }),
)
const curve = computed(() =>
  pts.value.map((s, i) => `${i ? 'L' : 'M'}${s.p[0].toFixed(1)} ${s.p[1].toFixed(1)}`).join(''),
)
const rateAxis = computed(() => [project(0, 0, 0), project(FMAX, 0, 0)])
const ticks = computed(() => [0, 60, 120, 180, 240].map((f) => ({ f, p: project(f, 0, 0) })))
// guide axes: real and imaginary the same length, spanning the data's reach (+10 %)
const span = (() => {
  const v = D.fft.flatMap(([db, ph]) => {
    const m = 10 ** (db / 20)
    return [m * Math.cos(ph), m * Math.sin(ph), m]
  })
  return [Math.min(0, ...v) * 1.1 * props.radius, Math.max(0, ...v) * 1.1 * props.radius]
})()
const reAxis = computed(() => [project(0, span[0], 0), project(0, span[1], 0)])
const imAxis = computed(() => [project(0, 0, span[0]), project(0, 0, span[1])])

function measure() {
  const el = svg.value,
    o = el?.closest('.slidev-page')?.querySelector('.spec-col .u-over')
  if (!o) return
  const r = el.getBoundingClientRect(),
    s = r.width / 980,
    b = o.getBoundingClientRect()
  col.value = {
    left: (b.left - r.left) / s,
    right: (b.right - r.left) / s,
    top: (b.top - r.top) / s,
    bottom: (b.bottom - r.top) / s,
  }
}
const rafs = {}
function go(v, key, to, ms, instant) {
  // animate ref v from its value to `to` over ms (scaled by distance)
  cancelAnimationFrame(rafs[key])
  const from = v.value,
    t0 = performance.now()
  const step = (now) => {
    const p = instant ? 1 : Math.min((now - t0) / (ms * Math.abs(to - from) || 1), 1)
    v.value = from + (to - from) * p
    if (p < 1) rafs[key] = requestAnimationFrame(step)
  }
  rafs[key] = requestAnimationFrame(step)
}
function set(c, instant) {
  measure()
  go(u, 'u', c >= props.unwindAt ? 1 : 0, props.unwindMs, instant)
  go(tv, 't', c >= props.turnAt ? 1 : 0, props.turnMs, instant)
}
watch($clicks, (c) => set(c))
onMounted(() => nextTick(() => setTimeout(() => set($clicks.value, true), 60)))
onBeforeUnmount(() => Object.values(rafs).forEach(cancelAnimationFrame))
const seg = (a, b) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`
</script>

<template>
  <svg
    ref="svg"
    class="absolute left-0 top-0 pointer-events-none"
    width="980"
    height="552"
    viewBox="0 0 980 552"
    :style="{ opacity: visible ? 1 : 0, transition: 'opacity 600ms ease' }"
  >
    <path :d="seg(...reAxis)" stroke="#ccc" stroke-width="1" :opacity="1 - turn" />
    <path :d="seg(...imAxis)" stroke="#ccc" stroke-width="1" :opacity="1 - turn" />
    <path v-for="s in pts" :key="s.f" :d="seg(s.o, s.p)" stroke="#bbb" stroke-width="0.6" />
    <path :d="curve" fill="none" stroke="#333" stroke-width="1.2" />
    <path :d="seg(...rateAxis)" stroke="#888" stroke-width="1" />
    <g :opacity="1 - turn" :style="font">
      <text v-for="t in ticks" :key="t.f" :x="t.p[0]" :y="t.p[1] + 16" text-anchor="middle">
        {{ t.f }}
      </text>
      <text :x="rateAxis[1][0] + 10" :y="rateAxis[1][1] + 4">bpm</text>
      <text :x="reAxis[1][0] + 4" :y="reAxis[1][1]">real</text>
      <text :x="imAxis[1][0] + 4" :y="imAxis[1][1]">imaginary</text>
    </g>
  </svg>
</template>
