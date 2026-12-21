<script setup>
import { tokens } from '../tokens.js'
defineProps({ pitch: Number })
</script>
<template>
  <g class="token-column" transform="translate(40 95)">
    <foreignObject
      v-for="(token, i) in tokens"
      :key="i"
      :y="i * pitch - 15.5"
      width="130"
      height="31"
    >
      <div class="token-row">
        <span class="label" :style="{ background: i % 2 ? 'var(--yellow)' : 'var(--coral)' }">{{
          token
        }}</span>
      </div>
    </foreignObject>
  </g>
</template>
<style scoped>
.token-row {
  display: flex;
  justify-content: center;
  font-size: 17px;
  line-height: 31px;
}
.token-row span {
  border-radius: 9px;
  padding: 0 8px;
}
</style>
