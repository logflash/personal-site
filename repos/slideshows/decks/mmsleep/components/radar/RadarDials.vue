<script setup>
defineProps({
  dials: { type: Object, required: true },
  INK: { type: String, required: true },
})
</script>

<template>
  <g :opacity="dials.e">
    <g v-for="(d, k) in dials.out" :key="'dl' + k">
      <circle
        :cx="d.cx"
        :cy="d.cy"
        r="11"
        :fill="d.bg"
        :fill-opacity="d.bgOp"
        :stroke="INK"
        stroke-width="0.8"
      />
      <line
        :x1="d.cx"
        :y1="d.cy"
        :x2="d.x"
        :y2="d.y"
        :stroke="d.arm"
        :stroke-opacity="d.op"
        stroke-width="1.8"
        stroke-linecap="round"
      />
      <circle
        :cx="d.x"
        :cy="d.y"
        r="2.6"
        :fill="d.fill"
        :fill-opacity="d.op"
        :stroke="d.arm"
        :stroke-opacity="d.op"
        stroke-width="0.6"
      />
    </g>
  </g>
</template>
