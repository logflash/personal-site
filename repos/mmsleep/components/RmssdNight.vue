<script setup>
import { useSlideContext } from '@slidev/client'
import A from '../data/rmssdnight-dec10.json'
import B from '../data/rmssdnight-nov20.json'
import C from '../data/rmssdnight-nov21.json'

const { $clicks } = useSlideContext()
const X0 = 70,
  X1 = 950,
  W = X1 - X0,
  PURPLE = '#b000ff',
  TOP = 100
const F = "font: 400 12px 'IBM Plex Sans', sans-serif"
function line(R, vals, keep) {
  // unit-square path, broken at gaps
  let d = '',
    pen = false
  R.t.forEach((t, i) => {
    const v = vals[i],
      x = (t - R.t0) / R.seconds
    if (v == null || !keep(i) || x < 0 || x > 1) {
      pen = false
      return
    }
    d += (pen ? 'L' : 'M') + x.toFixed(5) + ' ' + (1 - Math.min(v, TOP) / TOP).toFixed(4)
    pen = true
  })
  return d
}
const hours = (t0, sec) => {
  // whole EST hours inside the span, as 0..1
  const out = []
  for (let h = Math.ceil((t0 - 5 * 3600) / 3600) * 3600 + 5 * 3600; h <= t0 + sec; h += 3600)
    out.push((h - t0) / sec)
  return out
}
const NIGHTS = [
  ['Wed Dec 9–10', A],
  ['Thu Nov 19–20', B],
  ['Fri Nov 20–21', C],
].map(([name, R], i) => ({
  name,
  i,
  y: 88 + i * 155,
  h: 118,
  mae: R.mae_med,
  hours: hours(R.t0, R.seconds),
  good: line(R, R.v2, (j) => R.cov[j] >= 0.3),
  ecg: line(R, R.ecg, () => true),
}))
const P90 = [A.p90, B.p90, C.p90]
const p90lo = Math.min(...P90).toFixed(1),
  p90hi = Math.max(...P90).toFixed(1)
const show = (c) => ({ opacity: $clicks.value >= c ? 1 : 0, transition: 'opacity 600ms' })
</script>

<template>
  <svg class="absolute left-0 top-0" width="980" height="552" :style="F">
    <g v-for="p in NIGHTS" :key="p.i">
      <g :transform="`translate(${X0} ${p.y}) scale(${W} ${p.h})`">
        <rect x="0" y="0" width="1" height="1" fill="#f6f6f6" />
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
          :style="show(1)"
        />
        <path
          :d="p.good"
          fill="none"
          :stroke="PURPLE"
          stroke-width="1.8"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
        />
      </g>
      <line :x1="X0" :x2="X0" :y1="p.y" :y2="p.y + p.h" stroke="#000" stroke-width="1" />
      <g v-for="b in [0, 50, 100]" :key="b">
        <line
          :x1="X0 - 5"
          :x2="X0"
          :y1="p.y + p.h * (1 - b / TOP)"
          :y2="p.y + p.h * (1 - b / TOP)"
          stroke="#000"
        />
        <text :x="X0 - 8" :y="p.y + p.h * (1 - b / TOP) + 4" text-anchor="end">{{ b }}</text>
      </g>
      <text :transform="`translate(${X0 - 44} ${p.y + p.h / 2}) rotate(-90)`" text-anchor="middle">
        ms
      </text>
      <text :x="X0" :y="p.y - 6" font-weight="600">{{ p.name }}</text>
      <g :style="show(1)">
        <rect
          :x="X1 - 160"
          :y="p.y + p.h - 32"
          width="152"
          height="24"
          rx="4"
          fill="#fff"
          stroke="#000"
          stroke-width="1"
        />
        <text :x="X1 - 84" :y="p.y + p.h - 15" text-anchor="middle">
          median |error|: {{ p.mae.toFixed(1) }} ms
        </text>
      </g>
    </g>
    <g>
      <rect
        x="413"
        y="26"
        width="154"
        height="44"
        rx="5"
        fill="#fff"
        stroke="#000"
        stroke-width="1"
      />
      <line x1="421" x2="433" y1="40" y2="40" :stroke="PURPLE" stroke-width="2.2" />
      <text x="439" y="44">radar-derived RMSSD</text>
      <g :style="show(1)">
        <line x1="421" x2="433" y1="58" y2="58" stroke="#000" stroke-width="2.2" />
        <text x="439" y="62">ECG-derived RMSSD</text>
      </g>
    </g>
    <g :style="show(2)">
      <text x="597" y="44">On all three nights, the 90th percentile of the absolute</text>
      <text x="597" y="60">error is between {{ p90lo }} ms and {{ p90hi }} ms.</text>
    </g>
  </svg>
</template>
