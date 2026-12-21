<script setup>
defineProps({ minutes: { type: Array, required: true } })
</script>

<template>
  <ol class="waits" aria-label="Wait times in minutes">
    <li v-for="(value, i) in minutes" :key="i">
      <span>Person {{ i + 1 }}</span>
      <div><div class="bar" :style="{ width: (100 * value) / 30 + '%' }" /></div>
      <span>{{ value }} min</span>
    </li>
  </ol>
</template>

<style scoped>
.waits {
  margin: 2rem 0;
  font-variant-numeric: tabular-nums;
}
.waits li {
  display: grid;
  grid-template-columns: 5rem 1fr 4rem;
  gap: 1rem;
  align-items: center;
  margin: 0;
  line-height: 2.6rem;
}
.waits li > div {
  border-left: 1px solid #aaa;
}
.bar {
  height: 1.1rem;
  background: #4aa3e0;
  transition: width 600ms ease-in-out;
}
li:last-child .bar {
  background: #8f62cf;
}
@media (prefers-reduced-motion: reduce) {
  .bar {
    transition: none;
  }
}
</style>
