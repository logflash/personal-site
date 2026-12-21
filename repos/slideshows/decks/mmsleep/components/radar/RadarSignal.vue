<script setup>
defineProps({
  phasor: { type: Object, required: true },
  INK: { type: String, required: true },
  blurA: { type: String, required: true },
  blurB: { type: String, required: true },
})
</script>

<template>
  <g :opacity="phasor.e">
    <path
      :d="`M${phasor.PX - 95} ${phasor.o[1]}H${phasor.PX + 95}M${phasor.o[0]} ${phasor.PY + 95}V${phasor.PY - 95}`"
      stroke="#999"
      stroke-width="1"
    />
    <text
      :x="phasor.PX"
      :y="phasor.PY - 136"
      text-anchor="middle"
      font-weight="600"
      style="font-size: 15px"
    >
      Modulated signal
    </text>
    <text :x="phasor.PX + 99" :y="phasor.o[1] + 4">I</text>
    <text :x="phasor.o[0] + 4" :y="phasor.PY - 99">Q</text>
    <circle
      :cx="phasor.PX"
      :cy="phasor.PY"
      :r="48"
      fill="none"
      stroke="#ccc"
      stroke-width="1"
      :opacity="1 - phasor.j"
    />
    <circle
      v-if="phasor.j > 0"
      :cx="phasor.jc[0]"
      :cy="phasor.jc[1]"
      :r="phasor.jr"
      fill="none"
      stroke="#ccc"
      stroke-width="1"
      :opacity="phasor.j"
    />

    <path
      :d="phasor.trail"
      fill="none"
      :stroke="blurA"
      stroke-width="2"
      stroke-opacity="0.5"
      stroke-linecap="round"
    />
    <line
      :x1="phasor.PX"
      :y1="phasor.PY"
      :x2="phasor.mid[0]"
      :y2="phasor.mid[1]"
      :stroke="blurA"
      stroke-width="2.5"
      stroke-linecap="round"
    />
    <g v-if="phasor.j > 0" :opacity="phasor.j">
      <line
        :x1="phasor.jc[0]"
        :y1="phasor.jc[1]"
        :x2="phasor.tip[0]"
        :y2="phasor.tip[1]"
        stroke="#2ca02c"
        stroke-width="1.5"
        stroke-dasharray="4 3"
      />
      <circle :cx="phasor.jc[0]" :cy="phasor.jc[1]" r="2.5" fill="#2ca02c" />
    </g>
    <line
      v-if="phasor.j > 0"
      :x1="phasor.mid[0]"
      :y1="phasor.mid[1]"
      :x2="phasor.tip[0]"
      :y2="phasor.tip[1]"
      :stroke="blurB"
      stroke-width="3"
      stroke-linecap="round"
    />

    <circle :cx="phasor.PX" :cy="phasor.PY" r="2.5" :fill="INK" />

    <circle
      :cx="phasor.tip[0]"
      :cy="phasor.tip[1]"
      r="4"
      :fill="phasor.j > 0 ? '#2ca02c' : blurA"
      :stroke="INK"
      stroke-width="1"
    />
    <text
      :x="phasor.PX"
      :y="phasor.BY - 32"
      text-anchor="middle"
      font-weight="600"
      style="font-size: 15px"
    >
      Demodulated signal
    </text>
    <path
      v-if="phasor.br"
      :d="phasor.br"
      fill="none"
      :stroke="blurA"
      stroke-width="1.8"
      stroke-linejoin="round"
    />
    <circle
      :cx="phasor.bdot[0]"
      :cy="phasor.bdot[1]"
      r="3.5"
      :fill="blurA"
      :stroke="INK"
      stroke-width="1"
    />
    <g v-if="phasor.j > 0 && phasor.gr" :opacity="phasor.j">
      <path
        v-if="phasor.ghost"
        :d="phasor.ghost"
        fill="none"
        :stroke="blurA"
        stroke-width="1.5"
        stroke-opacity="0.35"
      />

      <path
        :d="phasor.gr"
        fill="none"
        stroke="#2ca02c"
        stroke-width="1.8"
        stroke-linejoin="round"
      />
      <circle
        :cx="phasor.gdot[0]"
        :cy="phasor.gdot[1]"
        r="3.5"
        fill="#2ca02c"
        :stroke="INK"
        stroke-width="1"
      />
    </g>
  </g>
</template>
