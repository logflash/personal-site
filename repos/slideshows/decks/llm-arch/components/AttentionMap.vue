<script setup>
import SlideCanvas from '../../../shared/SlideCanvas.vue'
import { useBuild } from '../composables/useBuild.js'
import { tokens, weights } from '../tokens.js'
import IndexedLabel from '../../../shared/IndexedLabel.vue'
import DiagramArrow from '../../../shared/DiagramArrow.vue'
const build = useBuild()
const values = build(1, 1200),
  heads = build(2, 1100)
const sizes = tokens.map((t) => Math.max(27, t.length * 8 + 15))
const offsets = sizes.map((_, i) => sizes.slice(0, i).reduce((s, n) => s + n, 0))
const width = sizes.reduce((s, n) => s + n, 0)
const row = 343 / tokens.length
</script>
<template>
  <SlideCanvas class="scene">
    <TokenColumn :pitch="54" />
    <g transform="translate(0 95)">
      <StreamDiagram
        transform="translate(208 0)"
        :span="138"
        :pitch="54"
        :stages="[1]"
        :heads="heads()"
      />
    </g>
    <g transform="translate(485 103)" :opacity="1 - heads()">
      <text :x="width / 2" y="-61" class="label">Cause (Key)</text>
      <text
        :transform="'translate(-83 ' + (row * tokens.length) / 2 + ') rotate(-90)'"
        class="label"
      >
        Query (Effect)
      </text>
      <g v-for="(token, i) in tokens" :key="i" class="small label">
        <rect
          :x="offsets[i]"
          y="-32"
          :width="sizes[i] - 3"
          height="25"
          rx="6"
          :fill="i % 2 ? 'var(--yellow)' : 'var(--coral)'"
        />
        <text :x="offsets[i] + sizes[i] / 2 - 1" y="-20">{{ token }}</text>
        <rect
          x="-65"
          :y="i * row"
          width="61"
          :height="row - 3"
          rx="6"
          :fill="i % 2 ? 'var(--yellow)' : 'var(--coral)'"
        />
        <text x="-35" :y="(i + 0.5) * row - 1" style="font-size: 12px">{{ token }}</text>
      </g>
      <g v-for="(scores, i) in weights" :key="i" :transform="'translate(0 ' + i * row + ')'">
        <g v-for="(_, k) in tokens" :key="k" :transform="'translate(' + offsets[k] + ' 0)'">
          <rect
            :width="sizes[k] - 3"
            :height="row - 3"
            rx="6"
            :fill="k > i ? 'black' : '#88fa4e'"
          />
          <rect
            v-if="k <= i"
            :width="sizes[k] - 3"
            :height="row - 3"
            rx="6"
            fill="black"
            :opacity="1 - Math.sqrt(scores[k])"
          />
          <IndexedLabel
            symbol="V"
            :index="k + 1"
            v-if="k <= i"
            class="small label"
            :opacity="values()"
            :x="sizes[k] / 2 - 1"
            :y="row / 2"
            :style="{ color: scores[k] > 0.34 ? 'black' : 'white' }"
          />
        </g>
        <g
          :transform="'translate(' + (width + 4) + ' ' + row / 2 + ')'"
          :opacity="values()"
          style="color: var(--teal)"
        >
          <DiagramArrow :length="27" />
          <text x="13" y="15" class="small label">sum</text>
        </g>
      </g>
    </g>
    <g :opacity="1 - heads()">
      <g :opacity="1 - values()">
        <text x="490" y="482" class="caption">
          Each attention map consists of
          <tspan class="label">keys</tspan>
          and
          <tspan class="label">queries</tspan>
          (computed based on the current token
        </text>
        <text x="490" y="511" class="caption">
          representations), which determine how tokens influence each other.
        </text>
      </g>
      <g :opacity="values()">
        <text x="490" y="482" class="caption">
          We can use an attention map to add weighted sums of
          <tspan class="label">value vectors</tspan>
        </text>
        <text x="490" y="511" class="caption">to the residual stream.</text>
      </g>
    </g>
    <g :opacity="heads()" transform="translate(667 235)" class="caption">
      <text y="-53">To improve language quality, most LLMs</text>
      <text y="-23">
        use
        <tspan class="label">multi-head attention.</tspan>
      </text>
      <text y="37">
        <tspan class="label">Group Query Attention (GQA)</tspan>
        helps us use
      </text>
      <text y="67">multiple attention maps without making</text>
      <text y="97">memory requirements explode.</text>
    </g>
  </SlideCanvas>
</template>
