<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import S from '../data/spatial.json'
import LN from '../data/lanes.json'
import FN from '../data/final.json'

const props = defineProps({
  showAt: { type: Number, default: 0 },
  clusterAt: { type: Number, default: 1 },
  lineAt: { type: Number, default: 2 },
  specAt: { type: Number, default: 3 },
  finalAt: { type: Number, default: 4 },
})
const { $clicks } = useSlideContext()
const COLORS = ['#0099d6', '#f2c200'] // the two identities (most minutes first); unclustered = gray
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const c = ref(0),
  ln = ref(0),
  sp = ref(0),
  fn = ref(0),
  rafs = {}
function tween(r, to, ms, instant, key = 'c') {
  cancelAnimationFrame(rafs[key])
  if (instant) {
    r.value = to
    return
  }
  const from = r.value,
    t0 = performance.now()
  const step = (now) => {
    const k = Math.min((now - t0) / ms, 1)
    r.value = from + (to - from) * k
    if (k < 1) rafs[key] = requestAnimationFrame(step)
  }
  rafs[key] = requestAnimationFrame(step)
}
function set(k, instant) {
  tween(c, k >= props.clusterAt ? 1 : 0, 1800, instant, 'c')
  tween(ln, k >= props.lineAt ? 1 : 0, 1600, instant, 'ln')
  tween(sp, k >= props.specAt ? 1 : 0, 900, instant, 'sp')
  tween(fn, k >= props.finalAt ? 1 : 0, 1200, instant, 'fn')
}
watch($clicks, (k) => set(k))
set($clicks.value, true)
onBeforeUnmount(() => Object.values(rafs).forEach(cancelAnimationFrame))

// the night: one lane per identity (P0 top, P1 bottom), its breathing envelope, then its spectrogram below it
const X0 = 60,
  X1 = 940,
  TW = 30,
  SH = 200
const LANE = [{ y: 18 }, { y: 280 }]
const tx = (t) => X0 + ((t - LN.t0) / (LN.t1 - LN.t0)) * (X1 - X0)
const env = LN.lanes.map((L, m) => {
  const mid = LANE[m].y + TW / 2,
    sc = TW / 2 / Math.max(...L.hi.filter((v) => v != null).map(Math.abs), 1e-6),
    dx = (X1 - X0) / L.lo.length
  let d = ''
  L.lo.forEach((lo, i) => {
    if (lo == null) return
    const x = (X0 + (i + 0.5) * dx).toFixed(1)
    d += `M${x} ${(mid - L.hi[i] * sc).toFixed(1)}V${(mid - lo * sc).toFixed(1)}`
  })
  return { d, color: COLORS[m] }
})

const fin = FN.lanes.map((L, m) => {
  const mid = LANE[m].y + TW / 2,
    all = [...L.clean, ...L.gray].filter(Boolean)
  const ext = all.map((v) => Math.max(Math.abs(v[0]), Math.abs(v[1]))).sort((p_, q_) => p_ - q_)
  const sc = TW / 2 / Math.max(ext[Math.floor(ext.length * 0.9)] || 1, 1e-6),
    dx = (X1 - X0) / L.clean.length // robust: spikes clip
  const cl = (v) => Math.max(-TW / 2, Math.min(TW / 2, v * sc))
  const path = (arr) =>
    arr
      .map((v, i) =>
        v
          ? `M${(X0 + (i + 0.5) * dx).toFixed(1)} ${(mid - cl(v[1])).toFixed(1)}V${(mid - cl(v[0])).toFixed(1)}`
          : '',
      )
      .join('')
  return { clean: path(L.clean), gray: path(L.gray), color: COLORS[m] }
})
const specUrl = ref([]),
  finUrl = ref([])
const JET = (v) => {
  const r = Math.min(Math.max(1.5 - Math.abs(4 * v - 3), 0), 1),
    g = Math.min(Math.max(1.5 - Math.abs(4 * v - 2), 0), 1),
    b = Math.min(Math.max(1.5 - Math.abs(4 * v - 1), 0), 1)
  return [r * 255, g * 255, b * 255]
}
onMounted(() => {
  const draw = (L) => {
    const h = L.spec.length,
      w = L.spec[0].length,
      cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const ctx = cv.getContext('2d'),
      im = ctx.createImageData(w, h)
    for (let r = 0; r < h; r++)
      for (let q = 0; q < w; q++) {
        const v = L.spec[r][q],
          o = 4 * (r * w + q)
        if (v < 0) {
          im.data.set([235, 235, 235, 255], o)
          continue
        }
        const [R_, G, B] = JET(v / 255)
        im.data.set([R_, G, B, 255], o)
      }
    ctx.putImageData(im, 0, 0)
    return cv.toDataURL()
  }
  specUrl.value = LN.lanes.map(draw)
  finUrl.value = FN.lanes.map(draw)
})

const N = S.fp.length,
  COLS = 9

const U = 3.2,
  DR = 1.25,
  CA = 0.8,
  SA = 0.55,
  NR = S.r_hi - S.r_lo
const P = (a, e, r) => [(6.5 - a) * U + r * DR * CA, (6.5 - e) * U - r * DR * SA + NR * DR * SA]
const W = 7 * U + NR * DR * CA,
  H = 7 * U + NR * DR * SA
const box = (() => {
  const f = [
    [0, 0],
    [7, 0],
    [7, 7],
    [0, 7],
  ].map(([x, y]) => [x * U, y * U + NR * DR * SA])
  const b = f.map(([x, y]) => [x + NR * DR * CA, y - NR * DR * SA])
  const L = (q) => 'M' + q.map((v) => v.map((z) => z.toFixed(1)).join(' ')).join('L') + 'Z'
  return (
    L(f) +
    L(b) +
    f
      .map(
        (v, i) =>
          `M${v[0].toFixed(1)} ${v[1].toFixed(1)}L${b[i][0].toFixed(1)} ${b[i][1].toFixed(1)}`,
      )
      .join('')
  )
})()
const items = S.fp.map((fp, i) => {
  const g = [60 + (i % COLS) * 96, 70 + Math.floor(i / COLS) * 105] // the gallery
  const m = [490 + S.xy[i][0] * 380, 300 + S.xy[i][1] * 210] // the cluster layout
  const cells = S.prism[i]
    .map(([r, b, v]) => {
      const q = P(Math.floor(b / 7), b % 7, r - S.r_lo)
      return { x: q[0], y: q[1], o: v, r }
    })
    .sort((p_, q_) => q_.r - p_.r)
  return { g, m, cells, col: S.cluster[i] >= 0 ? COLORS[S.cluster[i]] : '#999' }
})
const shown = computed(() => {
  const k = ease(c.value)
  return items.map((it, i) => {
    const d = Math.min(Math.max(k * 1.4 - 0.4 * (i / N), 0), 1),
      e = ease(d)
    const x = it.g[0] + (it.m[0] - it.g[0]) * e,
      y = it.g[1] + (it.m[1] - it.g[1]) * e,
      s = 1.45 - 0.75 * e
    const L = ease(ln.value),
      cl = S.cluster[i]
    if (L > 0) {
      if (cl < 0)
        return {
          ...it,
          tf: `translate(${(x - (W * s) / 2).toFixed(1)} ${(y - (H * s) / 2).toFixed(1)}) scale(${s.toFixed(3)})`,
          border: it.col,
          dot: it.col,
          bw: 1,
          op: 1 - L,
          line: null,
        }
      const a = tx(S.span[i][0]),
        b = tx(S.span[i][1]),
        ly = LANE[cl].y + TW / 2
      const w0 = W * s,
        w1 = Math.max(b - a, 2),
        cx = x + ((a + b) / 2 - x) * L,
        cy = y + (ly - y) * L
      return {
        ...it,
        tf: `translate(${(cx - (W * s) / 2).toFixed(1)} ${(cy - (H * s) / 2).toFixed(1)}) scale(${s.toFixed(3)})`,
        border: it.col,
        dot: it.col,
        bw: 1.4,
        op: 1 - L,
        line: { x: cx - (w0 + (w1 - w0) * L) / 2, w: w0 + (w1 - w0) * L, y: cy, o: L },
      }
    }
    return {
      ...it,
      op: 1,
      line: null,
      tf: `translate(${(x - (W * s) / 2).toFixed(1)} ${(y - (H * s) / 2).toFixed(1)}) scale(${s.toFixed(3)})`,
      border: e > 0.5 ? it.col : '#888',
      dot: e > 0.5 ? it.col : '#222',
      bw: 0.6 + 0.8 * e,
    }
  })
})
</script>

<template>
  <svg viewBox="0 0 980 552" class="w-full h-full" style="font-family: 'IBM Plex Sans', sans-serif">
    <g v-if="ln > 0" :opacity="ease(ln)">
      <path
        v-for="(e, m) in env"
        :key="'e' + m"
        :d="e.d"
        :stroke="e.color"
        stroke-width="1"
        fill="none"
        :opacity="1 - ease(fn)"
      />
      <g v-if="fn > 0" :opacity="ease(fn)">
        <path
          v-for="(e, m) in fin"
          :key="'fg' + m"
          :d="e.gray"
          stroke="#aaa"
          stroke-width="1"
          fill="none"
        />
        <path
          v-for="(e, m) in fin"
          :key="'fc' + m"
          :d="e.clean"
          :stroke="e.color"
          stroke-width="1"
          fill="none"
        />
      </g>
      <g v-for="(t, k) in LN.ticks" :key="'t' + k">
        <line
          :x1="X0 + t[0] * (X1 - X0)"
          :x2="X0 + t[0] * (X1 - X0)"
          y1="18"
          y2="526"
          stroke="#ddd"
          stroke-width="0.6"
        />
        <text
          v-if="k % 2 === 0"
          :x="X0 + t[0] * (X1 - X0)"
          y="546"
          text-anchor="middle"
          style="font-size: 11px"
          fill="#555"
        >
          {{ t[1] }}
        </text>
      </g>
    </g>
    <g v-if="sp > 0 && specUrl.length" :opacity="ease(sp)">
      <image
        v-for="(u, m) in specUrl"
        :key="'s' + m"
        :href="u"
        :x="X0"
        :y="LANE[m].y + TW + 14"
        :width="X1 - X0"
        :height="SH"
        preserveAspectRatio="none"
        style="image-rendering: pixelated"
        :opacity="1 - ease(fn)"
      />
      <image
        v-for="(u, m) in finUrl"
        :key="'f' + m"
        :href="u"
        :x="X0"
        :y="LANE[m].y + TW + 14"
        :width="X1 - X0"
        :height="SH"
        preserveAspectRatio="none"
        style="image-rendering: pixelated"
        :opacity="ease(fn)"
      />
      <g v-for="m in [0, 1]" :key="'sl' + m" style="font-size: 10px" fill="#555">
        <g v-for="v in [0, 10, 20, 30, 40]" :key="v">
          <line
            :x1="X0 - 4"
            :x2="X0"
            :y1="LANE[m].y + TW + 14 + SH * (1 - v / 40)"
            :y2="LANE[m].y + TW + 14 + SH * (1 - v / 40)"
            stroke="#555"
            stroke-width="1"
          />
          <text
            :x="X0 - 7"
            :y="LANE[m].y + TW + 14 + SH * (1 - v / 40)"
            text-anchor="end"
            dominant-baseline="middle"
            fill="#555"
          >
            {{ v }}
          </text>
        </g>
        <text
          :x="X0 - 30"
          :y="LANE[m].y + TW + 14 + SH / 2"
          text-anchor="middle"
          dominant-baseline="middle"
          :transform="`rotate(-90 ${X0 - 30} ${LANE[m].y + TW + 14 + SH / 2})`"
          fill="#555"
        >
          bpm
        </text>
      </g>
    </g>
    <rect
      v-for="(it, i) in shown"
      v-show="it.line"
      :key="'ln' + i"
      :x="it.line ? it.line.x : 0"
      :y="it.line ? it.line.y - 3 : 0"
      :width="it.line ? it.line.w : 0"
      height="6"
      :fill="it.col"
      :opacity="it.line ? it.line.o * (1 - 0.6 * ease(sp)) * (1 - ease(fn)) : 0"
    />
    <g v-for="(it, i) in shown" :key="i" :transform="it.tf" :opacity="it.op">
      <path
        :d="box"
        fill="none"
        :stroke="it.border"
        :stroke-width="it.bw"
        vector-effect="non-scaling-stroke"
        stroke-linejoin="round"
      />
      <circle
        v-for="(q, k) in it.cells"
        :key="k"
        :cx="q.x"
        :cy="q.y"
        r="1.3"
        :fill="it.dot"
        :fill-opacity="q.o"
      />
    </g>
  </svg>
</template>
