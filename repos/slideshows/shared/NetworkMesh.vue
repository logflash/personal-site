<script setup>
import { computed } from 'vue'
const props = defineProps({
  layers: { type: Array, required: true },
  width: { type: Number, required: true },
  height: { type: Number, required: true },
  labels: Array,
  outputPitch: Number,
  skip: { type: Number, default: 0 },
  back: { type: Number, default: 0 },
})
const pitch = computed(() => props.height / Math.max(...props.layers))
const radius = computed(() => Math.min(14, pitch.value * 0.36))
const columns = computed(() =>
  props.layers.map((n, i) =>
    Array.from({ length: n }, (_, j) => ({
      x: (i * props.width) / (props.layers.length - 1),
      y:
        (j + 0.5 - n * 0.5) *
          (i === props.layers.length - 1 && props.outputPitch ? props.outputPitch : pitch.value) +
        props.height / 2,
    })),
  ),
)
const wires = computed(() =>
  columns.value
    .slice(1)
    .map((col, i) =>
      col
        .flatMap((b) => columns.value[i].map((a) => 'M' + a.x + ' ' + a.y + 'L' + b.x + ' ' + b.y))
        .join(''),
    ),
)
// A quadratic reaches half the control point's offset at the middle column.
// Route each skip through the gap between successive ReLU units.
const bridges = computed(() =>
  columns.value.flatMap((col, i) => {
    const target = columns.value[i + 2]
    if (i % 2 || !target || target.length !== col.length) return []
    return col.map(
      (a, j) =>
        'M' +
        a.x +
        ' ' +
        a.y +
        'Q' +
        columns.value[i + 1][0].x +
        ' ' +
        (a.y - pitch.value) +
        ' ' +
        target[j].x +
        ' ' +
        target[j].y,
    )
  }),
)
</script>
<template>
  <g>
    <g v-for="(path, i) in wires" :key="i">
      <path :d="path" fill="none" stroke="#d5d5d5" stroke-width="1.3" />
      <path
        :d="path"
        fill="none"
        stroke="#ff968d"
        stroke-width="1.5"
        :opacity="back"
        pathLength="1"
        stroke-dasharray="1"
        :stroke-dashoffset="Math.min(1, Math.max(0, wires.length * (1 - back) - i))"
      />
    </g>
    <path
      v-for="(d, i) in bridges"
      :key="'s' + i"
      :d="d"
      fill="none"
      stroke="#f27200"
      stroke-width="2"
      pathLength="1"
      stroke-dasharray="1"
      :stroke-dashoffset="1 - skip"
      :opacity="skip"
    />
    <g v-for="(col, i) in columns" :key="'c' + i">
      <circle
        v-for="(point, j) in col"
        :key="j"
        :cx="point.x"
        :cy="point.y"
        :r="radius"
        fill="white"
        stroke="black"
        stroke-width="2.3"
      />
      <g v-if="i % 2 && i < columns.length - 1">
        <line
          v-for="(point, j) in col"
          :key="j"
          :x1="point.x"
          :x2="point.x"
          :y1="point.y - radius"
          :y2="point.y + radius"
          stroke="#9738c2"
          stroke-width="2.2"
        />
      </g>
      <text v-if="labels?.[i]" :x="col[0].x" :y="height + 20" class="label" style="font-size: 16px"
        ><tspan
          v-for="(line, row) in labels[i].split(' ')"
          :key="row"
          :x="col[0].x"
          :dy="row ? 17 : 0"
          >{{ line }}</tspan
        ></text
      >
    </g>
  </g>
</template>
