<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import V from '../data/v1.json'
import HS from '../data/heartspec.json'
import HN from '../data/heartnight.json'
import NightSpec from './NightSpec.vue'

const props = defineProps({
  ampAt: { type: Number, default: 1 },
  envAt: { type: Number, default: 2 },
  specAt: { type: Number, default: 3 },
  nightAt: { type: Number, default: 4 },
})
const { $clicks } = useSlideContext()
const X0 = 60,
  X1 = 940,
  PURPLE = '#8f62cf'
const sq = ref(0) // squeeze the rows left for the spectrum
const x = (t) => X0 + (t / V.T) * (X1 - 230 * ease(sq.value) - X0)
const ROWS = [
  { y: 190, h: 55, data: V.band, base: 0, name: '4–15 Hz' },
  { y: 420, h: 100, data: V.power, base: 0, name: 'squared envelope' },
]

const R0 = ROWS[0],
  R1 = ROWS[1]
const envDnF = () =>
  'M' + V.amp.map((v, i) => `${x(i / V.fs).toFixed(1)} ${(R0.y + v * R0.h).toFixed(1)}`).join('L')
const morph = computed(() => {
  const k = ease(e.value)
  return (
    'M' +
    V.amp
      .map((v, i) => {
        const y = (R0.y - v * R0.h) * (1 - k) + (R1.y - V.power[i] * R1.h) * k
        return `${x(i / V.fs).toFixed(1)} ${y.toFixed(1)}`
      })
      .join('L')
  )
})
const mcol = computed(() => {
  const k = ease(e.value),
    m = (a, b) => Math.round(a + (b - a) * k)
  return `rgb(${m(170, 143)},${m(170, 98)},${m(170, 207)})`
})
const path = (r) =>
  'M' + r.data.map((v, i) => `${x(i / V.fs).toFixed(1)} ${(r.y - v * r.h).toFixed(1)}`).join('L')
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const e = ref(0),
  am = ref(0)
let raf = 0,
  raf2 = 0
function go(to, instant) {
  cancelAnimationFrame(raf)
  if (instant) {
    e.value = to
    return
  }
  const from = e.value,
    t0 = performance.now()
  const step = (now) => {
    const k = Math.min((now - t0) / 800, 1)
    e.value = from + (to - from) * k
    if (k < 1) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
}
function goA(to, instant) {
  cancelAnimationFrame(raf2)
  if (instant) {
    am.value = to
    return
  }
  const from = am.value,
    t0 = performance.now()
  const step = (now) => {
    const k = Math.min((now - t0) / 600, 1)
    am.value = from + (to - from) * k
    if (k < 1) raf2 = requestAnimationFrame(step)
  }
  raf2 = requestAnimationFrame(step)
}
const nt = ref(0),
  tw = {}
function tween(r, key, to, ms, instant) {
  cancelAnimationFrame(tw[key])
  if (instant) {
    r.value = to
    return
  }
  const from = r.value,
    t0 = performance.now()
  const step = (now) => {
    const k = Math.min((now - t0) / ms, 1)
    r.value = from + (to - from) * k
    if (k < 1) tw[key] = requestAnimationFrame(step)
  }
  tw[key] = requestAnimationFrame(step)
}
watch($clicks, (c) => {
  go(c >= props.envAt ? 1 : 0)
  goA(c >= props.ampAt ? 1 : 0)
  tween(sq, 'sq', c >= props.specAt ? 1 : 0, 800)
  tween(nt, 'nt', c >= props.nightAt ? 1 : 0, 1600)
})
tween(sq, 'sq', $clicks.value >= props.specAt ? 1 : 0, 0, true)
tween(nt, 'nt', $clicks.value >= props.nightAt ? 1 : 0, 0, true)
go($clicks.value >= props.envAt ? 1 : 0, true)
goA($clicks.value >= props.ampAt ? 1 : 0, true)
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  cancelAnimationFrame(raf2)
})
const ops = computed(() => [1, 0]) // the squared row is the morphed envelope
const lab = computed(() => ease(e.value))

const SP = { x0: 735, w: 205, y0: 470, h: 390 }
const by = (b) => SP.y0 - (b / 240) * SP.h
const specPath = computed(
  () =>
    'M' +
    HS.col
      .map(
        (v, i) => `${(SP.x0 + v * SP.w * ease(sq.value)).toFixed(1)} ${by(HS.bpm[i]).toFixed(1)}`,
      )
      .join('L'),
)

const NG = { x0: 60, x1: 940, y0: 470, h: 390 }
const nx = (t) => NG.x0 + ((t - HS.x0) / (HS.x1 - HS.x0)) * (NG.x1 - NG.x0)
const reveal = computed(() => NG.x0 + ease(nt.value) * (NG.x1 - NG.x0))
// click nightAt: the snippet shrinks into a box over its own time on the night's heart spectrogram
const HN2 = { ...HN, g: HN.g.map(() => 0) } // spectrogram only, no trace
const NX0 = 70,
  NX1 = 950,
  NSY = 200,
  NSH = 200 // NightSpec's spectrogram box
const xt = NX0 + ((V.a0 + V.T / 2 - HN.t0) / HN.seconds) * (NX1 - NX0)
// it narrows onto its column (x) and stretches over the spectrogram's height (y), fading as it lands
const SX = 4 / (X1 - X0),
  SY = NSH / 430 // content spans y 100..530
const shrink = computed(() => {
  const k = ease(nt.value),
    sx = 1 + (SX - 1) * k,
    sy = 1 + (SY - 1) * k
  return `translate(${(xt - 2 - X0 * SX) * k} ${(NSY - 100 * SY) * k}) scale(${sx} ${sy})`
})
const gone = computed(() => 1 - ease(Math.min(1, Math.max(0, (nt.value - 0.55) / 0.45))))
const ratePts = HS.pt.map((t, i) => [nx(t), NG.y0 - (HS.pb[i] / 240) * NG.h])
</script>

<template>
  <div class="relative w-full h-full">
    <svg
      viewBox="0 0 980 552"
      class="w-full h-full"
      style="font-family: 'IBM Plex Sans', sans-serif; position: relative; z-index: 1"
    >
      <g :transform="shrink" :opacity="gone">
        <g v-for="(r, i) in ROWS" :key="i" :opacity="ops[i]">
          <text :x="X0" :y="r.y - r.h - 14" style="font-size: 16px; font-weight: 600" fill="#222">
            {{ r.name }}
          </text>
          <path
            :d="path(r)"
            fill="none"
            :stroke="PURPLE"
            stroke-width="1.8"
            stroke-linejoin="round"
          />
        </g>
        <path
          v-if="am > 0"
          :d="envDnF()"
          fill="none"
          stroke="#aaa"
          stroke-width="1.2"
          :opacity="ease(am) * (1 - ease(e))"
        />
        <path
          v-if="am > 0"
          :d="morph"
          fill="none"
          :stroke="mcol"
          :stroke-width="1.2 + 0.6 * ease(e)"
          :opacity="ease(am)"
          stroke-linejoin="round"
        />
        <text
          :x="X0"
          :y="R1.y - R1.h - 14"
          style="font-size: 16px; font-weight: 600"
          fill="#222"
          :opacity="lab"
        >
          squared envelope
        </text>
        <g :style="{ opacity: $clicks >= 3 ? 1 : 0, transition: 'opacity 600ms' }">
          <path
            :d="
              V.sine
                .map(
                  (v, i) =>
                    (i ? 'L' : 'M') + x(i / V.fs).toFixed(1) + ' ' + (R1.y - v * R1.h).toFixed(1),
                )
                .join(' ')
            "
            fill="none"
            stroke="#222"
            stroke-width="7"
            stroke-opacity="0.18"
            stroke-linecap="round"
          />
        </g>
        <g
          style="
            font:
              400 12px 'IBM Plex Sans',
              sans-serif;
          "
          fill="#000"
        ></g>
        <g
          style="
            font:
              400 12px 'IBM Plex Sans',
              sans-serif;
          "
          fill="#000"
        >
          <line :x1="X0" :x2="X1" y1="470" y2="470" stroke="#000" stroke-width="1" />
          <g v-for="s in [0, 2, 4, 6, 8, 10]" :key="s">
            <line :x1="x(s)" :x2="x(s)" y1="470" y2="476" stroke="#000" stroke-width="1" />
            <text :x="x(s)" y="496" text-anchor="middle" style="font-size: 15px">{{ s }}</text>
          </g>
          <text :x="(X0 + X1) / 2" y="522" text-anchor="middle" style="font-size: 16px">
            seconds
          </text>
        </g>
        <g v-if="sq > 0" :opacity="ease(sq)">
          <line
            :x1="SP.x0"
            :x2="SP.x0"
            :y1="SP.y0"
            :y2="SP.y0 - SP.h"
            stroke="#000"
            stroke-width="1"
          />
          <g
            v-for="b in [0, 60, 120, 180, 240]"
            :key="b"
            style="
              font:
                400 12px 'IBM Plex Sans',
                sans-serif;
            "
          >
            <line :x1="SP.x0 - 5" :x2="SP.x0" :y1="by(b)" :y2="by(b)" stroke="#000" />
            <text :x="SP.x0 - 8" :y="by(b) + 4" text-anchor="end" fill="#000">{{ b }}</text>
          </g>
          <text
            :x="SP.x0 + SP.w / 2"
            :y="SP.y0 - SP.h - 14"
            text-anchor="middle"
            style="font-size: 16px; font-weight: 600"
            fill="#222"
          >
            spectrum
          </text>
          <path
            :d="specPath"
            fill="none"
            :stroke="PURPLE"
            stroke-width="1.8"
            stroke-linejoin="round"
          />
          <text
            :x="SP.x0 + SP.w / 2"
            :y="SP.y0 + 22"
            text-anchor="middle"
            style="
              font:
                400 12px 'IBM Plex Sans',
                sans-serif;
            "
            fill="#000"
          >
            bpm
          </text>
        </g>
      </g>
      <text
        x="490"
        y="40"
        text-anchor="middle"
        style="font-size: 26px; font-family: 'IBM Plex Sans', sans-serif"
        fill="#222"
      >
        Calculating Heart Rate
      </text>
    </svg>
    <div
      class="absolute inset-0"
      :style="{ opacity: ease(Math.min(1, nt * 1.6)), pointerEvents: 'none', zIndex: 0 }"
    >
      <NightSpec
        :data="HN2"
        :slide-at="0"
        :sweep-ms="1"
        :pillar-at="99"
        :zoom-at="99"
        :report-at="0"
        :hyp-at="99"
      />
    </div>
  </div>
</template>
