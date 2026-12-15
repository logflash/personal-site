<script setup>
import NightSpec from './NightSpec.vue'
import BN from '../data/bandnight.json'
</script>

<template>
  <NightSpec
    :data="BN"
    :slide-at="1"
    :pillar-at="99"
    :zoom-at="99"
    :report-at="2"
    :hyp-at="99"
    unit="Hz"
    :ticks="[0, 4, 8, 12, 16]"
  />
</template>
