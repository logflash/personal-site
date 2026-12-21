<script setup>
import SlideCanvas from '../../../shared/SlideCanvas.vue'
import NetworkMesh from '../../../shared/NetworkMesh.vue'
import FlowChain from '../../../shared/FlowChain.vue'
import DiagramArrow from '../../../shared/DiagramArrow.vue'
import { useBuild } from '../composables/useBuild.js'
const build = useBuild()
const slow = build(1, 1250),
  skip = build(2, 1200),
  sum = build(3),
  group = build(4, 1200),
  end = build(5)
const notes = [
  'In a very deep neural network, earlier layers barely get updated.',
  'By adding skip connections, we can make sure earlier layers get updated faster.',
  'Intuitively, we treat each mini-neural network as “adding” to a running sum.',
]
const tracks = [slow, skip, sum, group]
</script>
<template>
  <SlideCanvas class="scene">
    <PhotoStack transform="translate(50 151)" :batch="1" />
    <DiagramArrow transform="translate(198 151)" :length="43" :size="23" style="color: #929292" />
    <NetworkMesh
      transform="translate(268 43)"
      :width="601"
      :height="216"
      :layers="[6, 6, 6, 6, 6, 6, 6, 3]"
      :labels="['Input Layer', '', '', '', '', '', '', 'Output Layer']"
      :skip="skip()"
    />
    <g :opacity="1 - group()">
      <FlowChain
        :width="846"
        :radius="21"
        :skip="skip()"
        :stride="3"
        :labels="[]"
        transform="translate(67 370)"
        :nodes="[
          'X',
          'Z1',
          'A1',
          skip() > 0.5 ? 'X1' : 'B1',
          'Z2',
          'A2',
          skip() > 0.5 ? 'X2' : 'B2',
          'Z3',
          'A3',
          skip() > 0.5 ? 'X3' : 'B3',
          'L',
          'y',
        ]"
        :ops="[
          'matrix',
          'ReLU',
          'matrix',
          'matrix',
          'ReLU',
          'matrix',
          'matrix',
          'ReLU',
          'matrix',
          'matrix',
          'softmax',
        ]"
      />
    </g>
    <g :opacity="group()">
      <FlowChain
        transform="translate(67 370)"
        :width="846"
        :radius="21"
        :spans="[3, 3, 3, 1, 1]"
        :nodes="['X', 'X1', 'X2', 'X3', 'L', 'y']"
        :ops="['MLP', 'MLP', 'MLP', 'matrix', 'softmax']"
        :labels="['MLP', 'MLP', 'MLP']"
        :skip="1"
      />
    </g>
    <DiagramArrow
      :opacity="slow() * (1 - sum())"
      transform="translate(911 426) rotate(180)"
      :length="slow() * (415 + 423 * skip())"
      :size="7 + skip() * 17"
      style="color: #ff968d"
    />
    <text
      v-for="(note, i) in notes"
      :key="note"
      x="490"
      y="490"
      class="caption"
      :opacity="Math.max(0, tracks[i]() - (tracks[i + 1]?.() ?? 0))"
    >
      {{ note }}
    </text>
    <text x="490" y="475" class="caption" :opacity="group() * (1 - end())">
      We can call these mini-networks
      <tspan fill="#d41876" class="label">multi-layer perceptrons</tspan>
      (MLPs).
    </text>
    <text x="490" y="490" class="caption" :opacity="end()">
      A
      <tspan class="label">residual network</tspan>
      gradually changes the input layer by adding small adjustments to it.
    </text>
    <text x="490" y="508" class="caption" :opacity="group() * (1 - end())">
      Like before, we can apply MLPs to many input examples in parallel.
    </text>
  </SlideCanvas>
</template>
