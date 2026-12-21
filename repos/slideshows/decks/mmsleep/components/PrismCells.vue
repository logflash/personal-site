<script setup>
// The parent animates color, opacity and position. Cell geometry stays fixed.
defineProps({ cells: { type: Array, required: true } })
</script>

<template>
  <circle
    v-for="(cell, i) in cells"
    :key="i"
    :cx="cell.x"
    :cy="cell.y"
    r="1.3"
    :fill-opacity="cell.o"
  />
</template>
