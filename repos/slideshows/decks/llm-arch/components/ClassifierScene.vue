<script setup>
import SlideCanvas from '../../../shared/SlideCanvas.vue'
import NetworkMesh from '../../../shared/NetworkMesh.vue'
import FlowChain from '../../../shared/FlowChain.vue'
import DiagramArrow from '../../../shared/DiagramArrow.vue'
import { useBuild } from '../composables/useBuild.js'
const props = defineProps({ question: Boolean, network: Boolean })
const build = useBuild()
const first = build(1),
  second = build(2),
  third = build(3, 1250)
const options = props.question
  ? [
      ['4', 60],
      ['four', 28],
      ['It', 5],
      ['The', 2],
    ]
  : [
      ['Dog', 89],
      ['Cat', 4],
      ['Neither', 7],
    ]
const rowY = (i) => (i + 0.5 - options.length * 0.5) * 64
const center = props.question ? 258 : 158
const curve = Array.from({ length: 161 }, (_, i) =>
  [i * 1.13, 126 - 119 / (1 + i * 0.068) - Math.sin(i * 1.54) * 1.2].join(','),
).join(' ')
</script>
<template>
  <SlideCanvas class="scene">
    <g :transform="'translate(0 ' + center + ')'">
      <text v-if="question" x="149" class="caption label">What is 2 + 2?</text>
      <PhotoStack
        v-else
        :transform="'translate(' + (network ? 48 : 106) + ' 0)'"
        :batch="network ? second() : 0"
      />
      <DiagramArrow
        :transform="'translate(' + (network ? 201 : 252) + ' 0)'"
        :length="46"
        :size="25"
        style="color: #929292"
      />
      <NetworkMesh
        v-if="network"
        transform="translate(275 -108)"
        :width="283"
        :height="216"
        :output-pitch="64"
        :layers="[4, 6, 6, 3]"
        :labels="['Input Layer', 'Hidden Layer', 'Hidden Layer', 'Logit Layer']"
        :back="third()"
      />
      <g v-else transform="translate(311 0)">
        <rect
          width="260"
          :height="question ? 218 : 160"
          :y="question ? -109 : -80"
          rx="27"
          fill="black"
        />
        <text x="130" class="caption label" style="color: white">Classifier Model</text>
      </g>
      <g :opacity="question ? first() : 1" transform="translate(587 0)">
        <g
          v-for="([label, score], i) in options"
          :key="label"
          :transform="'translate(0 ' + rowY(i) + ')'"
        >
          <DiagramArrow
            :length="43"
            :size="23"
            :style="{ color: network ? '#0076ba' : '#929292' }"
          />
          <rect
            x="54"
            y="-23"
            width="65"
            height="46"
            fill="none"
            stroke="black"
            stroke-width="2.5"
          />
          <text x="86" class="label">{{ score }}%</text>
          <text x="133" class="left label">{{ label }}</text>
          <g v-if="!question" :opacity="network ? 1 : first()" class="green label">
            <rect
              x="238"
              y="-23"
              width="82"
              height="46"
              stroke="currentColor"
              fill="none"
              stroke-width="2.5"
            />
            <text x="279">{{ i === 0 ? 100 : 0 }}%</text>
          </g>
        </g>
        <text v-if="question" x="86" y="141">⋮</text>
        <g v-else class="label" style="font-size: 16px">
          <text x="86" y="128">{{ network ? 'Output Layer' : 'Prediction Vector' }}</text>
          <text x="279" y="128" class="green" :opacity="network ? 1 : first()">Label Vector</text>
        </g>
      </g>
    </g>
    <g v-if="!network && !question">
      <g :transform="'translate(' + (490 - 123 * third()) + ' 392)'" :opacity="second()">
        <text class="caption">
          We train deep learning models by minimizing
          <tspan fill="#d64036" font-weight="600">loss</tspan>
          (disagreement)
        </text>
        <text y="31" class="caption">between the prediction and label in a training set</text>
      </g>
      <g transform="translate(731 352)" :opacity="third()">
        <path d="M0 0V128H190" class="wire" />
        <text y="-13" x="10" class="small label">Loss</text>
        <text x="165" y="148" class="small label">Time</text>
        <polyline
          :points="curve"
          fill="none"
          stroke="#ef6156"
          stroke-width="2"
          pathLength="1"
          stroke-dasharray="1"
          :stroke-dashoffset="1 - third()"
        />
      </g>
    </g>
    <g v-else-if="network">
      <g :opacity="first()">
        <FlowChain
          transform="translate(113 375)"
          :width="754"
          :radius="28"
          :nodes="
            second() > 0.5
              ? ['X', 'Z1', 'A1', 'Z2', 'A2', 'Z3', 'y']
              : ['x', 'z1', 'a1', 'z2', 'a2', 'z3', 'y']
          "
          :ops="['matrix', 'ReLU', 'matrix', 'ReLU', 'matrix', 'softmax']"
        />
      </g>
      <g :opacity="second() * (1 - third())">
        <text x="490" y="466" class="caption">
          We can send many input examples at once
          <tspan font-weight="600">(batching),</tspan>
          as long as the GPU can handle it.
        </text>
        <text x="490" y="497" class="caption">
          The only difference is that matrix multiplication becomes tensor multiplication.
        </text>
      </g>
      <DiagramArrow
        transform="translate(857 435) rotate(180)"
        :length="734 * third()"
        :size="18"
        :opacity="third()"
        style="color: #ff968d"
      />
      <text x="490" y="491" :opacity="third()" class="caption">
        For each training batch, the model updates its weights to decrease loss.
      </text>
    </g>
  </SlideCanvas>
</template>
