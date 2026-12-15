<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import D from '../data/bands.json'

const props = defineProps({
  width: { type: Number, default: 690 },
  height: { type: Number, default: 350 },
  breathColor: { type: String, default: '#4aa3e0' },
  heartColor: { type: String, default: 'rgb(143, 98, 207)' },
  sideColor: { type: String, default: 'rgb(112, 120, 214)' },
  reconAt: { type: Number, default: Infinity },
  scale: { type: Number, default: 11.2 },
  sumAt: { type: Number, default: Infinity },
  sumMs: { type: Number, default: 1800 }, // from this click: rows of a kind slide together and add up
  heartGain: { type: Number, default: 20 },
})
const { $clicks } = useSlideContext()
const recon = computed(() => $clicks.value >= props.reconAt)
const rows = [...D.bands].sort((a, b) => b.hz - a.hz)

// connectors: from each row's start to its spectrogram arrow (SpecColumn's .harm-arrow with the same data-at)
const svg = ref(null)
const links = ref([])
const ys = ref({}) // row center = its arrow's height (until found: evenly spaced)
const yOf = (b, i) => ys.value[b.at] ?? (i + 0.5) * rh
const ampOf = (b) => props.scale * b.amp // the band's true amplitude
function link() {
  const el = svg.value,
    page = el?.closest('.slidev-page')
  if (!el || !page) return
  const r = el.getBoundingClientRect(),
    k = r.width / (props.width + 90)
  links.value = rows
    .map((b, i) => {
      const a = page.querySelector(`.harm-arrow[data-at="${b.at}"]`)
      if (!a) return null
      const q = a.getBoundingClientRect()
      return { b, x: (q.right - r.left) / k + 3, y: (q.top + q.height / 2 - r.top) / k }
    })
    .filter(Boolean)
  ys.value = Object.fromEntries(links.value.map((l) => [l.b.at, l.y]))
}
const later = () => nextTick(() => setTimeout(link, 50))
onMounted(() => {
  later()
  addEventListener('resize', later)
})
onBeforeUnmount(() => removeEventListener('resize', later))
watch($clicks, later)
const rh = props.height / rows.length
const color = (k) =>
  ({ breath: props.breathColor, heart: props.heartColor, side: props.sideColor })[k]
// merging: each kind's rows slide to their mean height (heart ones growing by heartGain), then fade into their sum
const m = ref(0)
let mraf = 0
function merge(to, instant) {
  cancelAnimationFrame(mraf)
  const from = m.value,
    t0 = performance.now()
  const step = (now) => {
    const p = instant ? 1 : Math.min((now - t0) / (props.sumMs * Math.abs(to - from) || 1), 1)
    m.value = from + (to - from) * p
    if (p < 1) mraf = requestAnimationFrame(step)
  }
  mraf = requestAnimationFrame(step)
}
watch($clicks, (c) => merge(c >= props.sumAt ? 1 : 0))
onMounted(() => merge($clicks.value >= props.sumAt ? 1 : 0, true))
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const slide = computed(() => ease(Math.min(1, m.value / 0.7)))
const blend = computed(() => ease(Math.max(0, (m.value - 0.6) / 0.4)))
const kinds = ['breath', 'heart']
const target = computed(() =>
  Object.fromEntries(
    kinds.map((k) => {
      const r = rows.map((b, i) => [b, i]).filter(([b]) => b.kind === k)
      return [k, r.reduce((s, [b, i]) => s + yOf(b, i), 0) / r.length]
    }),
  ),
)
const gain = (b) => (b.kind === 'heart' ? 1 + (props.heartGain - 1) * slide.value : 1)
const rowY = (b, i) => yOf(b, i) + (target.value[b.kind] - yOf(b, i)) * slide.value
function sumPath(k) {
  const bs = rows.filter((b) => b.kind === k),
    n = props.width * 2,
    g = k === 'heart' ? props.heartGain : 1
  let d = ''
  for (let j = 0; j <= n; j++) {
    const t = (j / n) * D.seconds
    const v =
      bs.reduce((s, b) => s + ampOf(b) * Math.cos(2 * Math.PI * (b.hz / 60) * t + b.phase), 0) * g
    d += `${j ? 'L' : 'M'}${(j / 2).toFixed(1)} ${(target.value[k] - v).toFixed(2)}`
  }
  return d
}
const font = "font: 400 12px 'IBM Plex Sans', sans-serif"

function rpath(b, i) {
  const y0 = yOf(b, i),
    amp = ampOf(b),
    n = b.recon.length
  return b.recon
    .map(
      (v, j) =>
        `${j ? 'L' : 'M'}${((j / (n - 1)) * props.width).toFixed(1)} ${(y0 - props.scale * v).toFixed(2)}`,
    )
    .join('')
}
function path(b, i) {
  const y0 = rowY(b, i),
    amp = ampOf(b) * gain(b),
    n = props.width * 2
  let d = ''
  for (let j = 0; j <= n; j++) {
    const t = (j / n) * D.seconds
    d += `${j ? 'L' : 'M'}${(j / 2).toFixed(1)} ${(y0 - amp * Math.cos(2 * Math.PI * (b.hz / 60) * t + b.phase)).toFixed(2)}`
  }
  return d
}
</script>

<template>
  <svg ref="svg" :width="width + 90" :height="height" style="overflow: visible">
    <g v-for="(b, i) in rows" :key="b.hz">
      <path
        :d="path(b, i)"
        fill="none"
        :stroke="color(b.kind)"
        stroke-width="1.3"
        :stroke-dasharray="b.kind === 'side' ? '4 2' : null"
        :opacity="(recon ? 0.22 : 1) * (1 - blend)"
      />
      <path
        :d="rpath(b, i)"
        fill="none"
        :stroke="color(b.kind)"
        stroke-width="1.5"
        class="fade"
        :style="{ opacity: recon ? 1 : 0 }"
      />
    </g>
    <g :opacity="blend">
      <path
        v-for="k in kinds"
        :key="k"
        :d="sumPath(k)"
        fill="none"
        :stroke="color(k)"
        stroke-width="1.8"
      />
      <text :x="width + 8" :y="target.breath + 4" :style="font" :fill="breathColor">breathing</text>
      <text :x="width + 8" :y="target.heart + 4" :style="font" :fill="heartColor">
        “heart” ×{{ heartGain }}
      </text>
    </g>
  </svg>
</template>

<style scoped>
.fade {
  transition: opacity 600ms ease;
}
</style>
