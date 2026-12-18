<script setup>
import { useTweens } from '../composables/useTweens.js'
import { easeInOutQuad as ease } from '../utils/easing.js'
import { computed, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import V from '../data/v1.json'

const props = defineProps({
  ampAt: { type: Number, default: 1 },
  envAt: { type: Number, default: 2 },
})
const { $clicks } = useSlideContext()
const X0 = 60,
  X1 = 940,
  PURPLE = '#8f62cf'
const x = (t) => X0 + (t / V.T) * (X1 - X0)
const R0 = { y: 190, h: 55 }
const R1 = { y: 420, h: 100 }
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
const bandPath =
  'M' + V.band.map((v, i) => `${x(i / V.fs).toFixed(1)} ${(R0.y - v * R0.h).toFixed(1)}`).join('L')
const e = ref(0),
  am = ref(0)
const tween = useTweens()
const go = (to, instant) => tween(e, to, 800, instant)
const goA = (to, instant) => tween(am, to, 600, instant)
watch($clicks, (c) => {
  go(c >= props.envAt ? 1 : 0)
  goA(c >= props.ampAt ? 1 : 0)
})
go($clicks.value >= props.envAt ? 1 : 0, true)
goA($clicks.value >= props.ampAt ? 1 : 0, true)
const lab = computed(() => ease(e.value))
</script>

<template>
  <div class="relative w-full h-full">
    <svg
      viewBox="0 0 980 552"
      class="w-full h-full"
      style="font-family: 'IBM Plex Sans', sans-serif; position: relative; z-index: 1"
    >
      <g>
        <g>
          <text :x="X0" :y="R0.y - R0.h - 14" style="font-size: 16px; font-weight: 600" fill="#222">
            4–15 Hz
          </text>
          <path
            :d="bandPath"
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
  </div>
</template>
