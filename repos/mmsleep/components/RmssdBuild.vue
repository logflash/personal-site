<script setup>
import { useSlideContext } from '@slidev/client'
import D from '../data/rmssd.json'
import katex from 'katex'
import 'katex/dist/katex.min.css'

const { $clicks } = useSlideContext()
const RR = D.rr
const MISSING = new Set(D.good.map((g, i) => (g ? -1 : i)).filter((i) => i >= 0))
const beats = D.beats.map((b) => b * 1000)
const T = beats[beats.length - 1],
  X0 = 70,
  X1 = 930
const x = (ms) => X0 + (ms / T) * (X1 - X0)
const BAR = { y0: 100, y1: 158 }
const ok = (i) => !MISSING.has(i)
const trip = []
for (let i = 0; i + 2 < beats.length; i++) {
  const t = {
    i,
    a: x(beats[i]),
    b: x(beats[i + 1]),
    c: x(beats[i + 2]),
    r1: RR[i],
    r2: RR[i + 1],
    d: RR[i + 1] - RR[i],
  }
  if (ok(i) && ok(i + 1) && ok(i + 2)) trip.push(t)
}
trip.forEach((t, j) => {
  t.row = j % 2
  t.j = j
})
const ROW_Y = [220, 298]
const rmssd = Math.sqrt(trip.reduce((s, t) => s + t.d * t.d, 0) / trip.length)
const TEX = katex.renderToString(
  String.raw`\mathrm{RMSSD} = \sqrt{\frac{1}{N}\sum_{\text{triplets}} \left(RR_2 - RR_1\right)^2} = ` +
    String.raw`\mathbf{${Math.round(rmssd)}\ ms}`,
  { throwOnError: false },
)
const PURPLE = '#8f62cf',
  RED = '#d62728'
const F = "font: 400 15px 'IBM Plex Sans', sans-serif" // as slide 8's axis labels
const show = (c, delay = 0) => ({
  opacity: $clicks.value >= c ? 1 : 0,
  transition: `opacity 450ms ${$clicks.value >= c ? delay : 0}ms`,
})
</script>

<template>
  <svg viewBox="0 0 980 552" class="w-full h-full" style="font-family: 'IBM Plex Sans', sans-serif">
    <text x="490" y="40" text-anchor="middle" style="font-size: 26px" fill="#222">
      Calculating Heart Rate Variability
    </text>
    <foreignObject x="0" y="370" width="490" height="64" :style="show(2)">
      <div class="text-center tex-ibm" style="font-size: 19px; color: #222" v-html="TEX" />
    </foreignObject>
    <text x="245" y="444" text-anchor="middle" style="font-size: 20px" fill="#333" :style="show(2)">
      <tspan>(</tspan>
      <tspan font-weight="700">R</tspan>
      <tspan>{{ 'oot ' }}</tspan>
      <tspan font-weight="700">M</tspan>
      <tspan>{{ 'ean ' }}</tspan>
      <tspan font-weight="700">S</tspan>
      <tspan>{{ 'quare of ' }}</tspan>
      <tspan font-weight="700">S</tspan>
      <tspan>{{ 'uccessive ' }}</tspan>
      <tspan font-weight="700">D</tspan>
      <tspan>ifferences)</tspan>
    </text>
    <text x="245" y="490" text-anchor="middle" style="font-size: 20px" fill="#333" :style="show(3)">
      <tspan x="245">It's fine to miss a lot of beats if it means</tspan>
      <tspan x="245" dy="25">the timing of the good ones is accurate.</tspan>
    </text>
    <g :style="show(4)">
      <line x1="490" x2="490" y1="368" y2="540" stroke="#bbb" stroke-width="1.5" />
      <foreignObject x="512" y="366" width="450" height="185">
        <ul
          style="
            font-size: 16px;
            color: #222;
            line-height: 1.35;
            margin: 0;
            padding-left: 18px;
            list-style: disc;
          "
        >
          <li>
            Beat-to-beat variation in heart timing, set mostly by the vagus nerve (rest-and-digest)
          </li>
          <li>Higher at rest and in deep sleep</li>
          <li>Drops with stress, illness, alcohol and poor recovery</li>
          <li>
            Can drop hours to days before signs of infection (e.g., COVID-19 in wearable studies,
            sepsis in newborns)
          </li>
        </ul>
      </foreignObject>
    </g>

    <line :x1="X0 - 20" :x2="X1 + 20" :y1="BAR.y1" :y2="BAR.y1" stroke="#999" stroke-width="1" />
    <g v-for="(b, i) in beats" :key="'b' + i">
      <line
        v-if="ok(i)"
        :x1="x(b)"
        :x2="x(b)"
        :y1="BAR.y0"
        :y2="BAR.y1"
        stroke="#222"
        stroke-width="5"
      />
      <g v-else>
        <line
          :x1="x(b)"
          :x2="x(b)"
          :y1="BAR.y0"
          :y2="BAR.y1"
          stroke="#bbb"
          stroke-width="2"
          stroke-dasharray="5 5"
        />
        <text :x="x(b)" :y="BAR.y0 - 8" text-anchor="middle" :style="F" fill="#999">
          low quality
        </text>
      </g>
    </g>

    <g v-for="t in trip" :key="'t' + t.i" :style="show(1, t.j * 350)">
      <path
        :d="`M${t.a} ${ROW_Y[t.row] - 30}v8H${t.c}v-8M${t.b} ${ROW_Y[t.row] - 30}v8`"
        fill="none"
        :stroke="PURPLE"
        stroke-width="2"
      />
      <line
        :x1="t.a"
        :x2="t.a"
        :y1="BAR.y1"
        :y2="ROW_Y[t.row] - 30"
        :stroke="PURPLE"
        stroke-width="1"
        stroke-dasharray="2 3"
        opacity="0.5"
      />
      <line
        :x1="t.c"
        :x2="t.c"
        :y1="BAR.y1"
        :y2="ROW_Y[t.row] - 30"
        :stroke="PURPLE"
        stroke-width="1"
        stroke-dasharray="2 3"
        opacity="0.5"
      />
      <text :x="(t.a + t.b) / 2" :y="ROW_Y[t.row] - 34" text-anchor="middle" :style="F" fill="#222">
        {{ t.r1 }}
      </text>
      <text :x="(t.b + t.c) / 2" :y="ROW_Y[t.row] - 34" text-anchor="middle" :style="F" fill="#222">
        {{ t.r2 }}
      </text>
      <text
        :x="t.b"
        :y="ROW_Y[t.row] - 4"
        text-anchor="middle"
        style="font-size: 16px; font-weight: 600"
        :fill="PURPLE"
      >
        {{ t.d > 0 ? '+' : '' }}{{ t.d }}
      </text>
    </g>
  </svg>
</template>

<style>
.tex-ibm .katex,
.tex-ibm .katex * {
  font-family: 'IBM Plex Sans', sans-serif !important;
}
</style>
