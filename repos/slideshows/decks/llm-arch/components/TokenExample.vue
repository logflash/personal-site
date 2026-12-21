<script setup>
import data from '../tokens.json'
import { useBuild } from '../composables/useBuild.js'
const build = useBuild()
const split = build(1, 1200),
  explain = build(2)
const { ids, parts } = data.prompt
const breakAt = parts.findIndex((t) => t.endsWith('\n')) + 1
const rows = [parts.slice(0, breakAt), parts.slice(breakAt)]
</script>
<template>
  <div class="scene sample">
    <div :style="{ transform: 'translateY(' + -84 * split() + 'px)' }">
      <div v-for="row in rows" :key="row[0]">{{ row.join('') }}</div>
    </div>
    <div
      class="pieces"
      :style="{ opacity: split(), transform: 'translateY(' + 75 * split() + 'px)' }"
    >
      <div v-for="(row, r) in rows" :key="row[0]">
        <span :title="String(ids[(r ? breakAt : 0) + i])" v-for="(piece, i) in row" :key="i">{{
          piece.trimEnd()
        }}</span>
      </div>
      <small>({{ ids.length }} tokens)</small>
    </div>
    <div class="note" style="color: #666; font-style: italic" :style="{ opacity: explain() }">
      Note that code-blocks and JSONs consist of more tokens, since their character patterns are
      more rare.
    </div>
  </div>
</template>
<style scoped>
.sample {
  display: grid;
  place-items: center;
  font-size: 23px;
  text-align: center;
  line-height: 1.65;
}
.sample > div:not(.note) {
  grid-area: 1/1;
}
.pieces span {
  white-space: pre;
  background: var(--coral);
  box-shadow: inset -1px 0 white;
}
.pieces span:nth-child(even) {
  background: var(--yellow);
}
.pieces small {
  display: block;
  color: #606060;
  font-size: 19px;
  font-style: italic;
  margin-top: 15px;
}
</style>
