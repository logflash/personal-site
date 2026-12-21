<script setup>
defineProps({ symbol: String, index: [String, Number] })
</script>
<template>
  <text class="label"
    >{{ symbol }}<tspan v-if="index" font-size="70%" dy="0.42em">{{ index }}</tspan></text
  >
</template>
