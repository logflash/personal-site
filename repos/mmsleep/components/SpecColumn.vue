<script setup>
import { computed, ref } from 'vue'
import { onChartReady } from '../composables/useChartLifecycle.js'
import { useSlideContext } from '@slidev/client'
import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'
import B from '../data/breath-trace.json'

const props = defineProps({
  width: { type: Number, default: 130 },
  height: { type: Number, default: 300 },
  db: { type: Number, default: 55 },
  marks: { type: Array, default: () => [] },
  marksAt: { type: Number, default: 0 },
}) // arrows fade in from this click
const { $clicks } = useSlideContext()
const marksOn = computed(() => $clicks.value >= props.marksAt) // [{ at: /min, color }]: small arrows right of the column, pointing left
const arrows = ref([]) // color spans the top `db` decibels (log scale), so weak harmonics show
const box = ref(null)
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
function jet(v) {
  // as the page's PNG: level v (0..1) * 254/255 through the JET stops, linear between them
  const s = B.spec_colors,
    x = ((Math.min(Math.max(v, 0), 1) * 254) / 255) * (s.length - 1),
    k = Math.min(Math.floor(x), s.length - 2)
  const a = hex(s[k]),
    b = hex(s[k + 1]),
    t = x - k
  return `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * t)).join(',')})`
}
onChartReady(() => {
  const font = '12px "IBM Plex Sans", sans-serif',
    dy = B.spec_res,
    top = (B.spec.length - 0.5) * dy
  const u = new uPlot(
    {
      width: props.width,
      height: props.height,
      legend: { show: false },
      cursor: { show: false },
      scales: { x: { time: false, range: [0, 30] }, y: { range: [-dy / 2, top] } },
      axes: [
        { show: false },
        { label: 'bpm', size: 60, grid: { show: false }, font, labelFont: font },
      ],
      series: [{}, {}],
      hooks: {
        drawClear: [
          (u) => {
            const c = u.ctx,
              l = u.bbox.left,
              w = u.bbox.width
            c.save()
            B.spec.forEach((v, k) => {
              const y0 = u.valToPos((k + 0.5) * dy, 'y', true),
                y1 = u.valToPos((k - 0.5) * dy, 'y', true)
              c.fillStyle = jet(1 + (20 * Math.log10(Math.max(v, 1e-9))) / props.db)
              c.fillRect(l, y0, w, y1 - y0 + 0.5)
            })
            c.restore()
            // arrows: positions from the drawn scales (CSS px, relative to the chart's top-left)
            // from the plot box itself (canvas px / pxRatio), not the overlay's layout, which can read 0 before the slide
            // is laid out (arrows then landed left of the column)
            const r = uPlot.pxRatio,
              oy = u.bbox.top / r,
              x = (u.bbox.left + u.bbox.width) / r + 3
            // marks within 4 /min of an earlier one sit beside it (shared band: e.g. breathing x4 on the heart)
            arrows.value = props.marks.map((m, k) => ({
              ...m,
              y: oy + u.valToPos(m.at, 'y'),
              x: x + 11 * props.marks.slice(0, k).filter((o) => Math.abs(o.at - m.at) < 4).length,
            }))
          },
        ],
      },
    },
    [
      [0, 30],
      [null, null],
    ],
    box.value,
  )
  return () => u.destroy()
})
</script>

<template>
  <div class="relative spec-col" :style="{ width: width + 32 + 'px' }">
    <div ref="box" />
    <svg
      v-for="(a, k) in arrows"
      :key="k"
      class="absolute harm-arrow"
      :data-at="a.at"
      width="9"
      height="10"
      viewBox="0 0 9 10"
      :style="{
        left: a.x + 'px',
        top: a.y - 5 + 'px',
        opacity: marksOn ? 1 : 0,
        transition: 'opacity 600ms ease',
      }"
    >
      <path d="M0 5 L9 0 L9 10 Z" :fill="a.color" />
    </svg>
  </div>
</template>
