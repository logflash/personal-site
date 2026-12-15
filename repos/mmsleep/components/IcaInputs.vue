<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { useSlideContext } from '@slidev/client'
import RadarIntro from './RadarIntro.vue'
import ICA from '../data/ica.json'

const props = defineProps({
  fanAt: { type: Number, default: 1 },
  boxAt: { type: Number, default: 2 },
  feedAt: { type: Number, default: 3 },
  excAt: { type: Number, default: 4 },
  mapAt: { type: Number, default: 5 },
  ownAt: { type: Number, default: 6 },
  olsAt: { type: Number, default: 7 },
  ms: { type: Number, default: 1400 },
})

const BXY = [360, 95, 150, 110],
  OX = 545,
  OW = 322,
  OY0 = 18,
  OH = 300
const { $clicks } = useSlideContext()
const BOX = [140, 90, 380, 400],
  VIEW = [8, 8, 285, 300] // the 3D view's crop and where it sits on the slide
const W = 980,
  TOP = 318,
  H = 552 - TOP - 8,
  CW = W / 7,
  RH = H / 7,
  TW = CW - 16
const vox = ref([])
const toSlide = ([x, y]) => [
  VIEW[0] + ((x - BOX[0]) * VIEW[2]) / BOX[2],
  VIEW[1] + ((y - BOX[1]) * VIEW[3]) / BOX[3],
]

// each trace in its own frame: x 0..TW, y centered on 0 (standardized, RH * 0.16 per sd)
const traces = ICA.clean.map((v, j) => {
  const d = ICA.disp[j],
    m = d.reduce((s, x) => s + x, 0) / d.length
  const sd = Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / d.length) || 1,
    sx = TW / (d.length - 1)
  const a = Math.floor(v / 7),
    e = v % 7 // beams are az-major
  return {
    v,
    slot: [(6 - a) * CW + 8, TOP + (6 - e) * RH + RH / 2],
    d:
      'M' +
      d
        .map((x, i) => `${(i * sx).toFixed(1)} ${((-RH * 0.16 * (x - m)) / sd).toFixed(1)}`)
        .join('L'),
  }
})

const p = ref(0),
  b = ref(0),
  f = ref(0),
  mp = ref(0),
  ex = ref(0),
  ow = ref(0),
  ol = ref(0)
let raf = 0
const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2)
const rafs = {}
function tween(r, key, to, ms, instant) {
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
function set(c, instant) {
  tween(p, 'p', c >= props.fanAt ? 1 : 0, props.ms, instant)
  tween(b, 'b', c >= props.boxAt ? 1 : 0, 600, instant)
  tween(f, 'f', c >= props.feedAt ? 1 : 0, 2200, instant)
  tween(ex, 'ex', c >= props.excAt ? 1 : 0, 600, instant)
  tween(ol, 'ol', c >= props.olsAt ? 1 : 0, 900, instant)
  tween(ow, 'ow', c >= props.ownAt ? 1 : 0, 900, instant)
  tween(mp, 'mp', c >= props.mapAt ? 1 : 0, 900, instant)
}
watch($clicks, (c) => set(c))
set($clicks.value, true)
onBeforeUnmount(() => Object.values(rafs).forEach(cancelAnimationFrame))

const FLIP = (j) => (j === 1 ? -1 : 1) // your component (1) drawn upside down: up = exhale
const PERSON = { 1: { color: '#0099d6', name: 'you' }, 3: { color: '#f2c200', name: 'person 2' } }

const MAP = { size: 11, gap: 2, y: 552 - 7 * 13 - 40, x: 34 }
const maps = [
  ...Object.entries(PERSON).map(([c, who]) => ({ ...who, val: (j) => Math.abs(ICA.load[j][c]) })),
  { color: '#999', name: 'gray', val: (j) => Math.sqrt(Math.max(ICA.gray_score[j], 0)) },
].map((mm, m) => {
  const n = MAP.size + MAP.gap,
    x0 = MAP.x + m * (7 * n + 18)
  return {
    ...mm,
    x0,
    y0: MAP.y,
    w: 7 * n - MAP.gap,
    cells: ICA.clean.map((v, j) => {
      const a = Math.floor(v / 7),
        e = v % 7
      return { x: x0 + (6 - a) * n, y: MAP.y + (6 - e) * n, o: Math.min(1, mm.val(j)) }
    }),
  }
})

const ownMap = (() => {
  const n = MAP.size + MAP.gap,
    w = 7 * n - MAP.gap,
    last = maps[maps.length - 1],
    ax0 = last.x0 + w + 16,
    x0 = ax0 + 70
  const col = (o) => (PERSON[o] ? PERSON[o].color : o >= 0 ? '#999' : null)
  return {
    x0,
    y0: MAP.y,
    w,
    arrow: [ax0, MAP.y + w / 2, ax0 + 50],
    cells: ICA.clean
      .map((v, j) => {
        const a = Math.floor(v / 7),
          e = v % 7
        return { x: x0 + (6 - a) * n, y: MAP.y + (6 - e) * n, c: col(ICA.owner[j]) }
      })
      .filter((q) => q.c),
  }
})()

const OLS_Y = 362 // the slide-wide separator; readouts sit level with the maps, at the sources' size
const ols = Object.entries(PERSON).map(([c, who], m) => {
  const d = ICA.readout[c],
    mu = d.reduce((a, x) => a + x, 0) / d.length
  const sd = Math.sqrt(d.reduce((a, x) => a + (x - mu) ** 2, 0) / d.length) || 1,
    sx = OW / (d.length - 1),
    y0 = MAP.y + 20 + m * 52,
    amp = ((OH - 10) / ICA.src_all.length) * 0.12 // = the sources (RG gap 10)
  return {
    color: who.color,
    d:
      'M' +
      d
        .map(
          (x, k) =>
            `${(OX + k * sx).toFixed(1)} ${(y0 - (FLIP(+c) * amp * (x - mu)) / sd).toFixed(1)}`,
        )
        .join('L'),
  }
})

const FP_C = 6
const fps_ = Object.keys(PERSON).map((c, m) => {
  const v = ICA.clean.map((vx, j) => (ICA.owner[j] === +c ? ICA.load[j][c] ** 2 : 0)),
    top = Math.max(...v, 1e-9)
  const x0 = OX + OW + 40,
    y0 = MAP.y + 20 + m * 52 - 3.5 * FP_C
  return {
    x0,
    y0,
    cells: ICA.clean
      .map((vx, j) => ({
        x: x0 + (6 - Math.floor(vx / 7)) * FP_C,
        y: y0 + (6 - (vx % 7)) * FP_C,
        o: v[j] / top,
      }))
      .filter((q) => q.o > 0),
  }
})
const RG = 10,
  NR = ICA.src_all.length
const outs = ICA.src_all.map((d, j) => {
  const m = d.reduce((a, x) => a + x, 0) / d.length,
    sd = Math.sqrt(d.reduce((a, x) => a + (x - m) ** 2, 0) / d.length) || 1
  const sx = OW / (d.length - 1),
    rh = (OH - RG) / NR
  return {
    c: PERSON[j] ? PERSON[j].color : ICA.src_blue[j] ? '#333' : '#aaa',
    rh,
    y: OY0 + rh * (j + 0.5) + RG * ICA.src_round[j],
    d:
      'M' +
      d
        .map(
          (x, i) => `${(i * sx).toFixed(1)} ${((-FLIP(j) * rh * 0.12 * (x - m)) / sd).toFixed(1)}`,
        )
        .join('L'),
  }
})

const EXC_S = 24.81
const exc = computed(() => {
  const ys = outs.map((t) => t.y) // spans every component
  return {
    cx: OX + ((OW * EXC_S) / ICA.src_all[0].length) * ICA.fps,
    cy: (Math.min(...ys) + Math.max(...ys)) / 2,
    ry: (Math.max(...ys) - Math.min(...ys)) / 2 + 16,
  }
})
const emerged = computed(() => {
  const g = ease(Math.min(Math.max((f.value - 0.55) / 0.45, 0), 1))
  if (g <= 0) return []
  const bx = BXY[0] + BXY[2] - 10,
    by = BXY[1] + BXY[3] / 2
  return outs.map((t, i) => {
    const tx = OX,
      ty = t.y,
      sc = 0.1 + 0.9 * g
    return {
      c: t.c,
      d: t.d,
      o: Math.min(1, g * 2),
      tf: `translate(${(bx + (tx - bx) * g).toFixed(1)} ${(by + (ty - by) * g).toFixed(1)}) scale(${sc.toFixed(3)})`,
    }
  })
})
const shown = computed(() => {
  if (p.value <= 0 || !vox.value.length) return []
  return traces.map((t, k) => {
    const q = ease(Math.min(Math.max(p.value * 1.3 - 0.3 * (k / traces.length), 0), 1)) // a slight stagger
    const [vx, vy] = toSlide(vox.value[t.v]),
      s = 0.08 + 0.92 * q
    let x = vx - (s * TW) / 2 + (t.slot[0] - (vx - TW / 2)) * q,
      y = vy + (t.slot[1] - vy) * q,
      sc = s,
      o = Math.min(1, q * 3)
    // feeding: from its slot into the box's left side, shrinking, gone by the time it is inside
    const g = ease(Math.min(Math.max(f.value * 1.6 - 0.25 * (k / traces.length), 0), 1))
    if (g > 0) {
      const bx = BXY[0] + 10,
        by = BXY[1] + BXY[3] / 2
      sc = s * (1 - 0.9 * g)
      x = x + (bx - x) * g
      y = y + (by - y) * g
      o *= 1 - g
    }
    return { d: t.d, tf: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sc.toFixed(3)})`, o }
  })
})
</script>

<template>
  <div class="absolute left-0 top-0" style="width: 980px; height: 552px">
    <div
      class="absolute"
      :style="{
        left: VIEW[0] + 'px',
        top: VIEW[1] + 'px',
        width: VIEW[2] + 'px',
        height: VIEW[3] + 'px',
      }"
    >
      <RadarIntro
        :frozen="7"
        bare
        blue="#0099d6"
        :box="BOX.join(' ')"
        :w="VIEW[2]"
        :h="VIEW[3]"
        @voxels="(v) => (vox = v)"
      />
    </div>
    <svg class="absolute left-0 top-0 pointer-events-none" width="980" height="552">
      <g v-for="(t, i) in shown" :key="i" :transform="t.tf" :opacity="t.o">
        <path
          :d="t.d"
          fill="none"
          stroke="#555"
          stroke-width="1"
          vector-effect="non-scaling-stroke"
          stroke-linejoin="round"
        />
      </g>
      <g v-if="b > 0" :opacity="ease(b)">
        <rect :x="BXY[0]" :y="BXY[1]" :width="BXY[2]" :height="BXY[3]" rx="8" fill="#222" />
        <text
          :x="BXY[0] + BXY[2] / 2"
          :y="BXY[1] + BXY[3] / 2 + 8"
          text-anchor="middle"
          fill="#fff"
          style="
            font:
              600 24px 'IBM Plex Sans',
              sans-serif;
          "
        >
          ICA
        </text>
      </g>
      <g v-for="(t, i) in emerged" :key="'o' + i" :transform="t.tf" :opacity="t.o">
        <path
          :d="t.d"
          fill="none"
          :stroke="t.c"
          stroke-width="1.4"
          vector-effect="non-scaling-stroke"
          stroke-linejoin="round"
        />
      </g>
      <path
        v-if="mp > 0"
        :d="`M20 ${OLS_Y}H960`"
        stroke="#bbb"
        stroke-width="1.5"
        :opacity="ease(mp)"
      />

      <g v-for="(mm, i) in maps" :key="'m' + i" :opacity="ease(mp)">
        <rect
          :x="mm.x0 - 3"
          :y="mm.y0 - 3"
          :width="mm.w + 6"
          :height="mm.w + 6"
          fill="none"
          :stroke="mm.color"
          stroke-width="2"
          rx="2"
        />
        <rect
          v-for="(q, k) in mm.cells"
          :key="k"
          :x="q.x"
          :y="q.y"
          :width="MAP.size"
          :height="MAP.size"
          :fill="mm.color"
          :fill-opacity="q.o"
        />
      </g>
      <rect
        v-if="ex > 0"
        :x="exc.cx - 26"
        :y="exc.cy - exc.ry - 6"
        width="52"
        :height="2 * exc.ry + 12"
        rx="12"
        fill="none"
        stroke="#d62728"
        stroke-width="2.5"
        :opacity="ease(ex)"
      />

      <g v-if="ow > 0" :opacity="ease(ow)">
        <path
          :d="`M${ownMap.arrow[0]} ${ownMap.arrow[1]}H${ownMap.arrow[2] - 8}`"
          stroke="#333"
          stroke-width="2"
        />
        <path :d="`M${ownMap.arrow[2]} ${ownMap.arrow[1]}l-10 -6v12Z`" fill="#333" />
        <rect
          :x="ownMap.x0 - 3"
          :y="ownMap.y0 - 3"
          :width="ownMap.w + 6"
          :height="ownMap.w + 6"
          fill="none"
          stroke="#333"
          stroke-width="2"
          rx="2"
        />
        <rect
          v-for="(q, k) in ownMap.cells"
          :key="'ow' + k"
          :x="q.x"
          :y="q.y"
          :width="MAP.size"
          :height="MAP.size"
          :fill="q.c"
        />
      </g>
      <g v-if="ol > 0" :opacity="ease(ol)">
        <path
          v-for="(t, i) in ols"
          :key="'ol' + i"
          :d="t.d"
          fill="none"
          :stroke="t.color"
          stroke-width="1.6"
          stroke-linejoin="round"
        />
        <g v-for="(f, m) in fps_" :key="'fp' + m">
          <rect
            :x="f.x0 - 1"
            :y="f.y0 - 1"
            :width="7 * FP_C + 2"
            :height="7 * FP_C + 2"
            fill="none"
            stroke="#888"
            stroke-width="1"
          />
          <rect
            v-for="(q, k) in f.cells"
            :key="k"
            :x="q.x"
            :y="q.y"
            :width="FP_C"
            :height="FP_C"
            fill="#222"
            :fill-opacity="q.o"
          />
        </g>
      </g>
    </svg>
  </div>
</template>
