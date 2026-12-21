<script setup>
import dog from '../assets/dog.png'
defineProps({ revealed: Boolean })
const side = 14
</script>
<template>
  <div class="scene patches" :class="{ revealed }" :style="{ '--last': 2 * (side - 1) }">
    <div class="photo" :style="{ gridTemplateColumns: 'repeat(' + side + ',1fr)' }">
      <img :src="dog" alt="A dog in a field" />
      <div
        v-for="i in side * side"
        :key="i"
        :style="{
          '--patch': (i - 1 + Math.floor((i - 1) / side)) % 2 ? '#ffa69988' : '#fff05688',
          '--order': ((i - 1) % side) + Math.floor((i - 1) / side),
        }"
      />
    </div>
    <div style="text-align: center; font-style: italic; color: #666">
      For images, we use “patches”<br />as individual tokens
      <div class="count">({{ side * side }} tokens)</div>
    </div>
  </div>
</template>
<style scoped>
.patches {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 72px;
  font-size: 23px;
  line-height: 1.45;
}
.photo {
  display: grid;
  position: relative;
  width: 364px;
  height: 364px;
}
img {
  position: absolute;
  width: 100%;
  height: 100%;
}
.photo div {
  position: relative;
  box-shadow: inset 0 0 0 0.6px white;
  border-radius: 4px;
  background: var(--patch);
}
.count {
  margin-top: 1.45em;
}
.patches:not(.revealed) :is(.photo div, .count) {
  opacity: 0;
}
@media (prefers-reduced-motion: no-preference) {
  .patches {
    --step: 20ms;
    --duration: 300ms;
  }
  .photo div,
  .count {
    transition: opacity var(--duration) ease-out;
  }
  .revealed .photo div {
    transition-delay: calc(var(--step) * var(--order));
  }
  .revealed .count {
    transition-delay: calc(var(--step) * var(--last) + var(--duration));
  }
}
</style>
