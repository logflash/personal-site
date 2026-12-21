<script setup>
import IndexedLabel from './IndexedLabel.vue'
import DiagramArrow from './DiagramArrow.vue'
import { computed, useId } from 'vue'
const arrowId = useId()
const props = defineProps({
  labels: Array,
  nodes: Array,
  ops: Array,
  spans: Array,
  width: Number,
  skip: { type: Number, default: 0 },
  stride: { type: Number, default: 1 },
  radius: { type: Number, default: 22 },
})
const positions = computed(() => {
  let total = 0
  const offsets = props.nodes.map((_, i) => {
    if (i) total += props.spans?.[i - 1] ?? 1
    return total
  })
  return offsets.map((offset, i) => {
    const scale = props.width / total
    return {
      x: offset * scale,
      gap: (offset - (offsets[i - 1] ?? 0)) * scale,
      jump: (offset - (offsets[i - props.stride] ?? 0)) * scale,
    }
  })
})
const color = (op) => ({ ReLU: '#9738c2', softmax: '#0076ba', MLP: '#d41876' })[op] ?? '#00ab8e'

// Draw the leading segment of the quadratic so the marker follows its tangent.
function skipPath(jump, t) {
  const cx = (jump * t) / 2
  const cy = -43 * t
  const x = 2 * (1 - t) * cx + t * t * (jump - 6)
  const y = 2 * (1 - t) * cy - t * t * 2
  return `M${-jump} 0 q${cx} ${cy} ${x} ${y}`
}
</script>
<template>
  <g>
    <defs>
      <marker
        :id="arrowId"
        markerUnits="userSpaceOnUse"
        markerWidth="14"
        markerHeight="12"
        refX="8"
        refY="6"
        orient="auto"
      >
        <path
          d="M-8 -6L6 0L-8 6Z"
          fill="#f27200"
          :transform="'translate(8 6) scale(' + Math.min(1, skip * 16) + ')'"
        />
      </marker>
    </defs>
    <g v-for="({ x, gap, jump }, i) in positions" :key="i" :transform="'translate(' + x + ' 0)'">
      <g v-if="i" :style="{ color: color(ops[i - 1]) }">
        <DiagramArrow
          :transform="'translate(' + (radius + 3 - gap) + ' 0)'"
          :length="gap - radius * 2 - 6"
          :size="Math.min(17, gap * 0.21)"
        />
        <text
          v-if="(labels ?? ops)[i - 1]"
          :x="-gap / 2"
          :y="ops[i - 1] === 'MLP' ? 21 : -22"
          class="label"
          :class="{ small: ops[i - 1] !== 'MLP' }"
          >{{ (labels ?? ops)[i - 1] }}</text
        >
      </g>
      <g
        v-if="skip && i && i % stride === 0 && i <= stride * 3"
        :transform="'translate(0 ' + (-radius - 4) + ')'"
      >
        <path
          :d="skipPath(jump, skip)"
          stroke="#f27200"
          stroke-width="4"
          fill="none"
          :marker-end="'url(#' + arrowId + ')'"
        />
      </g>
      <circle :r="radius" stroke="black" stroke-width="2.5" fill="white" />
      <IndexedLabel :symbol="nodes[i][0]" :index="nodes[i].slice(1)" />
    </g>
  </g>
</template>
