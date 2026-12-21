<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { onChartReady } from '../composables/useChartLifecycle.js'
import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'
import { useSlideContext } from '@slidev/client'
import B from '../data/breath-trace.json'

const props = defineProps({
  color: { type: String, default: '#4aa3e0' },
  width: { type: Number, default: 860 },
  height: { type: Number, default: 200 },
  top: { type: Number, default: 40 },
  inhaleColor: { type: String, default: 'rgba(74, 163, 224, 0.16)' },
  exhaleColor: { type: String, default: 'rgba(224, 139, 46, 0.16)' },
  labels: { type: Boolean, default: true },
  beatColor: { type: String, default: 'rgba(143, 98, 207, 0.35)' },
  beatRadius: { type: Number, default: 7 },
  rateColor: { type: String, default: 'rgba(143, 98, 207, 0.45)' },
  strip: { type: Number, default: 50 },
  hrColor: { type: String, default: 'rgba(143, 98, 207, 0.12)' },
  breathAt: { type: Number, default: 1 },
  clearAt: { type: Number, default: 2 },
  beatsAt: { type: Number, default: 3 },
  ibiAt: { type: Number, default: 4 },
  endAt: { type: Number, default: Infinity },
  shrinkAt: { type: Number, default: Infinity },
  shrinkTo: { type: Number, default: 140 },
  shrinkMs: { type: Number, default: 900 },
  shrinkWidth: { type: Number, default: 0 },
  shrinkPad: { type: Number, default: 0 },
  ms: { type: Number, default: 600 },
  undoNudge: { type: Number, default: 0 },
}) // px to cancel the slide's nudge until the shrink (frame 0 = last slide)  // shrinkWidth > 0: narrow too, keep right edge
const { $clicks } = useSlideContext()
const box = ref(null)
const a = ref({ breath: 0, beats: 0, ibi: 0 }) // current opacities, 0..1
let chart = null
let fadeFrame, resizeFrame
onBeforeUnmount(() => {
  cancelAnimationFrame(fadeFrame)
  cancelAnimationFrame(resizeFrame)
})
const target = (c) => ({
  breath: c >= props.breathAt && c < props.clearAt ? 1 : 0,
  beats: c >= props.beatsAt && c < props.endAt ? 1 : 0,
  ibi: c >= props.ibiAt && c < props.endAt ? 1 : 0,
})

function fade(to, instant) {
  cancelAnimationFrame(fadeFrame)
  const from = { ...a.value },
    t0 = performance.now()
  const step = (now) => {
    const k = instant ? 1 : Math.min((now - t0) / props.ms, 1),
      e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
    a.value = Object.fromEntries(Object.keys(to).map((k) => [k, from[k] + (to[k] - from[k]) * e]))
    chart?.redraw(false, false)
    if (k < 1) fadeFrame = requestAnimationFrame(step)
  }
  fadeFrame = requestAnimationFrame(step)
}

onChartReady(() => {
  const t = B.y.map((_, i) => i / B.fps)
  const font = '12px "IBM Plex Sans", sans-serif'
  chart = new uPlot(
    {
      width: props.width,
      height: props.height,
      legend: { show: false },
      cursor: { show: false },
      // x runs to the full length (30 s) so the last grid line closes the plot on the right
      scales: {
        x: { time: false, range: [0, B.y.length / B.fps] },
        y: { range: [-1.1, 1.1 + (2.2 * props.strip) / (props.height - 40 - props.strip)] },
      },
      axes: [
        { label: 'seconds', font, labelFont: font, size: 40, incrs: [2, 5, 10] },
        { show: false },
      ],
      series: [{}, { stroke: props.color, width: 3 }],
      hooks: {
        drawClear: [
          (u) => {
            if (!a.value.breath) return
            const c = u.ctx,
              top = u.bbox.top,
              h = u.bbox.height,
              X = (v) => u.valToPos(v, 'x', true)
            c.save()
            c.globalAlpha = a.value.breath
            for (const [spans, fill] of [
              [B.inhale, props.inhaleColor],
              [B.exhale, props.exhaleColor],
            ]) {
              c.fillStyle = fill
              spans.forEach(([p, q]) => c.fillRect(X(p), top, X(q) - X(p), h))
            }
            c.restore()
          },
        ],
        draw: [
          (u) => {
            if (!a.value.beats) return
            const c = u.ctx,
              dpr = uPlot.pxRatio
            c.save()
            c.globalAlpha = a.value.beats

            const H = props.strip * dpr,
              y0 = u.bbox.top,
              bt = B.beats || []
            // behind them: inter-beat interval per gap (taller = longer gap, scaled to this window's range)
            const hr = bt.slice(1).map((b, k) => b - bt[k]),
              lo = Math.min(...hr),
              hi = Math.max(...hr)
            // smooth curve through the interval midpoints (monotone cubic, so no overshoot), flat out to the edges
            const mx = hr.map((_, k) => (bt[k] + bt[k + 1]) / 2),
              my = hr.map((r) => H * (0.15 + (0.85 * (r - lo)) / (hi - lo || 1)))
            const n = mx.length,
              d = mx.slice(1).map((x, k) => (my[k + 1] - my[k]) / (x - mx[k]))
            const m = my.map((_, k) =>
              k === 0
                ? d[0]
                : k === n - 1
                  ? d[n - 2]
                  : d[k - 1] * d[k] <= 0
                    ? 0
                    : 2 / (1 / d[k - 1] + 1 / d[k]),
            )
            const at = (x) => {
              if (x <= mx[0]) return my[0]
              if (x >= mx[n - 1]) return my[n - 1]
              let k = 0
              while (mx[k + 1] < x) k++
              const h = mx[k + 1] - mx[k],
                t = (x - mx[k]) / h
              return (
                (2 * t ** 3 - 3 * t ** 2 + 1) * my[k] +
                (t ** 3 - 2 * t ** 2 + t) * h * m[k] +
                (-2 * t ** 3 + 3 * t ** 2) * my[k + 1] +
                (t ** 3 - t ** 2) * h * m[k + 1]
              )
            }
            const xa = u.scales.x.min,
              xb = u.scales.x.max
            c.save()
            c.globalAlpha = a.value.ibi
            c.fillStyle = props.hrColor
            c.beginPath()
            c.moveTo(u.valToPos(xa, 'x', true), y0 + H)
            for (let x = xa; x <= xb; x += 0.05) c.lineTo(u.valToPos(x, 'x', true), y0 + H - at(x))
            c.lineTo(u.valToPos(xb, 'x', true), y0 + H)
            c.closePath()
            c.fill()
            c.restore()
            c.fillStyle = props.rateColor
            for (const b of B.beats || [])
              c.fillRect(u.valToPos(b, 'x', true) - 2 * dpr, y0, 4 * dpr, H)
            c.fillStyle = props.beatColor
            for (const b of B.beats || []) {
              const i = Math.min(Math.round(b * B.fps), B.y.length - 1)
              c.beginPath()
              c.arc(
                u.valToPos(b, 'x', true),
                u.valToPos(B.y[i], 'y', true),
                props.beatRadius * dpr,
                0,
                2 * Math.PI,
              )
              c.fill()
            }
            c.restore()
          },
        ],
      },
    },
    [t, B.y],
    box.value,
  )
  fade(target($clicks.value), true)
  if (height($clicks.value) !== props.height) resize(height($clicks.value), true)
  return () => {
    chart.destroy()
    chart = null
  }
})
watch($clicks, (c) => {
  if (chart) fade(target(c))
})

// shrink toward the top (chart height animates; the top edge stays put), clock-based, ease in-out
let h = props.height,
  w = props.width
const shift = ref(0) // px the chart's left edge moves right while narrowing
const lift = ref(0) // px the whole chart moves up while shrinking: the top padding + the key's row
const keyRow = ref(null)
function resize(to, instant) {
  cancelAnimationFrame(resizeFrame)
  const from = h,
    l0 = lift.value,
    w0 = w,
    t0 = performance.now()
  const w1 = to === props.height || !props.shrinkWidth ? props.width : props.shrinkWidth
  const l1 =
    to === props.height
      ? 0
      : props.top + (keyRow.value ? keyRow.value.offsetHeight + 16 : 0) - props.shrinkPad
  const step = (now) => {
    const k = instant ? 1 : Math.min((now - t0) / props.shrinkMs, 1),
      e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
    h = from + (to - from) * e
    lift.value = l0 + (l1 - l0) * e
    w = w0 + (w1 - w0) * e
    shift.value = props.width - w
    chart?.setSize({ width: Math.round(w), height: Math.round(h) })
    if (k < 1) resizeFrame = requestAnimationFrame(step)
  }
  resizeFrame = requestAnimationFrame(step)
}
const height = (c) => (c >= props.shrinkAt ? props.shrinkTo : props.height)
watch(
  () => height($clicks.value),
  (to) => {
    if (chart) resize(to)
  },
)
</script>

<template>
  <div
    :style="{
      paddingTop: top + 'px',
      marginTop: -lift + 'px',
      marginLeft: shift + 'px',
      transform: `translateX(${$clicks < shrinkAt ? undoNudge : 0}px)`,
      transition: `transform ${ms}ms`,
    }"
  >
    <div
      v-if="labels"
      ref="keyRow"
      class="flex gap-5 justify-end mb-4 pr-4"
      style="
        font:
          400 12px 'IBM Plex Sans',
          sans-serif;
        color: #000;
      "
    >
      <span :style="{ opacity: a.breath }"
        ><i class="key" :style="{ background: inhaleColor }" />inhale</span
      >
      <span :style="{ opacity: a.breath }"
        ><i class="key" :style="{ background: exhaleColor }" />exhale</span
      >
      <span :style="{ opacity: a.beats }"
        ><i class="key dot" :style="{ background: beatColor }" />heartbeat</span
      >
      <span :style="{ opacity: a.ibi }"
        ><i class="key" :style="{ background: hrColor, filter: 'saturate(2)' }" />gap between
        beats</span
      >
    </div>
    <div ref="box" />
    <div
      v-if="labels"
      class="text-center mt-5"
      :style="{
        opacity: a.ibi,
        font: '400 20px &quot;IBM Plex Sans&quot;, sans-serif',
        color: '#333',
      }"
    >
      <span
        v-for="([text, weight], index) in [
          ['R', 700],
          ['espiratory ', 400],
          ['S', 700],
          ['inus ', 400],
          ['A', 700],
          ['rrhythmia', 400],
        ]"
        :key="index"
        :style="{ fontWeight: weight }"
        >{{ text }}</span
      >
    </div>
  </div>
</template>

<style scoped>
.key {
  display: inline-block;
  width: 14px;
  height: 14px;
  margin-right: 6px;
  vertical-align: -2px;
  border-radius: 2px;
  filter: saturate(2.2) brightness(0.95);
}
.dot {
  border-radius: 50%;
  filter: none;
}
</style>
