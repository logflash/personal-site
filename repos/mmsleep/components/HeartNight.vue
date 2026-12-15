<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import S0 from '../data/heartspec.json'
import N0 from '../data/heartnight.json'
import E0 from '../data/ecghr.json'
import S1 from '../data/heartspec-nov20.json'
import N1 from '../data/heartnight-nov20.json'
import E1 from '../data/ecghr-nov20.json'
import S2 from '../data/heartspec-nov21.json'
import N2 from '../data/heartnight-nov21.json'
import E2 from '../data/ecghr-nov21.json'

const { $clicks } = useSlideContext()
const X0 = 70,
  X1 = 950,
  W = X1 - X0,
  PURPLE = '#b000ff'
const F = "font: 400 12px 'IBM Plex Sans', sans-serif"
const ux = (N, t) => (t - N.t0) / N.seconds // 0..1 across the in-bed span
const hours = (t0, sec) => {
  // whole EST hours inside the span, as 0..1
  const out = []
  for (let h = Math.ceil((t0 - 5 * 3600) / 3600) * 3600 + 5 * 3600; h <= t0 + sec; h += 3600)
    out.push((h - t0) / sec)
  return out
}
function build(name, S, N, E) {
  // unit-square drawing (x 0..1, y 0..1 down) of one night
  let dots = ''
  S.pt.forEach((t, i) => {
    const x = ux(N, t)
    if (x >= 0 && x <= 1) dots += `M${x.toFixed(5)} ${(1 - S.pb[i] / 240).toFixed(4)}h0`
  })
  let ecg = '',
    pen = false
  E.t.forEach((t, i) => {
    const b = E.bpm[i],
      x = ux(N, t)
    if (b == null || x < 0 || x > 1) {
      pen = false
      return
    }
    ecg += (pen ? 'L' : 'M') + x.toFixed(5) + ' ' + (1 - b / 240).toFixed(4)
    pen = true
  })
  return {
    name,
    hours: hours(N.t0, N.seconds),
    png: S.png,
    ix: (S.x0 - N.t0) / N.seconds,
    iw: (S.x1 - S.x0) / N.seconds,
    dots,
    ecg,
    mae: E.mae_med,
  }
}
const NIGHTS = [
  build('Wed Dec 9–10', S0, N0, E0),
  build('Thu Nov 19–20', S1, N1, E1),
  build('Fri Nov 20–21', S2, N2, E2),
]

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const k = ref($clicks.value >= 3 ? 1 : 0)
let raf = 0
watch($clicks, (c) => {
  cancelAnimationFrame(raf)
  const to = c >= 3 ? 1 : 0,
    from = k.value,
    t0 = performance.now()
  const step = (now) => {
    const q = Math.min((now - t0) / 1200, 1)
    k.value = from + (to - from) * q
    if (q < 1) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
const SMALL_H = 118,
  small = (i) => ({ y: 88 + i * 155, h: SMALL_H }) // legend at 26-70, last panel ends 516
const box = (i) => {
  const e = ease(k.value),
    s = small(i)
  return i === 0 ? { y: 60 + (s.y - 60) * e, h: 430 + (s.h - 430) * e, o: 1 } : { ...s, o: e }
}
const panels = computed(() => NIGHTS.map((n, i) => ({ ...n, i, ...box(i) })))
const ticks = (h) => (h > 200 ? [0, 60, 120, 180, 240] : [0, 120, 240])
const legY = computed(() => 76 + (26 - 76) * ease(k.value))
const legX = computed(() => 90 + (401 - 90) * ease(k.value)) // to the top center when the nights stack
</script>

<template>
  <svg class="absolute left-0 top-0" width="980" height="552" :style="F">
    <defs>
      <clipPath id="hn-unit" clipPathUnits="userSpaceOnUse">
        <rect x="0" y="0" width="1" height="1" />
      </clipPath>
    </defs>
    <g v-for="p in panels" :key="p.i" :opacity="p.o">
      <g :transform="`translate(${X0} ${p.y}) scale(${W} ${p.h})`">
        <g clip-path="url(#hn-unit)">
          <image
            :href="p.png"
            :x="p.ix"
            y="0"
            :width="p.iw"
            height="1"
            preserveAspectRatio="none"
            :style="{ opacity: $clicks >= 1 ? 0.12 : 1, transition: 'opacity 600ms' }"
          />
        </g>
        <line
          v-for="(hx, j) in p.hours"
          :key="'h' + j"
          :x1="hx"
          :x2="hx"
          y1="0"
          y2="1"
          stroke="rgba(128, 128, 128, 0.35)"
          stroke-width="1"
          vector-effect="non-scaling-stroke"
        />
        <path
          :d="p.ecg"
          fill="none"
          stroke="#000"
          stroke-width="2.2"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
          :style="{ opacity: $clicks >= 2 ? 1 : 0, transition: 'opacity 600ms' }"
        />
        <path
          :d="p.dots"
          fill="none"
          :stroke="PURPLE"
          stroke-width="1.8"
          stroke-linecap="round"
          vector-effect="non-scaling-stroke"
          :style="{ opacity: $clicks >= 1 ? 1 : 0, transition: 'opacity 600ms' }"
        />
      </g>
      <line :x1="X0" :x2="X0" :y1="p.y" :y2="p.y + p.h" stroke="#000" stroke-width="1" />
      <g v-for="b in ticks(p.h)" :key="b">
        <line
          :x1="X0 - 5"
          :x2="X0"
          :y1="p.y + p.h * (1 - b / 240)"
          :y2="p.y + p.h * (1 - b / 240)"
          stroke="#000"
        />
        <text :x="X0 - 8" :y="p.y + p.h * (1 - b / 240) + 4" text-anchor="end">{{ b }}</text>
      </g>
      <text :transform="`translate(${X0 - 44} ${p.y + p.h / 2}) rotate(-90)`" text-anchor="middle">
        bpm
      </text>
      <text :x="X0" :y="p.y - 6" font-weight="600" :opacity="ease(k)">{{ p.name }}</text>
      <g :style="{ opacity: $clicks >= 2 ? 1 : 0, transition: 'opacity 600ms' }">
        <rect
          :x="X1 - 160"
          :y="p.y + 8"
          width="152"
          height="24"
          rx="4"
          fill="#fff"
          stroke="#000"
          stroke-width="1"
        />
        <text :x="X1 - 84" :y="p.y + 25" text-anchor="middle">
          median |error|: {{ p.mae.toFixed(1) }} bpm
        </text>
      </g>
    </g>
    <g :style="{ opacity: $clicks >= 4 ? 1 : 0, transition: 'opacity 600ms' }">
      <text x="597" y="44">On all three nights, the 90th percentile of the absolute</text>
      <text x="597" y="60">error is between 1.9 bpm and 2.0 bpm.</text>
    </g>
    <g :style="{ opacity: $clicks >= 1 ? 1 : 0, transition: 'opacity 600ms' }">
      <rect
        :x="legX"
        :y="legY"
        width="178"
        height="44"
        rx="5"
        fill="#fff"
        stroke="#000"
        stroke-width="1"
      />
      <circle :cx="legX + 14" :cy="legY + 14" r="3.5" :fill="PURPLE" />
      <text :x="legX + 24" :y="legY + 18">radar-derived heart rate</text>
      <g :style="{ opacity: $clicks >= 2 ? 1 : 0, transition: 'opacity 600ms' }">
        <line
          :x1="legX + 8"
          :x2="legX + 20"
          :y1="legY + 32"
          :y2="legY + 32"
          stroke="#000"
          stroke-width="2.2"
        />
        <text :x="legX + 24" :y="legY + 36">ECG-derived heart rate</text>
      </g>
    </g>
  </svg>
</template>
