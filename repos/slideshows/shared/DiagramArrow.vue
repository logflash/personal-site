<script setup>
defineProps({ length: { type: Number, required: true }, size: { type: Number, default: 12 } })
</script>
<template>
  <g fill="currentColor">
    <rect :y="-size * 0.17" :width="Math.max(0, length - size * 0.72)" :height="size * 0.34" />
    <path :d="'M' + length + ' 0l' + -size * 0.8 + ' ' + -size * 0.5 + 'v' + size + 'Z'" />
  </g>
</template>
