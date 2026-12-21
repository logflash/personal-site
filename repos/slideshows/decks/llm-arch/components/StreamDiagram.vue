<script setup>
import IndexedLabel from '../../../shared/IndexedLabel.vue'
import DiagramArrow from '../../../shared/DiagramArrow.vue'
import { tokens } from '../tokens.js'
import { computed } from 'vue'
const props = defineProps({
  stages: Array,
  span: Number,
  pitch: Number,
  heads: { type: Number, default: 0 },
  experts: { type: Number, default: 0 },
  norm: { type: Number, default: 0 },
  compact: Boolean,
  showInput: { type: Boolean, default: true },
})
const size = computed(() => (props.compact ? 10 : 14))
const panelWidth = computed(() => (props.compact ? 46 : 65))
const panelHeight = computed(() => tokens.length * props.pitch + 14)
const branchLength = computed(() => props.span * 0.58 - 2 * size.value - 13)
// The lower paths bow below the router so the residual has room above it.
const branches = [
  ['M0 0L32 -5', 40, -6, -10],
  ['M0 7Q20 14 34 5', 40, 1, -34],
  ['M1 12Q20 25 38 17', 44, 12, -40],
]
const shades = ['#73fdea', '#64a79c', '#45746c']
</script>
<template>
  <g>
    <g v-for="(attention, b) in stages" :key="b" :transform="'translate(' + b * span + ' 0)'">
      <g
        :opacity="attention"
        :transform="'translate(' + (span * 0.5 - panelWidth * 0.5) + ' ' + (-pitch / 2 - 7) + ')'"
      >
        <rect
          v-for="j in [2, 1, 0]"
          :key="j"
          :x="j * 8 * heads"
          :y="-j * 8 * heads"
          :width="panelWidth"
          :height="panelHeight"
          rx="11"
          :fill="shades[j]"
          :opacity="j ? heads : 0.94"
        />
        <text v-if="!compact" :x="panelWidth / 2" :y="panelHeight / 2" class="small label">
          <tspan v-if="heads > 0.5">GQA</tspan>
          <template v-else
            ><tspan :x="panelWidth / 2" dy="-8">Self-</tspan
            ><tspan :x="panelWidth / 2" dy="17">Attn</tspan></template
          >
        </text>
      </g>
      <g v-for="(_, r) in tokens" :key="r" :transform="'translate(0 ' + pitch * r + ')'">
        <g :transform="'translate(0 ' + (-size - 2 - 3 * experts) + ')'" fill="var(--orange)">
          <path
            :d="'M10 0Q' + span * 0.5 + ' ' + -pitch * 0.35 + ' ' + (span - 20) + ' -2'"
            fill="none"
            stroke="currentColor"
            style="color: var(--orange)"
            :stroke-width="compact ? 3 : 4"
          />
          <path :d="'M' + (span - 11) + ' 0l-14 2 4-11Z'" />
        </g>
        <g :opacity="1 - attention">
          <g :opacity="1 - experts">
            <DiagramArrow
              :transform="'translate(' + (size + 4) + ' 0)'"
              :length="span - 2 * size - 8"
              :size="13"
              style="color: var(--pink)"
            />
            <text :x="span / 2" y="15" class="label small" style="color: var(--pink)">MLP</text>
          </g>
          <g v-if="experts" :opacity="experts" :transform="'translate(' + (size + 5) + ' 0)'">
            <DiagramArrow
              :length="span * 0.42"
              :size="compact ? 9 : 13"
              style="color: var(--pink)"
            />
            <text
              v-if="!compact"
              :x="span * 0.21"
              y="15"
              style="font-size: 11px; color: var(--pink)"
              class="label"
              >MLP Router</text
            >
            <g
              :transform="
                'translate(' +
                (span * 0.42 + 4) +
                ' 0) scale(' +
                branchLength / 40 +
                ' ' +
                pitch / 54 +
                ')'
              "
              fill="var(--pink)"
            >
              <g v-for="([path, x, y, angle], i) in branches" :key="i">
                <path :d="path" fill="none" stroke="var(--pink)" stroke-width="2.5" />
                <path
                  :transform="'translate(' + x + ' ' + y + ') rotate(' + angle + ')'"
                  d="M0 0l-10 -4v8Z"
                />
              </g>
            </g>
          </g>
        </g>
        <circle v-if="norm" :cx="size + 8" r="4.6" fill="#5dd735" :opacity="norm" />
        <g v-if="b === 0 && showInput">
          <circle :r="size" class="state" />
          <text v-if="!compact" class="small label">X</text>
        </g>
        <circle :cx="span" :r="size" class="state" />
        <IndexedLabel v-if="!compact" :x="span" class="small" symbol="X" :index="b + 1" />
      </g>
    </g>
  </g>
</template>
