<script setup>
import SlideCanvas from '../../../shared/SlideCanvas.vue'
import { useBuild } from '../composables/useBuild.js'
import { tokens } from '../tokens.js'
import DiagramArrow from '../../../shared/DiagramArrow.vue'
const props = defineProps({ embedding: Boolean, transformer: Boolean })
const build = useBuild()
const first = build(1),
  second = build(2, 1100),
  third = build(3, 1450)
const pitch = 54
const stack = () => (props.transformer ? third() : 0)
const x0 = 208
const spacing = 138
const lastY = (tokens.length - 1) * pitch
</script>
<template>
  <SlideCanvas class="scene">
    <TokenColumn :pitch="pitch" />
    <g transform="translate(0 95)">
      <g v-if="embedding">
        <g v-for="(_, i) in tokens" :key="i" :transform="'translate(0 ' + i * pitch + ')'">
          <circle :cx="x0 + 17" r="15" class="state" />
          <text :x="x0 + 17" class="label small">X</text>
        </g>
      </g>
      <g v-else-if="!transformer">
        <StreamDiagram
          :transform="'translate(' + x0 + ' 0)'"
          :stages="[second(), 0, second(), 0]"
          :span="spacing"
          :pitch="pitch"
        />
        <g
          v-for="(_, i) in tokens"
          :key="i"
          :transform="'translate(' + (x0 + 4 * spacing) + ' ' + i * pitch + ')'"
        >
          <g v-for="j in 2" :key="j">
            <DiagramArrow
              :transform="'translate(' + (j * 63 - 45) + ' 0)'"
              :length="27"
              :size="14"
              :style="{ color: j === 1 ? 'var(--teal)' : 'var(--blue)' }"
            />
            <circle :cx="j * 63" r="14" class="state" />
            <text :x="j * 63" class="label small">{{ j === 1 ? 'L' : 'y' }}</text>
          </g>
        </g>
      </g>
      <g v-else>
        <g :transform="'translate(' + x0 + ' 0)'">
          <StreamDiagram
            v-if="stack() < 1"
            :opacity="1 - stack()"
            :span="spacing"
            :pitch="pitch"
            :stages="[1, 0]"
            :heads="1"
            :experts="first()"
            :norm="second()"
          />
          <g v-if="stack() > 0" :opacity="stack()">
            <StreamDiagram
              v-for="i in 3"
              :key="i"
              :transform="'translate(' + (i - 1) * 212 * stack() + ' 0)'"
              :span="106"
              :pitch="pitch"
              :stages="[1, 0]"
              :heads="1"
              :experts="1"
              :norm="1"
              compact
              :show-input="i === 1"
            />
            <g :transform="'translate(636 ' + lastY + ')'" :opacity="stack() ** 4">
              <DiagramArrow
                v-for="j in 2"
                :key="j"
                :transform="'translate(' + (j * 48 - 34) + ' 0)'"
                :length="20"
                :style="{ color: j === 1 ? 'var(--teal)' : 'var(--blue)' }"
              />
              <circle v-for="j in 2" :key="'out' + j" :cx="j * 48" r="11" class="state" />
            </g>
          </g>
        </g>
        <g transform="translate(730 151)" class="caption" :opacity="1 - stack()">
          <g :opacity="1 - first()">
            <text y="-30">This architecture (residual GQA +</text>
            <text>residual MLP) is called a</text>
            <text y="30" class="label">transformer block.</text>
          </g>
          <g :opacity="first() * (1 - second())">
            <text y="-102">Some transformer architectures have</text>
            <text y="-72">multiple MLP networks to choose from,</text>
            <text y="-42">depending on each token.</text>
            <text y="18">If we take a weighted sum of the</text>
            <text y="48">outputs of multiple MLP “experts,” we</text>
            <text y="78">
              call this
              <tspan class="label" fill="#d41876">Mixture-of-Experts</tspan>
              (MoE).
            </text>
          </g>
          <g :opacity="second()">
            <text y="-30">To stabilize training, we also add a layer</text>
            <text>
              called
              <tspan fill="#279421" font-weight="600">RMSNorm</tspan>
              before each of
            </text>
            <text y="30">GQA and MoE.</text>
          </g>
        </g>
      </g>
    </g>
    <g v-if="embedding" class="caption">
      <text x="490" y="482">
        We can turn each token into numbers using an initial
        <tspan class="label">embedding</tspan>
        stage
      </text>
      <text x="490" y="511">(creating a vector per token, like an instance).</text>
    </g>
    <text v-else-if="transformer" x="490" y="501" class="caption" :opacity="stack()">
      Now, we’ve created a model that can predict the next token (an LLM)!
    </text>
    <g v-else>
      <text x="490" y="501" class="caption" :opacity="1 - first()">
        We can try to use each token to predict what comes next in the sequence.
      </text>
      <text x="490" y="501" class="caption" :opacity="first() * (1 - second())">
        <tspan class="label">Problem:</tspan>
        each next-token prediction is ambiguous without the context of other tokens!
      </text>
      <text x="490" y="501" class="caption" :opacity="second()">
        <tspan class="label">Solution:</tspan>
        allow tokens to “communicate” using a new block called
        <tspan class="label" fill="#006c65">self-attention.</tspan>
      </text>
    </g>
  </SlideCanvas>
</template>
