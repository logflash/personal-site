<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import B from '../data/beats.json'

const props = defineProps({ hardAt: { type: Number, default: 1 } })
const { $clicks } = useSlideContext()
const X0 = 150,
  X1 = 940,
  T = 5,
  PURPLE = '#8f62cf'
const x = (t) => X0 + (t / T) * (X1 - X0)
const ROWS = [
  { y: 190, name: 'v1 · envelope', key: 'env', beats: 'envb', base: 0.5 },
  { y: 400, name: 'v2 · template', key: 'wave', beats: 'tmpl', base: 0 },
]
const H = 75
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const h = ref(0)
let raf = 0
function go(to, instant) {
  cancelAnimationFrame(raf)
  if (instant) {
    h.value = to
    return
  }
  const from = h.value,
    t0 = performance.now()
  const step = (now) => {
    const k = Math.min((now - t0) / 700, 1)
    h.value = from + (to - from) * k
    if (k < 1) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
}
watch($clicks, (c) => go(c >= props.hardAt ? 1 : 0))
go($clicks.value >= props.hardAt ? 1 : 0, true)
onBeforeUnmount(() => cancelAnimationFrame(raf))

function draw(S) {
  return ROWS.map((r) => {
    const ts = r.key === 'env' ? S.env.map((_, i) => i / S.env_fs) : S.wave_t
    const d =
      'M' +
      S[r.key]
        .map((v, i) => `${x(ts[i]).toFixed(1)} ${(r.y - (v - r.base) * H).toFixed(1)}`)
        .join('L')
    return { ...r, d, marks: S[r.beats].map((t) => x(t)) }
  })
}
const segs = [
  { S: B.good, rows: draw(B.good) },
  { S: B.v2, rows: draw(B.v2) },
]
const op = computed(() => [1 - ease(h.value), ease(h.value)])
</script>

<template>
  <svg viewBox="0 0 980 552" class="w-full h-full" style="font-family: 'IBM Plex Sans', sans-serif">
    <text
      v-for="(r, i) in ROWS"
      :key="'l' + i"
      x="20"
      :y="r.y - 30"
      style="font-size: 16px; font-weight: 600"
      fill="#222"
    >
      {{ r.name }}
    </text>
    <g v-for="(g, s) in segs" :key="s" :opacity="op[s]">
      <line
        v-for="(t, k) in g.S.r"
        :key="'r' + k"
        :x1="x(t)"
        :x2="x(t)"
        y1="110"
        y2="490"
        stroke="#222"
        stroke-width="1"
      />
      <g v-for="(r, i) in g.rows" :key="i">
        <path :d="r.d" fill="none" :stroke="PURPLE" stroke-width="2" stroke-linejoin="round" />
        <path
          v-for="(m, k) in r.marks"
          :key="k"
          :d="`M${m - 7} ${r.y + 62}h14l-7 12Z`"
          :fill="PURPLE"
        />
      </g>
    </g>
    <g
      style="
        font:
          400 12px 'IBM Plex Sans',
          sans-serif;
      "
      fill="#000"
    >
      <line :x1="X1 - 150" :x2="X1 - 150" y1="80" y2="94" stroke="#222" stroke-width="1" />
      <text :x="X1 - 144" y="91">ECG R peak</text>
      <path :d="`M${X1 - 62} 82h12l-6 10Z`" :fill="PURPLE" />
      <text :x="X1 - 44" y="91">beat</text>
    </g>
  </svg>
</template>
