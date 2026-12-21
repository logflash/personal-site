<script setup>
import dog from '../assets/dog.png'
import second from '../assets/batch-2.png'
import third from '../assets/batch-3.png'
defineProps({ batch: { type: Number, default: 0 } })
</script>
<template>
  <g>
    <image
      v-for="i in [2, 1, 0]"
      :key="i"
      :href="[dog, second, third][i]"
      :opacity="i ? batch : 1"
      :x="batch * (i * 28 - 8)"
      :y="-66 + batch * (75 - i * 48)"
      :width="132 - batch * 58"
      :height="132 - batch * 58"
    />
  </g>
</template>
