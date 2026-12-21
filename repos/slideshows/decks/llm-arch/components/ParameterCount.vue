<script setup>
import SlideCanvas from '../../../shared/SlideCanvas.vue'
import { useBuild } from '../composables/useBuild.js'
const build = useBuild()
const counts = build(1),
  block = build(2),
  total = build(3),
  sparse = build(4),
  active = build(5, 1200)
// https://huggingface.co/Qwen/Qwen3-30B-A3B/blob/main/config.json
const groups = [
  {
    name: 'Attention',
    rows: [
      ['RMSNorm', '2K'],
      ['All attention heads', '19M'],
    ],
  },
  {
    name: 'Mixture of Experts',
    rows: [
      ['RMSNorm', '2K'],
      ['Router weights', '262K'],
      ['All MLP weights', '604M'],
    ],
  },
]
</script>
<template>
  <SlideCanvas class="scene">
    <StreamDiagram
      transform="translate(81 141)"
      :span="107"
      :pitch="45"
      :stages="[1, 0]"
      :heads="1"
      :experts="1"
      :norm="1"
      compact
      :show-input="false"
    />
    <g transform="translate(356 66)" class="caption">
      <text class="left" :opacity="1 - counts()">
        Each layer of a transformer LLM has stored parameters from:
      </text>
      <text class="left" :opacity="counts()">Numbers from Qwen 3:</text>
      <g
        v-for="(group, i) in groups"
        :key="group.name"
        :transform="'translate(0 ' + (52 + i * 117) + ')'"
      >
        <text class="left label">{{ group.name }}:</text>
        <g
          v-for="([name, size], j) in group.rows"
          :key="name"
          :transform="'translate(24 ' + (j + 1) * 30 + ')'"
          :style="{
            color: !counts()
              ? 'black'
              : j === group.rows.length - 1
                ? i === 0 || active() > 0.5
                  ? '#d76000'
                  : '#d73930'
                : '#737373',
          }"
        >
          <text class="left">
            {{ name }}
          </text>
          <text x="365" style="text-anchor: end" :opacity="counts()">
            ({{ i === 1 && j === 2 && active() > 0.5 ? '37M active' : size }})
          </text>
        </g>
      </g>
      <g :opacity="block()">
        <line
          y1="295"
          y2="295"
          :x2="390 * block()"
          stroke="#777"
          stroke-dasharray="15 5"
          stroke-width="1.5"
        />
        <text class="left label" y="328" fill="#d76000" style="color: #d76000">
          {{
            active() > 0.5
              ? '57M active parameters per block'
              : '623M parameters per transformer block'
          }}
        </text>
      </g>
      <g :opacity="total()">
        <text class="left" y="361">× 48 transformer blocks</text>
        <text class="left label" y="394">
          {{ active() > 0.5 ? '= 3B active parameters' : '= 30B stored parameters' }}
        </text>
        <text
          class="left"
          y="432"
          style="font-style: italic; color: #666"
          :opacity="sparse() * (1 - active())"
        >
          (however, not all are active!)
        </text>
      </g>
    </g>
  </SlideCanvas>
</template>
